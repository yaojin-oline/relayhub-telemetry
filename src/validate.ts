/** Client payload validation and edge geolocation. No Worker globals, so this module is unit-testable. */

interface CfGeo {
  country?: string; region?: string; regionCode?: string; city?: string;
  asn?: number; asOrganization?: string;
}

/** Every geo field is derived at the edge from request.cf and never taken from the client. */
export interface Geo {
  country: string | null; region: string | null; regionCode: string | null;
  city: string | null; asn: number | null; asOrg: string | null;
}

export const adapters = ['new-api', 'one-api', 'sub2api', 'unknown'] as const;
export const features = ['notification', 'auto_checkin', 'proxy', 'cfsolve'] as const;
const keys = ['install_id','first_seen','version','os','arch','site_total','site_ok','site_err','adapters','features','db_bucket','sync_ok_bucket','first_sync_bucket','uptime_days_bucket'];
const version = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
const NAME = /^[\p{L}\p{N}\p{Zs}\-,.'()&]+$/u;
const REGION_CODE = /^[A-Z0-9-]{1,8}$/;
const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function object(v: unknown): v is Record<string, unknown> { return v !== null && typeof v === 'object' && !Array.isArray(v); }
function exact(v: unknown, names: readonly string[]): v is Record<string, unknown> {
  return object(v) && Object.keys(v).length === names.length && names.every(k => Object.hasOwn(v, k));
}
function count(v: unknown): v is number { return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0; }
function text(v: unknown, re: RegExp, max: number): string | null {
  return typeof v === 'string' && v.length > 0 && v.length <= max && re.test(v) ? v : null;
}

export function geoOf(request: Request): Geo {
  const cf = (request.cf ?? {}) as CfGeo;
  const asn = cf.asn;
  return {
    country: text(cf.country, /^[A-Z]{2}$/, 2),
    region: text(cf.region, NAME, 64),
    regionCode: text(cf.regionCode, REGION_CODE, 8),
    city: text(cf.city, NAME, 64),
    asn: typeof asn === 'number' && Number.isSafeInteger(asn) && asn > 0 && asn < 4294967296 ? asn : null,
    asOrg: text(cf.asOrganization, NAME, 96),
  };
}

export function validBeat(b: any): b is Record<string, any> {
  if (!exact(b, keys)) return false;
  if (typeof b.install_id !== 'string' || !UUID4.test(b.install_id)) return false;
  if (typeof b.first_seen !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(b.first_seen) || !Number.isFinite(Date.parse(b.first_seen)) || new Date(b.first_seen).toISOString() !== b.first_seen.replace('Z','.000Z')) return false;
  if (typeof b.version !== 'string' || b.version.length > 64 || !version.test(b.version)) return false;
  if (!['linux','windows','darwin'].includes(String(b.os)) || !['amd64','arm64'].includes(String(b.arch))) return false;
  const n: any = b;
  if (![n.site_total,n.site_ok,n.site_err].every(count) || n.site_ok + n.site_err > n.site_total) return false;
  if (!exact(n.adapters, adapters) || !Object.values(n.adapters).every(count) || Object.values(n.adapters).reduce((s: number, x: unknown) => s + (x as number), 0) !== n.site_total) return false;
  if (!exact(n.features, features) || !Object.values(n.features).every(v => typeof v === 'boolean')) return false;
  return ['<1k','1k-10k','10k-100k','>100k'].includes(String(n.db_bucket)) &&
    ['<50','50-90','90-100'].includes(String(n.sync_ok_bucket)) &&
    ['<1m','1m-5m','5m-1h','>1h','never'].includes(String(n.first_sync_bucket)) &&
    ['<1','1-7','8-30','>30'].includes(String(n.uptime_days_bucket));
}