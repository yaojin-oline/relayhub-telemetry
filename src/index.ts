import {adapters, features, geoOf, validBeat} from './validate';
import {zhCity, zhRegion} from './geo-zh';
import dashboard from '../public/index.html';

export interface Env {
  DB: D1Database;
  ADMIN_KEY: string;
  BEAT_LIMITER: { limit(options: {key: string}): Promise<{success: boolean}> };
}

/** Public, read-only aggregates: cacheable at the edge and readable from any origin. */
const PUBLIC_HEADERS: Record<string, string> = {
  'Cache-Control': 'public, max-age=60',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

async function readBody(request: Request): Promise<unknown> {
  if (Number(request.headers.get('content-length')) > 4096) throw new Error('body');
  const reader = request.body?.getReader();
  if (!reader) throw new Error('body');
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) { await reader.cancel(); throw new Error('body'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) { bytes.set(c, offset); offset += c.byteLength; }
  return JSON.parse(new TextDecoder('utf-8', {fatal:true, ignoreBOM:false}).decode(bytes));
}

async function beat(request: Request, env: Env): Promise<Response> {
  // CF-Connecting-IP is supplied by Cloudflare, used only in the limiter, never persisted.
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  if (!(await env.BEAT_LIMITER.limit({key:ip})).success) return new Response(null, {status:429});
  let body: unknown;
  try { body = await readBody(request); } catch { return new Response(null, {status:400}); }
  if (!validBeat(body)) return new Response(null, {status:400});
  const b: any = body;
  const now = new Date().toISOString();
  const g = geoOf(request);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO installs (id,first_seen,last_seen,version,os,arch,site_total,site_ok,site_err,adapters_json,features_json,db_bucket,sync_ok_bucket,first_sync_bucket,uptime_days_bucket,country,region,region_code,city,asn,as_organization)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      last_seen=excluded.last_seen,version=excluded.version,os=excluded.os,arch=excluded.arch,
      site_total=excluded.site_total,site_ok=excluded.site_ok,site_err=excluded.site_err,
      adapters_json=excluded.adapters_json,features_json=excluded.features_json,db_bucket=excluded.db_bucket,
      sync_ok_bucket=excluded.sync_ok_bucket,first_sync_bucket=excluded.first_sync_bucket,
      uptime_days_bucket=excluded.uptime_days_bucket,country=excluded.country,region=excluded.region,
      region_code=excluded.region_code,city=excluded.city,asn=excluded.asn,
      as_organization=excluded.as_organization,beat_count=installs.beat_count+1`)
      .bind(b.install_id.toLowerCase(),b.first_seen,now,b.version,b.os,b.arch,b.site_total,b.site_ok,b.site_err,JSON.stringify(b.adapters),JSON.stringify(b.features),b.db_bucket,b.sync_ok_bucket,b.first_sync_bucket,b.uptime_days_bucket,g.country,g.region,g.regionCode,g.city,g.asn,g.asOrg),
    env.DB.prepare('INSERT OR IGNORE INTO daily_active(day,install_id) VALUES (?,?)').bind(now.slice(0,10),b.install_id.toLowerCase()),
  ]);
  return new Response(null, {status:204});
}

const defaults = {latest_version:'1.0.0',min_version:'1.0.0',update_url:'',telemetry_interval_hours:6,domain_rules_version:1,domain_rules:{},notice:null};
async function config(env: Env): Promise<Response> {
  const result = await env.DB.prepare('SELECT key,value FROM config').all<{key:string;value:string}>();
  const out: Record<string, unknown> = {...defaults};
  for (const row of result.results) if (Object.hasOwn(defaults,row.key)) out[row.key] = JSON.parse(row.value);
  return Response.json(out, {headers:{'Cache-Control':'max-age=300'}});
}

async function statsPayload(env: Env): Promise<Record<string, unknown>> {
  const day = (offset: number) => new Date(Date.now() - offset*86400000).toISOString().slice(0,10);
  const since = day(29);
  const result: any = await env.DB.batch([
    env.DB.prepare('SELECT COUNT(*) total_installs,COALESCE(SUM(site_total),0) site_total_sum,COALESCE(SUM(site_ok),0) site_ok_sum,COALESCE(SUM(site_err),0) site_err_sum,COALESCE(SUM(beat_count),0) total_beats FROM installs'),
    ...[0,6,29].map(n => env.DB.prepare('SELECT COUNT(DISTINCT install_id) n FROM daily_active WHERE day >= ? AND day <= ?').bind(day(n),day(0))),
    env.DB.prepare('SELECT version name, COUNT(*) n FROM installs GROUP BY version'),
    env.DB.prepare('SELECT os name, COUNT(*) n FROM installs GROUP BY os'),
    env.DB.prepare('SELECT arch name, COUNT(*) n FROM installs GROUP BY arch'),
    env.DB.prepare('SELECT j.key name,SUM(j.value) n FROM installs,json_each(installs.adapters_json) j GROUP BY j.key'),
    env.DB.prepare('SELECT j.key name,AVG(CAST(j.value AS REAL)) n FROM installs,json_each(installs.features_json) j GROUP BY j.key'),
    env.DB.prepare('SELECT uptime_days_bucket name, COUNT(*) n FROM installs WHERE uptime_days_bucket IS NOT NULL GROUP BY uptime_days_bucket'),
    env.DB.prepare('SELECT country,region,region_code,city,COUNT(*) n FROM installs WHERE country IS NOT NULL GROUP BY country,region,region_code,city ORDER BY n DESC LIMIT 200'),
    env.DB.prepare('SELECT as_organization name,COUNT(*) n FROM installs WHERE as_organization IS NOT NULL GROUP BY as_organization ORDER BY n DESC LIMIT 50'),
    env.DB.prepare('SELECT day, COUNT(DISTINCT install_id) n FROM daily_active WHERE day >= ? GROUP BY day ORDER BY day').bind(since),
    env.DB.prepare('SELECT substr(first_seen,1,10) day, COUNT(*) n FROM installs WHERE first_seen >= ? GROUP BY day').bind(since),
  ]);
  const dist = (i: number) => Object.fromEntries(result[i].results.map((r: any) => [r.name,r.n]));
  const trend = new Map<string, {day: string; dau: number; new_installs: number}>();
  for (const r of result[12].results) trend.set(r.day, {day:r.day, dau:r.n, new_installs:0});
  for (const r of result[13].results) {
    const row = trend.get(r.day) ?? {day:r.day, dau:0, new_installs:0};
    row.new_installs = r.n;
    trend.set(r.day, row);
  }
  return {
    ...result[0].results[0],
    dau:result[1].results[0].n, wau:result[2].results[0].n, mau:result[3].results[0].n,
    version_dist:dist(4), os_dist:dist(5), arch_dist:dist(6),
    adapters_sum:{...Object.fromEntries(adapters.map(k=>[k,0])),...dist(7)},
    features_rate:{...Object.fromEntries(features.map(k=>[k,0])),...dist(8)},
    uptime_dist:dist(9),
    geo_dist:result[10].results.map((r: any) => ({country:r.country,region:r.region,region_code:r.region_code,region_zh:zhRegion(r.country,r.region),city:r.city,city_zh:zhCity(r.city),installs:r.n})),
    as_org_dist:dist(11),
    daily_trend:[...trend.values()].sort((a,b) => a.day.localeCompare(b.day)),
    updated_at:new Date().toISOString(),
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      const path = new URL(request.url).pathname;
      if (path === '/v1/beat' && request.method === 'POST') return await beat(request,env);
      if (path === '/v1/config' && request.method === 'GET') return await config(env);
      if (path === '/v1/public/stats') {
        if (request.method === 'OPTIONS') return new Response(null, {status:204, headers:PUBLIC_HEADERS});
        if (request.method === 'GET') return Response.json(await statsPayload(env), {headers:PUBLIC_HEADERS});
      }
      if (path === '/v1/stats' && request.method === 'GET') {
        if (!env.ADMIN_KEY || request.headers.get('Authorization') !== `Bearer ${env.ADMIN_KEY}`) return new Response(null,{status:401});
        return Response.json(await statsPayload(env));
      }
      if ((path === '/' || path === '/index.html') && request.method === 'GET') {
        return new Response(dashboard, {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'public, max-age=300','Access-Control-Allow-Origin':'*'}});
      }
      if (path === '/favicon.ico') return new Response(null, {status:204, headers:PUBLIC_HEADERS});
      return new Response(null,{status:404});
    } catch { return new Response(null,{status:503}); }
  },
};