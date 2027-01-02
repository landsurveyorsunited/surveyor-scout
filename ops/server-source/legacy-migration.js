// Legacy migration is a preview-only read. No redirect writes or fetching user-supplied URLs.
async function legacyMigrationCheck(me,url){
if(!me.isAdmin)return NA();
const site=url.searchParams.get('site')||'',target=url.searchParams.get('target')||'';
if(!target)return ok({authorized:true,mode:'preview-only'});
if(target.length>1500)return fail('Invalid target',400);
let u;try{u=new URL(target);}catch{return fail('Invalid target',400);}
if(u.origin!=='https://www.surveyorscout.com'||u.username||u.password||u.hash)return fail('Use the canonical Scout origin',400);
const kind={'1936':'job','1946':'surveyor','3053':'item'}[site];
if(!kind)return fail('Invalid legacy site',400);
const path=u.pathname.replace(/\/+$/,'');
const sourceKind=url.searchParams.get('sourceKind')||'';
const match=path.match(new RegExp('^/'+kind+'/([a-zA-Z0-9_-]+)$'));
const section={'1936':'jobs','1946':'directory','3053':'marketplace'}[site];
const validFeed=site==='1936'?(/^\/api\/feeds\/jobs(?:\/(?:country|region|role|lane)\/[a-zA-Z0-9_-]+|\/[a-zA-Z0-9_-]+)?\.xml$/.test(path))
:site==='3053'?(/^\/api\/feeds\/marketplace(?:\/[a-zA-Z0-9_-]+)?\.xml$/.test(path)):false;
const validSitemap=u.pathname==='/sitemap.xml'&&!u.search;
const validCollection=new RegExp('^/'+section+'(?:/[a-zA-Z0-9_-]+)?$').test(path);
const targetKind=match?'detail':validFeed?'feed':validSitemap?'sitemap':validCollection?'collection':'invalid';
if(targetKind==='invalid'||sourceKind&&!(sourceKind===targetKind||(sourceKind==='home'&&targetKind==='collection')))return fail('Target does not match the legacy URL kind',400);
if(targetKind==='feed'||targetKind==='sitemap'){
if(u.pathname!==path||u.search)return fail('Use the canonical XML URL without extra query or trailing slash',400);
return ok({record:'manual',checkedAt:now(),reason:'Reviewer must verify public HTTP 200, valid XML response, and matching feed scope or sitemap intent.'});
}
if(!match)return ok({record:'manual',checkedAt:now(),reason:'Collection must be verified against the intended category or region. No database detail match checked.'});
const slug=match[1];
let row;
if(kind==='job'){
const rows=await all("SELECT j.id,j.data,c.data AS firm FROM jobs j JOIN companies c ON c.id=j.company_id WHERE j.id=?1 OR json_extract(j.data,'$.slug')=?1 LIMIT 2",slug);
if(rows.length!==1)return ok({record:'unmatched',reason:'Missing or ambiguous job'});
row=rows[0];const d=parse(row.data),c=parse(row.firm);
if(!isPublicJob(d)||c.hiddenFromDirectory||c.mergedInto||d.slug!==slug)return ok({record:'unmatched',reason:'Not active/public or non-canonical job slug'});
}else if(kind==='surveyor'){
const rows=await all("SELECT id,data FROM companies WHERE id=?1 OR json_extract(data,'$.slug')=?1 LIMIT 2",slug);
if(rows.length!==1)return ok({record:'unmatched',reason:'Missing or ambiguous firm'});
row=rows[0];const d=parse(row.data);if(d.slug!==slug||d.hiddenFromDirectory||d.mergedInto)return ok({record:'unmatched',reason:'Hidden, merged or non-canonical firm'});
}else{
const mid=marketIdFromSlug(slug),lid=listingIdFromSlug(slug);
if(mid){
row=await one('SELECT id,title,last_seen FROM market_items WHERE id=?',mid);
if(!row||marketSlug(row.id,row.title)!==slug||!Number.isFinite(Date.parse(row.last_seen))||Date.parse(row.last_seen)<Date.now()-14*864e5)return ok({record:'unmatched',reason:'Missing, stale or non-canonical marketplace item'});
}else if(lid){
row=await one("SELECT id,title,data FROM listings WHERE id=? AND visibility='public' AND status='active' AND expires_at>?",lid,now());
if(!row||marketSlug(row.id,row.title)!==slug)return ok({record:'unmatched',reason:'Missing, expired/private or non-canonical listing'});
const vendor=parse(row.data).vendor?.orgId;if(vendor&&!(await one("SELECT id FROM partner_orgs WHERE id=? AND status='active'",vendor)))return ok({record:'unmatched',reason:'Inactive vendor'});
}else return ok({record:'unmatched',reason:'Unknown item slug'});
}
return ok({record:'confirmed',recordId:row.id,checkedAt:now(),reason:'Existing public database record. Legacy equivalence and public-domain HTTP status still require reviewer validation.'});
}
async function adminCounts(me){
if(!me.isAdmin)return NA();
const n=async(sql)=>((await one(sql))||{}).n||0;
return ok({
claims:await n("SELECT COUNT(*)AS n FROM claims WHERE status='pending'"),
verifications:await n("SELECT COUNT(*)AS n FROM profiles WHERE json_extract(verification,'$.status')='pending'"),
reviews:await n("SELECT COUNT(*)AS n FROM reviews WHERE status='pending' OR reports>0"),
matches:await n("SELECT COUNT(*)AS n FROM firm_match_queue WHERE status='pending'"),
recruiters:await n("SELECT COUNT(*)AS n FROM recruiter_applications WHERE status='pending'").catch(()=>0),
listings:await n("SELECT COUNT(DISTINCT listing_id)AS n FROM listing_reports WHERE resolved_at IS NULL").catch(()=>0),
});
}
function userSummary(r){
const d=parse(r.data);
const v=parse(r.verification,{});
return{id:r.user_id,username:r.username,name:d.name||r.username,email:d.email||'',userType:d.userType||'',
avatarUrl:d.avatarUrl||`https://images.websim.com/avatar/${r.username}`,isVerified:!!r.is_verified,isFeatured:!!r.is_featured,
verificationStatus:v.status||null,createdAt:r.created_at,updatedAt:r.updated_at,
firms:r.firms_n||0,claims:r.claims_n||0,reviews:r.reviews_n||0};
}
const USER_FILTERS={
all:'1 = 1',verified:'p.is_verified = 1',featured:'p.is_featured = 1',
pending:"json_extract(p.verification, '$.status') = 'pending'",
owners:'EXISTS (SELECT 1 FROM companies c WHERE c.owner_id = p.user_id)',
reviewers:'EXISTS (SELECT 1 FROM reviews r WHERE r.user_id = p.user_id)',
};
async function adminSearchUsers(me,url){
if(!me.isAdmin)return NA();
const term=clean(url.searchParams.get('q'),100).toLowerCase().replace(/^@/,'');
const where=USER_FILTERS[url.searchParams.get('filter')]||USER_FILTERS.all;
const limit=Math.min(Math.max(Number(url.searchParams.get('limit'))||50,1),100);
const offset=Math.max(Number(url.searchParams.get('offset'))||0,0);
const like=`%${term}%`;
const search=term?"(LOWER(p.username) LIKE ? OR LOWER(COALESCE(json_extract(p.data, '$.name'), '')) LIKE ? OR LOWER(COALESCE(json_extract(p.data, '$.email'), '')) LIKE ?)":'1 = 1';
const args=term?[like,like,like]:[];
const rows=await all(`SELECT p.*,(SELECT COUNT(*)FROM companies c WHERE c.owner_id=p.user_id)AS firms_n,(SELECT COUNT(*)FROM claims cl WHERE cl.user_id=p.user_id)AS claims_n,(SELECT COUNT(*)FROM reviews rv WHERE rv.user_id=p.user_id)AS reviews_n FROM profiles p WHERE ${where} AND ${search} ORDER BY p.created_at DESC LIMIT ? OFFSET ?`,...args,limit,offset);
const total=await one(`SELECT COUNT(*)AS n FROM profiles p WHERE ${where} AND ${search}`,...args);
return ok({users:rows.map(userSummary),total:total.n,offset,limit});
}
async function adminUserDetail(me,id){
if(!me.isAdmin)return NA();
const row=await one('SELECT*FROM profiles WHERE user_id=?',id);
if(!row)return fail('User not found',404);
const[firms,claims,reviews,apps,log]=await Promise.all([
all('SELECT id,data,is_verified,verification_level FROM companies WHERE owner_id=? LIMIT 50',id),
all('SELECT cl.*,c.data AS cdata FROM claims cl LEFT JOIN companies c ON c.id=cl.company_id WHERE cl.user_id=? ORDER BY cl.created_at DESC LIMIT 50',id),
all('SELECT r.*,c.data AS cdata FROM reviews r LEFT JOIN companies c ON c.id=r.company_id WHERE r.user_id=? ORDER BY r.created_at DESC LIMIT 100',id),
one('SELECT COUNT(*)AS n FROM applications WHERE user_id=?',id),
all("SELECT*FROM admin_log WHERE target_type='user' AND target_id=? ORDER BY created_at DESC LIMIT 20",id),
]);
return ok({
user:{...userSummary(row),verification:parse(row.verification,null),firms:firms.length,claims:claims.length,reviews:reviews.length},
firms:firms.map(f=>{const d=parse(f.data);return{id:f.id,name:d.name,slug:d.slug,city:d.address?.city||'',state:d.address?.state||'',isVerified:!!f.is_verified};}),
claims:claims.map(c=>({id:c.id,companyName:parse(c.cdata).name||'Removed firm',status:c.status,reason:c.reason,createdAt:c.created_at,reviewedAt:c.reviewed_at,kind:parse(c.data).kind||'claim'})),
reviews:reviews.map(r=>({...reviewOut(r),companyName:parse(r.cdata).name||'Removed firm',companySlug:parse(r.cdata).slug||null})),
applications:apps.n,
log:log.map(logOut),
});
}
async function adminUserAction(me,id,body){
if(!me.isAdmin)return NA();
const row=await one('SELECT*FROM profiles WHERE user_id=?',id);
if(!row)return fail('User not found',404);
const label=`@${row.username}`;
const reason=clean(body.reason,500);
if(body.action==='feature'){
await run('UPDATE profiles SET is_featured=? WHERE user_id=?',body.value?1:0,id);
await audit(me,body.value?'user.feature':'user.unfeature','user',id,label,{},{kind:'user_flags',id,is_featured:row.is_featured,is_verified:row.is_verified,verification:row.verification});
}else if(body.action==='verify'){
const v={...parse(row.verification),status:body.status,reason,decidedBy:me.username,decidedAt:now()};
await run('UPDATE profiles SET is_verified=?,verification=? WHERE user_id=?',body.status==='approved'?1:0,JSON.stringify(v),id);
await audit(me,body.status==='approved'?'user.verify':body.status==='revoked'?'user.unverify':'user.reject','user',id,label,{reason:reason||null},
{kind:'user_flags',id,is_featured:row.is_featured,is_verified:row.is_verified,verification:row.verification});
if(body.status==='approved')await notify([id],'Your license is verified','Your profile now shows the license-verified badge.','/',`uverify:${id}:${v.decidedAt}`);
else if(body.status==='rejected')await notify([id],'Your license check was not approved',reason||'We could not confirm your license. You can submit it again with more detail.','/',`ureject:${id}:${v.decidedAt}`);
}else if(body.action==='remove'){
const reviews=body.purgeReviews?await all('SELECT*FROM reviews WHERE user_id=?',id):[];
const ops=[q('DELETE FROM profiles WHERE user_id=?',id),q('DELETE FROM file_chunks WHERE user_id=?',id),q('DELETE FROM files WHERE user_id=?',id)];
if(body.purgeReviews)ops.push(q('DELETE FROM review_reports WHERE review_id IN(SELECT id FROM reviews WHERE user_id=?)',id),q('DELETE FROM reviews WHERE user_id=?',id));
await ENV.DB.batch(ops);
await audit(me,'user.remove','user',id,label,{reason:reason||null,reviewsRemoved:reviews.length},
{kind:'restore_rows',rows:[['profiles',row],...reviews.map(r=>['reviews',r])]});
}
else return fail('Unknown action');
return ok({success:true});
}
async function audit(me,action,targetType,targetId,label,detail={},undo=null){
try{
await run('INSERT INTO admin_log(id,admin_id,admin_username,action,target_type,target_id,target_label,detail,undo,created_at)VALUES(?,?,?,?,?,?,?,?,?,?)',
uid('log'),me.id,me.username,action,targetType,targetId||null,clean(label,300),JSON.stringify(detail||{}),undo?JSON.stringify(undo):null,now());
}catch(e){
console.warn('admin log not written:',e?.message||e);
}
}
function logOut(r){
return{id:r.id,admin:r.admin_username,action:r.action,targetType:r.target_type,targetId:r.target_id,label:r.target_label,
detail:parse(r.detail,{}),canUndo:!!r.undo&&!r.undone_at,undoneAt:r.undone_at,undoneBy:r.undone_by,createdAt:r.created_at};
}
async function adminLog(me,url){
if(!me.isAdmin)return NA();
const type=clean(url.searchParams.get('type'),20);
const before=clean(url.searchParams.get('before'),40);
const limit=Math.min(Math.max(Number(url.searchParams.get('limit'))||50,1),200);
const where=[],args=[];
if(type){where.push('target_type = ?');args.push(type);}
if(before){where.push('created_at < ?');args.push(before);}
const rows=await all(`SELECT*FROM admin_log ${where.length?`WHERE ${where.join(' AND ')}`:''} ORDER BY created_at DESC LIMIT ?`,...args,limit+1);
return ok({entries:rows.slice(0,limit).map(logOut),hasMore:rows.length>limit});
}
const RESTORABLE=new Set(['reviews','review_reports','review_replies','profiles','jobs']);
async function restoreRows(rows){
let restored=0;
for(const[table,row]of rows||[]){
if(!RESTORABLE.has(table)||!row||typeof row!=='object')continue;
const cols=Object.keys(row).filter(k=>/^[a-z_]+$/.test(k));
const res=await run(`INSERT OR IGNORE INTO ${table}(${cols.join(', ')})VALUES(${cols.map(()=>'?').join(', ')})`,...cols.map(k=>row[k]));
restored+=res?.meta?.changes||0;
}
return restored;
}
async function adminUndo(me,id){
if(!me.isAdmin)return NA();
const row=await one('SELECT*FROM admin_log WHERE id=?',id);
if(!row)return NF();
if(row.undone_at)return fail(`Already undone by @${row.undone_by}.`,409);
if(!row.undo)return fail('This action cannot be undone.');
const u=parse(row.undo,{});
const t=now();
if(u.kind==='firm_verify'){
await run('UPDATE companies SET is_verified=?,verification_level=?,licenses=?,updated_at=? WHERE id=?',u.is_verified,u.verification_level,u.licenses,t,u.id);
}else if(u.kind==='firm_feature'){
if(u.prev)await run(FLAGS_UP,u.id,u.prev.featured,u.prev.featured_until,t);
else await run('DELETE FROM company_flags WHERE company_id=?',u.id);
}else if(u.kind==='review_status'){
await run('UPDATE reviews SET status=?,reports=? WHERE id=?',u.status,u.reports,u.id);
}else if(u.kind==='user_flags'){
await run('UPDATE profiles SET is_featured=?,is_verified=?,verification=? WHERE user_id=?',u.is_featured,u.is_verified,u.verification,u.id);
}else if(u.kind==='restore_rows'){
const n=await restoreRows(u.rows);
if(!n)return fail('Nothing to restore: it was already re-created or replaced.',409);
}else return fail('This action cannot be undone.');
await run('UPDATE admin_log SET undone_at=?,undone_by=? WHERE id=?',t,me.username,id);
await audit(me,'undo',row.target_type,row.target_id,row.target_label,{of:row.action,logId:id});
return ok({success:true});
}
const DOC_COLLECTIONS=new Set(['contactMessages','appointments','quote_requests','events','mentors',
'pinproofRecords','pinproofRequests','pinproofStories']);
const PUBLIC_READ=new Set(['events','mentors','pinproofStories']);
const SIGNED_IN_ONLY=new Set(['pinproofRecords','pinproofRequests','pinproofStories']);
const ADMIN_ONLY=new Set();
const RECIPIENT_FIELDS=new Set(['status','read','readAt','response','reply','respondedAt','updatedAt','ownerNotes']);
const INVOLVE_FIELDS=['userId','mentorId','menteeId','recipientId','receiverId','senderId','surveyorId','ownerId'];
async function canRead(me,row,data,owned){
if(SIGNED_IN_ONLY.has(row.collection)&&!me.id)return false;
if(me.isAdmin||PUBLIC_READ.has(row.collection))return true;
if(!me.id)return false;
if(row.user_id===me.id)return true;
if(INVOLVE_FIELDS.some(f=>data[f]===me.id))return true;
if(Array.isArray(data.participants)&&data.participants.includes(me.id))return true;
if(data.companyId&&owned.includes(data.companyId)&&await canManage(me,data.companyId,'leads'))return true;
return false;
}
