/**
 * METI Task Tracker — High-Performance Zero-Database Google Sheets Data Service
 *
 * Strict Column-Index Mapping (0..19) — NEVER parses by header name so duplicate
 * Submit (H-L) vs. Skip (M-Q) headers and trailing spaces never cause data loss.
 *
 * Works in both Browser (IndexedDB SWR cache + Web Worker off-thread parsing)
 * and Node.js (used by server.js and automated test suites).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SheetsDataService = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SCHEMA_VERSION = 'sheets-v4-dual-idx';
  const IDB_NAME = 'meti_sheets_swr_db';
  const IDB_STORE = 'datasets';
  const IDB_KEY = 'active_sheet_v4';

  // Exact column indices (0..19) for Form Responses tab (GID: 1394210016)
  const COL = {
    TIMESTAMP: 0,           // A
    SHIFT: 1,               // B
    UNIT: 2,                // C
    QTC_NAME: 3,            // D
    YUBIKEY_EMAIL: 4,       // E
    LABELER_NAME: 5,        // F
    PC_NO: 6,               // G
    // Submit branch (H-L)
    SUBMIT_STATUS: 7,       // H
    SUBMIT_MODALITY: 8,     // I
    SUBMIT_QUEUE_NAME: 9,   // J
    SUBMIT_TASK_LINK: 10,   // K
    SUBMIT_OBJECTS: 11,     // L
    // Skip branch (M-Q)
    SKIP_STATUS: 12,        // M
    SKIP_MODALITY: 13,      // N
    SKIP_QUEUE_NAME: 14,    // O
    SKIP_TASK_LINK: 15,     // P
    SKIP_OBJECTS: 16,       // Q
    // Shared trailing columns (R-T)
    SKIP_REASON: 17,        // R
    FP_QA: 18,              // S
    QUEUE_CODE: 19          // T
  };

  // Canonical deduplicated headers consumed by analytics-engine.js & dashboard-ui.js
  const CANONICAL_HEADERS = [
    'Timestamp',
    'Shift',
    'Unit',
    'Qtc Name',
    'Yubikey Email',
    'Labeler Name',
    'Pc No',
    'Task Status',
    'Modality',
    'Queue Name',
    'Task Link',
    'Number of Objects',
    'Reason for Skipping',
    'Pass',
    'Queue Code',
    'Task ID'
  ];

  function pad2(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function trimStr(v) {
    return v == null ? '' : String(v).trim();
  }

  function cleanSpaces(v) {
    return trimStr(v).replace(/\s+/g, ' ');
  }

  /**
   * Fast mixed-format timestamp parser.
   * Handles:
   *  - M/D/YYYY H:mm:ss  (e.g., 2/16/2026 8:12:50)
   *  - DD/MM/YYYY HH:mm:ss (e.g., 16/02/2026 08:12:50)
   *  - YYYY-MM-DD[T ]HH:mm:ss
   */
  function parseMixedTimestamp(raw) {
    const s = trimStr(raw);
    if (!s) return { raw: '', isoDate: '', normalizedTimestamp: '', hour: -1, sortKey: 0 };

    let year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0, hasTime = false;

    const spaceIdx = s.indexOf(' ');
    const tIdx = s.indexOf('T');
    const sepIdx = spaceIdx > 0 ? spaceIdx : (tIdx > 0 ? tIdx : -1);
    const datePart = (sepIdx > 0 ? s.slice(0, sepIdx) : s).replace(/,+$/, '');
    const timePart = sepIdx > 0 ? s.slice(sepIdx + 1).trim() : '';

    if (datePart.length >= 8 && datePart.charCodeAt(4) === 45) {
      // ISO YYYY-MM-DD
      const parts = datePart.split('-');
      year = parseInt(parts[0], 10) || 0;
      month = parseInt(parts[1], 10) || 0;
      day = parseInt(parts[2], 10) || 0;
    } else if (datePart.indexOf('/') > 0) {
      const parts = datePart.split('/');
      if (parts.length >= 3) {
        const p1 = parseInt(parts[0], 10) || 0;
        const p2 = parseInt(parts[1], 10) || 0;
        const p3 = parseInt(parts[2], 10) || 0;
        year = p3 < 100 ? (2000 + p3) : p3;
        if (p1 > 12 && p2 <= 12) {
          // Unambiguous DD/MM/YYYY
          day = p1;
          month = p2;
        } else if (p2 > 12 && p1 <= 12) {
          // Unambiguous M/D/YYYY
          month = p1;
          day = p2;
        } else {
          // Ambiguous (both <= 12): Google Forms defaults to M/D/YYYY
          month = p1;
          day = p2;
        }
      }
    }

    if (timePart) {
      const upper = timePart.toUpperCase();
      const isPM = upper.indexOf('PM') >= 0;
      const isAM = upper.indexOf('AM') >= 0;
      const cleanTime = timePart.replace(/[a-zA-Z\s]+/g, '');
      const tp = cleanTime.split(':');
      if (tp.length >= 2) {
        hour = parseInt(tp[0], 10) || 0;
        minute = parseInt(tp[1], 10) || 0;
        second = parseInt(tp[2], 10) || 0;
        if (isPM && hour < 12) hour += 12;
        if (isAM && hour === 12) hour = 0;
        hasTime = true;
      }
    }

    if (year < 2000 || month < 1 || month > 12 || day < 1 || day > 31) {
      return { raw: s, isoDate: '', normalizedTimestamp: s, hour: -1, sortKey: 0 };
    }

    const isoDate = year + '-' + pad2(month) + '-' + pad2(day);
    const timeStr = hasTime ? (' ' + pad2(hour) + ':' + pad2(minute) + ':' + pad2(second)) : '';
    const normalizedTimestamp = isoDate + timeStr;
    const sortKey = Date.UTC(year, month - 1, day, hour, minute, second);

    return {
      raw: s,
      isoDate: isoDate,
      normalizedTimestamp: normalizedTimestamp,
      hour: hasTime ? hour : -1,
      sortKey: sortKey
    };
  }

  function normalizeShift(raw) {
    const s = cleanSpaces(raw);
    if (!s) return '';
    const low = s.toLowerCase();
    if (low === 'm' || low === 'morning') return 'Morning';
    if (low === 'n' || low === 'night') return 'Night';
    if (low === 'on' || low === 'over night' || low === 'overnight') return 'Over Night';
    if (low === 'shift 12h (m)' || low === 'shift 12 h (m)' || low === 'morning 12 h') return 'Morning 12 H';
    if (low === 'shift 12h (on)' || low === 'shift 12 h (on)' || low === 'over night 12 h') return 'Over Night 12 H';
    return s;
  }

  function normalizeTaskStatus(submitStatus, skipStatus, hasSkipData) {
    const combined = cleanSpaces(submitStatus || skipStatus);
    const low = combined.toLowerCase();
    if (low.indexOf('skip') >= 0 || (!submitStatus && hasSkipData)) return 'Skipped';
    if (low.indexOf('submit') >= 0 || submitStatus) return 'Submitted';
    return combined || 'Submitted';
  }

  function normalizeModality(raw) {
    const s = cleanSpaces(raw);
    if (!s) return '';
    const k = s.toLowerCase().replace(/[\s_-]+/g, '');
    if (k === 'lidar' || k === 'lidar3d' || k === '3dlidar') return 'Lidar';
    if (k === 'laneline' || k === 'lanelines' || k === 'lane') return 'Lane Line';
    return s;
  }

  function normalizeFpQa(raw) {
    const s = cleanSpaces(raw).toUpperCase();
    if (!s) return '';
    const k = s.replace(/[\s_-]+/g, '');
    if (k === 'FP' || k === 'FIRSTPASS' || k === '1STPASS') return 'FP';
    if (k === 'QA' || k === 'QAPASS' || k === 'SECONDPASS' || k === '2NDPASS') return 'QA';
    return s;
  }

  function parseCoalescedObjects(submitVal, skipVal) {
    const raw = trimStr(submitVal) !== '' ? trimStr(submitVal) : trimStr(skipVal);
    if (!raw) return 0;
    const n = Number(raw.replace(/,/g, ''));
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }

  function extractTaskId(link, rowIdx) {
    if (link) {
      const m = /\/id\/([^\/\s?#]+)/i.exec(link);
      if (m && m[1]) return m[1];
    }
    return 'ROW-' + rowIdx;
  }

  /**
   * Fast single-pass RFC-4180 CSV parser (handles 63,000+ rows in ~100ms).
   */
  function parseCSVFast(text) {
    const len = text.length;
    const rows = [];
    let row = [];
    let inQuotes = false;
    let fieldStart = 0;
    let hasEscapedQuote = false;

    for (let i = 0; i < len; i++) {
      const code = text.charCodeAt(i);
      if (inQuotes) {
        if (code === 34) {
          if (i + 1 < len && text.charCodeAt(i + 1) === 34) {
            hasEscapedQuote = true;
            i++;
          } else {
            inQuotes = false;
          }
        }
      } else {
        if (code === 34 && i === fieldStart) {
          inQuotes = true;
          fieldStart = i + 1;
        } else if (code === 44) {
          let end = i;
          if (end > fieldStart && text.charCodeAt(end - 1) === 34 && !hasEscapedQuote && fieldStart > 0 && text.charCodeAt(fieldStart - 1) === 34) {
            end--;
          } else if (hasEscapedQuote && end > fieldStart && text.charCodeAt(end - 1) === 34) {
            end--;
          }
          let val = text.slice(fieldStart, end);
          if (hasEscapedQuote) { val = val.replace(/""/g, '"'); hasEscapedQuote = false; }
          row.push(val);
          fieldStart = i + 1;
        } else if (code === 10 || code === 13) {
          let end = i;
          if (end > fieldStart && text.charCodeAt(end - 1) === 34 && (hasEscapedQuote || (fieldStart > 0 && text.charCodeAt(fieldStart - 1) === 34))) {
            end--;
          }
          let val = text.slice(fieldStart, end);
          if (hasEscapedQuote) { val = val.replace(/""/g, '"'); hasEscapedQuote = false; }
          row.push(val);
          if (row.length > 1 || (row.length === 1 && row[0].trim() !== '')) {
            rows.push(row);
          }
          row = [];
          if (code === 13 && i + 1 < len && text.charCodeAt(i + 1) === 10) i++;
          fieldStart = i + 1;
        }
      }
    }

    if (fieldStart < len || row.length > 0) {
      let end = len;
      if (end > fieldStart && text.charCodeAt(end - 1) === 34 && (hasEscapedQuote || (fieldStart > 0 && text.charCodeAt(fieldStart - 1) === 34))) {
        end--;
      }
      let val = text.slice(fieldStart, end);
      if (hasEscapedQuote) val = val.replace(/""/g, '"');
      row.push(val);
      if (row.length > 1 || (row.length === 1 && row[0].trim() !== '')) {
        rows.push(row);
      }
    }
    return rows;
  }

  /**
   * Map a single raw sheet row STRICTLY by column index (0..19) into a unified task record.
   * Coalesces Submit (H-L, indices 7..11) and Skip (M-Q, indices 12..16) branches.
   */
  function mapRowByIndex(row, rowIdx) {
    if (!row || !row.length) return null;
    const rawTs = trimStr(row[COL.TIMESTAMP]);
    if (!rawTs) return null; // Skip empty / formula-only trailing rows

    const tsInfo = parseMixedTimestamp(rawTs);
    const submitStatus = trimStr(row[COL.SUBMIT_STATUS]);
    const skipStatus = trimStr(row[COL.SKIP_STATUS]);
    const submitMod = trimStr(row[COL.SUBMIT_MODALITY]);
    const skipMod = trimStr(row[COL.SKIP_MODALITY]);
    const submitQueue = trimStr(row[COL.SUBMIT_QUEUE_NAME]);
    const skipQueue = trimStr(row[COL.SKIP_QUEUE_NAME]);
    const submitLink = trimStr(row[COL.SUBMIT_TASK_LINK]);
    const skipLink = trimStr(row[COL.SKIP_TASK_LINK]);
    const reasonForSkipping = cleanSpaces(row[COL.SKIP_REASON]);

    const hasSkipData = Boolean(skipStatus || skipMod || skipQueue || skipLink || reasonForSkipping);

    const taskStatus = normalizeTaskStatus(submitStatus, skipStatus, hasSkipData);
    const modality = normalizeModality(submitMod || skipMod);
    const queueName = cleanSpaces(submitQueue || skipQueue);
    const taskLink = submitLink || skipLink;
    const numberOfObjects = parseCoalescedObjects(row[COL.SUBMIT_OBJECTS], row[COL.SKIP_OBJECTS]);
    const fpQa = normalizeFpQa(row[COL.FP_QA]);
    const queueCode = cleanSpaces(row[COL.QUEUE_CODE]);
    const taskId = extractTaskId(taskLink, rowIdx);

    return {
      id: taskId,
      taskId: taskId,
      timestamp: tsInfo.normalizedTimestamp || rawTs,
      rawTimestamp: rawTs,
      isoDate: tsInfo.isoDate,
      hour: tsInfo.hour,
      sortKey: tsInfo.sortKey,
      shift: normalizeShift(row[COL.SHIFT]),
      rawShift: cleanSpaces(row[COL.SHIFT]),
      unit: cleanSpaces(row[COL.UNIT]),
      qtcName: cleanSpaces(row[COL.QTC_NAME]),
      yubikeyEmail: cleanSpaces(row[COL.YUBIKEY_EMAIL]).toLowerCase(),
      labelerName: cleanSpaces(row[COL.LABELER_NAME]),
      pcNo: cleanSpaces(row[COL.PC_NO]),
      taskStatus: taskStatus,
      modality: modality,
      queueName: queueName,
      taskLink: taskLink,
      numberOfObjects: numberOfObjects,
      reasonForSkipping: reasonForSkipping,
      fpQa: fpQa,
      queueCode: queueCode
    };
  }

  function recordToCanonicalRow(rec) {
    return [
      rec.timestamp,
      rec.shift,
      rec.unit,
      rec.qtcName,
      rec.yubikeyEmail,
      rec.labelerName,
      rec.pcNo,
      rec.taskStatus,
      rec.modality,
      rec.queueName,
      rec.taskLink,
      String(rec.numberOfObjects),
      rec.reasonForSkipping,
      rec.fpQa,
      rec.queueCode,
      rec.taskId
    ];
  }

  function shiftDateISO(isoDate, deltaDays) {
    if (!isoDate || isoDate.length < 10) return '';
    const d = new Date(isoDate + 'T12:00:00Z');
    if (isNaN(d.getTime())) return '';
    d.setUTCDate(d.getUTCDate() + deltaDays);
    return d.toISOString().slice(0, 10);
  }

  /**
   * Single-pass O(N) pre-aggregation for KPI cards, charts, and top labelers.
   */
  function computeAggregations(records, defaultWindowDays) {
    const winDays = defaultWindowDays || 7;
    let totalTasks = 0;
    let submittedCount = 0;
    let skippedCount = 0;
    let totalObjects = 0;
    let fpCount = 0;
    let qaCount = 0;
    let minDate = '';
    let maxDate = '';

    const byShift = Object.create(null);
    const byUnit = Object.create(null);
    const byQtc = Object.create(null);
    const byModality = Object.create(null);
    const byFpQa = Object.create(null);
    const byStatus = Object.create(null);
    const byDate = Object.create(null);
    const byQueue = Object.create(null);
    const labelerMap = Object.create(null);
    const qtcSet = new Set();
    const queueSet = new Set();

    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      totalTasks++;
      totalObjects += r.numberOfObjects || 0;

      if (r.taskStatus === 'Skipped') skippedCount++;
      else submittedCount++;

      if (r.fpQa === 'FP') fpCount++;
      else if (r.fpQa === 'QA') qaCount++;

      const st = r.taskStatus || 'Submitted';
      byStatus[st] = (byStatus[st] || 0) + 1;

      if (r.shift) byShift[r.shift] = (byShift[r.shift] || 0) + 1;
      if (r.unit) byUnit[r.unit] = (byUnit[r.unit] || 0) + 1;
      if (r.qtcName) {
        byQtc[r.qtcName] = (byQtc[r.qtcName] || 0) + 1;
        qtcSet.add(r.qtcName);
      }
      if (r.modality) byModality[r.modality] = (byModality[r.modality] || 0) + 1;
      if (r.fpQa) byFpQa[r.fpQa] = (byFpQa[r.fpQa] || 0) + 1;
      if (r.queueName) {
        byQueue[r.queueName] = (byQueue[r.queueName] || 0) + 1;
        queueSet.add(r.queueName);
      }

      if (r.isoDate) {
        byDate[r.isoDate] = (byDate[r.isoDate] || 0) + 1;
        if (!minDate || r.isoDate < minDate) minDate = r.isoDate;
        if (!maxDate || r.isoDate > maxDate) maxDate = r.isoDate;
      }

      if (r.labelerName) {
        let entry = labelerMap[r.labelerName];
        if (!entry) {
          entry = { name: r.labelerName, tasks: 0, objects: 0, submitted: 0, skipped: 0, fp: 0, qa: 0 };
          labelerMap[r.labelerName] = entry;
        }
        entry.tasks++;
        entry.objects += r.numberOfObjects || 0;
        if (r.taskStatus === 'Skipped') entry.skipped++;
        else entry.submitted++;
        if (r.fpQa === 'FP') entry.fp++;
        else if (r.fpQa === 'QA') entry.qa++;
      }
    }

    const topLabelers = Object.values(labelerMap)
      .sort(function (a, b) { return b.tasks - a.tasks || b.objects - a.objects; })
      .slice(0, 50);

    const defaultFrom = maxDate ? shiftDateISO(maxDate, -(winDays - 1)) : '';
    const clampedFrom = (minDate && defaultFrom && defaultFrom < minDate) ? minDate : defaultFrom;

    return {
      totalTasks: totalTasks,
      submittedCount: submittedCount,
      skippedCount: skippedCount,
      totalObjects: totalObjects,
      fpCount: fpCount,
      qaCount: qaCount,
      qaSharePct: totalTasks > 0 ? Number(((qaCount / totalTasks) * 100).toFixed(1)) : 0,
      uniqueLabelers: Object.keys(labelerMap).length,
      uniqueQtcs: qtcSet.size,
      uniqueQueues: queueSet.size,
      minDate: minDate,
      maxDate: maxDate,
      defaultWindow: { from: clampedFrom, to: maxDate },
      byShift: byShift,
      byUnit: byUnit,
      byQtc: byQtc,
      byModality: byModality,
      byFpQa: byFpQa,
      byStatus: byStatus,
      byDate: byDate,
      byQueue: byQueue,
      topLabelers: topLabelers
    };
  }

  // Exact column indices (0..16) for NEW Data Base tab (GID: 0)
  const COL_NEW_DB = {
    TIMESTAMP: 0,       // A
    SHIFT: 1,           // B
    UNIT: 2,            // C
    QTC_NAME: 3,        // D
    YUBIKEY_EMAIL: 4,   // E
    LABELER_NAME: 5,    // F
    NATIONAL_ID: 6,     // G
    PC_NO: 7,           // H
    MODALITY: 8,        // I
    QUEUE_NAME: 9,      // J
    TASK_LINK: 10,      // K
    TASK_ID: 11,        // L
    OBJECT_COUNT: 12,   // M
    PASS: 13,           // N
    STAGE: 14,          // O
    ID: 15,             // P
    CREATED_AT: 16      // Q
  };

  function detectSchemaType(headerRow) {
    if (!Array.isArray(headerRow) || !headerRow.length) return 'form_responses';
    const c6 = cleanSpaces(headerRow[6]).toLowerCase();
    const c13 = cleanSpaces(headerRow[13]).toLowerCase();
    const c14 = cleanSpaces(headerRow[14]).toLowerCase();
    if (c6.indexOf('national') >= 0 || c13 === 'pass' || c14 === 'stage') {
      return 'new_db_17';
    }
    return 'form_responses';
  }

  /**
   * Map a row from the 17-column NEW Data Base schema (indices 0..16) strictly by index.
   */
  function mapNewDbRowByIndex(row, rowIdx) {
    if (!row || !row.length) return null;
    const rawTs = trimStr(row[COL_NEW_DB.TIMESTAMP]);
    if (!rawTs) return null;

    const tsInfo = parseMixedTimestamp(rawTs);
    const taskLink = trimStr(row[COL_NEW_DB.TASK_LINK]);
    const rawTaskId = trimStr(row[COL_NEW_DB.TASK_ID]);
    const taskId = rawTaskId || extractTaskId(taskLink, rowIdx);
    const rawObj = trimStr(row[COL_NEW_DB.OBJECT_COUNT]);
    const numObj = rawObj ? (Number(rawObj.replace(/,/g, '')) || 0) : 0;
    const stage = cleanSpaces(row[COL_NEW_DB.STAGE]);
    const taskStatus = /skip/i.test(stage) ? 'Skipped' : 'Submitted';
    const queueName = cleanSpaces(row[COL_NEW_DB.QUEUE_NAME]);

    return {
      id: trimStr(row[COL_NEW_DB.ID]) || taskId,
      taskId: taskId,
      timestamp: tsInfo.normalizedTimestamp || rawTs,
      rawTimestamp: rawTs,
      isoDate: tsInfo.isoDate,
      hour: tsInfo.hour,
      sortKey: tsInfo.sortKey,
      shift: normalizeShift(row[COL_NEW_DB.SHIFT]),
      rawShift: cleanSpaces(row[COL_NEW_DB.SHIFT]),
      unit: cleanSpaces(row[COL_NEW_DB.UNIT]),
      qtcName: cleanSpaces(row[COL_NEW_DB.QTC_NAME]),
      yubikeyEmail: cleanSpaces(row[COL_NEW_DB.YUBIKEY_EMAIL]).toLowerCase(),
      labelerName: cleanSpaces(row[COL_NEW_DB.LABELER_NAME]),
      nationalId: cleanSpaces(row[COL_NEW_DB.NATIONAL_ID]),
      pcNo: cleanSpaces(row[COL_NEW_DB.PC_NO]),
      taskStatus: taskStatus,
      modality: normalizeModality(row[COL_NEW_DB.MODALITY]),
      queueName: queueName,
      taskLink: taskLink,
      numberOfObjects: Number.isFinite(numObj) && numObj >= 0 ? numObj : 0,
      reasonForSkipping: '',
      fpQa: normalizeFpQa(row[COL_NEW_DB.PASS]),
      queueCode: stage
    };
  }

  /**
   * Parse raw 2D array (from CSV or Google Sheets API v4 values) strictly by index.
   * Auto-detects 17-column NEW Data Base vs 20-column Form Responses (Submit H-L / Skip M-Q).
   */
  function ingestRawRows(rawTable, options) {
    const opts = options || {};
    const skipHeader = opts.skipHeader !== false;
    const schemaType = opts.schemaType || (skipHeader && rawTable.length ? detectSchemaType(rawTable[0]) : 'form_responses');
    const mapper = schemaType === 'new_db_17' ? mapNewDbRowByIndex : mapRowByIndex;
    const startIdx = skipHeader ? 1 : 0;
    const records = [];
    const canonicalTable = [CANONICAL_HEADERS];

    for (let i = startIdx; i < rawTable.length; i++) {
      const rec = mapper(rawTable[i], i);
      if (!rec) continue;
      records.push(rec);
      canonicalTable.push(recordToCanonicalRow(rec));
    }

    const summary = computeAggregations(records, opts.defaultWindowDays || 7);
    return { records: records, canonicalTable: canonicalTable, summary: summary, schemaType: schemaType };
  }

  function parseAndIngestCSV(csvText, options) {
    const rawTable = parseCSVFast(csvText);
    return ingestRawRows(rawTable, options);
  }

  /**
   * Server-side or client-side filtered + paginated query helper.
   */
  function queryTasks(records, params) {
    const p = params || {};
    const page = Math.max(1, parseInt(p.page, 10) || 1);
    const pageSize = Math.min(200, Math.max(10, parseInt(p.pageSize, 10) || 50));
    const date = trimStr(p.date);
    const from = trimStr(p.from);
    const to = trimStr(p.to);
    const shift = trimStr(p.shift).toLowerCase();
    const unit = trimStr(p.unit).toLowerCase();
    const qtc = trimStr(p.qtc).toLowerCase();
    const modality = trimStr(p.modality).toLowerCase();
    const fpQa = trimStr(p.fpQa).toUpperCase();
    const status = trimStr(p.status).toLowerCase();
    const queue = trimStr(p.queue).toLowerCase();
    const search = trimStr(p.search).toLowerCase();

    const filtered = [];
    // Newest first (reverse order of sheet append)
    for (let i = records.length - 1; i >= 0; i--) {
      const r = records[i];
      if (date && r.isoDate !== date) continue;
      if (!date && from && r.isoDate && r.isoDate < from) continue;
      if (!date && to && r.isoDate && r.isoDate > to) continue;
      if (shift && shift !== 'all' && r.shift.toLowerCase() !== shift && r.rawShift.toLowerCase() !== shift) continue;
      if (unit && unit !== 'all' && r.unit.toLowerCase().indexOf(unit) < 0) continue;
      if (qtc && qtc !== 'all' && r.qtcName.toLowerCase() !== qtc) continue;
      if (modality && modality !== 'all' && r.modality.toLowerCase() !== modality) continue;
      if (fpQa && fpQa !== 'ALL' && r.fpQa !== fpQa) continue;
      if (status && status !== 'all' && r.taskStatus.toLowerCase() !== status) continue;
      if (queue && queue !== 'all' && r.queueName.toLowerCase().indexOf(queue) < 0 && r.queueCode.toLowerCase() !== queue) continue;
      if (search) {
        const hay = (
          r.taskId + ' ' + r.labelerName + ' ' + r.qtcName + ' ' +
          r.queueName + ' ' + r.queueCode + ' ' + r.yubikeyEmail + ' ' +
          r.pcNo + ' ' + r.unit + ' ' + r.reasonForSkipping
        ).toLowerCase();
        if (hay.indexOf(search) < 0) continue;
      }
      filtered.push(r);
    }

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;
    return {
      page: safePage,
      pageSize: pageSize,
      total: total,
      totalPages: totalPages,
      items: filtered.slice(start, start + pageSize)
    };
  }

  function simpleHash(str) {
    let h = 2166136261;
    const step = str.length > 50000 ? Math.floor(str.length / 50000) : 1;
    for (let i = 0; i < str.length; i += step) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36) + '_' + str.length;
  }

  function formatLastSynced(ts) {
    if (!ts) return 'Not synced yet';
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 10) return 'Last synced: just now';
    if (diffSec < 60) return 'Last synced: ' + diffSec + 's ago';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return 'Last synced: ' + diffMin + ' min ago';
    return 'Last synced: ' + Math.floor(diffMin / 60) + 'h ago';
  }

  // =========================================================================
  // Browser-side IndexedDB SWR Cache + Inline Web Worker CSV Parser
  // =========================================================================
  function openIdb() {
    return new Promise(function (resolve, reject) {
      if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = function () {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function idbRead(key) {
    return openIdb().then(function (db) {
      return new Promise(function (resolve, reject) {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      });
    }).catch(function () { return null; });
  }

  function idbWrite(key, val) {
    return openIdb().then(function (db) {
      return new Promise(function (resolve, reject) {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const req = tx.objectStore(IDB_STORE).put(val, key);
        req.onsuccess = function () { resolve(true); };
        req.onerror = function () { reject(req.error); };
      });
    }).catch(function () { return false; });
  }

  let _worker = null;
  let _workerJobs = Object.create(null);
  let _workerJobSeq = 0;

  function getParseWorker() {
    if (_worker !== null) return _worker || null;
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
      _worker = false;
      return null;
    }
    try {
      const code = [
        'const COL = ' + JSON.stringify(COL) + ';',
        'const COL_NEW_DB = ' + JSON.stringify(COL_NEW_DB) + ';',
        'const CANONICAL_HEADERS = ' + JSON.stringify(CANONICAL_HEADERS) + ';',
        pad2.toString(),
        trimStr.toString(),
        cleanSpaces.toString(),
        parseMixedTimestamp.toString(),
        normalizeShift.toString(),
        normalizeTaskStatus.toString(),
        normalizeModality.toString(),
        normalizeFpQa.toString(),
        parseCoalescedObjects.toString(),
        extractTaskId.toString(),
        parseCSVFast.toString(),
        detectSchemaType.toString(),
        mapRowByIndex.toString(),
        mapNewDbRowByIndex.toString(),
        recordToCanonicalRow.toString(),
        shiftDateISO.toString(),
        computeAggregations.toString(),
        ingestRawRows.toString(),
        parseAndIngestCSV.toString(),
        'self.onmessage = function(e) {',
        '  try {',
        '    const out = parseAndIngestCSV(e.data.csvText, e.data.options);',
        '    self.postMessage({ id: e.data.id, result: out });',
        '  } catch (err) {',
        '    self.postMessage({ id: e.data.id, error: String(err && err.message || err) });',
        '  }',
        '};'
      ].join('\n');
      const blobUrl = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      const w = new Worker(blobUrl);
      w.onmessage = function (e) {
        const job = _workerJobs[e.data.id];
        if (!job) return;
        delete _workerJobs[e.data.id];
        if (e.data.error) job.reject(new Error(e.data.error));
        else job.resolve(e.data.result);
      };
      w.onerror = function () {
        _worker = false;
        Object.keys(_workerJobs).forEach(function (k) {
          _workerJobs[k].reject(new Error('Web Worker failed'));
          delete _workerJobs[k];
        });
      };
      _worker = w;
    } catch (e) {
      _worker = false;
    }
    return _worker || null;
  }

  function parseCSVOffThread(csvText, options) {
    const w = getParseWorker();
    if (!w) {
      return Promise.resolve(parseAndIngestCSV(csvText, options));
    }
    return new Promise(function (resolve, reject) {
      const id = ++_workerJobSeq;
      _workerJobs[id] = { resolve: resolve, reject: reject };
      w.postMessage({ id: id, csvText: csvText, options: options || {} });
    });
  }

  function buildSheetUrls(sheetId, gid) {
    const base = 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(sheetId);
    const g = encodeURIComponent(gid != null && gid !== '' ? String(gid) : '0');
    const cb = '&_cb=' + Date.now();
    return [
      base + '/gviz/tq?tqx=out:csv&headers=1&gid=' + g + cb,
      base + '/export?format=csv&gid=' + g + cb
    ];
  }

  async function fetchSheetCSV(sheetId, gid, timeoutMs) {
    const urls = buildSheetUrls(sheetId, gid);
    let lastErr = null;
    for (let i = 0; i < urls.length; i++) {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(function () { controller.abort(); }, timeoutMs || 45000) : null;
      try {
        const res = await fetch(urls[i], {
          cache: 'no-store',
          signal: controller ? controller.signal : undefined
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const text = await res.text();
        if (/^\s*</.test(text)) throw new Error('Google Sheets returned an HTML sign-in/error page instead of CSV');
        if (text.trim().length > 20) return text;
      } catch (e) {
        lastErr = e;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
    throw lastErr || new Error('Failed to fetch Google Sheet CSV');
  }

  let _inMemory = null;
  let _inflight = null;

  /**
   * Browser Stale-While-Revalidate (SWR) loader:
   *  - Returns cached IndexedDB dataset immediately via onData(payload, { fromCache: true })
   *  - Revalidates in background if stale or force === true
   */
  async function loadWithSWR(options) {
    const opts = options || {};
    const cfg = (typeof window !== 'undefined' && window.APP_CONFIG) ? window.APP_CONFIG : {};
    const sheetId = opts.sheetId || cfg.SHEET_ID || '1UUz2m5wR-L3QEEPxGVj-YXjM3ctQK_XWaqkGg7CdMtc';
    const gid = (opts.gid !== undefined && opts.gid !== null && opts.gid !== '') ? String(opts.gid) : ((cfg.SHEET_GID !== undefined && cfg.SHEET_GID !== null && cfg.SHEET_GID !== '') ? String(cfg.SHEET_GID) : '0');
    const ttlMs = (opts.ttlSeconds || cfg.CACHE_TTL_SECONDS || 90) * 1000;
    const defaultWindowDays = opts.defaultWindowDays || cfg.DEFAULT_WINDOW_DAYS || 7;
    const force = Boolean(opts.force);
    const onData = typeof opts.onData === 'function' ? opts.onData : function () {};

    // 1. Instant memory or IndexedDB hit
    let cached = _inMemory;
    if (!cached || cached.sheetId !== sheetId || cached.gid !== gid) {
      const fromIdb = await idbRead(IDB_KEY);
      if (fromIdb && fromIdb.version === SCHEMA_VERSION && fromIdb.sheetId === sheetId && fromIdb.gid === gid && Array.isArray(fromIdb.canonicalTable)) {
        cached = fromIdb;
        _inMemory = cached;
      }
    }

    if (cached) {
      onData(cached, { fromCache: true, stale: (Date.now() - cached.syncedAt) > ttlMs });
      if (!force && (Date.now() - cached.syncedAt) <= ttlMs) {
        return cached;
      }
    }

    // 2. Deduplicated background revalidation
    if (_inflight) return _inflight;

    _inflight = (async function () {
      const csvText = await fetchSheetCSV(sheetId, gid, opts.timeoutMs || 45000);
      const csvHash = simpleHash(csvText);

      if (!force && cached && cached.csvHash === csvHash) {
        cached.syncedAt = Date.now();
        _inMemory = cached;
        idbWrite(IDB_KEY, cached);
        onData(cached, { fromCache: false, unchanged: true });
        return cached;
      }

      const parsed = await parseCSVOffThread(csvText, { defaultWindowDays: defaultWindowDays });
      const payload = {
        version: SCHEMA_VERSION,
        sheetId: sheetId,
        gid: gid,
        syncedAt: Date.now(),
        csvHash: csvHash,
        records: parsed.records,
        canonicalTable: parsed.canonicalTable,
        summary: parsed.summary
      };

      _inMemory = payload;
      // Keep IndexedDB payload lean for 136k+ row sheets (avoid duplicating records + canonicalTable)
      idbWrite(IDB_KEY, {
        version: payload.version,
        sheetId: payload.sheetId,
        gid: payload.gid,
        syncedAt: payload.syncedAt,
        csvHash: payload.csvHash,
        canonicalTable: payload.canonicalTable,
        summary: payload.summary
      });
      onData(payload, { fromCache: false, unchanged: false });
      return payload;
    })();

    try {
      return await _inflight;
    } finally {
      _inflight = null;
    }
  }

  return {
    SCHEMA_VERSION: SCHEMA_VERSION,
    COL: COL,
    CANONICAL_HEADERS: CANONICAL_HEADERS,
    parseMixedTimestamp: parseMixedTimestamp,
    normalizeShift: normalizeShift,
    normalizeTaskStatus: normalizeTaskStatus,
    normalizeModality: normalizeModality,
    normalizeFpQa: normalizeFpQa,
    parseCSVFast: parseCSVFast,
    mapRowByIndex: mapRowByIndex,
    recordToCanonicalRow: recordToCanonicalRow,
    computeAggregations: computeAggregations,
    ingestRawRows: ingestRawRows,
    parseAndIngestCSV: parseAndIngestCSV,
    queryTasks: queryTasks,
    simpleHash: simpleHash,
    formatLastSynced: formatLastSynced,
    buildSheetUrls: buildSheetUrls,
    fetchSheetCSV: fetchSheetCSV,
    loadWithSWR: loadWithSWR,
    getCachedState: function () { return _inMemory; }
  };
});
