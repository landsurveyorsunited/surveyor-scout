// Landing-page globe: what typed text and confirmed places turn into. Pure functions, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { previewFromText, targetFromPlace, targetFromCoords, stateFromZip, stateCode, sameTarget, STATES } from '../src/utils/globeTarget.js';

test('ZIP codes turn the globe toward their state', () => {
  assert.equal(stateFromZip('85004'), 'AZ');
  assert.equal(stateFromZip('31401'), 'GA');
  assert.equal(stateFromZip('10001-1234'), 'NY');
  assert.equal(stateFromZip('99501'), 'AK');
  assert.equal(stateFromZip('73301'), 'TX'); // the 733 exception inside Oklahoma's range
  const t = previewFromText('85004');
  assert.equal(t.state, 'AZ');
  assert.equal(t.zoom, 5);
  assert.deepEqual([t.lat, t.lng], STATES.AZ.slice(0, 2));
  assert.match(t.label, /85004 · Arizona/);
});

test('"City, ST", county and state names are recognised', () => {
  assert.equal(previewFromText('Phoenix, AZ').state, 'AZ');
  assert.equal(previewFromText('Phoenix, AZ').label, 'Phoenix, AZ');
  assert.equal(previewFromText('Maricopa County, Arizona').state, 'AZ');
  assert.equal(previewFromText('Savannah, GA 31401').label, 'Savannah, GA');
  assert.equal(previewFromText('texas').state, 'TX');
  assert.equal(previewFromText('New Mexico').state, 'NM');
  assert.equal(previewFromText('TX').state, 'TX');
  assert.equal(stateCode('ga.'), 'GA');
});

test('unrecognisable, partial, junk and over-long text gives no preview', () => {
  for (const t of ['', '   ', '850', 'Phoenix', 'Phoenix, ZZ', 'in', 'or', '<script>', '00000', 'x'.repeat(121), 'Austin, ' + 'T'.repeat(200)]) {
    assert.equal(previewFromText(t), null, `expected no preview for ${JSON.stringify(t.slice(0, 30))}`);
  }
  assert.equal(previewFromText(null), null);
});

test('confirmed places fly in with a zoom that matches what was matched', () => {
  const zip = targetFromPlace({ kind: 'zip', label: '31401 · Savannah, GA', state: 'GA', lat: 32.07, lng: -81.09 });
  assert.deepEqual([zip.lat, zip.lng, zip.zoom, zip.label], [32.07, -81.09, 9, '31401']);
  assert.equal(targetFromPlace({ kind: 'county', label: 'Maricopa County, AZ', state: 'AZ', lat: 33.3, lng: -112.5 }).zoom, 7);
  assert.equal(targetFromPlace({ kind: 'city', label: 'Phoenix, AZ', state: 'AZ', lat: 33.4, lng: -112.1 }).zoom, 8);
  assert.equal(targetFromPlace({ kind: 'mystery', label: 'Somewhere', state: 'AZ', lat: 33.4, lng: -112.1 }).zoom, 8);
});

test('a place without coordinates falls back to its state; bad input gives nothing', () => {
  const t = targetFromPlace({ kind: 'city', label: 'Nowhere, WY', state: 'WY', lat: null, lng: null });
  assert.equal(t.state, 'WY');
  assert.equal(t.zoom, 5);
  assert.equal(targetFromPlace({ kind: 'city', label: 'x', state: 'ZZ', lat: 999, lng: 0 }), null);
  assert.equal(targetFromPlace(null), null);
});

test('device location', () => {
  assert.deepEqual(targetFromCoords('33.4484', '-112.0740'), { lat: 33.4484, lng: -112.074, zoom: 10, label: 'Your location', precision: 'device', state: null });
  assert.equal(targetFromCoords('abc', '1'), null);
  assert.equal(targetFromCoords(91, 0), null);
});

test('sameTarget ignores tiny differences only', () => {
  const a = { lat: 33.4484, lng: -112.074, zoom: 8 };
  assert.ok(sameTarget(a, { ...a, lat: 33.4486 }));
  assert.ok(!sameTarget(a, { ...a, zoom: 9 }));
  assert.ok(!sameTarget(a, { ...a, lng: -112.2 }));
  assert.ok(!sameTarget(a, null));
});
