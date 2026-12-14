# Water quality data: admin guide

For staff who prepare published water quality data for the game. This assumes your agency has approved publication. The game itself has no admin screen.

## 1. Spreadsheet

Make a Google Sheet with four tabs whose headers match `docs/water-quality/templates/`:

| Tab | Template |
|---|---|
| `Stations` | `Stations.csv` |
| `WaterQualityResults` | `WaterQualityResults.csv` |
| `ParameterCriteria` | `ParameterCriteria.csv` |
| `PublicationConfig` | `PublicationConfig.csv` |

Delete the DEMO rows (rows starting with `DEMO` are always skipped anyway). Keep sheet sharing restricted to the data team.

Rules:

- Leave missing values **empty**. Do not type 0 for "not tested".
- Use the exact units listed in `WATER_QUALITY_DATA_SCHEMA.md`.
- Station names and coordinates must be official monitoring points. Never use household addresses or customer data.
- Coordinates must come from your GIS source in EPSG:4326. Do not estimate or redraw them.

## 2. Publication workflow

`publishStatus` per row:

```
Draft → Review → Approved → Published → Archived
```

- **Draft**: being entered.
- **Review**: a second person checks values, units, dates and locations against the lab report.
- **Approved**: signed off. Record the sign-off reference in `approvalRef` (a document number, not a person's personal data).
- **Published**: the publisher sets this when releasing. **Only Published rows are exported.**
- **Archived**: withdrawn. Never exported.

## 3. Export

1. In the sheet: Extensions > Apps Script. Paste `docs/water-quality/apps-script/Code.gs`, save, reload the sheet.
2. Menu **Water Quality > Validate** and fix all warnings.
3. Menu **Water Quality > Export public JSON to Drive**. It writes `water-quality-public-<time>.json` and `real-criteria-<time>.json` to your Drive.
4. Open and review both files.
5. Upload the dataset to the approved HTTPS host. Commit `real-criteria-*.json` as `src/features/water-quality/data/real-criteria.json` through a reviewed pull request.

The script holds no credentials. `doGet()` stays disabled unless `PublicationConfig.webAppEnabled` is `TRUE`. Even then it serves only Published rows.

## 4. GIS layers (KML → GeoJSON)

Use only layers your agency has approved for publication. Convert with GDAL, reprojecting to EPSG:4326:

```
ogr2ogr -f GeoJSON -t_srs EPSG:4326 service-area.geojson service-area.kml
ogr2ogr -f GeoJSON -t_srs EPSG:4326 -simplify 0.0001 district-boundaries.geojson districts.kml
```

Keep only the attributes you need (e.g. `-select name`). Check the result on a map before publishing. Host the files on HTTPS and set `VITE_SERVICE_AREA_URL` / `VITE_DISTRICTS_URL`. Coverage in the brief is กรุงเทพฯ, นนทบุรี and สมุทรปราการ. The game draws only the layers it is given and does not invent boundaries.

GIS coordinates are kept separate from the game world. The in-game village map uses game coordinates for simulation data only.

## 5. Never publish

Credentials or API keys, internal infrastructure details, operational control systems, unpublished monitoring records, customer personal information, or private household addresses.
