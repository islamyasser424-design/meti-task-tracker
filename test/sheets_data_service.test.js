const test = require('node:test');
const assert = require('node:assert/strict');
const SheetsDataService = require('../sheets-data-service.js');

const SAMPLE_HEADER = [
  'Timestamp', 'Shift', 'Unit', 'QTC  Name ', 'Yubikey Email (Numbers only)',
  'Labeler Name ', 'PC No.(الاصل)',
  'Task Status ', 'Modality ', 'Queue Name', 'Task Link', 'Number of Objects',
  'Task Status ', 'Modality ', 'Queue Name', 'Task Link', 'Number of Objects',
  'Reason for Skipping', 'FP & QA', 'QUEUE'
];

const SUBMIT_ROW = [
  '2/16/2026 8:12:50', 'M', 'NC Room 106', '  Nadien Mohey (M) ', 'me920859@meti.ai',
  ' Bassant Ashraf ', '27',
  'Task Submitting', 'Lane Line', '(Lane Line) Image sc3_full_scene QA',
  'https://labeling.robot.car/#/tasks/do/SellMSLQA/id/1447224617', '90',
  '', '', '', '', '',
  '', 'QA', 'SellMSLQA'
];

const SKIP_ROW = [
  '16/02/2026 08:41:40', 'Over Shift (M)', 'NC Room 102', 'Sara Atef (M) ', 'me406035@meti.ai',
  'Mariem Fathy  ', '62',
  '', '', '', '', '',
  'Task Skipping', 'Lidar', '(Lidar) sc3_full_scene FP',
  'https://labeling.robot.car/#/tasks/do/SellIvandar2D/id/1447207891', '2',
  'Task is generated incorrectly', 'FP', 'SellIvandar2D'
];

const GHOST_ROW = [
  '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'FP', ''
];

test('maps Submit row (H-L, indices 7..11) strictly by index without losing data', () => {
  const rec = SheetsDataService.mapRowByIndex(SUBMIT_ROW, 1);
  assert.ok(rec);
  assert.equal(rec.isoDate, '2026-02-16');
  assert.equal(rec.timestamp, '2026-02-16 08:12:50');
  assert.equal(rec.shift, 'Morning');
  assert.equal(rec.unit, 'NC Room 106');
  assert.equal(rec.qtcName, 'Nadien Mohey (M)');
  assert.equal(rec.labelerName, 'Bassant Ashraf');
  assert.equal(rec.pcNo, '27');
  assert.equal(rec.taskStatus, 'Submitted');
  assert.equal(rec.modality, 'Lane Line');
  assert.equal(rec.queueName, '(Lane Line) Image sc3_full_scene QA');
  assert.equal(rec.taskLink, 'https://labeling.robot.car/#/tasks/do/SellMSLQA/id/1447224617');
  assert.equal(rec.numberOfObjects, 90);
  assert.equal(rec.reasonForSkipping, '');
  assert.equal(rec.fpQa, 'QA');
  assert.equal(rec.queueCode, 'SellMSLQA');
  assert.equal(rec.taskId, '1447224617');
});

test('maps Skip row (M-Q, indices 12..16) strictly by index without overwriting with empty Submit cells', () => {
  const rec = SheetsDataService.mapRowByIndex(SKIP_ROW, 2);
  assert.ok(rec);
  assert.equal(rec.isoDate, '2026-02-16');
  assert.equal(rec.timestamp, '2026-02-16 08:41:40');
  assert.equal(rec.shift, 'Over Shift (M)');
  assert.equal(rec.unit, 'NC Room 102');
  assert.equal(rec.qtcName, 'Sara Atef (M)');
  assert.equal(rec.labelerName, 'Mariem Fathy');
  assert.equal(rec.pcNo, '62');
  assert.equal(rec.taskStatus, 'Skipped');
  assert.equal(rec.modality, 'Lidar');
  assert.equal(rec.queueName, '(Lidar) sc3_full_scene FP');
  assert.equal(rec.taskLink, 'https://labeling.robot.car/#/tasks/do/SellIvandar2D/id/1447207891');
  assert.equal(rec.numberOfObjects, 2);
  assert.equal(rec.reasonForSkipping, 'Task is generated incorrectly');
  assert.equal(rec.fpQa, 'FP');
  assert.equal(rec.queueCode, 'SellIvandar2D');
  assert.equal(rec.taskId, '1447207891');
});

test('ignores empty / formula-only ghost rows without timestamp', () => {
  const rec = SheetsDataService.mapRowByIndex(GHOST_ROW, 3);
  assert.equal(rec, null);
});

test('handles mixed date formats (M/D/YYYY, DD/MM/YYYY, comma-separated AM/PM, ISO YYYY-MM-DD)', () => {
  assert.equal(SheetsDataService.parseMixedTimestamp('2/16/2026 8:12:50').isoDate, '2026-02-16');
  assert.equal(SheetsDataService.parseMixedTimestamp('16/02/2026 08:12:50').isoDate, '2026-02-16');
  assert.equal(SheetsDataService.parseMixedTimestamp('2026-02-16 08:12:50').isoDate, '2026-02-16');
  assert.equal(SheetsDataService.parseMixedTimestamp('2/16/2026 2:15:00 PM').hour, 14);
  const commaTs = SheetsDataService.parseMixedTimestamp('11/01/2026, 12:01:20 AM');
  assert.equal(commaTs.isoDate, '2026-11-01');
  assert.equal(commaTs.hour, 0);
  const dmyAm = SheetsDataService.parseMixedTimestamp('21/12/2026 03:54:55 AM');
  assert.equal(dmyAm.isoDate, '2026-12-21');
  assert.equal(dmyAm.hour, 3);
});

test('auto-detects and maps 17-column NEW Data Base schema strictly by index', () => {
  const header = ['Timestamp', 'Shift', 'Unit', 'QTC Name', 'Yubikey Email', 'Labeler Name', 'National Id', 'Pc No', 'Modality', 'Queue Name', 'Task Link', 'Task ID', 'Object Count', 'Pass', 'Stage', 'Id', 'Created At'];
  const row1 = ['11/01/2026, 12:01:20 AM', 'Night', 'NC Room 102', 'Mazen Arafa (N)', 'me710604@meti.ai', 'Omar Osama', '30607290100654', '92', 'Lane Line', 'r2s_sc3_3d_labeling__v4', 'https://labeling.robot.car/#/tasks/do/SellMapping/id/1466920792', '1466920792', '144', 'FP', 'Sellmapping Stage', 'uuid-1', '11/01/2026, 12:01:21 AM'];
  const row2 = ['21/12/2026 03:54:55 AM', 'Over Night', 'NC Room 102', 'Mahmoud Ahmed (ON)', 'me876494@meti.ai', 'Youssef Mohamed', '', '', 'Lane Line', 'sc3_full_scene_lanes_only', 'https://labeling.robot.car/#/tasks/do/SellMappingQA/id/1471100220', '', '', 'QA', 'Sellmapping Stage', '130688', ''];
  const out = SheetsDataService.ingestRawRows([header, row1, row2]);
  assert.equal(out.schemaType, 'new_db_17');
  assert.equal(out.records.length, 2);
  assert.equal(out.records[0].isoDate, '2026-11-01');
  assert.equal(out.records[0].numberOfObjects, 144);
  assert.equal(out.records[0].fpQa, 'FP');
  assert.equal(out.records[1].isoDate, '2026-12-21');
  assert.equal(out.records[1].taskId, '1471100220');
  assert.equal(out.records[1].fpQa, 'QA');
});

test('ingests Submit + Skip rows into canonicalTable, summary, and paginated query', () => {
  const { records, canonicalTable, summary } = SheetsDataService.ingestRawRows([
    SAMPLE_HEADER,
    SUBMIT_ROW,
    SKIP_ROW,
    GHOST_ROW
  ]);

  assert.equal(records.length, 2);
  assert.equal(canonicalTable.length, 3); // header + 2 rows
  assert.equal(summary.totalTasks, 2);
  assert.equal(summary.submittedCount, 1);
  assert.equal(summary.skippedCount, 1);
  assert.equal(summary.totalObjects, 92);
  assert.equal(summary.fpCount, 1);
  assert.equal(summary.qaCount, 1);

  const pageRes = SheetsDataService.queryTasks(records, { status: 'Skipped', page: 1, pageSize: 50 });
  assert.equal(pageRes.total, 1);
  assert.equal(pageRes.items[0].taskId, '1447207891');
  assert.equal(pageRes.items[0].modality, 'Lidar');
});

test('63,000+ rows parse, index-map, and pre-aggregate in under 1 second', () => {
  const rowCount = 63500;
  const headerLine = SAMPLE_HEADER.map(c => `"${c}"`).join(',');
  const submitLine = SUBMIT_ROW.map(c => `"${c}"`).join(',');
  const skipLine = SKIP_ROW.map(c => `"${c}"`).join(',');

  const lines = new Array(rowCount + 1);
  lines[0] = headerLine;
  for (let i = 1; i <= rowCount; i++) {
    lines[i] = (i % 5 === 0) ? skipLine : submitLine;
  }
  const csvText = lines.join('\n');

  const t0 = performance.now();
  const { records, summary } = SheetsDataService.parseAndIngestCSV(csvText, { defaultWindowDays: 7 });
  const elapsedMs = performance.now() - t0;

  assert.equal(records.length, rowCount);
  assert.equal(summary.totalTasks, rowCount);
  assert.equal(summary.skippedCount, Math.floor(rowCount / 5));
  assert.equal(summary.submittedCount, rowCount - summary.skippedCount);
  console.log(`[Benchmark] Parsed, mapped & pre-aggregated ${rowCount.toLocaleString()} rows in ${elapsedMs.toFixed(1)} ms`);
  assert.ok(elapsedMs < 1000, `Expected < 1000ms for ${rowCount} rows, got ${elapsedMs.toFixed(1)}ms`);

  const tQuery = performance.now();
  const page = SheetsDataService.queryTasks(records, { page: 1, pageSize: 50, search: 'mariem' });
  const queryMs = performance.now() - tQuery;
  assert.equal(page.items.length, 50);
  console.log(`[Benchmark] Filtered & paginated ${rowCount.toLocaleString()} rows in ${queryMs.toFixed(1)} ms`);
  assert.ok(queryMs < 250, `Expected paginated search < 250ms, got ${queryMs.toFixed(1)}ms`);
});
