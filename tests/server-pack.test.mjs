import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
// Does not invoke npm, esbuild, network or runtime DB; proves readable source
// and generated payload still match their embedded content hashes.
test('all inline server sections match the tracked readable source and packed hashes',()=>{
  const path=fileURLToPath(new URL('../ops/pack-server.mjs',import.meta.url));
  const output=execFileSync(process.execPath,[path,'--verify-hashes'],{encoding:'utf8'});
  assert.match(output,/14 sections, \d+ bytes/);
});
