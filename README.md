# METI Task Tracker — Zero-Database High-Performance Analytics Dashboard

A blazing-fast, **zero-database** operations and analytics dashboard powered directly by **Google Sheets** as the single source of truth (`Form Responses `, target tab GID `1394210016`).

---

## Architecture Highlights

1. **Zero Database Layer**: All SQLite / Turso / D1 / ORM dependencies, migrations, and backend DB scripts have been completely removed.
2. **Strict Column-Index Mapping (`0..19`) in `sheets-data-service.js`**:
   - Never parses by header name (immune to trailing spaces and duplicate Submit/Skip column titles).
   - Coalesces **Submit (`H–L`, indices `7..11`)** and **Skip (`M–Q`, indices `12..16`)** branches into one unified task record without losing `modality`, `queueName`, `taskLink`, or `numberOfObjects`.
   - Handles mixed date formats (`M/D/YYYY H:mm:ss`, `DD/MM/YYYY HH:mm:ss`, and `YYYY-MM-DD HH:mm:ss`).
3. **Sub-Second Performance on 63,000+ Rows**:
   - **Browser Mode (GitHub Pages)**: IndexedDB **Stale-While-Revalidate (SWR)** cache (`< 50ms` repeat load) + inline **Web Worker** for off-thread CSV parsing & aggregation so the UI never freezes.
   - **Node Server Mode (`npm start`)**: In-memory SWR cache with `Cache-Control: s-maxage=90, stale-while-revalidate=300`, pre-aggregated `/api/sheets/summary`, and server-side paginated `/api/sheets/tasks`.
   - **Smart Default Window**: Defaults to the **Last 7 Days** of available data with one-click presets (`Last 7 Days`, `Today`, `Yesterday`, `All`) and custom date range pickers.
   - **Manual Refresh & Sync Indicator**: Non-blocking `"Refresh Data"` button + `"Last synced: X min ago"` live indicator.
   - **Paginated Tasks Table**: 50–100 rows per page with 200ms debounced search and filter controls.

---

## Quick Start

### Option A: Local Node Server (with optional Private Sheet API v4 support)
```bash
cp .env.example .env
# Edit .env with GOOGLE_SHEET_ID, GOOGLE_SHEET_GID, and optional Service Account credentials
npm start
# Open http://localhost:3000/dashboard.html#gm-report
```

### Option B: Pure Static / GitHub Pages (View-Only Shared Sheet)
Edit `config.js` (copied from `config.example.js`) and set `SHEET_ID` and `SHEET_GID`:
```js
window.APP_CONFIG = {
  SHEETS_API_BASE: "",
  SHEET_ID: "1dzi5qNM9TC0wWCdph0o628VV1h1RlMdUCfgfxuxAMEw",
  SHEET_GID: "1394210016",
  SHEET_NAME: "Form Responses ",
  CACHE_TTL_SECONDS: 90,
  DEFAULT_WINDOW_DAYS: 7
};
```

---

## Environment Variables (`.env`)

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `PORT` | No | `3000` | Local HTTP server port |
| `GOOGLE_SHEET_ID` | Yes | `1dzi5qNM9TC0wWCdph0o628VV1h1RlMdUCfgfxuxAMEw` | Target Google Sheet ID |
| `GOOGLE_SHEET_GID` | Yes | `1394210016` | Target tab GID (`Form Responses `) |
| `GOOGLE_SHEET_TAB_NAME` | No | `"Form Responses "` | Fallback tab name (resolved by GID first) |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | Private only | `""` | Service Account email for Google Sheets API v4 |
| `GOOGLE_PRIVATE_KEY` | Private only | `""` | Service Account RSA private key (`\n` escaped) |
| `CACHE_TTL_SECONDS` | No | `90` | SWR fresh cache duration in seconds |
| `CACHE_STALE_SECONDS` | No | `300` | SWR stale-while-revalidate window in seconds |
| `DEFAULT_WINDOW_DAYS` | No | `7` | Default recent days window on initial load |

---

## Testing & Verification

```bash
npm test
# Runs:
# 1. test/sheets_data_service.test.js (Submit/Skip index mapping, mixed dates, pagination, 63k-row benchmark)
# 2. scripts/test_all_pages.js (All 9 analytics views + employee drilldown modal)
```
