/**
 * METI Task Tracker — Zero-Database High-Performance Local & API Server
 *
 * Serves static dashboard assets AND provides Stale-While-Revalidate (SWR)
 * Google Sheets API endpoints with pre-aggregation & server-side pagination.
 *
 * Ingestion modes (zero database required):
 *  1. Google Sheets API v4 via Service Account (when GOOGLE_SERVICE_ACCOUNT_EMAIL & GOOGLE_PRIVATE_KEY are set in .env)
 *  2. Fast public CSV / gviz/tq export fallback (when sheet is shared view-only)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const SheetsDataService = require('./sheets-data-service.js');

// Load .env if present (zero external dependencies)
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

const PORT = parseInt(process.env.PORT || '3000', 10);
const SHEET_ID = process.env.GOOGLE_SHEET_ID || '1dzi5qNM9TC0wWCdph0o628VV1h1RlMdUCfgfxuxAMEw';
const SHEET_GID = process.env.GOOGLE_SHEET_GID || '1394210016';
const SHEET_TAB_NAME = process.env.GOOGLE_SHEET_TAB_NAME || 'Form Responses ';
const SA_EMAIL = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '';
const SA_KEY = (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
const CACHE_TTL_SEC = parseInt(process.env.CACHE_TTL_SECONDS || '90', 10);
const CACHE_STALE_SEC = parseInt(process.env.CACHE_STALE_SECONDS || '300', 10);
const DEFAULT_WINDOW_DAYS = parseInt(process.env.DEFAULT_WINDOW_DAYS || '7', 10);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8'
};

// ============================================================================
// Google Sheets API v4 Service Account JWT Token Helper (Zero Dependencies)
// ============================================================================
let _oauthToken = null;
let _oauthExpiresAt = 0;

function base64Url(input) {
  return Buffer.from(input).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function getGoogleAccessToken() {
  if (!SA_EMAIL || !SA_KEY) return null;
  if (_oauthToken && Date.now() < _oauthExpiresAt - 60000) return _oauthToken;

  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64Url(JSON.stringify({
    iss: SA_EMAIL,
    scope: 'https://www.googleapis.com/auth/spreadsheets.readonly',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  }));

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(header + '.' + claim);
  const signature = signer.sign(SA_KEY, 'base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  const jwt = header + '.' + claim + '.' + signature;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=' + encodeURIComponent(jwt)
  });
  if (!res.ok) throw new Error('Google OAuth token exchange failed: HTTP ' + res.status);
  const data = await res.json();
  _oauthToken = data.access_token;
  _oauthExpiresAt = Date.now() + ((data.expires_in || 3600) * 1000);
  return _oauthToken;
}

async function fetchViaSheetsApiV4() {
  const token = await getGoogleAccessToken();
  if (!token) return null;

  const authHeaders = { Authorization: 'Bearer ' + token };

  // Resolve exact tab title by GID first (handles trailing spaces like "Form Responses ")
  let resolvedTab = SHEET_TAB_NAME;
  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(SHEET_ID)}?fields=sheets.properties(sheetId,title)`,
    { headers: authHeaders }
  );
  if (metaRes.ok) {
    const meta = await metaRes.json();
    const sheets = meta.sheets || [];
    const byGid = sheets.find(s => String(s.properties && s.properties.sheetId) === String(SHEET_GID));
    const byName = sheets.find(s => s.properties && s.properties.title.trim().toLowerCase() === SHEET_TAB_NAME.trim().toLowerCase());
    if (byGid) resolvedTab = byGid.properties.title;
    else if (byName) resolvedTab = byName.properties.title;
  }

  const range = `'${resolvedTab.replace(/'/g, "''")}'!A:T`;
  const valRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(SHEET_ID)}/values/${encodeURIComponent(range)}?majorDimension=ROWS`,
    { headers: authHeaders }
  );
  if (!valRes.ok) throw new Error('Sheets API v4 values fetch failed: HTTP ' + valRes.status);
  const json = await valRes.json();
  return SheetsDataService.ingestRawRows(json.values || [], { defaultWindowDays: DEFAULT_WINDOW_DAYS });
}

// ============================================================================
// Server-Side In-Memory Stale-While-Revalidate (SWR) Cache
// ============================================================================
let _cache = null;
let _refreshPromise = null;

async function fetchFreshDataset() {
  const start = Date.now();
  let parsed = null;
  let sourceMode = 'csv_export';

  if (SA_EMAIL && SA_KEY) {
    try {
      parsed = await fetchViaSheetsApiV4();
      sourceMode = 'sheets_api_v4';
    } catch (err) {
      console.warn('[SheetsService] API v4 failed, falling back to CSV export:', err.message);
    }
  }

  if (!parsed) {
    const csv = await SheetsDataService.fetchSheetCSV(SHEET_ID, SHEET_GID, 45000);
    parsed = SheetsDataService.parseAndIngestCSV(csv, { defaultWindowDays: DEFAULT_WINDOW_DAYS });
    sourceMode = 'csv_export';
  }

  const dataset = {
    syncedAt: Date.now(),
    loadTimeMs: Date.now() - start,
    sourceMode: sourceMode,
    sheetId: SHEET_ID,
    gid: SHEET_GID,
    records: parsed.records,
    summary: parsed.summary
  };
  _cache = dataset;
  return dataset;
}

async function getDatasetSWR(forceRefresh) {
  const now = Date.now();
  const ttlMs = CACHE_TTL_SEC * 1000;

  if (!forceRefresh && _cache) {
    const ageMs = now - _cache.syncedAt;
    if (ageMs <= ttlMs) {
      return { data: _cache, cacheStatus: 'HIT' };
    }
    // Stale-While-Revalidate: serve stale immediately, refresh in background
    if (!_refreshPromise) {
      _refreshPromise = fetchFreshDataset().catch(e => {
        console.error('[SWR Background Revalidation Error]', e.message);
      }).finally(() => { _refreshPromise = null; });
    }
    return { data: _cache, cacheStatus: 'STALE' };
  }

  if (!_refreshPromise) {
    _refreshPromise = fetchFreshDataset().finally(() => { _refreshPromise = null; });
  }
  const fresh = await _refreshPromise;
  return { data: fresh, cacheStatus: forceRefresh ? 'REFRESHED' : 'MISS' };
}

function sendJson(res, status, obj, cacheHeader) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': cacheHeader || `s-maxage=${CACHE_TTL_SEC}, stale-while-revalidate=${CACHE_STALE_SEC}`,
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url, `http://localhost:${PORT}`);
    const pathname = urlObj.pathname;

    // API Routes (Zero DB — Direct Google Sheets with SWR Cache)
    if (pathname === '/api/sheets/health') {
      return sendJson(res, 200, {
        status: 'ok',
        mode: SA_EMAIL && SA_KEY ? 'sheets_api_v4' : 'csv_export',
        sheetId: SHEET_ID,
        gid: SHEET_GID,
        cached: Boolean(_cache),
        totalTasks: _cache ? _cache.summary.totalTasks : 0,
        lastSyncedAt: _cache ? _cache.syncedAt : null
      }, 'no-store');
    }

    if (pathname === '/api/sheets/refresh' && req.method === 'POST') {
      const { data } = await getDatasetSWR(true);
      return sendJson(res, 200, {
        ok: true,
        syncedAt: data.syncedAt,
        loadTimeMs: data.loadTimeMs,
        totalTasks: data.summary.totalTasks
      }, 'no-store');
    }

    if (pathname === '/api/sheets/summary') {
      const force = urlObj.searchParams.get('refresh') === '1';
      const { data, cacheStatus } = await getDatasetSWR(force);
      const from = urlObj.searchParams.get('from') || '';
      const to = urlObj.searchParams.get('to') || '';
      const date = urlObj.searchParams.get('date') || '';

      let summary = data.summary;
      if (date || from || to) {
        const subset = data.records.filter(r => {
          if (date) return r.isoDate === date;
          if (from && r.isoDate < from) return false;
          if (to && r.isoDate > to) return false;
          return true;
        });
        summary = SheetsDataService.computeAggregations(subset, DEFAULT_WINDOW_DAYS);
      }

      res.setHeader('X-Cache', cacheStatus);
      return sendJson(res, 200, {
        syncedAt: data.syncedAt,
        sourceMode: data.sourceMode,
        loadTimeMs: data.loadTimeMs,
        summary: summary
      });
    }

    if (pathname === '/api/sheets/tasks') {
      const { data, cacheStatus } = await getDatasetSWR(false);
      const q = {};
      urlObj.searchParams.forEach((v, k) => { q[k] = v; });
      const result = SheetsDataService.queryTasks(data.records, q);
      res.setHeader('X-Cache', cacheStatus);
      return sendJson(res, 200, {
        syncedAt: data.syncedAt,
        ...result
      });
    }

    // Static file server
    const relPath = pathname === '/' ? '/dashboard.html' : decodeURIComponent(pathname);
    const safePath = path.normalize(path.join(__dirname, relPath));
    if (!safePath.startsWith(__dirname)) {
      res.writeHead(403);
      return res.end('Forbidden');
    }

    if (!fs.existsSync(safePath) || fs.statSync(safePath).isDirectory()) {
      res.writeHead(404);
      return res.end('Not Found');
    }

    const ext = path.extname(safePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(safePath).pipe(res);
  } catch (err) {
    console.error('[Server Error]', err);
    sendJson(res, 500, { error: err.message || 'Internal Server Error' }, 'no-store');
  }
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`METI Task Tracker (Zero-DB Google Sheets Mode) running at http://localhost:${PORT}/dashboard.html`);
    console.log(`Sheet ID: ${SHEET_ID} | GID: ${SHEET_GID} | Cache TTL: ${CACHE_TTL_SEC}s`);
  });
}

module.exports = { server, getDatasetSWR };
