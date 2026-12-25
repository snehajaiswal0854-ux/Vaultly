# Vaultly — Secure File Sharing & Cloud Storage

Vaultly is a full-stack file sharing and cloud storage web app. It gives every user a private file library, a dashboard with real storage statistics, and share links that can expire, require a password, or be revoked at any time. Uploaded files are checked by their actual content and type before storage, and every download is streamed through an access-checked API — storage locations are never exposed.

The interface uses a calm editorial design system: warm paper background, deep green ink, lime accents, **Manrope** for UI text and **Instrument Serif** italic for display accents. It is fully responsive, with loading skeletons, empty states, toasts, confirmation dialogs and keyboard-accessible dialogs.

Vaultly is a self-contained project. Its code, configuration, tests and documentation live in this folder.

---

## Screenshots

All images below are real screenshots of the running Vaultly app.

| Landing page | Dashboard |
| --- | --- |
| ![Vaultly landing page](docs/screenshots/landing.png) | ![Vaultly dashboard](docs/screenshots/dashboard.png) |

| Shared links | Public share page |
| --- | --- |
| ![Shared links management](docs/screenshots/shared-links.png) | ![Public share download page](docs/screenshots/public-share.png) |

---

## Architecture

![Vaultly architecture diagram](docs/architecture.svg)

Vaultly has two parts that talk over a JSON API.

| Part | Folder | Responsibility |
| --- | --- | --- |
| Frontend | `client/` | React 19 + Vite single-page app. Pages for the landing page, sign-in, dashboard, files, shared links, trash, activity, settings and public share links. |
| Backend | `server/` | Node.js + Express REST API. Accounts, uploads, file delivery, sharing, storage, email and cleanup jobs. |

### How a request flows

1. **Open the app.** The browser loads the React app. In development, Vite serves it on `http://127.0.0.1:5173` and sends `/api` requests to the Express API. In production, Express serves the built files from `client/dist` and the API from the same origin.
2. **Sign in.** Express checks the email and the bcrypt password hash, then returns a signed JWT. The browser sends this token as `Authorization: Bearer <token>` on every private request.
3. **Upload a file.** Multer keeps the file in memory. The API checks the extension, size, MIME type and real content (magic bytes). Then it stores the bytes in private Cloudinary storage. Only file metadata goes to MongoDB Atlas.
4. **Preview or download a file.** The API finds the file with the signed-in user as the owner, creates a short-lived signed Cloudinary URL on the server, fetches the bytes, and streams them to the browser. Storage keys and credentials never reach the browser.
5. **Share a file.** The API creates a share link with a random token, optional expiry and optional bcrypt password hash. A visitor unlocks the link and receives a short-lived grant. Preview and download check the grant, the link state and the expiry on every request.
6. **Delete a file.** The file moves to Trash and all its share links are revoked. A permanent delete removes the MongoDB record and destroys the Cloudinary asset (or the local file).

### Data and storage

- **MongoDB Atlas** stores user accounts, file metadata (name, type, size, owner and storage key), share links and activity records. The Mongoose models live in `server/src/models/`.
- **Cloudinary** stores the file bytes as private `authenticated` assets. The `cloudinary` SDK is a server dependency. The integration is in `server/src/services/storage.service.js` and `server/src/config/env.js`.
- **Local disk fallback** (`server/storage/`) is used in development when Cloudinary is not configured. It works the same way: private files, read only through the API.

### Access control

- Every private database query filters by `owner: req.user._id`. A file belongs to one user.
- Session JWTs are pinned to `HS256` and carry a `tokenVersion`. Logout, password change and password reset end old sessions.
- Share grants are separate short-lived JWTs bound to the share, the file and the link's access version. Revoking a link, changing its password or letting it expire blocks old grants.
- Helmet sets a strict Content-Security-Policy in production. File responses use `nosniff` and `Cache-Control: private, no-store`.

---

## Main features

**Accounts and security**
- Register, sign in, sign out, forgot password and reset password flows.
- Passwords hashed with bcrypt (12 rounds). Passwords require at least 8 characters with a letter and a number.
- JWT sessions with a `tokenVersion` claim, so logout, password change and password reset invalidate older sessions.
- Password reset tokens are 32 random bytes, stored hashed (SHA-256), valid for 30 minutes and single-use.
- Protected routes on the client and `requireAuth` on every private API route.
- Rate limiting on sign-in, registration, password reset, link unlock and the general API.
- Helmet security headers, a strict Content-Security-Policy in production, strict CORS allow-list, `nosniff` on all file downloads.
- One user can never see, download, rename, delete, share or restore another user's files. Ownership is enforced in every database query.

**Files**
- Upload with a queue, per-file progress, validation and cancel support (one file per request).
- Allowed types: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, JPG, JPEG, PNG, GIF, WEBP, ZIP, TXT, CSV, JSON, MD, MP4, MP3, WAV.
- Content-based validation with `file-type`: the real bytes must match the extension. Renamed executables, HTML-as-TXT and mismatched MIME types are rejected.
- Grid and list views, search, type filters, sorting, pagination, rename, details and preview modal.
- In-app preview for images, PDF, video, audio and text (first 200 KB).
- Duplicate names in one library are auto-renamed, for example `notes (2).txt`.
- Per-user storage quota (5 GB by default). Files in Trash still count toward storage.

**Sharing**
- Share links with expiry: 1 day, 7 days, 30 days, never, or a custom date and time.
- Optional password protection (at least 6 characters, hashed with bcrypt).
- Optional email delivery of the link when SMTP is configured.
- 32-byte random share tokens (base64url). Links can be copied, edited, revoked and tracked.
- Public share page shows file details and a safe preview, then downloads through the API.
- Downloads and previews require a short-lived JWT grant issued only after the share, expiry, revocation and password checks pass.
- Changing a share password or removing it invalidates earlier grants. Revoked and expired links stop working immediately.
- Download counter per link and per file, plus a recent-activity feed.

**Trash**
- Soft delete moves files to Trash and immediately revokes all of their active share links.
- Restore from Trash within 30 days. Restoring does not reactivate revoked links; create a new link if needed.
- Delete forever or empty Trash to free storage immediately.
- A cleanup job runs at startup and every six hours to purge items older than the retention window.

**Dashboard, activity and settings**
- Live stats: total files, storage used/available, files added in the last 7 days, active links, total downloads.
- Storage donut chart and file-type bar chart built with Recharts from real database data.
- Recent files and recent activity lists.
- Activity page grouped by day, with pagination.
- Settings: update profile name, change password (signs out other sessions) and view storage plan usage.
- Custom 404 page, public landing page, responsive sidebar drawer on mobile.

---

## Technology stack

| Layer | Tools |
| --- | --- |
| Frontend | React 19, Vite 8, Tailwind CSS 4 (`@tailwindcss/vite`), Framer Motion, Lucide React, React Router 6, Axios, React Hot Toast, Recharts |
| Backend | Node.js, Express 4, Mongoose 8, JWT (`jsonwebtoken`), bcryptjs, Multer 2, Zod 3, Helmet, CORS, express-rate-limit |
| File validation | `file-type` (magic bytes, OOXML and text checks) |
| Storage | Cloudinary private `authenticated` assets (official `cloudinary` SDK v2), or private local disk (`server/storage/`) in development |
| Email | Nodemailer (SMTP) with console fallback in development |
| Database | MongoDB Atlas or any MongoDB; `mongodb-memory-server` fallback in development only |

---

## Project folder structure

```text
Vaultly/
├── README.md
├── package.json                 # root scripts: install:all, dev, build, start, preview
├── .gitignore
├── docs/
│   ├── architecture.svg         # architecture diagram used in this README
│   └── screenshots/             # real screenshots used in this README
├── client/                      # React + Vite frontend
│   ├── .env.example
│   ├── index.html
│   ├── vite.config.js           # dev server on 127.0.0.1:5173, /api proxy to 5050
│   ├── public/favicon.svg
│   └── src/
│       ├── main.jsx             # entry point
│       ├── App.jsx              # router, providers, protected/guest routes, toaster
│       ├── index.css            # Tailwind v4 theme tokens and component classes
│       ├── components/          # AppLayout, UploadModal, FilePreviewModal, ShareModal,
│       │                        # EditShareModal, RenameModal, ui.jsx, Logo, icons
│       ├── context/             # AuthContext, ConfigContext, UploadContext
│       ├── lib/                 # api.js, download.js, fileMeta.js, format.js, hooks.js
│       └── pages/               # LandingPage, AuthPages, DashboardPage, FilesPage,
│                                # SharedPage, SharePage, TrashPage, ActivityPage,
│                                # SettingsPage, NotFoundPage
└── server/                      # Express + MongoDB API
    ├── .env.example             # every server variable, no real secrets
    ├── package.json
    ├── storage/                 # created at runtime for local private storage (gitignored)
    └── src/
        ├── index.js             # startup, DB connect, cleanup timer, graceful shutdown
        ├── app.js               # Express app, Helmet, CORS, routes, static client serving
        ├── config/              # env.js, db.js, fileTypes.js
        ├── models/              # User, File, ShareLink, Activity
        ├── middleware/          # auth, multer upload, rate limiters, error handler
        ├── validation/          # Zod schemas
        ├── services/            # storage, email, file, share, activity, cleanup
        ├── controllers/         # auth, files, trash, shares, publicShare, dashboard, activity, meta
        ├── routes/              # route definitions
        └── utils/               # ApiError, tokens, fileValidation, fileNames, validate
```

---

## Local installation

Requirements: **Node.js 20+** and npm. No database installation is required for a quick local run, because development falls back to an in-memory MongoDB.

```bash
cd Vaultly                     # or the folder name where you cloned the repository
npm install                    # installs concurrently for the root scripts
npm run install:all            # installs server/ and client/ dependencies
```

Create the local server environment file:

```bash
cp server/.env.example server/.env
```

For a quick local run, the defaults are enough. At minimum, set a local `JWT_SECRET` (any long random string in development; at least 32 characters is required in production). The current development `.env` uses:

```env
PORT=5050
NODE_ENV=development
CLIENT_URL=http://127.0.0.1:5173
JWT_SECRET=<a local development secret>
```

### Frontend and backend startup commands

Run both together from the project folder:

```bash
npm run dev
```

This starts:

- API: `http://127.0.0.1:5050` (`nodemon src/index.js` in `server/`, which watches only `server/src` and ignores `node_modules`, `storage` and logs)
- Web app: `http://127.0.0.1:5173` (Vite dev server; `/api` is proxied to the API)

Or run each separately:

```bash
# Terminal 1 — API
cd server && npm run dev        # or: npm start

# Terminal 2 — web app
cd client && npm run dev
```

Open `http://127.0.0.1:5173`.

### Production build

```bash
npm run build                   # builds client/ to client/dist
npm start                       # starts the API, which also serves client/dist
```

When `client/dist` exists, the Express app serves it and falls back to `index.html` for client-side routes such as `/share/:token` or `/dashboard`. With the default config, the whole app is then available at `http://127.0.0.1:5050`. `npm run preview` serves only the built client with Vite at `http://127.0.0.1:4173` (you would also need `VITE_API_URL` and a matching CORS origin in that mode).

---

## Environment variable configuration

Copy `server/.env.example` to `server/.env`. Never commit `.env`.

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `HOST` | No | `127.0.0.1` | Interface the API binds to. Use `0.0.0.0` in containers if needed. |
| `PORT` | No | `5050` | API port. |
| `NODE_ENV` | No | `development` | Set `production` on a live server. Enables strict config checks and disables dev fallbacks. |
| `CLIENT_URL` | Yes in practice | `http://127.0.0.1:5173` | Public URL of the web app. Used in share and reset links. In production it is the only browser origin allowed by CORS; localhost origins are allowed in development only. |
| `TRUST_PROXY` | No | empty (off) | Number of trusted reverse-proxy hops. Set to `1` when one proxy (nginx, Render, Heroku, Railway, load balancer) sits in front of the API so rate limits use the real client IP. Leave empty when the API is exposed directly. |
| `CSP_REPORT_ONLY` | No | `true` in development, `false` in production | `false` enforces the Content-Security-Policy; `true` only reports violations. Leave empty for the default. |
| `CSP_CONNECT_SRC` | No | empty | Extra origins for `connect-src`, separated by spaces or commas (for example a separate API origin). `'self'` and Cloudinary are always allowed. Wildcards and invalid values are ignored. |
| `MONGODB_URI` | Production: yes | empty | MongoDB connection string. Empty in development starts the temporary in-memory database. |
| `JWT_SECRET` | Production: yes (32+ chars) | dev fallback | Signs session tokens. **Change it for production.** |
| `JWT_EXPIRES_IN` | No | `7d` | Session token lifetime. |
| `SHARE_GRANT_SECRET` | No | derived from `JWT_SECRET` | Separate secret for short-lived share access grants. |
| `SHARE_GRANT_TTL_SECONDS` | No | `3600` | Lifetime of a share access grant (60–86400). |
| `DEFAULT_STORAGE_LIMIT_BYTES` | No | `5368709120` (5 GB) | Per-user storage quota. |
| `MAX_FILE_SIZE_BYTES` | No | `52428800` (50 MB) | Maximum upload size per file. |
| `TRASH_RETENTION_DAYS` | No | `30` | Days before Trash items are permanently purged. |
| `MAX_FILES_PER_UPLOAD` | No | `1` | Kept at 1; the upload endpoint accepts one file per request. |
| `CLOUDINARY_CLOUD_NAME` | No | empty | Cloudinary cloud name. |
| `CLOUDINARY_API_KEY` | No | empty | Cloudinary API key. |
| `CLOUDINARY_API_SECRET` | No | empty | Cloudinary API secret. |
| `CLOUDINARY_FOLDER` | No | `vaultly` | Root folder for stored assets. |
| `SMTP_HOST` | No | empty | SMTP server host. |
| `SMTP_PORT` | No | `587` | SMTP port (465 for implicit TLS). |
| `SMTP_SECURE` | No | `false` | `true` for port 465 / implicit TLS. |
| `SMTP_USER` | No | empty | SMTP username. |
| `SMTP_PASS` | No | empty | SMTP password or app password. |
| `EMAIL_FROM` | No | `Vaultly <no-reply@vaultly.local>` | Sender shown in emails. SMTP is treated as configured when `SMTP_HOST` and `EMAIL_FROM` are set. |

Client-side variables (copy `client/.env.example` to `client/.env` if needed):

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | No | Origin of the API when it is not on the same origin as the client. Leave empty in development (Vite proxy) and when the API serves the built client. |

---

## MongoDB setup

**MongoDB Atlas (recommended for real use)**

1. Create a free cluster at [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user with read/write access and allow your server's IP address under Network Access.
3. Copy the connection string and add the database name, for example:
   `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/vaultly?retryWrites=true&w=majority`
4. Put it in `server/.env` as `MONGODB_URI`.
5. Start the server. The health endpoint reports the database: `GET /api/health` → `"database":"MongoDB"`.

**Local MongoDB**

Point `MONGODB_URI` at a local server, for example `mongodb://127.0.0.1:27017/vaultly`.

**Development-only fallback**

When `MONGODB_URI` is empty and `NODE_ENV` is not `production`, the server starts `mongodb-memory-server`. It is a real MongoDB process, but the data disappears on restart. In production the server refuses to start without `MONGODB_URI`. The first launch may download a MongoDB binary; set `MONGOMS_VERSION` if you need to pin the version.

---

## Cloudinary setup

1. Create a Cloudinary account and open the Console dashboard.
2. Copy the **Cloud name**, **API key** and **API secret**.
3. Set them in `server/.env`:
   ```env
   CLOUDINARY_CLOUD_NAME=your-cloud-name
   CLOUDINARY_API_KEY=your-api-key
   CLOUDINARY_API_SECRET=your-api-secret
   CLOUDINARY_FOLDER=vaultly
   ```
4. Restart the API. The startup log and `GET /api/health` show `"storage":"cloudinary"`.

When all three Cloudinary values are set, the API uses Cloudinary as its storage provider. The integration uses the official `cloudinary` package (v2, listed in `server/package.json`):

- `server/src/config/env.js` reads the credentials and selects `cloudinary` or `local` storage.
- `server/src/services/storage.service.js` uploads files with `type: 'authenticated'` and `resource_type: 'auto'`, creates short-lived signed URLs, streams files with Range support, and destroys assets on permanent delete.
- `server/src/models/File.js` stores the storage provider, public ID, resource type and format for each file.
- `server/src/app.js` allows `https://res.cloudinary.com` in the Content-Security-Policy `img-src`, `media-src` and `connect-src`.

How it works: uploads use `type: 'authenticated'` and `resource_type: 'auto'`, so assets are not publicly reachable. Downloads and previews are fetched with a short-lived signed URL from the server and streamed through the API with Range support; the signed URL never reaches the browser. Deleting a file permanently also destroys the Cloudinary asset. If the three values are missing in development, files are stored privately in `server/storage/` with owner-only file permissions and streamed the same way.

---

## SMTP setup

Email is optional. It powers password-reset emails and "send link by email" when creating a share.

```env
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=apikey-or-username
SMTP_PASS=your-password-or-app-password
EMAIL_FROM=Vaultly <no-reply@your-domain.com>
```

Typical settings:

- **Gmail**: `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`, `SMTP_USER=you@gmail.com`, `SMTP_PASS=<App Password>` (requires 2-Step Verification).
- **Resend / Postmark / SendGrid / Mailgun**: use the SMTP host, port and credentials from the provider dashboard, and verify your sending domain.

With SMTP configured, the API sends real email and reports `delivered: true/false`. Without SMTP, the server logs the email content to its console, the share dialog explains that email delivery is not configured, and the forgot-password page shows the reset link only in non-production as a development convenience. That link is never returned in production.

---

## API documentation

Base URL: `http://127.0.0.1:5050/api` (same-origin `/api` in the built app).

- JSON request bodies use `Content-Type: application/json` unless noted.
- Authenticated routes need `Authorization: Bearer <token>`.
- Errors use the shape `{ "message": "Human readable text.", "code": "MACHINE_CODE" }` and a matching HTTP status.
- Common codes: `VALIDATION_ERROR` (422), `AUTH_REQUIRED` / `AUTH_INVALID` / `SESSION_ENDED` / `INVALID_CREDENTIALS` (401), `FORBIDDEN` (403), `FILE_NOT_FOUND` / `NOT_FOUND` (404), `EMAIL_IN_USE` and other state conflicts (409), `FILE_TOO_LARGE` (413), `FILE_TYPE_NOT_ALLOWED` (415), `RATE_LIMITED` (429). Logout returns `204 No Content`.

### Public meta and health

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Service status, database label, storage provider and email mode. |
| `GET` | `/meta` | Client config: max file size, allowed extensions, trash retention, email/storage mode. |

### Authentication

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | — | Body: `{ name, email, password }`. Returns `{ token, user }`. |
| `POST` | `/auth/login` | — | Body: `{ email, password }`. Returns `{ token, user }`. |
| `GET` | `/auth/me` | Bearer | Current user including storage usage. |
| `POST` | `/auth/logout` | Bearer | Invalidates the session token (bumps `tokenVersion`). |
| `POST` | `/auth/forgot-password` | — | Body: `{ email }`. Always returns a generic message. In non-production only, adds `devResetUrl` when SMTP is not configured. |
| `POST` | `/auth/reset-password/:token` | — | Body: `{ password }`. Resets the password, signs out all sessions, invalidates the reset token. |
| `POST` | `/auth/change-password` | Bearer | Body: `{ currentPassword, newPassword }`. Returns a fresh `{ token, user }`. |
| `PATCH` | `/auth/profile` | Bearer | Body: `{ name }`. Returns `{ user }`. |

### Files (owner only)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/files` | List files. Query: `search`, `type` (`all`, `pdf`, `doc`, `sheet`, `slides`, `image`, `archive`, `text`, `video`, `audio`), `sort` (`createdAt`, `name`, `size`), `order` (`asc`, `desc`), `page`, `limit` (max 48). |
| `POST` | `/files` | Multipart upload with field `file`. Validates extension, size, MIME and real content. Returns `{ file }`. |
| `GET` | `/files/:id` | File details. |
| `GET` | `/files/:id/download` | Streams the file as an attachment. Supports `Range`. Counts a download on completion. |
| `GET` | `/files/:id/preview` | Streams inline for preview. Supports `Range` (used for PDF, video, audio and text previews). |
| `PATCH` | `/files/:id` | Body: `{ name }`. Renames; extension must stay allowed and the name must be unique. |
| `DELETE` | `/files/:id` | Soft delete: moves to Trash and revokes active share links. Returns `{ revokedLinks }`. |

### Trash (owner only)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/trash` | List trashed files with time remaining. |
| `POST` | `/trash/:id/restore` | Restore a trashed file to the library. |
| `DELETE` | `/trash/:id` | Permanently delete one trashed file and free its storage. |
| `DELETE` | `/trash` | Empty Trash (all trashed files for the user). |

### Share links (owner only)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/shares` | List all share links with file, status (`active`, `expired`, `revoked`), password flag, expiry, download count and last download time. |
| `POST` | `/shares` | Body: `{ fileId, expiresIn, expiresAt?, password?, recipientEmail?, message? }`. `expiresIn` is `1d`, `7d`, `30d`, `never` or `custom` (then `expiresAt` ISO string is required). Returns `{ share, email? }`. |
| `PATCH` | `/shares/:id` | Update expiry (`expiresIn`, `expiresAt`) and/or `password` (`null` removes it). Setting a password or removing it invalidates older grants. Reactivating an expired link is allowed with a new expiry. Revoked links cannot be edited. |
| `POST` | `/shares/:id/revoke` | Revoke a link immediately. |
| `POST` | `/shares/:id/send` | Body: `{ email, message? }`. Sends the link by email when SMTP is configured. |

### Public share endpoints (no account required)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/share/:token` | Share metadata: file name/type/size/preview kind, owner display name, expiry, download count, password flag. Returns `404 SHARE_NOT_FOUND`, `410 SHARE_REVOKED`, `410 SHARE_EXPIRED` or `404 SHARE_FILE_MISSING` when unavailable. |
| `POST` | `/share/:token/verify` | Body: `{ password? }`. Checks the password (if any) and returns `{ grant, expiresInSeconds }`. Wrong password → `401 INVALID_PASSWORD`. Rate-limited. |
| `GET` | `/share/:token/preview?grant=...` | Inline preview stream with Range support. Requires a valid grant. |
| `GET` | `/share/:token/download?grant=...` | Attachment download stream. Requires a valid grant. Counts a download on completion. |

Grants are short-lived JWTs tied to the share, the file and the share's access version. Expiry and revocation are re-checked on every access, and password changes invalidate old grants.

### Dashboard, activity and user data

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/dashboard` | Bearer | Stats, file-type breakdown, recent files and recent activity. |
| `GET` | `/activity` | Bearer | Paginated activity feed. Query: `page`, `limit` (max 50). |

---

## Security notes

- Files are never served from a public URL. Local files live under `server/storage/<ownerId>/<random>.<ext>` and are only readable through the API. Cloudinary assets are `authenticated` and fetched with a server-generated signed URL.
- File access queries always include `owner: req.user._id`, so ownership checks happen at the database layer.
- Share tokens are 32 random bytes encoded as base64url. Password-reset tokens are 32 random bytes, stored only as a SHA-256 hash.
- The share page never receives storage keys or credentials — only a short-lived grant.
- Downloads set `Content-Disposition`, `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store`.
- Uploaded content is inspected with `file-type` (magic bytes for binary formats, ZIP container inspection for DOCX/XLSX/PPTX, compound-file headers for legacy Office, strict UTF-8 checks for text). The declared extension and MIME type must match the detected type.
- Content-Security-Policy (set by Helmet on every response): `default-src 'self'`, `script-src 'self'`, `script-src-attr 'none'`, `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`, `img-src 'self' data: blob: https://res.cloudinary.com`, `media-src 'self' blob: https://res.cloudinary.com`, `font-src 'self' data: https://fonts.gstatic.com`, `connect-src 'self' https://res.cloudinary.com` (plus `CSP_CONNECT_SRC`), `frame-src 'self' blob:`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`. `X-Frame-Options: DENY` matches `frame-ancestors`. `unsafe-inline` applies to styles only because React, Framer Motion, Recharts and react-hot-toast need inline styles; scripts never allow `unsafe-inline` or `unsafe-eval`. `upgrade-insecure-requests` is added only when `CLIENT_URL` starts with `https://`.
- In development the CSP is sent as `Content-Security-Policy-Report-Only` so the Vite dev server and local tools stay usable. Set `CSP_REPORT_ONLY=false` to enforce it locally, or `CSP_REPORT_ONLY=true` in production to test before enforcing.
- Do not put real secrets in `.env.example` or commit `.env`.

---

## Deployment instructions

### Option A — single service (simplest)

The API serves the built React app from `client/dist` on the same origin.

1. Set `NODE_ENV=production` on the server.
2. Set at least: `MONGODB_URI`, `JWT_SECRET` (32+ random characters), `CLIENT_URL` (your public HTTPS URL), `PORT`, `HOST=0.0.0.0` if the platform requires it. If one reverse proxy or load balancer sits in front of the API, also set `TRUST_PROXY=1` so rate limits use the real visitor IP.
3. Set Cloudinary and SMTP variables for real file storage and email.
4. Build and start:
   ```bash
   npm run install:all
   npm run build
   npm start
   ```
5. Put a reverse proxy or platform load balancer in front for HTTPS. Client routes (`/`, `/login`, `/share/:token`, …) are served by the SPA fallback automatically.

If you use local disk storage in production, attach a persistent volume at `server/storage`; otherwise use Cloudinary.

### Option B — separate frontend and API

1. Deploy `server/` as a Node service with the production variables above. Set `CLIENT_URL` to the frontend origin. In production this is the only browser origin allowed by CORS; localhost origins are allowed in development only.
2. Build the client with `VITE_API_URL=https://api.your-domain.com`:
   ```bash
   cd client
   VITE_API_URL=https://api.your-domain.com npm run build
   ```
3. Deploy `client/dist` to any static host (Netlify, Vercel, Cloudflare Pages, S3 + CDN, Nginx). Configure an SPA rewrite so every path returns `index.html`.
4. Ensure the public URLs use HTTPS and that `CLIENT_URL` has no trailing slash.
5. If the client is built with a separate `VITE_API_URL`, add that origin to the API server's `CSP_CONNECT_SRC` (for example `CSP_CONNECT_SRC=https://api.your-domain.com`). When the static host sends its own headers, set the same CSP there. The API server's CSP header protects HTML it serves itself.

### Production checklist

- [ ] `NODE_ENV=production`
- [ ] `MONGODB_URI` points to a persistent MongoDB (Atlas recommended)
- [ ] `JWT_SECRET` is a strong random value, not the development secret
- [ ] `CLIENT_URL` is the real public URL
- [ ] Cloudinary credentials are set (or a persistent disk is mounted at `server/storage`)
- [ ] SMTP credentials are set and the sending domain is verified
- [ ] HTTPS is terminated in front of the API and web app
- [ ] `TRUST_PROXY=1` set when a single reverse proxy or load balancer sits in front of the API (leave empty when exposed directly)
- [ ] CSP enforced (default in production). Test with `CSP_REPORT_ONLY=true` first if the deployment uses extra origins, then add them to `CSP_CONNECT_SRC`
- [ ] Backups are enabled for the database

### Health check

`GET /api/health` returns:

```json
{
  "status": "ok",
  "service": "vaultly-api",
  "database": "MongoDB",
  "storage": "cloudinary",
  "email": "smtp",
  "time": "2026-01-01T00:00:00.000Z"
}
```

---

## Verification status and known limits

The following was verified end to end in a browser against the production build served by Express (`http://127.0.0.1:5050`) and the API on 2026-12-24. API checks on fresh server instances: **85 of 85** functional smoke checks, **79 of 79** security checks, and **13 of 13** rate-limit and size-limit checks passed.

- Registration, login, logout, protected-route redirects, session persistence after reload, wrong-password error.
- Forgot password → development reset link → reset → login with the new password.
- Upload queue with two files (TXT + PNG), progress and summary; files appear in My Files and Dashboard.
- File preview (text fetched with Range), owner download, rename dialog wiring, share creation with password, share download, download counter.
- Public share page in an incognito tab: password gate, wrong-password error, unlock, preview, download; revoked link state; expired link state (real expiry after 5.5 minutes).
- Edit link settings (kept current expiry, added a password), revoke link, copy link action.
- Trash soft delete (share links revoked), restore, empty trash state, storage usage updates.
- Activity feed, profile update, Settings page.
- Cross-user isolation: a second account received `404 FILE_NOT_FOUND` for download, preview, rename, delete, share and restore of the first user's file, and saw 0 files / 0 storage.
- Landing page, 404 page, mobile layout at 390 × 844 (landing, dashboard, My Files, sidebar drawer, public share page), desktop layout at 1440 × 900.
- Production build (`vite build`) passes; the built client is served by Express with SPA fallback.
- Desktop (1440 × 900) pass on the production build: register, dashboard with both charts, upload (TXT + PNG), My files search and type filter, rename (bad extension blocked, valid rename applied), text preview, create a password-protected share, public share page (gate, wrong password, unlock, preview, download, count), Shared links list, edit-settings dialog defaults to "Keep current", revoke, revoked public page, move to Trash, delete forever, profile update, password change (old password rejected, new password works, session kept), Activity feed, 404 page, and "Explore features" on the 404 page scrolling to `/#features`.
- Mobile (390 × 844) pass on the production build: landing and menu, dashboard, My files, drawer navigation, Shared links, Trash, Settings, Activity and the public share page (gate, unlock, image preview) — no horizontal overflow on any of these pages.

**Content Security Policy (2026-12-24)**

Tested in a browser against the production build served by Express. First with `Content-Security-Policy-Report-Only`: the only violations were inline `<style>` injections from react-hot-toast, so `style-src` now allows `'unsafe-inline'` (scripts stay strict). After that change, report-only showed no violations on landing, dashboard, My files, Shared links, Trash, Activity, Settings, the 404 page, image/PDF/text previews, the public share page and a share download. Then the policy was enforced (`CSP_REPORT_ONLY=false`): the same pages and previews worked with no violations, the injected `<style>` and `blob:` previews loaded, and a test inline `<script>` was blocked (`script-src 'self'`). The `Content-Security-Policy` header is sent on HTML and API responses; `X-Frame-Options` is `DENY`. Production defaults (`CSP_REPORT_ONLY` false, `CSP_CONNECT_SRC` origin filtering) were checked with a production config.

**Security review (2026-12-24)**

Tested with 92 automated API checks and browser inspection. Fixed during the review: JWT and grant algorithm pinning (`HS256`), production CORS allow-list limited to `CLIENT_URL`, `TRUST_PROXY` now off by default (previously the API trusted `X-Forwarded-For` from any client), change-password and share-email rate limits added, login timing equalized for unknown emails, UTF-8 charset for text previews, and the `/#features` anchor scroll and mobile dashboard chart overflow fixes in the client.

- **Auth and JWT:** `HS256` pinned; `alg=none`, wrong-secret, edited-payload and wrong-scope tokens rejected; a session token cannot be used as a share grant; logout, password reset and password change invalidate old sessions (`tokenVersion`).
- **Passwords and reset tokens:** bcrypt cost 12; reset tokens are 256-bit random values stored only as SHA-256 hashes, expire after 30 minutes, work once, and invalidate sessions. Forgot-password responses do not show whether an email exists; the development reset link is returned only when `NODE_ENV` is not `production` and SMTP is off.
- **Ownership:** every file, trash, share and activity query is filtered by the signed-in owner. A second account got 404 for download, preview, rename, delete, share, restore, revoke, edit and send on the first account's file and links.
- **Share links:** 256-bit random tokens; access grants are separate JWTs bound to the share id, file id and access version. Changing the password or revoking bumps the access version and kills old grants. Revoked, expired and trashed files are blocked even when a valid grant is presented (410).
- **Uploads:** extension allow-list plus real content detection (`file-type`) plus declared MIME check; text and JSON must be valid UTF-8; fake PDF, SVG-as-PNG, HTML-as-PDF and executable-as-TXT are rejected; unsafe file-name characters are stripped; wrong field names rejected; files over `MAX_FILE_SIZE_BYTES` return 413; quota and storage reservation are atomic.
- **NoSQL injection:** Zod schemas reject operator objects (`{$ne: ...}`) in body, query and params; tested on login, register, forgot password, file list, rename, share verify and share tokens. Regex search input is escaped.
- **Rate limits:** 1200 API requests per 15 minutes; login 20 failures per 15 minutes; sign-up 20 per hour; forgot password 8 per hour; share password 30 failures per 15 minutes; change-password 10 failures per 15 minutes; share email 20 per hour per user. With `TRUST_PROXY` off, a spoofed `X-Forwarded-For` does not reset any limit (tested).
- **CORS and headers:** production allows only `CLIENT_URL`; unknown origins get 403 on normal and preflight requests. Helmet headers, no `X-Powered-By`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store` on file delivery, and RFC 5987 `Content-Disposition`.
- **Secrets:** `.env` is gitignored; the built client contains no secrets; API responses and `/api/health` expose no credentials; production refuses to start with a missing or short `JWT_SECRET`; `/api/health` returns only status labels, and error responses hide stack traces in production.

**Temporary development-mode testing vs real services**

- **MongoDB:** tested with the in-memory development fallback. A real `MONGODB_URI` (Atlas) was **not** provided, so Atlas was not tested live. The connection code is ready in `server/src/config/db.js`.
- **Cloudinary:** no credentials were provided, so uploads were tested with the private local disk provider. The Cloudinary upload/delete/signed-streaming code in `server/src/services/storage.service.js` is ready but was **not** tested against a live account.
- **SMTP:** no credentials were provided, so email was tested in console mode (`not_configured` responses, reset link shown only in development). The Nodemailer transport and templates are ready but real delivery was **not** tested.
- **JWT:** fully tested (sign-in, `/me`, protected routes, logout invalidation, password-reset invalidation, grant tamper rejection).

**Known limits / notes**

- In-memory development database data disappears on server restart. Set `MONGODB_URI` to persist data.
- The CSP allows inline styles (`style-src 'unsafe-inline'`) because React, Framer Motion, Recharts and react-hot-toast use them. Scripts do not allow `unsafe-inline` or `unsafe-eval`. If you host the client on a separate static host (Option B), replicate the CSP header there and add the API origin to `connect-src`.
- `trust proxy` is off by default. Behind a proxy, set `TRUST_PROXY` to the number of proxy hops (usually `1`), or rate limits will treat every visitor as the proxy address.
- The main client bundle is about 547 KB minified (177 KB gzipped) after route-level code splitting; the Vite build prints a non-blocking chunk-size warning for it. The Recharts dashboard code is in a separate lazy chunk (436 KB / 123 KB gzipped).
- Share link emails contain the link only. Passwords are never included in emails; share them separately.
- Restoring a file from Trash does not reactivate its previously revoked share links. Create a new link.
- Avatar uploads, folder hierarchies, team workspaces, billing and per-visitor analytics are not part of this app.
- Playwright-style screenshots in this README were captured with browser animations paused by the preview panel, so they are still frames.
