/**
 * MWA Water Adventure: Water Quality public exporter (Google Apps Script)
 *
 * What it does
 *   Reads the sheets Stations, WaterQualityResults, ParameterCriteria and PublicationConfig
 *   (headers as in docs/water-quality/templates/*.csv) and builds a schemaVersion 1 JSON
 *   that contains ONLY rows whose publishStatus is "Published".
 *
 * Security rules
 *   - This script contains no credentials, keys or tokens. Do not add any.
 *   - Draft / Review / Approved / Archived rows are never exported.
 *   - Rows without a valid stationId, parameterId or unit are skipped (never guessed).
 *   - Numbers are copied as-is: no rounding, interpolation or filling of missing values.
 *     A missing value stays null.
 *   - DEMO rows (ids starting with "DEMO") are always skipped.
 *   - doGet() is disabled unless PublicationConfig.webAppEnabled is TRUE.
 *
 * Usage
 *   1. Extensions > Apps Script, paste this file, save.
 *   2. Reload the spreadsheet. Menu "Water Quality" > "Export public JSON to Drive".
 *   3. Review the JSON file, then upload it to the approved HTTPS host.
 */

// Must match src/features/water-quality/WaterQualityParameters.ts (the game rejects other units)
var PARAMETERS = {
  free_residual_chlorine: ['mg/L'],
  turbidity: ['NTU'],
  ph: [''],
  tds: ['mg/L'],
  conductivity: ['µS/cm'],
  color: ['Pt-Co'],
  total_coliform: ['CFU/100 mL'],
  e_coli: ['CFU/100 mL']
};
var QUALIFIERS = ['<LOD', '<LOQ', 'detected', 'not_detected', '<', '>'];
var TEST_STATUS = ['completed', 'pending', 'not_tested', 'missing'];
var SAMPLE_TYPES = ['raw_water', 'in_process', 'treated_water', 'distribution', 'tap_water'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Water Quality')
    .addItem('Export public JSON to Drive', 'exportPublicJsonToDrive')
    .addItem('Validate (show warnings)', 'showValidation')
    .addToUi();
}

function rows_(name) {
  var sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) throw new Error('Missing sheet: ' + name);
  var v = sh.getDataRange().getValues();
  var head = v.shift().map(function (h) { return String(h).trim(); });
  return v.filter(function (r) { return r.join('') !== ''; }).map(function (r) {
    var o = {};
    head.forEach(function (h, i) { o[h] = r[i]; });
    return o;
  });
}
function str_(v) { var s = v === null || v === undefined ? '' : String(v).trim(); return s ? s.slice(0, 300) : null; }
function num_(v) { if (v === '' || v === null || v === undefined) return null; var n = Number(v); return isFinite(n) ? n : NaN; }
function iso_(v) {
  if (v === '' || v === null || v === undefined) return null;
  var d = v instanceof Date ? v : new Date(String(v));
  return isNaN(d.getTime()) ? undefined : Utilities.formatDate(d, 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ssXXX");
}
function published_(r) { return String(r.publishStatus).trim() === 'Published' && !/^DEMO/i.test(String(r.stationId || r.criteriaId || '')); }
function config_() {
  var c = {};
  rows_('PublicationConfig').forEach(function (r) { c[String(r.key).trim()] = r.value; });
  return c;
}

function buildDataset_() {
  var warnings = [];
  var cfg = config_();
  if (!str_(cfg.source)) throw new Error('PublicationConfig.source is required');
  var stations = {};
  rows_('Stations').filter(published_).forEach(function (r) {
    var id = str_(r.stationId), name = str_(r.stationName);
    if (!id || !name) { warnings.push('Station without id/name skipped'); return; }
    var lat = num_(r.latitude), lon = num_(r.longitude);
    if (lat !== null && (isNaN(lat) || lat < -90 || lat > 90)) { warnings.push(id + ': bad latitude, set to null'); lat = null; }
    if (lon !== null && (isNaN(lon) || lon < -180 || lon > 180)) { warnings.push(id + ': bad longitude, set to null'); lon = null; }
    stations[id] = { stationId: id, stationName: name, province: str_(r.province), district: str_(r.district),
      latitude: lat, longitude: lon, sampleType: str_(r.sampleType), samples: [] };
  });
  var samples = {};
  rows_('WaterQualityResults').filter(published_).forEach(function (r) {
    var st = stations[str_(r.stationId)];
    if (!st) { warnings.push('Result for unpublished/unknown station skipped'); return; }
    var pid = str_(r.parameterId), unit = str_(r.unit) || '';
    if (!PARAMETERS[pid]) { warnings.push(st.stationId + ': unknown parameter ' + pid); return; }
    if (PARAMETERS[pid].indexOf(unit) < 0) { warnings.push(st.stationId + '/' + pid + ': unit "' + unit + '" not allowed'); return; }
    var value = num_(r.value);
    if (isNaN(value)) { warnings.push(st.stationId + '/' + pid + ': value is not a number, skipped'); return; }
    var q = str_(r.qualifier); if (q && QUALIFIERS.indexOf(q) < 0) { warnings.push(pid + ': unknown qualifier'); q = null; }
    var ts = str_(r.testStatus) || 'completed'; if (TEST_STATUS.indexOf(ts) < 0) ts = 'missing';
    var sid = str_(r.sampleId) || (st.stationId + '-' + (iso_(r.sampledAt) || 'unknown'));
    var key = st.stationId + '|' + sid;
    if (!samples[key]) {
      var sampledAt = iso_(r.sampledAt);
      if (sampledAt === undefined) { warnings.push(sid + ': sampledAt is not a date'); sampledAt = null; }
      samples[key] = { sampleId: sid, sampledAt: sampledAt, analyzedAt: iso_(r.analyzedAt) || null,
        sampleType: str_(r.sampleType) || st.sampleType, results: [] };
      st.samples.push(samples[key]);
    }
    samples[key].results.push({ parameterId: pid, value: value, unit: unit, qualifier: q, testStatus: ts,
      criteriaId: str_(r.criteriaId), method: str_(r.method) });
  });
  return {
    dataset: {
      schemaVersion: 1, dataMode: 'real', source: str_(cfg.source), datasetVersion: str_(cfg.datasetVersion),
      publishedAt: iso_(new Date()), dataAsOf: iso_(cfg.dataAsOf) || null, criteriaVersion: str_(cfg.criteriaVersion),
      stations: Object.keys(stations).map(function (k) { return stations[k]; })
    },
    criteria: rows_('ParameterCriteria').filter(function (r) {
      return String(r.verified).toUpperCase() === 'TRUE' && !/^DEMO/i.test(String(r.criteriaId));
    }).map(function (r) {
      var kind = str_(r.ruleKind), rule = { kind: kind };
      if (kind === 'max' || kind === 'range') rule.max = num_(r.max);
      if (kind === 'min' || kind === 'range') rule.min = num_(r.min);
      return { criteriaId: str_(r.criteriaId), parameterId: str_(r.parameterId),
        sampleTypes: String(r.sampleTypes).split(';').map(function (s) { return s.trim(); }).filter(function (s) { return SAMPLE_TYPES.indexOf(s) >= 0; }),
        treatmentStage: str_(r.treatmentStage), rule: rule, unit: str_(r.unit) || '', label: str_(r.label),
        reference: str_(r.reference), criteriaVersion: str_(r.criteriaVersion), effectiveDate: iso_(r.effectiveDate) || null,
        verified: true, appliesTo: ['real'] };
    }),
    warnings: warnings
  };
}

function exportPublicJsonToDrive() {
  var out = buildDataset_();
  var stamp = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyyMMdd-HHmm');
  var f1 = DriveApp.createFile('water-quality-public-' + stamp + '.json', JSON.stringify(out.dataset, null, 2), 'application/json');
  var f2 = DriveApp.createFile('real-criteria-' + stamp + '.json', JSON.stringify(out.criteria, null, 2), 'application/json');
  SpreadsheetApp.getUi().alert('Exported ' + out.dataset.stations.length + ' published stations.\n' +
    f1.getName() + '\n' + f2.getName() + '\n\nWarnings: ' + (out.warnings.length ? '\n' + out.warnings.join('\n') : 'none') +
    '\n\nReview both files before uploading.');
}

function showValidation() {
  var out = buildDataset_();
  SpreadsheetApp.getUi().alert(out.warnings.length ? out.warnings.join('\n') : 'No warnings. ' + out.dataset.stations.length + ' published stations.');
}

/** Optional read-only endpoint, off by default. Serves only Published rows. */
function doGet() {
  if (String(config_().webAppEnabled).toUpperCase() !== 'TRUE') {
    return ContentService.createTextOutput(JSON.stringify({ error: 'disabled' })).setMimeType(ContentService.MimeType.JSON);
  }
  return ContentService.createTextOutput(JSON.stringify(buildDataset_().dataset)).setMimeType(ContentService.MimeType.JSON);
}
