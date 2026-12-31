// The directory import contract (SurveyorScoutImport 1.0): the full validator, run in the admin's
// browser before a batch is staged. It used to live in server.js and moved here for server space
// (ops/SETUP.md, "Server space"). The server keeps a short shape check in dirStageBatch.
// The constants duplicated from server.js are checked against it in tests/dir-import-contract.test.mjs.
export const DIR_STATES=['AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD',
'MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC',
'SD','TN','TX','UT','VT','VA','WA','WV','WI','WY'];
export const DIR_STATE_FIPS={AL:'01',AK:'02',AZ:'04',AR:'05',CA:'06',CO:'08',CT:'09',DE:'10',FL:'12',GA:'13',HI:'15',ID:'16',IL:'17',IN:'18',
IA:'19',KS:'20',KY:'21',LA:'22',ME:'23',MD:'24',MA:'25',MI:'26',MN:'27',MS:'28',MO:'29',MT:'30',NE:'31',NV:'32',NH:'33',NJ:'34',
NM:'35',NY:'36',NC:'37',ND:'38',OH:'39',OK:'40',OR:'41',PA:'42',RI:'44',SC:'45',SD:'46',TN:'47',TX:'48',UT:'49',VT:'50',VA:'51',
WA:'53',WV:'54',WI:'55',WY:'56'};
export const DIR_SERVICE_LABELS={
boundary:'Boundary Surveys',lot_line_staking:'Lot Line Staking',residential_transaction:'Mortgage / Residential Surveys',plot_site_plan:'Plot / Site Plans',
elevation_certificate:'Elevation Certificates',subdivision:'Subdivision Plats',boundary_dispute_support:'Boundary Dispute Support',alta_nsps:'ALTA/NSPS Land Title Surveys',
topographic:'Topographic Surveys',construction_staking:'Construction Staking',as_built:'As-Built Surveys',easement:'Easement Surveys',right_of_way:'Right-of-Way Surveys',
route_corridor:'Route / Corridor Surveys',geodetic_control:'Geodetic Control',hydrographic:'Hydrographic Surveys',lidar_scanning:'LiDAR / 3D Scanning',
uas_mapping:'Drone (UAS) Mapping',gis_mapping:'GIS Mapping',
};
export const DIR_MAPPING_ONLY=new Set(['gis_mapping','uas_mapping','lidar_scanning']);
export const DIR_COMPONENT_CAPS={projectFit:30,stateWork:25,coverage:20,contactability:15,corroboration:10};
export const DIR_ENUM={
sourceType:['regulator_rule','regulator_record','business_registry','company_site','association','public_project','independent_reference','company_confirmation','geocoder'],
visibility:['public','internal'],
officeKind:['headquarters','branch','service_base','mailing'],
geocodePrecision:['address','postal','city','none'],
addressVisibility:['full','city_only','hidden'],
areaKind:['statewide','counties','cities','zip_codes','named_region'],
credKind:['firm_registration','firm_authorization','organization_filing','individual_license','other'],
holderType:['company','individual'],
credStatus:['active','restricted','expired','inactive','suspended','revoked','filed','unknown'],
affiliation:['firm_record','responsible_charge','affiliated_professional','unknown'],
decision:['verified','pending','failed'],
placementStatus:['selected','alternate'],
aliasKind:['dba','former_name','alternate_spelling'],
businessType:['surveying_firm','solo_practice','multidisciplinary','unknown'],
clientType:['residential','commercial','industrial','public_sector','utilities','developers','contractors'],
};
export const DIR_REGULATOR_ONLY=new Set(['regulator_rule','regulator_record','business_registry','geocoder']);
export const DIR_MAX_COMPANIES=150;
// A file may hold more: the page checks it whole, then stages it as numbered batches of DIR_MAX_COMPANIES.
export const DIR_MAX_FILE_COMPANIES=3000;
export const RX={
key:/^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/,
date:/^\d{4}-\d{2}-\d{2}$/,
ts:/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/,
phone:/^\+1[2-9]\d{2}[2-9]\d{6}$/,
email:/^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i,
zip:/^\d{5}(-\d{4})?$/,
zip5:/^\d{5}$/,
fips:/^\d{5}$/,
edition:/^[0-9A-Za-z._-]{1,40}$/,
};
export const okDate=s=>typeof s==='string'&&RX.date.test(s)&&!Number.isNaN(Date.parse(`${s}T00:00:00Z`))&&new Date(`${s}T00:00:00Z`).toISOString().slice(0,10)===s;
export const okTs=s=>typeof s==='string'&&RX.ts.test(s)&&!Number.isNaN(Date.parse(s));
export const okUrl=s=>{if(typeof s!=='string'||s.length>500||!/^https?:\/\//i.test(s))return false;try{new URL(s);return true;}catch{return false;}};
export const dirScore=c=>Math.round(Object.entries(DIR_COMPONENT_CAPS).reduce((t,[k,cap])=>t+(Number(c?.[k])||0)*cap,0)*10)/10;
export function validateDirImport(p,{maxCompanies=DIR_MAX_COMPANIES}={}){
const errors=[],warnings=[];
let ck=null;
const err=(path,message)=>errors.push({companyKey:ck,path,message});
const isObj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const obj=(v,path,keys)=>{
if(!isObj(v)){err(path,'must be an object');return false;}
for(const k of Object.keys(v))if(!keys.includes(k))err(`${path}/${k}`,'is not part of the import contract');
return true;
};
const str=(v,path,{max=500,nullable=false,re=null,min=1}={})=>{
if(v===null&&nullable)return true;
if(typeof v!=='string'){err(path,nullable?'must be a string or null':'must be a string');return false;}
if(v.trim().length<min){err(path,'must not be empty');return false;}
if(v.length>max){err(path,`must be at most ${max} characters`);return false;}
if(re&&!re.test(v)){err(path,'has the wrong format');return false;}
return true;
};
const en=(v,path,list,nullable=false)=>{if(v===null&&nullable)return true;if(!list.includes(v)){err(path,`must be one of: ${list.join(', ')}`);return false;}return true;};
const arr=(v,path,max=500)=>{if(!Array.isArray(v)){err(path,'must be an array');return false;}if(v.length>max){err(path,`has more than ${max} items`);return false;}return true;};
const ts=(v,path)=>{if(!okTs(v))err(path,'must be an ISO 8601 timestamp with a timezone');};
const day=(v,path,nullable=false)=>{if(v===null&&nullable)return;if(!okDate(v))err(path,'must be a YYYY-MM-DD date');};
const url=(v,path,nullable=true)=>{if(v===null&&nullable)return;if(!okUrl(v))err(path,'must be an http(s) URL');};
const st=(v,path)=>en(v,path,DIR_STATES);
if(!obj(p,'',['schemaVersion','batchKey','mode','createdAt','companies']))return{errors,warnings,counts:null};
if(p.schemaVersion!=='1.0')err('/schemaVersion','must be "1.0"');
str(p.batchKey,'/batchKey',{re:RX.key,max:80});
if(p.mode!=='upsert')err('/mode','must be "upsert"');
ts(p.createdAt,'/createdAt');
if(!arr(p.companies,'/companies',maxCompanies))return{errors,warnings,counts:null};
if(!p.companies.length)err('/companies','must contain at least one company');
const seenCompany=new Set(),rankSlots=new Map(),counts={companies:0,states:{}};
p.companies.forEach((c,i)=>{
ck=isObj(c)&&typeof c.companyKey==='string'?c.companyKey:`#${i}`;
const base=`/companies/${i}`;
if(!obj(c,base,['companyKey','displayName','legalName','aliases','parentCompanyKey','country','businessType','websiteUrl','description','foundedYear',
'clientTypes','externalIds','contact','offices','serviceAreas','services','credentials','stateReviews','shortlistPlacements','sources','fieldEvidence']))return;
counts.companies++;
if(str(c.companyKey,`${base}/companyKey`,{re:RX.key,max:80})){if(seenCompany.has(c.companyKey))err(`${base}/companyKey`,'is used by more than one company in this batch');seenCompany.add(c.companyKey);}
str(c.displayName,`${base}/displayName`,{max:200});
str(c.legalName,`${base}/legalName`,{max:200,nullable:true});
str(c.parentCompanyKey,`${base}/parentCompanyKey`,{re:RX.key,max:80,nullable:true});
if(c.country!=='US')err(`${base}/country`,'must be "US"');
en(c.businessType,`${base}/businessType`,DIR_ENUM.businessType);
url(c.websiteUrl,`${base}/websiteUrl`);
str(c.description,`${base}/description`,{max:2000,nullable:true});
if(c.foundedYear!==null&&!(Number.isInteger(c.foundedYear)&&c.foundedYear>=1700&&c.foundedYear<=new Date().getUTCFullYear()))err(`${base}/foundedYear`,'must be a year or null');
if(arr(c.clientTypes,`${base}/clientTypes`,10))c.clientTypes.forEach((t,j)=>en(t,`${base}/clientTypes/${j}`,DIR_ENUM.clientType));
const sources=new Map();
if(arr(c.sources,`${base}/sources`,300))c.sources.forEach((s,j)=>{
const sp=`${base}/sources/${j}`;
if(!obj(s,sp,['sourceKey','type','publisher','url','recordLocator','retrievedAt','sourceEffectiveOn','factSummary','visibility']))return;
if(str(s.sourceKey,`${sp}/sourceKey`,{re:RX.key,max:80})){if(sources.has(s.sourceKey))err(`${sp}/sourceKey`,'is duplicated');sources.set(s.sourceKey,s);}
en(s.type,`${sp}/type`,DIR_ENUM.sourceType);str(s.publisher,`${sp}/publisher`,{max:200});url(s.url,`${sp}/url`);
str(s.recordLocator,`${sp}/recordLocator`,{max:300,nullable:true});ts(s.retrievedAt,`${sp}/retrievedAt`);day(s.sourceEffectiveOn,`${sp}/sourceEffectiveOn`,true);
str(s.factSummary,`${sp}/factSummary`,{max:1000});en(s.visibility,`${sp}/visibility`,DIR_ENUM.visibility);
if(s.url===null&&!s.recordLocator)err(sp,'needs a URL or a record locator');
});
const refs=(v,path,{required=false}={})=>{
if(!arr(v,path,50))return[];
v.forEach((r,j)=>{if(typeof r!=='string'||!sources.has(r))err(`${path}/${j}`,`source "${r}" is not in this company's sources`);});
if(required&&!v.length)err(path,'needs at least one source');
return v.filter(r=>sources.has(r)).map(r=>sources.get(r));
};
const contact=(v,path,required)=>{
if(v===null){if(required)err(path,'is required');return false;}
if(!obj(v,path,['phoneE164','publicEmail','contactUrl','quoteUrl','sourceRefs']))return false;
if(v.phoneE164!==null&&!RX.phone.test(String(v.phoneE164)))err(`${path}/phoneE164`,'must be a US number in E.164 format (+15125550194)');
if(v.publicEmail!==null&&!(typeof v.publicEmail==='string'&&RX.email.test(v.publicEmail)&&v.publicEmail.length<=200))err(`${path}/publicEmail`,'must be an email address or null');
url(v.contactUrl,`${path}/contactUrl`);url(v.quoteUrl,`${path}/quoteUrl`);
const any=!!(v.phoneE164||v.publicEmail||v.contactUrl||v.quoteUrl);
refs(v.sourceRefs,`${path}/sourceRefs`,{required:any});
return any;
};
if(arr(c.aliases,`${base}/aliases`,20))c.aliases.forEach((a,j)=>{const ap=`${base}/aliases/${j}`;if(obj(a,ap,['name','kind','sourceRefs'])){str(a.name,`${ap}/name`,{max:200});en(a.kind,`${ap}/kind`,DIR_ENUM.aliasKind);refs(a.sourceRefs,`${ap}/sourceRefs`,{required:true});}});
if(arr(c.externalIds,`${base}/externalIds`,20))c.externalIds.forEach((x,j)=>{const xp=`${base}/externalIds/${j}`;if(obj(x,xp,['namespace','value','sourceRefs'])){str(x.namespace,`${xp}/namespace`,{max:80});str(x.value,`${xp}/value`,{max:120});refs(x.sourceRefs,`${xp}/sourceRefs`,{required:true});}});
const companyContact=contact(c.contact,`${base}/contact`,false);
const offices=new Map();
let officeContact=false;
if(arr(c.offices,`${base}/offices`,50))c.offices.forEach((o,j)=>{
const op=`${base}/offices/${j}`;
if(!obj(o,op,['officeKey','kind','label','street1','street2','city','state','postalCode','countyFips','latitude','longitude','geocodePrecision','addressVisibility','acceptsWalkIns','contact','sourceRefs']))return;
if(str(o.officeKey,`${op}/officeKey`,{re:RX.key,max:80})){if(offices.has(o.officeKey))err(`${op}/officeKey`,'is duplicated');offices.set(o.officeKey,o);}
en(o.kind,`${op}/kind`,DIR_ENUM.officeKind);str(o.label,`${op}/label`,{max:120,nullable:true});
str(o.street1,`${op}/street1`,{max:200,nullable:true});str(o.street2,`${op}/street2`,{max:200,nullable:true});
str(o.city,`${op}/city`,{max:120});st(o.state,`${op}/state`);
if(o.postalCode!==null&&!(typeof o.postalCode==='string'&&RX.zip.test(o.postalCode)))err(`${op}/postalCode`,'must be a 5-digit ZIP (or ZIP+4) as text');
if(o.countyFips!==null&&!(typeof o.countyFips==='string'&&RX.fips.test(o.countyFips)&&o.countyFips.startsWith(DIR_STATE_FIPS[o.state]||'--')))err(`${op}/countyFips`,"must be a 5-digit county FIPS code in the office's state");
const hasLat=o.latitude!==null,hasLng=o.longitude!==null;
if(hasLat!==hasLng)err(op,'needs both latitude and longitude, or neither');
if(hasLat&&!(typeof o.latitude==='number'&&o.latitude>=17&&o.latitude<=72))err(`${op}/latitude`,'is outside the US');
if(hasLng&&!(typeof o.longitude==='number'&&o.longitude>=-180&&o.longitude<=-64))err(`${op}/longitude`,'is outside the US');
en(o.geocodePrecision,`${op}/geocodePrecision`,DIR_ENUM.geocodePrecision);en(o.addressVisibility,`${op}/addressVisibility`,DIR_ENUM.addressVisibility);
if(o.geocodePrecision==='none'&&hasLat)err(`${op}/geocodePrecision`,'is "none" but coordinates are given');
if(o.acceptsWalkIns!==null&&typeof o.acceptsWalkIns!=='boolean')err(`${op}/acceptsWalkIns`,'must be true, false or null');
if(contact(o.contact,`${op}/contact`,false))officeContact=true;
refs(o.sourceRefs,`${op}/sourceRefs`,{required:true});
});
const areas=new Map();
if(arr(c.serviceAreas,`${base}/serviceAreas`,100))c.serviceAreas.forEach((a,j)=>{
const ap=`${base}/serviceAreas/${j}`;
if(!obj(a,ap,['areaKey','state','kind','countyFipsCodes','cityNames','zipCodes','regionLabel','officeKeys','serviceCodes','sourceRefs','checkedAt']))return;
if(str(a.areaKey,`${ap}/areaKey`,{re:RX.key,max:80})){if(areas.has(a.areaKey))err(`${ap}/areaKey`,'is duplicated');areas.set(a.areaKey,a);}
st(a.state,`${ap}/state`);en(a.kind,`${ap}/kind`,DIR_ENUM.areaKind);
const lists=['countyFipsCodes','cityNames','zipCodes'].map(k=>arr(a[k],`${ap}/${k}`,400));
if(lists.every(Boolean)){
a.countyFipsCodes.forEach((f,k)=>{if(!(typeof f==='string'&&RX.fips.test(f)&&f.startsWith(DIR_STATE_FIPS[a.state]||'--')))err(`${ap}/countyFipsCodes/${k}`,"must be a 5-digit county FIPS code in the area's state");});
a.cityNames.forEach((n,k)=>str(n,`${ap}/cityNames/${k}`,{max:120}));
a.zipCodes.forEach((z,k)=>{if(!(typeof z==='string'&&RX.zip5.test(z)))err(`${ap}/zipCodes/${k}`,'must be a 5-digit ZIP as text');});
const need={counties:'countyFipsCodes',cities:'cityNames',zip_codes:'zipCodes',named_region:'countyFipsCodes'}[a.kind];
if(a.kind==='statewide'&&(a.countyFipsCodes.length||a.cityNames.length||a.zipCodes.length))err(ap,'a statewide area must not list counties, cities or ZIP codes');
if(need&&!a[need].length)err(`${ap}/${need}`,a.kind==='named_region'?'a named region must be resolved to county FIPS codes during research':`must list at least one entry for a "${a.kind}" area`);
}
str(a.regionLabel,`${ap}/regionLabel`,{max:120,nullable:true});
if(a.kind==='named_region'&&!a.regionLabel)err(`${ap}/regionLabel`,'is required for a named region');
if(arr(a.officeKeys,`${ap}/officeKeys`,50))a.officeKeys.forEach((k,m)=>{if(!offices.has(k))err(`${ap}/officeKeys/${m}`,`office "${k}" is not in this company's offices`);});
if(arr(a.serviceCodes,`${ap}/serviceCodes`,19))a.serviceCodes.forEach((s,m)=>en(s,`${ap}/serviceCodes/${m}`,Object.keys(DIR_SERVICE_LABELS)));
const srcs=refs(a.sourceRefs,`${ap}/sourceRefs`,{required:true});
if(a.kind==='statewide'&&srcs.length&&srcs.every(s=>DIR_REGULATOR_ONLY.has(s.type)))err(`${ap}/sourceRefs`,'statewide coverage needs evidence beyond regulator or registry records');
ts(a.checkedAt,`${ap}/checkedAt`);
});
const serviceCodes=new Set();
if(arr(c.services,`${base}/services`,40))c.services.forEach((s,j)=>{
const sp=`${base}/services/${j}`;
if(!obj(s,sp,['code','originalLabel','areaKeys','sourceRefs']))return;
if(en(s.code,`${sp}/code`,Object.keys(DIR_SERVICE_LABELS)))serviceCodes.add(s.code);
str(s.originalLabel,`${sp}/originalLabel`,{max:200,nullable:true});
if(arr(s.areaKeys,`${sp}/areaKeys`,100))s.areaKeys.forEach((k,m)=>{if(!areas.has(k))err(`${sp}/areaKeys/${m}`,`service area "${k}" is not in this company's service areas`);});
refs(s.sourceRefs,`${sp}/sourceRefs`,{required:true});
});
const creds=new Map();
if(arr(c.credentials,`${base}/credentials`,100))c.credentials.forEach((r,j)=>{
const rp=`${base}/credentials/${j}`;
if(!obj(r,rp,['credentialKey','state','issuer','kind','holderType','holderName','credentialTypeRaw','number','statusRaw','status','issuedOn','expiresOn','checkedAt','affiliation','officeKeys','credentialSourceRefs','affiliationSourceRefs']))return;
if(str(r.credentialKey,`${rp}/credentialKey`,{re:RX.key,max:80})){if(creds.has(r.credentialKey))err(`${rp}/credentialKey`,'is duplicated');creds.set(r.credentialKey,r);}
st(r.state,`${rp}/state`);str(r.issuer,`${rp}/issuer`,{max:200});en(r.kind,`${rp}/kind`,DIR_ENUM.credKind);en(r.holderType,`${rp}/holderType`,DIR_ENUM.holderType);
if(r.kind==='individual_license'&&r.holderType!=='individual')err(`${rp}/holderType`,'must be "individual" for an individual license');
str(r.holderName,`${rp}/holderName`,{max:200});str(r.credentialTypeRaw,`${rp}/credentialTypeRaw`,{max:200});
str(r.number,`${rp}/number`,{max:60,nullable:true});
str(r.statusRaw,`${rp}/statusRaw`,{max:200});en(r.status,`${rp}/status`,DIR_ENUM.credStatus);
day(r.issuedOn,`${rp}/issuedOn`,true);day(r.expiresOn,`${rp}/expiresOn`,true);ts(r.checkedAt,`${rp}/checkedAt`);
en(r.affiliation,`${rp}/affiliation`,DIR_ENUM.affiliation);
if(arr(r.officeKeys,`${rp}/officeKeys`,50))r.officeKeys.forEach((k,m)=>{if(!offices.has(k))err(`${rp}/officeKeys/${m}`,`office "${k}" is not in this company's offices`);});
refs(r.credentialSourceRefs,`${rp}/credentialSourceRefs`,{required:true});
refs(r.affiliationSourceRefs,`${rp}/affiliationSourceRefs`,{required:r.holderType==='individual'&&r.affiliation!=='unknown'});
if(r.status==='active'&&r.expiresOn&&okDate(r.expiresOn)&&r.expiresOn<new Date().toISOString().slice(0,10))err(`${rp}/status`,'is "active" but the expiration date has passed');
});
const reviews=new Map();
if(arr(c.stateReviews,`${base}/stateReviews`,50))c.stateReviews.forEach((r,j)=>{
const rp=`${base}/stateReviews/${j}`;
if(!obj(r,rp,['state','ruleVersion','decision','credentialKeys','serviceAreaKeys','ruleSourceRefs','reviewerRef','reviewedAt','recheckBy','reasonCodes']))return;
if(st(r.state,`${rp}/state`)){if(reviews.has(r.state))err(`${rp}/state`,'has more than one review');reviews.set(r.state,r);}
str(r.ruleVersion,`${rp}/ruleVersion`,{max:40});en(r.decision,`${rp}/decision`,DIR_ENUM.decision);
const rc=arr(r.credentialKeys,`${rp}/credentialKeys`,50)?r.credentialKeys.map((k,m)=>{const x=creds.get(k);if(!x)err(`${rp}/credentialKeys/${m}`,`credential "${k}" is not in this company's credentials`);else if(x.state!==r.state)err(`${rp}/credentialKeys/${m}`,`credential "${k}" is for ${x.state}, not ${r.state}`);return x;}).filter(Boolean):[];
const ra=arr(r.serviceAreaKeys,`${rp}/serviceAreaKeys`,100)?r.serviceAreaKeys.map((k,m)=>{const x=areas.get(k);if(!x)err(`${rp}/serviceAreaKeys/${m}`,`service area "${k}" is not in this company's service areas`);else if(x.state!==r.state)err(`${rp}/serviceAreaKeys/${m}`,`service area "${k}" is in ${x.state}, not ${r.state}`);return x;}).filter(Boolean):[];
refs(r.ruleSourceRefs,`${rp}/ruleSourceRefs`,{required:true});
str(r.reviewerRef,`${rp}/reviewerRef`,{max:120});ts(r.reviewedAt,`${rp}/reviewedAt`);day(r.recheckBy,`${rp}/recheckBy`);
if(arr(r.reasonCodes,`${rp}/reasonCodes`,30))r.reasonCodes.forEach((x,m)=>str(x,`${rp}/reasonCodes/${m}`,{max:60,re:/^[a-z0-9_.-]+$/}));
if(r.decision==='verified'){
if(!rc.some(x=>x.status==='active'||x.status==='filed'))err(rp,`verified for ${r.state} needs an active or filed credential in that state`);
if(rc.some(x=>x.holderType==='individual'&&(x.affiliation==='unknown'||!x.affiliationSourceRefs?.length))&&!rc.some(x=>x.holderType==='company'&&(x.status==='active'||x.status==='filed')))
err(rp,'an individual license used for verification needs a documented link to the firm');
const inState=[...offices.values()].some(o=>o.state===r.state&&o.kind!=='mailing');
if(!ra.length&&!inState)err(rp,`verified for ${r.state} needs an office there or a documented service area there`);
if(![...serviceCodes].some(s=>!DIR_MAPPING_ONLY.has(s)))err(rp,'verified needs a documented land surveying service (GIS, drone or scanning alone is not enough)');
if(!companyContact&&!officeContact)err(rp,'verified needs a published phone, email, or contact or quote URL');
if(!(Array.isArray(c.fieldEvidence)&&c.fieldEvidence.some(f=>f?.jsonPointer==='/displayName'&&f.sourceRefs?.length)))err(rp,'verified needs sourced evidence for the business identity (/displayName)');
}
});
if(arr(c.fieldEvidence,`${base}/fieldEvidence`,200))c.fieldEvidence.forEach((f,j)=>{
const fp=`${base}/fieldEvidence/${j}`;
if(!obj(f,fp,['jsonPointer','sourceRefs']))return;
if(str(f.jsonPointer,`${fp}/jsonPointer`,{max:200,re:/^(\/[^/]+)+$/})){
const target=f.jsonPointer.split('/').slice(1).reduce((v,k)=>(v===undefined||v===null?undefined:v[k.replace(/~1/g,'/').replace(/~0/g,'~')]),c);
if(target===undefined)err(`${fp}/jsonPointer`,'does not point at a field in this company');
}
refs(f.sourceRefs,`${fp}/sourceRefs`,{required:true});
});
const evidenced=ptr=>Array.isArray(c.fieldEvidence)&&c.fieldEvidence.some(f=>f?.jsonPointer===ptr&&f.sourceRefs?.length);
if(!evidenced('/displayName'))err(`${base}/fieldEvidence`,'needs sources for /displayName (public identity)');
if(c.websiteUrl&&!evidenced('/websiteUrl'))err(`${base}/fieldEvidence`,'needs sources for /websiteUrl');
const editions=new Set();
if(arr(c.shortlistPlacements,`${base}/shortlistPlacements`,50))c.shortlistPlacements.forEach((pl,j)=>{
const pp=`${base}/shortlistPlacements/${j}`;
if(!obj(pl,pp,['state','edition','methodologyVersion','status','rank','components','sourceRefsByComponent','rationale','selectedAt']))return;
st(pl.state,`${pp}/state`);str(pl.edition,`${pp}/edition`,{re:RX.edition,max:40});str(pl.methodologyVersion,`${pp}/methodologyVersion`,{max:40});
const slot=`${pl.state}|${pl.edition}`;
if(editions.has(slot))err(pp,`has more than one placement for ${pl.state} in edition ${pl.edition}`);editions.add(slot);
en(pl.status,`${pp}/status`,DIR_ENUM.placementStatus);
if(pl.status==='selected'){
if(!(Number.isInteger(pl.rank)&&pl.rank>=1&&pl.rank<=10))err(`${pp}/rank`,'must be a whole number from 1 to 10 for a selected firm');
else{
const k=`${slot}|${pl.rank}`;
if(rankSlots.has(k)&&rankSlots.get(k)!==ck)err(`${pp}/rank`,`rank ${pl.rank} in ${pl.state} ${pl.edition} is also given to ${rankSlots.get(k)}`);
rankSlots.set(k,ck);
}
}else if(pl.rank!==null)err(`${pp}/rank`,'must be null for an alternate');
if(obj(pl.components,`${pp}/components`,Object.keys(DIR_COMPONENT_CAPS)))for(const k of Object.keys(DIR_COMPONENT_CAPS))if(![0,0.5,1].includes(pl.components[k]))err(`${pp}/components/${k}`,'must be 0, 0.5 or 1 (no, partial or strong evidence)');
if(obj(pl.sourceRefsByComponent,`${pp}/sourceRefsByComponent`,Object.keys(DIR_COMPONENT_CAPS)))for(const k of Object.keys(DIR_COMPONENT_CAPS)){
refs(pl.sourceRefsByComponent[k],`${pp}/sourceRefsByComponent/${k}`,{required:Number(pl.components?.[k])>0});
}
str(pl.rationale,`${pp}/rationale`,{max:2000});ts(pl.selectedAt,`${pp}/selectedAt`);
const rv=reviews.get(pl.state);
if(!rv||rv.decision!=='verified')err(pp,`a shortlist placement in ${pl.state} needs a verified state review for ${pl.state}`);
if(DIR_STATES.includes(pl.state)){const s=(counts.states[pl.state]||={selected:0,alternates:0});if(pl.status==='selected')s.selected++;else if(pl.status==='alternate')s.alternates++;}
});
});
ck=null;
const byState=new Map();
for(const c of p.companies)for(const pl of(Array.isArray(c?.shortlistPlacements)?c.shortlistPlacements:[])){
if(pl?.status!=='selected'||!Number.isInteger(pl.rank))continue;
const k=`${pl.state}|${pl.edition}`;
if(!byState.has(k))byState.set(k,[]);
byState.get(k).push({key:c.companyKey,rank:pl.rank,score:dirScore(pl.components),sw:pl.components?.stateWork,pf:pl.components?.projectFit});
}
for(const[k,list]of byState){
const sorted=[...list].sort((a,b)=>b.score-a.score||(b.sw-a.sw)||(b.pf-a.pf)||String(a.key).localeCompare(String(b.key)));
const byRank=[...list].sort((a,b)=>a.rank-b.rank);
if(sorted.some((x,i)=>x.key!==byRank[i].key))warnings.push({companyKey:null,path:k,message:`Ranks in ${k.replace('|',' ')} don't follow the computed scores and tie-breaks. Check the cutoff review.`});
}
for(const[s,v]of Object.entries(counts.states))if(v.selected<10)warnings.push({companyKey:null,path:s,message:`${s} has ${v.selected} selected firm${v.selected===1?'':'s'} in this batch (fewer than 10). Record the shortfall reason.`});
return{errors,warnings,counts};
}
