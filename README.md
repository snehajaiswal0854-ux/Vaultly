# Vaultly — Secure File Sharing Web App

Vaultly is a full-stack file sharing and cloud storage web app built with React, Node.js, Express, MongoDB Atlas and Cloudinary. Every user gets a private file library, a dashboard with real storage statistics, and share links that can expire, require a password, or be revoked at any time. Uploaded files are checked by their actual content and type before storage, and every download is streamed through an access-checked API. Storage keys and cloud credentials never reach the browser.

- **Live app:** https://vaultly-alpha-brown.vercel.app
- **API:** https://vaultly-api2.vercel.app/api/health
- **Repository:** https://github.com/snehajaiswal0854-ux/Vaultly

The interface uses a calm editorial design system: warm paper background, deep green ink, lime accents, **Manrope** for UI text and **Instrument Serif** italic for display accents. It is responsive, with loading skeletons, empty states, toasts, confirmation dialogs and keyboard-accessible dialogs.

---

## 1. Project overview

Vaultly is an internship project on the topic **File Sharing Web App**. It covers the full lifecycle of a shared file: sign in, upload, validate, store privately, preview, share with rules, download, track, move to Trash, restore, and permanently delete.

## 2. Problem statement

Sending files through chat or email exposes them to anyone who gets the message, leaves no record of who downloaded them, and gives the sender no control after the file leaves their hands. People need a simple place to keep files private, share them with a link that can stop working, and see what is happening with their files. Vaultly solves this with private storage, signed access through the API, and share links with expiry and password protection.

## 3. Main objectives

1. Implement a file upload system with real validation.
2. Store files in private cloud storage (Cloudinary).
3. Generate shareable download links with expiry and optional password.
4. Build a file management dashboard with search, filters, sort, pagination and previews.
5. Add authentication and enforce ownership on every operation.
6. Keep storage usage accurate, including files in Trash.

## 4. Features

**Accounts and security**
- Register, sign in, sign out, forgot password and reset password flows.
- Passwords hashed with bcrypt (12 rounds); minimum 8 characters with a letter and a number.
- JWT sessions with a `tokenVersion` claim. Logout, password change and password reset end older sessions.
- Protected routes on the client and `requireAuth` on every private API route.
- Rate limits on sign-in, registration, password reset, share unlock, share email and the general API.
- Session tokens and share grants are signed with `HS256` and pinned to their scope.
- One user can never see, download, preview, rename, delete, share or restore another user's files. Every query filters by `owner: req.user._id`.

**Files**
- Upload queue with per-file progress, validation and cancel support (direct-to-Cloudinary in production).
- Supported types: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, JPG/JPEG, PNG, GIF, WEBP, ZIP, TXT, CSV, JSON, MD, MP4, MP3, WAV.
- Content-based validation with `file-type`: real bytes must match the extension. Renamed executables and mismatched MIME types are rejected.
- Grid and list views, search, type filters, sorting, pagination, rename, details and preview modal.
- In-app preview for images, PDF, video, audio, TXT/CSV/JSON/MD (first 200 KB) and DOCX (converted in the browser with Mammoth and sanitized with DOMPurify).
- Duplicate names in one library are auto-renamed, for example `notes (2).txt`.
- Per-user storage quota (5 GB by default). Files in Trash still count toward storage.

**Sharing**
- Share links with expiry: 1 day, 7 days, 30 days, never, or a custom date and time (minimum 5 minutes ahead, maximum 5 years).
- Optional password protection (at least 6 characters, hashed with bcrypt).
- Copy Link button on every shared link in the Shared links page and in the create-link dialog. It copies the canonical public share URL, uses a clipboard fallback, and shows success only after copying works.
- The share dialog has no email fields. Email delivery is unavailable in the UI because SMTP is not configured. Copy Link is the sharing method; backend email code remains for password resets and the share-email API.
- 32 random bytes (base64url) share tokens. Links can be copied, edited, revoked, deleted (share record only; the file stays) and tracked.
- Public share page shows file details and a safe preview, then downloads through the API.
- Preview and download need a short-lived grant JWT issued only after the share, expiry, revocation and password checks pass.
- Changing or removing a share password, or revoking the link, invalidates earlier grants.
- Download counter per link and per file, plus an activity feed.

**Trash**
- Soft delete moves files to Trash and immediately revokes all of their share links.
- Restore from Trash within 30 days. Restoring does not reactivate revoked links.
- Delete forever or Empty Trash to free storage immediately.
- A fail-closed cleanup job removes Trash items past the retention window and reconciles storage only when the cleanup safety variables are set.

**Dashboard, activity and settings**
- Live stats: total files, storage used/available, files added in the last 7 days, active links, total downloads.
- Storage donut chart and file-type bar chart built with Recharts from real database data.
- Recent files and recent activity lists.
- Activity page grouped by day, with pagination.
- Settings: update profile name, change password and view storage plan usage.

## 5. Technologies used

| Layer | Tools |
| --- | --- |
| Frontend | React 19, Vite 8, Tailwind CSS 4, Framer Motion, Lucide React, React Router 6, Axios, React Hot Toast, Recharts, Mammoth, DOMPurify |
| Backend | Node.js 26.x, Express 4, Mongoose 8, jsonwebtoken, bcryptjs, Multer 2, Zod 3, Helmet, CORS, express-rate-limit, file-type |
| Database | MongoDB Atlas (in-memory MongoDB is a development-only fallback) |
| Storage | Cloudinary private `authenticated` assets, or private local disk (`server/storage/`) in development |
| Email | Nodemailer over SMTP (console output in development when SMTP is not configured) |
| Hosting | Vercel (separate frontend and backend projects) |

## 6. Frontend and backend architecture

![Vaultly architecture diagram](docs/architecture.svg)

| Part | Folder | Responsibility |
| --- | --- | --- |
| Frontend | `client/` | React + Vite single-page app. Pages: landing, sign-in/register/reset, dashboard, My files, Shared links, Trash, Activity, Settings, public share page, 404. |
| Backend | `server/` | Express REST API running as a Vercel serverless function (`server/api/index.js`). Accounts, upload signatures and finalize, file delivery, sharing, storage, email and cleanup jobs. |

In production the two parts are separate Vercel projects on different origins:

- The frontend is built with `VITE_API_URL=https://vaultly-api2.vercel.app` and calls `${VITE_API_URL}/api`.
- The backend allows only the `CLIENT_URL` origin through CORS (`https://vaultly-alpha-brown.vercel.app`).
- Every frontend route is rewritten to `index.html` (`client/vercel.json`), so refreshing `/share/:token` or `/dashboard` works.
- The backend routes every path to `api/index.js` (`server/vercel.json`), with a 60-second function limit, 1024 MB memory and one daily cron job.

## 7. Database and cloud storage integration

**MongoDB Atlas** stores user accounts, file metadata, share links and activity records. Models live in `server/src/models/`:

- `User` — name, email, bcrypt hash, storage used/limit, `tokenVersion`, reset-token hash and expiry.
- `File` — owner, name, type, MIME, extension, preview kind, size, checksum, storage descriptor (`provider`, Cloudinary `key`, `resourceType`, `format`), download count, soft-delete fields and `purgeClaimedAt`.
  - Unique storage key index.
  - Partial unique index on active file name per owner (`isDeleted: false`).
- `ShareLink` — owner, file, token, optional password hash, access version, expiry, revocation time, download count, recipients.
- `Activity` — audit entries for uploads, downloads, shares, renames, deletes, restores, purges and password changes.

**Cloudinary** stores file bytes as private `authenticated` assets under `vaultly/<ownerId>/<random-uuid>`. The integration is in `server/src/services/storage.service.js` and the upload controllers in `server/src/controllers/files.controller.js`:

- Files are uploaded with `type: 'authenticated'` and `resource_type: 'auto'`.
- The server creates short-lived signed URLs only when it needs to read the bytes, and streams them through the API. The signed URL and the public ID never reach the browser.
- Permanent deletion destroys the Cloudinary asset.
- **Account setting:** on a free Cloudinary plan, PDF and ZIP delivery is blocked by default. Enable **Settings → Security → "Allow delivery of PDF and ZIP files"** in the Cloudinary Console. Without it, uploads of PDF/ZIP files fail at the finalize step, and Vaultly now shows a specific message that names this setting instead of a generic error.

**Local disk fallback:** when Cloudinary is not configured (development only), files are written to `server/storage/<ownerId>/<random>.<ext>` with owner-only permissions and streamed the same way.

## 8. Authentication and security

- Passwords: bcrypt, 12 rounds. Login timing is equalized for unknown emails with a dummy hash compare.
- Session JWT: `HS256`, issuer `vaultly`, 7-day default lifetime, claims `userId`, `tv` (token version) and `scope: 'auth'`. `requireAuth` checks the token, the scope, the user and the token version on every request.
- Reset tokens: 32 random bytes, stored only as a SHA-256 hash, valid for 30 minutes, single use. Password reset and password change bump `tokenVersion`.
- Share tokens: 32 random bytes, base64url. Share grants are separate short-lived JWTs (`scope: 'share_grant'`) bound to the share id, file id and access version.
- Ownership: every file, trash, share, dashboard and activity query includes the signed-in owner.
- Upload validation: extension allow-list, real content sniffing (`file-type`), declared MIME check, strict UTF-8 checks for text, JSON parse check, size limits. File names are cleaned of path parts and unsafe characters. Regex search input is escaped.
- Input validation: every body and query passes a Zod schema, which rejects operator objects such as `$ne`.
- Headers and CORS (Helmet): CSP in production (`script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, inline styles only where React and libraries need them), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, HSTS. Localhost origins are allowed only in development.
- File responses: `Content-Disposition` (RFC 5987), `Cache-Control: private, no-store`, `Accept-Ranges: bytes`.
- Error handling: production masks unexpected 5xx errors. User-facing `ApiError` messages (including the Cloudinary PDF/ZIP delivery message) are shown as written.
- Secrets: `.env` files are gitignored. The built client contains only the public API origin. `GET /api/health` and `GET /api/meta` expose labels and limits only.

## 9. File upload and download workflow

**Production upload (direct to Cloudinary, avoids Vercel body limits):**

1. The browser validates the extension and size locally.
2. `POST /api/files/upload-signature` checks the extension, size and remaining quota, then returns a Cloudinary API key, timestamp, signature, `public_id` and `type: 'authenticated'`. The API secret stays on the server.
3. The browser uploads the file directly to Cloudinary with those signed parameters and shows real progress.
4. `POST /api/files/upload-finalize` checks that the `public_id` belongs to the user's folder, reads the asset back from Cloudinary through a signed URL, verifies its size and real content, checks quota, atomically reserves storage and creates the MongoDB record. On any failure the uploaded asset is destroyed and the reservation is released, so failed uploads leave no records and no extra storage usage.
5. Duplicate active names get a numeric suffix instead of overwriting a file.

**Local development upload:** `POST /api/files` accepts the multipart file with Multer memory storage, validates it, and calls the same storage service. The frontend uses this path when `VITE_API_URL` is empty.

**Preview and download:** `GET /api/files/:id/preview` and `/download` find the file with `owner: req.user._id`, build a signed Cloudinary URL on the server, fetch the bytes and stream them back with Range support. Preview is inline and does not count as a download. A completed full download increments the file's counter and logs an activity entry.

## 10. Sharing and expiry logic

Three separate concepts, not one:

| Concept | What it does | Where it is enforced |
| --- | --- | --- |
| **Share-link expiry** | A share link has `expiresAt` (or `null` = never). After that moment the link returns `410 SHARE_EXPIRED` for metadata, preview and download. The file itself is not deleted. | `share.service.js` (`computeExpiry`, `loadShareContext`, `shareStatus`) |
| **Trash retention** | A file moved to Trash keeps its share links revoked and stays restorable for 30 days (`TRASH_RETENTION_DAYS`). It keeps counting toward storage. After the window, the cleanup job permanently deletes it. | `trash.controller.js`, `cleanup.service.js` |
| **Permanent deletion** | "Delete forever" or "Empty Trash" removes the record, destroys the stored asset and releases storage immediately. | `trash.controller.js` |

How expiry works in code:

- Presets (`1d`, `7d`, `30d`) are computed with `Date.now() + preset` and stored as a UTC `Date` in MongoDB. Custom expiry takes an ISO timestamp from the browser (`new Date(localInput).toISOString()`), so the user's local time is converted to UTC before it is sent. All comparisons use the UTC instants, so time zones cannot change when a link expires.
- Custom expiry must be at least 5 minutes and at most 5 years in the future.
- Expired links are rejected even when a visitor holds an earlier grant. Revoked links return `410 SHARE_REVOKED`.
- The dashboard and Shared links page show `active`, `expired`, `revoked` and `unavailable` states from the same rules.
- Vaultly does **not** delete uploaded files automatically when a share link expires. Expiry applies to the link only. Deleting an original file is always an explicit owner action (Trash then permanent delete) or the Trash retention cleanup.

**Managing existing links:** The Shared links page shows each link's file name, URL, creation date, expiry, password status, status (Active, Expired, Revoked, or File removed) and download count. Actions:

- **Copy Link** copies the canonical public URL (the backend `url` field, for example `https://vaultly-alpha-brown.vercel.app/share/<token>`), so the link works in another browser or an incognito window. If the Clipboard API is blocked, a selected-text fallback runs. Success is shown only after the copy succeeds; a failure shows a clear error.
- **Edit settings** changes expiry or password. An expired link can be given a new expiry; a revoked link cannot be edited.
- **Revoke** asks for confirmation, immediately invalidates the link, bumps `accessVersion` so old grants fail, and shows the link as Revoked. The file stays in the library.
- **Delete** asks for confirmation and removes only that share record. The token then returns `404 SHARE_NOT_FOUND`, and never works again. The file record, Cloudinary asset and other share links are unchanged.

## 11. Local setup

Requirements: **Node.js 26.x** (the backend pins `engines.node` to `26.x`) and npm. No database installation is needed for a quick local run because development falls back to an in-memory MongoDB.

```bash
cd Vaultly
npm install            # root scripts (concurrently)
npm run install:all    # server and client dependencies
cp server/.env.example server/.env
```

For a quick local run the defaults are enough. At minimum, set a local `JWT_SECRET` (32+ characters are required in production). Leave `MONGODB_URI` and Cloudinary values empty to use the in-memory database and private local disk storage. **Do not point a local server at the production Cloudinary account and a different database**: cleanup jobs assume the Cloudinary folder and the database belong together. Cleanup is fail-closed: it is disabled outside production, needs explicit write permission, and checks the exact database name and Cloudinary folder before it deletes anything.

Run both apps together:

```bash
npm run dev
```

- API: `http://127.0.0.1:5050` (`nodemon src/index.js`)
- Web app: `http://127.0.0.1:5173` (Vite; `/api` is proxied to the API)

Or run them separately: `cd server && npm run dev`, and `cd client && npm run dev`.

Production-style local build:

```bash
npm run build     # builds client/ to client/dist
npm start         # API on 5050 also serves client/dist with SPA fallback
```

### Environment variables (server)

Copy `server/.env.example` to `server/.env`. Never commit `.env`.

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `NODE_ENV` | Yes (prod) | `development` | `production` enables strict checks and disables dev fallbacks. |
| `HOST` / `PORT` | No | `127.0.0.1` / `5050` | API bind address and port. |
| `CLIENT_URL` | Yes in practice | `http://127.0.0.1:5173` | Public web app URL used in share/reset links; the only CORS origin in production. |
| `MONGODB_URI` | Production: yes | empty | Atlas connection string; empty starts in-memory MongoDB in development only. |
| `JWT_SECRET` | Production: yes (32+ chars) | dev fallback | Signs session tokens. |
| `JWT_EXPIRES_IN` | No | `7d` | Session lifetime. |
| `SHARE_GRANT_SECRET` | No | derived from `JWT_SECRET` | Signs short-lived share grants. |
| `SHARE_GRANT_TTL_SECONDS` | No | `3600` (60–86400) | Share grant lifetime. |
| `DEFAULT_STORAGE_LIMIT_BYTES` | No | `5368709120` (5 GB) | Per-user quota. |
| `MAX_FILE_SIZE_BYTES` | No | `52428800` (50 MB) | Maximum upload size. |
| `TRASH_RETENTION_DAYS` | No | `30` | Days before Trash items are purged. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Production: yes | empty | Cloudinary credentials. |
| `CLOUDINARY_FOLDER` | No | `vaultly` | Root folder for stored assets. |
| `CRON_SECRET` | Recommended | empty | Authorizes `/api/internal/cleanup` and `/api/internal/reconcile-storage`. In production an unset secret keeps these endpoints closed. |
| `CLEANUP_ALLOW_WRITES` | No | `false` | Explicit opt-in for trash purge and storage reconciliation. |
| `CLEANUP_EXPECTED_DB_NAME` | No | empty | Exact MongoDB database name that cleanup must confirm before any write. |
| `CLEANUP_EXPECTED_FOLDER` | No | empty | Exact Cloudinary folder that cleanup must confirm before any write. |
| `CLEANUP_ABANDONED_DRY_RUN` | No | `true` | When `true`, abandoned-upload cleanup only counts candidates. Set to `false` to allow deletion of old unreferenced assets. |
| `TRUST_PROXY` | Recommended on Vercel | `1` in production, off in development | Trusted proxy hops for correct client IPs in rate limits. |
| `CSP_REPORT_ONLY` | No | `true` dev / `false` prod | Report-only or enforced CSP. |
| `CSP_CONNECT_SRC` | No | empty | Extra allowed `connect-src` origins. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (or `EMAIL_FROM`) | No | empty | Backend email delivery for password resets and the share-email API. SMTP is not configured in production, so the share dialog has no email fields. Without SMTP, emails go to the server console in development and are reported as not configured. |

Cleanup and reconciliation are fail-closed. They do nothing unless `NODE_ENV=production`, `CLEANUP_ALLOW_WRITES=true`, and `CLEANUP_EXPECTED_DB_NAME` and `CLEANUP_EXPECTED_FOLDER` match the running database and Cloudinary folder. Leave them disabled unless you have confirmed those values. Never run cleanup against production as a test.

Client variable (`client/.env`, optional locally; set in Vercel for production):

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | Public API origin with no trailing slash, for example `https://vaultly-api2.vercel.app`. Must contain no secrets. |

## 12. Deployment information

- **Frontend:** Vercel project rooted at `client/`, framework Vite, build `npm run build`, output `dist`, SPA rewrite to `/index.html`, `VITE_API_URL=https://vaultly-api2.vercel.app`.
- **Backend:** Vercel project rooted at `server/`, Node.js 26.x, all paths routed to `api/index.js`, daily cron `GET /api/internal/cleanup` at 03:00 UTC.
- **Backend environment (names only):** `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CRON_SECRET`, `TRUST_PROXY=1`, optional SMTP variables, optional cleanup safety variables (`CLEANUP_ALLOW_WRITES`, `CLEANUP_EXPECTED_DB_NAME`, `CLEANUP_EXPECTED_FOLDER`, `CLEANUP_ABANDONED_DRY_RUN`).
- **MongoDB Atlas:** database user with read/write access; Vercel egress allowed in Network Access.
- **Cloudinary:** private `authenticated` storage; enable **Settings → Security → "Allow delivery of PDF and ZIP files"** on free plans.

`DEPLOYMENT.md` has the step-by-step deployment guide. Health check: `GET https://vaultly-api2.vercel.app/api/health` returns `{"status":"ok","service":"vaultly-api","database":"MongoDB","storage":"cloudinary",...}`.

## 13. Screenshots

All images are screenshots of the running Vaultly app.

| Landing page | Dashboard |
| --- | --- |
| ![Vaultly landing page](docs/screenshots/landing.png) | ![Vaultly dashboard](docs/screenshots/dashboard.png) |

| Shared links | Public share page |
| --- | --- |
| ![Shared links management](docs/screenshots/shared-links.png) | ![Public share download page](docs/screenshots/public-share.png) |

---

## API reference (short)

Base URL: `/api`. Authenticated routes need `Authorization: Bearer <token>`. Errors use `{ "message": "...", "code": "MACHINE_CODE" }`.

| Area | Endpoints |
| --- | --- |
| Public | `GET /health`, `GET /meta` |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/logout`, `POST /auth/forgot-password`, `POST /auth/reset-password/:token`, `POST /auth/change-password`, `PATCH /auth/profile` |
| Files | `GET /files`, `POST /files` (multipart, dev), `POST /files/upload-signature`, `POST /files/upload-finalize`, `GET /files/:id`, `GET /files/:id/download`, `GET /files/:id/preview`, `PATCH /files/:id`, `DELETE /files/:id` |
| Trash | `GET /trash`, `POST /trash/:id/restore`, `DELETE /trash/:id`, `DELETE /trash` |
| Shares (owner) | `GET /shares`, `POST /shares`, `PATCH /shares/:id`, `POST /shares/:id/revoke`, `DELETE /shares/:id`, `POST /shares/:id/send` |
| Shares (public) | `GET /share/:token`, `POST /share/:token/verify`, `GET /share/:token/preview?grant=...`, `GET /share/:token/download?grant=...` |
| Insights | `GET /dashboard`, `GET /activity` |
| Internal | `GET /internal/cleanup`, `GET /internal/reconcile-storage` (require `CRON_SECRET`) |

## Verification status (2026-12-30)

What was actually run for this revision:

- **Isolated automated suite: 33 of 33 passed** (`cd server && npm test`). It runs the real Express app against an in-memory MongoDB database and a mocked Cloudinary store (fake cloud name, no network calls to Cloudinary, no production credentials). It covers all 20 declared extensions (upload, preview, Range, download counters, sharing, share delete), mismatched content and MIME rejection, unsupported formats, upload signature/finalize, duplicate and concurrent finalize, quota limits, cross-user isolation, revoke, password grants, expiry, share deletion, trash/restore/permanent delete, rename rules, private signed delivery, and fail-closed cleanup guards.
- **Earlier backend integration checks: 104 of 104 passed** (before the isolated suite; this run used the real Cloudinary account and led to the data-loss incident). A test script started the real Express app in-process with a temporary in-memory MongoDB and the real Cloudinary account, then exercised: registration, login, logout invalidation, invalid tokens, upload of PDF, DOCX, PNG, TXT and ZIP through the production path (signature → Cloudinary → finalize), preview bytes for each type, Range request for text preview, download counters (preview does not count), duplicate name auto-rename, rejected fake files with asset cleanup, unsupported extensions, quota rejection, dashboard and storage totals, share creation, 7-day and custom expiry (including past and under-5-minutes rejection), expired-link rejection for meta/preview/download, password-protected shares, wrong password, grant bound to one share, password change invalidating old grants, revoke, unknown token, tampered grant, full cross-user isolation (view, download, preview, rename, delete, share, revoke, edit, restore), soft delete revoking links, Trash storage accounting, restore without reactivating links, delete forever releasing storage, empty Trash, retention cleanup, rename rules, activity feed and a secret-leak scan of public endpoints. All test Cloudinary assets were destroyed afterwards.
- **Frontend production build:** `npm run build` in `client/` passed.
- **Production read-only checks:** frontend `/` and `/share/:token` return 200 (SPA rewrite works); the deployed JS bundle contains `https://vaultly-api2.vercel.app` and no secrets; `GET /api/health` reports `database: MongoDB`, `storage: cloudinary`; `GET /api/meta` returns the expected limits and allowed extensions; CORS allows `https://vaultly-alpha-brown.vercel.app` and rejects an unknown origin with 403; security headers (CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`) are present; `/api/internal/cleanup` without the secret returns 401; unknown API path returns JSON 404.

What was **not** verified:

- A real browser upload and full click-through against the production deployment with the latest code. Live production checks are read-only; no production uploads were performed.
- Real email delivery: SMTP is not configured in production (`email: "console"`), so password-reset emails are not sent. The share creation dialog offers Copy Link only; email fields are removed.
- Files over 50 MB (the limit intentionally rejects them).

## Known limits

- Uploads are one file per API request (the queue uploads several files one after another).
- SMTP is optional; without it, password reset in production cannot deliver the email.
- Cloudinary free-plan PDF/ZIP delivery requires the account setting above.
- Restoring a file from Trash does not reactivate its revoked share links.
- Rejected uploads and failed finalize steps destroy the stored asset; an interrupted direct upload that never reaches finalize is removed by the production cleanup job after 24 hours only when cleanup is enabled and confirmed.
- Cleanup is fail-closed: abandoned Cloudinary assets are removed only in production with `CLEANUP_ALLOW_WRITES=true`, a confirmed database name and folder, and `CLEANUP_ABANDONED_DRY_RUN=false`.
- Abandoned-upload cleanup, the dashboard charts and Mammoth DOCX conversion load extra JavaScript in separate chunks; Vite prints a non-blocking chunk-size warning for the main bundle.
- No folder hierarchy, team workspaces, billing or account deletion are part of this project.
