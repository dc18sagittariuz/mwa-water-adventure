# Water quality data schema (schemaVersion 1)

Source of truth: `src/features/water-quality/WaterQualityTypes.ts` and `WaterQualityValidator.ts`.

## Dataset

```json
{
  "schemaVersion": 1,
  "dataMode": "real",
  "source": "Name of the authorised publishing agency and dataset",
  "datasetVersion": "2027-01",
  "publishedAt": "2027-02-01T09:00:00+07:00",
  "dataAsOf": "2027-01-31T00:00:00+07:00",
  "criteriaVersion": "…",
  "stations": [ ]
}
```

| Field | Rule |
|---|---|
| `schemaVersion` | Must be `1`, otherwise the dataset is rejected |
| `dataMode` | `"simulation"` or `"real"`. Must match the tab loading it. A simulation file is never accepted as real data and vice versa |
| `source` | Required |
| `publishedAt` | ISO 8601. **Required for real data** |
| `dataAsOf` | ISO 8601 or null |
| `stations` | Array, max 5000 (extra stations are dropped with a warning) |

All dates are ISO 8601 and are displayed in **Asia/Bangkok** time.

## Station

| Field | Rule |
|---|---|
| `stationId`, `stationName` | Required. Duplicate IDs are dropped |
| `province`, `district` | Text or null (district powers the district filter) |
| `latitude`, `longitude` | WGS84 / EPSG:4326, real data only. Out-of-range values become null |
| `game` | `{zone,x,z}` game coordinates, **simulation only**. Ignored in real data |
| `sampleType` | `raw_water`, `in_process`, `treated_water`, `distribution`, `tap_water` |
| `samples` | Array of samples. Shorthand: a station may instead carry `sampledAt` + `results` directly |

Never publish private household addresses or customer information as station names or coordinates.

## Sample

`sampleId`, `sampledAt` (ISO 8601 or null), optional `analyzedAt`, `sampleType`, `results[]`.

## Result

| Field | Rule |
|---|---|
| `parameterId` | One of the IDs below. Unknown IDs are dropped |
| `value` | Number or **null when missing**. Never 0 for "not tested" |
| `unit` | Must match the parameter's unit exactly, otherwise the result becomes `invalid` |
| `qualifier` | `<LOD`, `<LOQ`, `detected`, `not_detected`, `<`, `>` or null |
| `testStatus` | `completed`, `pending`, `not_tested`, `missing`, `invalid` |
| `criteriaId` | Optional link to a verified criterion |
| `method` | Optional, e.g. `field`, `laboratory` |

| parameterId | Unit |
|---|---|
| `free_residual_chlorine` | `mg/L` |
| `turbidity` | `NTU` |
| `ph` | `""` (no unit; values outside 0–14 are invalid) |
| `tds` | `mg/L` |
| `conductivity` | `µS/cm` |
| `color` | `Pt-Co` |
| `total_coliform` | `CFU/100 mL` |
| `e_coli` | `CFU/100 mL` |

Negative values are invalid. The game shows values exactly as supplied: it does not round, interpolate or fill gaps.

## Criteria (`ParameterCriteria`)

`criteriaId`, `parameterId`, `sampleTypes[]`, `treatmentStage`, `rule` (`max` / `min` / `range` / `not_detected`), `unit`, `label`, `reference`, `criteriaVersion`, `effectiveDate`, `verified`, `appliesTo`.

- Real data is assessed **only** against criteria with `verified: true` and `appliesTo` containing `"real"`. These come from `src/features/water-quality/data/real-criteria.json`, which ships empty.
- Without a matching verified criterion, a real result is shown as **ยังไม่ได้ประเมิน** (gray), never green or red.
- Assessment is per parameter. The game never concludes that water is safe overall.

Assessment colours: within = green ✔, outside = red ✖, pending = amber ⏳, not assessed = gray –, no data = gray ?.

## Sanitising

All text from external data is trimmed, stripped of control characters and HTML-escaped before display. Data is never executed. Links in data are not rendered.
