# RelayHub telemetry Worker

Requires Node.js 20+, Cloudflare account with Workers/D1 and Rate Limiting bindings.

```sh
npm ci
npx wrangler d1 create relayhub-telemetry
# Paste the returned database_id into wrangler.toml.
npx wrangler d1 execute relayhub-telemetry --remote --file=schema.sql
npx wrangler d1 execute relayhub-telemetry --remote --file=seed.sql
npx wrangler secret put ADMIN_KEY
npx tsc --noEmit
npm test
npx wrangler deploy
```

Configure the deployed HTTPS endpoint in RelayHub settings. ADMIN_KEY is used only by
GET /v1/stats (Authorization: Bearer ...); never distribute it with clients.
POST /v1/beat returns 204; GET /v1/config is public and cached for 300 seconds.
Config values in D1 are JSON literals, e.g. `"1.1.0"`, `6`, `{}`, `null`.
Set update_url to the official HTTPS release page before announcing updates.
BEAT_LIMITER uses Cloudflare's native per-location, 30 requests / 60 seconds IP
rate limiting binding (Cloudflare approximate counter semantics, not a global strict quota).
The binding is required: missing/unavailable limiter fails closed with 503.

## Geographic fields

Geo is read **only** from `request.cf` at the edge. The client never sends a location,
and no client-supplied value can override these columns.

| Column | Source | Example |
|---|---|---|
| `country` | `request.cf.country` (ISO-3166-1 alpha-2) | `CN` |
| `region` | `request.cf.region` | `Guangdong` |
| `region_code` | `request.cf.regionCode` | `GD` |
| `city` | `request.cf.city` | `Shenzhen` |
| `asn` | `request.cf.asn` | `4134` |
| `as_organization` | `request.cf.asOrganization` | `Chinanet` |

Every value is length-capped and pattern-checked before it reaches D1; anything that does
not look like a place name is stored as `NULL` instead of the raw string. `src/geo-zh.ts`
maps common Chinese regions/cities to Chinese labels for display and leaves unknown names
untouched.

`GET /v1/stats` returns `geo_dist` (top 200 country/region/city rows, each with
`region_zh` and `city_zh`) and `as_org_dist` (top 50 networks).

Precision caveat: these values come from Cloudflare's IP geolocation database. City-level
resolution is roughly 70–85% accurate for residential connections, and any VPN, proxy, or
corporate egress makes the reported city the exit node's city, not the user's. Treat
`geo_dist` as a distribution indicator, not as an address.

IP is used transiently by the limiter and is never written to D1. Application logging is
disabled. Do not enable request/body logging or Logpush fields containing IPs. Stats expose
aggregates only; `features_rate` is a fraction from 0 to 1. DAU/WAU/MAU use UTC calendar
days (1/7/30).

The root README documents every permitted telemetry field and the consent behavior.
