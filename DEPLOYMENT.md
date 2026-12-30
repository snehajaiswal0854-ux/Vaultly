# Vaultly Deployment Guide

This guide explains how to deploy Vaultly as two separate Vercel projects: one for the backend API and one for the frontend web app.

## Overview

- Backend project root: `server/`
- Frontend project root: `client/`
- Database: MongoDB Atlas
- File storage: Cloudinary private authenticated assets
- Email: SMTP (optional)

Never commit `.env` files or secret values.

## Backend Vercel project

### Project settings

- Root directory: `server`
- Framework preset: Other
- Install command: `npm install`
- Build command: (none)
- Output directory: (none)
- Node.js version: 26.x
- Configuration file: `server/vercel.json`

The file `server/vercel.json` routes every request to `server/api/index.js`, sets a 60-second maximum duration and 1024 MB memory for the function, and schedules the daily cleanup cron.

### Required environment variables

Set these in the Vercel backend project:

- `NODE_ENV=production`
- `MONGODB_URI` — MongoDB Atlas connection string
- `JWT_SECRET` — at least 32 random characters
- `CLIENT_URL` — exact frontend origin, for example `https://vaultly.vercel.app` (no trailing slash)
- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`

### Recommended environment variables

- `TRUST_PROXY=1` — Vercel sits in front of the API, so rate limits must use the real visitor IP
- `CRON_SECRET` — long random string used to authorize the cleanup endpoint
- `CLOUDINARY_FOLDER` — defaults to `vaultly`
- `DEFAULT_STORAGE_LIMIT_BYTES` — defaults to 5 GB
- `MAX_FILE_SIZE_BYTES` — defaults to 50 MB; do not lower below the required 50 MB
- `TRASH_RETENTION_DAYS` — defaults to 30
- `JWT_EXPIRES_IN` — defaults to `7d`
- `SHARE_GRANT_TTL_SECONDS` — defaults to 3600
- `CSP_CONNECT_SRC` — extra origins for the API's own `Content-Security-Policy` `connect-src`. The frontend host sets its own headers.

### Cleanup safety variables (optional, fail-closed)

Cleanup and reconciliation do nothing unless the server is in production and all of these values match. Leave them unset to keep every cleanup action disabled.

- `CLEANUP_ALLOW_WRITES=true` — explicit permission for trash purge and storage reconciliation to write
- `CLEANUP_EXPECTED_DB_NAME` — the exact MongoDB database name (for example `vaultly`); the running database name must match
- `CLEANUP_EXPECTED_FOLDER` — the exact `CLOUDINARY_FOLDER` value (for example `vaultly`)
- `CLEANUP_ABANDONED_DRY_RUN=false` — required before abandoned-upload cleanup may delete anything; the default (`true`) lists and counts old unreferenced assets only

Keep cleanup disabled unless you have confirmed the database name and folder. Never enable these values for testing, and never run cleanup against production as a test.

### SMTP (optional)

SMTP is not configured in production. The share dialog therefore has no email fields and offers Copy Link only. SMTP is still used for password-reset emails and the backend share-email endpoint (`POST /api/shares/:id/send`). Set these only if you want real email delivery:

- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_SECURE`
- `SMTP_USER`
- `SMTP_PASS`
- `SMTP_FROM` (preferred) or `EMAIL_FROM` (backward compatible)

If SMTP is not configured, emails are printed to the server log and `/api/health` reports `"email": "console"`.

### Backend notes

- Cloudinary is required in production. The server refuses to start without Cloudinary credentials, so production cannot fall back to local disk storage.
- MongoDB is required in production. The in-memory database is development only.
- The cleanup endpoint is `GET /api/internal/cleanup`. Vercel Cron calls it daily at 03:00 UTC.
- If `CRON_SECRET` is set, Vercel Cron sends it as `Authorization: Bearer <CRON_SECRET>`. You can also call the endpoint manually with the `x-cron-secret` header or `Authorization: Bearer <CRON_SECRET>`. Query parameters are not accepted for the secret.
- In production, an unset `CRON_SECRET` leaves the endpoint closed.
- Both internal endpoints are fail-closed. Unless `CLEANUP_ALLOW_WRITES=true` and the database and folder names match `CLEANUP_EXPECTED_DB_NAME` and `CLEANUP_EXPECTED_FOLDER`, they return `skipped: true` and change nothing.
- Abandoned-upload cleanup never deletes an asset that any file record references (including trashed files). It also aborts if more than 25 candidates are found or if the confirmed database has no Cloudinary file records. With `CLEANUP_ABANDONED_DRY_RUN` unset or `true`, it reports candidates without deleting.
- Without these variables, the daily cron still runs but skips destructive work. Set them in Vercel only after checking the database name and Cloudinary folder.
- Sharing in the UI: the Shared links page shows each link's file name, URL, creation date, expiry, password status, status and download count. Copy Link copies the canonical public URL with a clipboard fallback and shows success only after copying works. Revoke asks for confirmation, immediately stops the link and old grants, and keeps the file. Delete asks for confirmation and removes only that share record; the token then returns `404 SHARE_NOT_FOUND`, and the file, asset and other links stay. A revoked link cannot become active again; an expired link can be given a new expiry.

### Supported files

- Maximum size: 50 MB per file (`MAX_FILE_SIZE_BYTES=52428800`).
- 20 extensions: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, JPG, JPEG, PNG, GIF, WEBP, ZIP, TXT, MD, CSV, JSON, MP4, MP3, WAV.
- Not supported: RTF, SVG, MOV, WEBM, MKV, RAR, 7Z.
- Preview: PDF, DOCX, images, text (first 200 KB), video and audio. Other types show a clear message and keep the download button.
- PDF and ZIP delivery needs the Cloudinary account setting described under Cloudinary above.

## Frontend Vercel project

### Project settings

- Root directory: `client`
- Framework preset: Vite
- Install command: `npm install`
- Build command: `npm run build`
- Output directory: `dist`
- Configuration file: `client/vercel.json`

The file `client/vercel.json` rewrites every path to `index.html` so client-side routes such as `/share/:token` and `/dashboard` work on refresh.

### Required environment variable

- `VITE_API_URL=https://<backend-project-domain>` — origin of the backend API, with no trailing slash

### Frontend notes

- Leave `VITE_API_URL` empty only when the API is served from the same origin as the frontend.
- Do not put any secret in a `VITE_` variable. Only the public API origin belongs there.
- The frontend calls the API at `${VITE_API_URL}/api`.

## Connecting frontend and backend

1. Deploy the backend project first and note its domain, for example `https://vaultly-api.vercel.app`.
2. Set `VITE_API_URL=https://vaultly-api.vercel.app` in the frontend project.
3. Set `CLIENT_URL=https://vaultly-frontend.vercel.app` in the backend project, using the exact frontend origin.
4. Redeploy both projects so the new values take effect.

`CLIENT_URL` is the only browser origin allowed to call the API in production. It must match the frontend origin exactly, including `https://` and with no trailing slash.

## MongoDB Atlas

1. Create a cluster in MongoDB Atlas.
2. Create a database user with read and write access.
3. Add `0.0.0.0/0` (or your Vercel egress IPs) to Network Access.
4. Copy the connection string and add the database name, for example `mongodb+srv://user:password@cluster.mongodb.net/vaultly?retryWrites=true&w=majority`.
5. Set it as `MONGODB_URI` in the backend project.
6. Confirm with `GET /api/health` after deploy: `database` should read `MongoDB`.

## Cloudinary

1. Create a Cloudinary account and open the Console.
2. Copy the Cloud name, API key and API secret.
3. Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` in the backend project.
4. Confirm with `GET /api/health` after deploy: `storage` should read `cloudinary`.

Files are stored as private `authenticated` assets. Downloads and previews are streamed through the API; storage keys and credentials never reach the browser.

**Important account setting:** on a free Cloudinary plan, delivery of PDF and ZIP files is blocked by default. In the Cloudinary Console open **Settings → Security** and turn on **"Allow delivery of PDF and ZIP files"**. Without this setting, PDF and ZIP uploads fail at the finalize step. Vaultly shows a clear message that names this setting when delivery is blocked. CDN caching of the blocked response can last a short time after the setting is changed.

## Variables that must never reach the browser

Never expose these in any `VITE_` variable or in frontend code:

- `MONGODB_URI`
- `JWT_SECRET`
- `SHARE_GRANT_SECRET`
- `CLOUDINARY_API_SECRET`
- `SMTP_PASS`
- `CRON_SECRET`

Only `VITE_API_URL` is a frontend variable, and it holds a public origin only.

## CORS and CSP

- CORS allows only the origin in `CLIENT_URL` in production, plus localhost origins in development.
- If the frontend and API are on different origins, add the API origin to `CSP_CONNECT_SRC` when you enforce a Content Security Policy on the frontend host.
- The backend sends a strict Content Security Policy. When the frontend is hosted separately, replicate the security headers on the frontend host.

## Health check

After deployment, check:

```
GET https://<backend-project-domain>/api/health
```

Expected response:

```json
{
  "status": "ok",
  "service": "vaultly-api",
  "database": "MongoDB",
  "storage": "cloudinary",
  "email": "smtp",
  "time": "..."
}
```

`email` is `"console"` when SMTP is not configured.

## Notes

- Maximum upload size is 50 MB per file. Direct-to-Cloudinary uploads are used in production to avoid Vercel request body limits; the multipart endpoint remains for local development.
- Vercel Hobby functions have a 60-second maximum duration. Very large uploads or slow connections may need a higher plan.
- Cleanup runs daily only when the cleanup safety variables above are set. It permanently removes trash older than `TRASH_RETENTION_DAYS`.
- `GET /api/internal/reconcile-storage` recalculates each user's storage total from retained file records, including trash. It requires `CRON_SECRET` and the cleanup safety variables.
- Isolated tests: `cd server && npm test` uses an in-memory database and a mocked Cloudinary store. It never reads production credentials or calls Cloudinary.
- Commit, push and deploy only with the owner's approval.