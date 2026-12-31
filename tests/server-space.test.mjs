// Server space guard (ops/SETUP.md, "Server space"): websim refuses a server.js of 1,000,000 bytes or more.
// This fails first, at BUDGET, so there is still room to ship a fix when it trips.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as srv from '../server.js';
import * as contract from '../src/utils/dirImportContract.js';

const HARD_LIMIT = 1_000_000;
const BUDGET = 985_000;

test('server.js stays under its size budget', () => {
  const bytes = readFileSync(new URL('../server.js', import.meta.url)).length;
  assert.ok(bytes < HARD_LIMIT, `server.js is ${bytes} bytes: websim will refuse it (limit ${HARD_LIMIT}).`);
  assert.ok(bytes < BUDGET, `server.js is ${bytes} bytes, over the ${BUDGET} budget. Trim it (see ops/SETUP.md, "Server space") before adding more.`);
});

test('the browser import validator uses the same directory rules as the server', () => {
  for (const k of ['DIR_STATES', 'DIR_STATE_FIPS', 'DIR_SERVICE_LABELS', 'DIR_COMPONENT_CAPS', 'DIR_ENUM']) {
    assert.deepEqual(contract[k], srv[k], `${k} differs between server.js and src/utils/dirImportContract.js`);
  }
  for (const k of Object.keys(srv.RX)) assert.equal(String(contract.RX[k]), String(srv.RX[k]), `RX.${k} differs`);
  assert.equal(contract.dirScore({ projectFit: 1, stateWork: 0.5, coverage: 1, contactability: 0, corroboration: 1 }),
    srv.dirScore({ projectFit: 1, stateWork: 0.5, coverage: 1, contactability: 0, corroboration: 1 }));
});
