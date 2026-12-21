/**
 * Runtime configuration example (copy to config.js for browser/GitHub Pages deployment)
 * Single source of truth: Google Sheets (zero database layer)
 */
window.APP_CONFIG = {
  // Leave empty ("") for pure client-side IndexedDB + Web Worker mode (GitHub Pages)
  // Or set to "/api/sheets" when serving via `npm start` (server.js with SWR API cache)
  SHEETS_API_BASE: "",
  GAS_WEBAPP_URL: "",
  SHEET_ID: "1UUz2m5wR-L3QEEPxGVj-YXjM3ctQK_XWaqkGg7CdMtc",
  SHEET_GID: "0",
  SHEET_NAME: "NEW Data Base",
  CACHE_TTL_SECONDS: 90,
  DEFAULT_WINDOW_DAYS: 7
};
