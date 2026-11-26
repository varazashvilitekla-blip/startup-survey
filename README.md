# startup-survey

Custom survey form → Vercel serverless function → Google Apps Script → Google Sheets.

- `index.html` — the questionnaire (branching A → B / C / E → D)
- `api/submit.js` — Vercel function: validates the response and forwards it to Apps Script
- `apps-script/Code.gs` — Apps Script web app that writes rows to the Sheet

Vercel env vars: `APPS_SCRIPT_URL`, `SHARED_SECRET` (same value as the Apps Script property `SHARED_SECRET`).
