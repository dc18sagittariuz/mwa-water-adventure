# Water Quality Explorer: feature plan and status

Branch: `feature/water-quality-explorer`. Not deployed to production.

## Goal

A water quality map board in the Zone F village plaza. It teaches players how water quality is checked, and it has a side quest where the player samples water, tests it and reports back. It also has a separate path for showing **real, published** water quality data later. That path stays off until an authorised data source exists.

## Phases

| Phase | Scope | Status |
|---|---|---|
| 1 | Board model in the plaza: optimised GLB with LOD, collision, crystal glow, approach highlight, E key and touch prompt, display plane | Done |
| 2 | Fullscreen viewer: simulation/real tabs, parameter, date, district and search filters, drop markers, clustering, legend, zoom, pan, pinch, reset, detail panel, mobile bottom sheet | Done |
| 3 | Side quest `community_water_quality_explorer` (7 stages), sample records, Water Scanner field test, lab rooms in Zone D, map update, report, rewards | Done |
| 4 | Data layer: schemaVersion 1, validator, criteria engine, providers (simulation / static JSON / API), cache, stale handling, Water Passport | Done |
| 5 | Real data scaffolding: config, Google Sheets templates, Apps Script exporter, empty public templates, docs | Scaffolded, **disabled** |

## Architecture

```
src/features/water-quality/
  WaterQualityTypes.ts        shared schema types
  WaterQualityParameters.ts   parameter registry (Thai names, units, explanations)
  WaterQualityCriteria.ts     criteria + per-parameter assessment (simulation criteria are game examples)
  WaterQualityValidator.ts    validates + sanitises every dataset before use
  WaterQualityConfig.ts       VITE_* runtime config + board placement
  WaterQualityCache.ts        localStorage cache for real data only
  WaterQualityService.ts      one state per mode; never falls back from real to simulation
  providers/                  SimulationProvider, StaticJsonProvider, ApiProvider
  WaterQualityMap.ts          canvas map renderer (board + viewer)
  WaterQualityMapUI.ts        fullscreen viewer
  WaterQualityBoard.ts        3D board in Zone F
  WaterQualityScenario.ts     fixed quest scenario values (data/community-explorer-scenario.json)
  WaterQualityQuestDef.ts     quest definition
  WaterQualityQuest.ts        Zone F / Zone D hooks, field test, map update
  WaterQualityPassport.ts     Water Passport section + comparison chart
  data/                       simulation dataset, quest scenario, real-criteria.json (empty)
```

Simulation data and real data never share a dataset, a cache key or a state object. The real tab shows an explicit "not available" message instead of simulated values.

## Quest flow (`community_water_quality_explorer`)

Giver: ป้าสมศรี. Unlocks after main quest 12 ("น้ำเพื่อทุกคน") so Somsri's own main quest is offered first.

1. Accept. Somsri gives 3 sample bottles and the Water Passport.
2. Aqua explains that clear water is not proof of quality. Read the 6 topics on the board.
3. Collect samples at 3 taps (บ้านป้าสมศรี, บ้านป้าฝน, บ้านป้าน้อย). Each record has Sample ID, Location ID, time, sample type and status. Duplicates are blocked.
4. Field test each sample with the Water Scanner (a fictional teaching tool, labelled as such): turbidity, pH, free chlorine, EC, TDS. Values come from the scenario file and are the same every time.
5. Deliver to คุณต้น in Zone D, then run the physical, chemical and micro lab rooms (the existing lab mini-games with the 3 community samples). Micro shows pending until the micro room is done; untested values are never shown as 0. The game explains that real incubation takes about a day and that the game shortens it.
6. Update the **simulation** map from the board.
7. Report back. Somsri's lines follow the results: F3 (บ้านป้าน้อย) has free chlorine outside the game's example criterion, so the player learns to notify staff, find the cause and resample, and never to call water safe from a few parameters.

Rewards (once): 150 XP, 100 coins, achievement Community Water Guardian, Community Water Quality Knowledge Card, Water Passport entry.

## Known limitations

- The board shows `public/assets/textures/water_quality_map_board.webp`: `water_quality_map.png` with matching OpenStreetMap tiles added left and right so it fills the board (built by `scripts/water-quality/build-board-map.py`). The PNG is a screenshot of twqonline.mwa.co.th supplied by the project owner. It has no date, so it is labelled "ภาพหน้าจอจาก twqonline.mwa.co.th • ภาพตัวอย่าง ไม่ใช่ข้อมูลปัจจุบัน" with OpenStreetMap and MWA credit. The values in it are not copied into any dataset. Replace the PNG and rerun the script (the board image is drawn with cover fit, 1.86:1) or set `BOARD_CONFIG.display.source = 'map'` to show the simulation map instead.
- No official data source, criteria or GIS layers have been supplied, so Real Data Mode is off and the real tab says so.
- Example criteria in the simulation come from the game's existing lab criteria and are labelled "เกณฑ์ตัวอย่างในเกม", not official standards.
- The Meshy panel surface has simplification artefacts and baked text. Both are covered by the display plane and the canvas title plaque.
