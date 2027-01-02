// Regenerate the selected inlined server.js sections. Do not import these at runtime:
// Websim requires one server source file. Only lexical whitespace and local identifiers
// are compacted. The reviewed JS snippets are the edit targets, not packed lines.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve,dirname,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const file=resolve(root,'server.js');
const names=['legacy-migration','job-import','market','listings','organization','job-core','role-review','staff-branches','market-reader','directory-import','owner','recruiter','affiliate','matching'];
const sha=s=>createHash('sha256').update(s).digest('hex');
const source=name=>readFileSync(resolve(root,'ops/server-source',name+'.js'),'utf8');
function section(name,src,packed){return `/* @scout-pack:${name} source=${sha(src)} packed=${sha(packed)} */\n${packed}/* @scout-pack-end:${name} */\n`;}
function marker(name){return new RegExp(`/\\* @scout-pack:${name} source=([a-f0-9]{64}) packed=([a-f0-9]{64}) \\*/\\n([\\s\\S]*?)/\\* @scout-pack-end:${name} \\*/\\n`,'g');}
const opts={minifyWhitespace:true,minifyIdentifiers:true,minifySyntax:false,target:'esnext',charset:'utf8',legalComments:'none',keepNames:false};
const mode=process.argv[2]||'--check';
if(!['--check','--write','--verify-hashes','--expand'].includes(mode))throw Error('Use --check, --write, --verify-hashes, or --expand <output>');
let esbuild;
if(mode==='--check'||mode==='--write'){
 const require=createRequire(import.meta.url);const loc=process.env.SCOUT_ESBUILD_MODULE;
 if(loc&&!isAbsolute(loc))throw Error('SCOUT_ESBUILD_MODULE must be an absolute esbuild module path.');
 esbuild=require(loc||'esbuild');if(esbuild.version!=='0.24.2')throw Error('Install esbuild@0.24.2 for reproducible packing.');
}
let server=readFileSync(file,'utf8');
for(const name of names){
 const src=source(name), matches=[...server.matchAll(marker(name))];
 if(matches.length!==1)throw Error(name+': expected exactly one packed section with matching marker');
 const [whole,sourceHash,packedHash,packed]=matches[0];
 if(packedHash!==sha(packed))throw Error(name+': packed code was directly modified; restore the section or edit its source and regenerate.');
 if(mode==='--expand'){if(sourceHash!==sha(src))throw Error(name+': reviewed source changed; regenerate first');server=server.replace(whole,()=>src);continue;}
 if(mode==='--verify-hashes'){if(sourceHash!==sha(src))throw Error(name+': reviewed source changed; regenerate first');continue;}
 const output=esbuild.transformSync(src,opts).code;
 const rendered=section(name,src,output);
 if(mode==='--check'&&rendered!==whole)throw Error(name+': packed block does not match pinned transform');
 if(mode==='--write')server=server.replace(whole,()=>rendered);
}
if(mode==='--write')writeFileSync(file,server);
if(mode==='--expand'){
 const out=process.argv[3];if(!out||resolve(out)===file)throw Error('Choose a separate expanded output file.');
 writeFileSync(out,server,{flag:'wx'});
}
const n=Buffer.byteLength(server);
console.log(mode+' '+names.length+' sections, '+n+' bytes');
if(mode!=='--expand'&&n>=985000)throw Error('Packed server exceeds Websim review size budget.');
