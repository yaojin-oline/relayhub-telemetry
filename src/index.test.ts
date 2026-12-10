import test from 'node:test';
import assert from 'node:assert/strict';
import {validBeat, geoOf} from './validate.ts';
import {zhCity, zhRegion} from './geo-zh.ts';

const beat = (over: Record<string, unknown> = {}) => ({
  install_id: '3f2504e0-4f89-41d3-9a0c-0305e82c3301',
  first_seen: '2026-01-01T00:00:00Z',
  version: '1.1.0',
  os: 'linux', arch: 'amd64',
  site_total: 3, site_ok: 2, site_err: 1,
  adapters: {'new-api': 3, 'one-api': 0, sub2api: 0, unknown: 0},
  features: {notification: true, auto_checkin: false, proxy: true, cfsolve: false},
  db_bucket: '1k-10k', sync_ok_bucket: '90-100', first_sync_bucket: '<1m', uptime_days_bucket: '1-7',
  ...over,
});

test('accepts a well-formed beat', () => {
  assert.equal(validBeat(beat()), true);
});

test('rejects missing or extra keys', () => {
  const missing: any = beat();
  delete missing.version;
  assert.equal(validBeat(missing), false);
  assert.equal(validBeat(beat({extra: 1})), false);
});

test('rejects a non-v4 install_id', () => {
  assert.equal(validBeat(beat({install_id: 'not-a-uuid'})), false);
  assert.equal(validBeat(beat({install_id: '3f2504e0-4f89-11d3-9a0c-0305e82c3301'})), false);
});

test('rejects inconsistent site counters', () => {
  assert.equal(validBeat(beat({site_total: 1, site_ok: 1, site_err: 1})), false);
  assert.equal(validBeat(beat({site_ok: -1})), false);
});

test('rejects adapter totals that do not add up to site_total', () => {
  assert.equal(validBeat(beat({adapters: {'new-api': 2, 'one-api': 0, sub2api: 0, unknown: 0}})), false);
});

test('rejects unknown enum values', () => {
  assert.equal(validBeat(beat({os: 'freebsd'})), false);
  assert.equal(validBeat(beat({arch: '386'})), false);
  assert.equal(validBeat(beat({db_bucket: '1k-2k'})), false);
  assert.equal(validBeat(beat({first_sync_bucket: 'soon'})), false);
});

test('geo comes from request.cf and is sanitised', () => {
  const g = geoOf({cf: {country: 'CN', region: 'Guangdong', regionCode: 'GD', city: 'Shenzhen', asn: 4134, asOrganization: 'Chinanet'}} as any);
  assert.deepEqual(g, {country: 'CN', region: 'Guangdong', regionCode: 'GD', city: 'Shenzhen', asn: 4134, asOrg: 'Chinanet'});
  const bad = geoOf({cf: {country: 'china', city: '<script>', asn: -1}} as any);
  assert.deepEqual(bad, {country: null, region: null, regionCode: null, city: null, asn: null, asOrg: null});
});

test('missing request.cf yields all-null geo', () => {
  assert.deepEqual(geoOf({} as any), {country: null, region: null, regionCode: null, city: null, asn: null, asOrg: null});
});

test('Chinese labels fall back to the raw name', () => {
  assert.equal(zhRegion('CN', 'Guangdong'), '广东');
  assert.equal(zhRegion('CN', 'Atlantis'), 'Atlantis');
  assert.equal(zhRegion('US', 'California'), 'California');
  assert.equal(zhCity('Shenzhen'), '深圳');
  assert.equal(zhCity('Nowhere'), 'Nowhere');
  assert.equal(zhCity(null), null);
});