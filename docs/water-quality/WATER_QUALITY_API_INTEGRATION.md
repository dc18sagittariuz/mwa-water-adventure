# Real Data Mode: integration guide

Real Data Mode is **on in the GitHub Pages build** using the TWQMS sheet pipeline below. Local `npm run dev` keeps it off unless you set the `VITE_*` variables.

## Configuration (build-time, `VITE_*`)

Set these in `.env.production` or as GitHub Actions variables at build time. They end up in public JavaScript, so **never put an API key, token, password or spreadsheet access token in them**.

| Variable | Default | Meaning |
|---|---|---|
| `VITE_REAL_DATA_ENABLED` | `false` | Must be exactly `true` to enable the real tab |
| `VITE_WATER_QUALITY_PROVIDER` | `static-json` | `static-json` (a published JSON file) or `api` |
| `VITE_WATER_QUALITY_DATA_URL` | none | HTTPS URL (or a same-origin path) of the published dataset |
| `VITE_WATER_QUALITY_MAP_URL` | none | Reserved for a station-point GeoJSON layer. Not drawn yet: station markers come from the dataset latitude/longitude |
| `VITE_SERVICE_AREA_URL` | none | GeoJSON of the service area (optional) |
| `VITE_DISTRICTS_URL` | none | GeoJSON of district boundaries (optional) |
| `VITE_WATER_QUALITY_REFRESH_INTERVAL` | `30` | Minutes before cached real data is refreshed |
| `VITE_OFFICIAL_INFO_URL` | none | Link to an official information page |

Example:

```
VITE_REAL_DATA_ENABLED=true
VITE_WATER_QUALITY_PROVIDER=static-json
VITE_WATER_QUALITY_DATA_URL=https://<approved-host>/water-quality-public.json
```

## Behaviour

- Requests use HTTPS only (or same origin), `credentials: 'omit'`, a 10 s timeout, and up to 3 retries with exponential backoff (0.5 s base, 8 s cap) on network errors, 408, 429 and 5xx.
- `api` provider pagination: each page may return `{ …, "stations": [...], "nextPage": "https://…" | null }`. At most 50 pages are followed.
- Every response is validated (`WATER_QUALITY_DATA_SCHEMA.md`). Rejected data is not shown.
- Successful real data is cached in `localStorage` (`mwa_wq_real_cache_v1:`). Cached data older than the refresh interval is refetched.
- When a fetch fails and a cache exists, the cache is shown, marked stale, with its fetch time.
- When a fetch fails and there is no cache, the tab shows "ยังไม่สามารถเรียกดูข้อมูลคุณภาพน้ำจริงได้ในขณะนี้". **Simulation data is never shown in its place.**
- The UI shows publish date, data-as-of date and fetch time. It never calls the data "real-time".

## When an API needs a secret

Do not call it from the game. Put an authorised backend proxy in front of it that:

1. holds the secret server-side;
2. returns only published records in schemaVersion 1;
3. serves HTTPS with CORS limited to the game's origin (e.g. `https://<user>.github.io`);
4. rate-limits and caches.

Then point `VITE_WATER_QUALITY_DATA_URL` at the proxy. Admin tools must use real server-side authentication, never a frontend-only check or a hardcoded password.

## Testing CORS and data

```
curl -sI -H "Origin: https://<user>.github.io" https://<approved-host>/water-quality-public.json | grep -i access-control
npm run dev   # with VITE_* set in .env.local, open the board and the real tab
npm test      # validator, criteria, provider and cache tests
```

## Criteria for real data

Add verified criteria to `src/features/water-quality/data/real-criteria.json` (the Apps Script exporter produces this file). Entries without `verified: true`, a `reference` and a `criteriaVersion` are ignored. Without verified criteria, real results are displayed as "not assessed".

## Current source: TWQMS sheet (GitHub Pages build)

`.github/workflows/deploy.yml` runs on every push to `main` and every 30 minutes (`7,37 * * * *`; GitHub may delay scheduled runs). Before `vite build` it runs:

```
node scripts/water-quality/build-real-dataset.mjs public/data/water-quality-real.json
```

- **Values** come from the `Tap` tab of the Google Sheet `datalog_board_esp32` (gid `1395136671`), which logs MWA TWQMS readings every 15 minutes. It is read as CSV through the public `gviz` endpoint, so the sheet must stay shared as "anyone with the link can view". Override with `WQ_SHEET_ID` / `WQ_SHEET_GID`.
- **Coordinates, district and province** come from `scripts/water-quality/twq-stations.json`, taken from the public TWQMS API (`/TWQMSServicepublic/api/public/getstations`). Contact names and phone numbers are not copied. Districts for S006 and S033 were corrected by hand because their TWQMS addresses do not match their locations. Re-check this file if the sheet gains new station codes: unknown codes are dropped.
- Mapped parameters: `Cl2` → free_residual_chlorine (mg/L), `Turb` → turbidity (NTU), `pH` → ph, `Cond` → conductivity (µS/cm). `Salt`, `Temp` and the sheet's `levels` alarm flags are not exported.
- A row with pH = 0 is treated as a sensor fault and all its values are `invalid`. Conductivity = 0 is `invalid` on its own. Empty cells are left out.
- The dataset keeps the latest reading per station per day for the last 7 days, so the date filter works.
- If the fetch fails, the step is `continue-on-error`: the site still deploys, without the file, and the real tab shows "ยังไม่สามารถเรียกดูข้อมูลคุณภาพน้ำจริงได้ในขณะนี้". Players with a cached copy see it marked stale.
- Points are coloured with the MWA tap water criteria announced 11 Oct 2565 (`data/real-criteria.json`): free chlorine 0.2–2.0 mg/L, turbidity ≤ 1.0 NTU, pH 6.5–8.5 (plus TDS, colour, coliform and E. coli for future data). Conductivity has no criterion there, so it stays "not assessed". The criteria apply to treated, distribution and tap water, which covers every TWQMS station.
- The real map draws OpenStreetMap tiles (`tile.openstreetmap.org`) under the stations, with the required "© OpenStreetMap contributors" link in the corner. Only visible tiles are loaded and they are cached in memory, per the OSM tile usage policy. Failed tiles are retried up to 3 times. Under the tiles the map always draws `public/assets/ui/map/wq_real_basemap.webp`, a zoom 11 OSM image of the service area served with the game (built by `scripts/water-quality/build-real-basemap.py`), so the map is never blank when the tile server cannot be reached. For heavy traffic, switch `OSM_TILE_URL` in `WaterQualityMap.ts` to a commercial tile provider.

Test locally: `node scripts/water-quality/build-real-dataset.mjs public/data/water-quality-real.json`, then `VITE_REAL_DATA_ENABLED=true VITE_WATER_QUALITY_DATA_URL=data/water-quality-real.json npm run dev`. The generated file is git-ignored.
