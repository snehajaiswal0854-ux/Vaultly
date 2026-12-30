# Vaultly — Demonstration Guide

This guide helps you demonstrate Vaultly to your internship evaluator and explain how it actually works. Every answer below comes from the source code in this repository.

- **Live app:** https://vaultly-alpha-brown.vercel.app
- **API health:** https://vaultly-api2.vercel.app/api/health
- **Repository:** https://github.com/snehajaiswal0854-ux/Vaultly

---

## 1. Before the demo (do this the day before)

1. **Open the live app and sign in** with your demo account. Confirm the dashboard loads and the sidebar shows your name and storage.
2. **Prepare small test files** in one folder:
   - a PDF (for example one page, under 1 MB),
   - a DOCX with a few headings and paragraphs,
   - a PNG or JPG image,
   - a TXT file (or CSV),
   - a ZIP file.
   Keep every file well under 50 MB.
3. **Check Cloudinary:** in the Cloudinary Console open **Settings → Security** and confirm **"Allow delivery of PDF and ZIP files"** is ON. On a free plan, PDF and ZIP delivery is blocked by default and uploads of those types fail at the finalize step. Vaultly now shows a specific message naming this setting. After changing it, wait a few minutes in case the CDN cached the earlier blocked response.
4. **Check the backend is awake:** open https://vaultly-api2.vercel.app/api/health. You should see `"status":"ok"`, `"database":"MongoDB"`, `"storage":"cloudinary"`.
5. **Check the frontend:** open https://vaultly-alpha-brown.vercel.app in a normal window, then open a private/incognito window for the recipient side (public share link).
6. **Have a second account ready** (a second email address you control) for the cross-user isolation test.
7. **Email note:** SMTP is not configured in production, so Vaultly will not send real emails. The share dialog now offers Copy Link only (no email fields). Do not promise a live password-reset email in production. If you want to show the reset flow, run the app locally with `npm run dev`; without SMTP the development server shows a **Development mode** reset link on the page.
8. **Confirm the live app has the latest code:** open **Shared links** and check that each link shows **Copy link**, **Revoke** and **Delete**, and that the Share dialog has no Send by email section. If those are missing, the newest commit is not deployed yet.

---

## 2. Suggested demonstration sequence (about 12–15 minutes)

### Step 1 — Landing page (1 min)

Open https://vaultly-alpha-brown.vercel.app and scroll the landing page. The page explains the purpose and features and has **Sign in** and **Create account** buttons.

**Say:** "Vaultly is a file sharing web app. Users upload files to private cloud storage, manage them in a dashboard, and share them with links that can expire, require a password, or be revoked."

### Step 2 — Authentication (1–2 min)

1. Click **Create account** and register a new user, or sign in with your prepared account.
2. Show that a wrong password shows "Email or password is incorrect."
3. Reload the page: you stay signed in (the JWT is stored in `localStorage` and checked with `GET /api/auth/me`).
4. Open a protected URL such as `/files` while signed out (in the incognito window): it redirects to `/login`.

**Point out:** passwords are hashed with bcrypt, the session is a signed JWT, and every private API route requires `Authorization: Bearer <token>`.

### Step 3 — Upload files (2–3 min)

1. On the dashboard click **Upload files**.
2. Drag in the prepared PDF, DOCX, image and TXT (or choose them with Browse).
3. Show the selected list and the per-file progress while uploading, then the **Upload summary** ("n of n uploaded").
4. Close the dialog: the files appear in **My files** and the dashboard numbers change.

**Say:** "In production the browser asks the API for a signed upload permission, uploads the file directly to Cloudinary as a private authenticated asset, and then calls finalize. Finalize reads the file back from Cloudinary and checks its real content and size before it creates a database record. The API secret never leaves the server."

**If you want to show a rejected file:** rename a TXT file to `.pdf` and try to upload it. Cloudinary or the finalize step rejects it and the UI shows a specific error (not a generic "Something went wrong"), and the file does not appear in the library. Do not leave failed test files behind.

### Step 4 — File preview and download (2 min)

1. In **My files**, open the PDF (click the card or the eye icon). The preview modal shows the PDF in an embedded viewer and file details on the right (type, size, uploaded date, storage location, download count).
2. Open the DOCX: it renders in the browser. **Say:** "Mammoth converts the DOCX to HTML in the browser and DOMPurify removes unsafe tags and attributes before it is displayed."
3. Open the TXT: text preview shows the first 200 KB. Note that previewing does **not** increase the download count.
4. Close the preview, click the download icon. The file downloads through the API (not from a public URL). Reopen the details: Downloads increased by 1.
5. Use the search box and type filter (for example **PDFs**) and sort order to show the file management dashboard. Show grid and list view.

### Step 5 — Share link with expiry and password (2–3 min)

1. Click **Share** on the PDF. Notice the dialog has no email fields; Copy Link is the only sharing method.
2. Choose **Link expires: 7 days** (or type 1 day). Turn on **Password protection** and enter a password such as `Demo1234`. Click **Create link**.
3. Click **Copy** and show the message **"Link copied successfully."** Notice the expiry time and "Password required" in the created panel. Open **Shared links** and copy the same link from the list with **Copy link**.
4. Open the link in the incognito window (you are not signed in there).
   - The public share page says the file is password protected. Enter a wrong password: the error shows "That password is not correct…".
   - Enter the real password: the file unlocks and the preview loads.
   - Click **Download**: the file downloads, and the download count on the page goes up.
5. Back in **Shared links**, find the link. Show the file name, URL, creation date, expiry, password badge, status **Active** and download count. Click **Edit settings** and show that you can change expiry or password.
6. Click **Revoke** and confirm. Reload the incognito page: it shows **"This link was turned off"**. The file is still in **My files**.
7. Create a second share link for the same file, then click **Delete** and confirm. The link disappears from **Shared links**, and opening its URL shows **"This link does not exist"**. The file and any other links are unchanged.

**Say:** "Revoke keeps the share record in a revoked state and can never be undone. Delete removes only the share record; the original file and its Cloudinary asset stay safe."

**Say:** "The share link is protected by three layers. First, a 256-bit random token. Second, an optional bcrypt password. Third, after unlocking, the visitor gets a short-lived grant JWT bound to this share, this file and this link's access version. Expiry and revocation are checked again on every preview and download. Changing the password or revoking bumps the access version, so old grants stop working."

### Step 6 — Expired link (1–2 min, if you prepared one)

Expiry presets start at 1 day, and custom expiry must be at least 5 minutes in the future, so prepare an expired link beforehand: create a custom link a few minutes before that expiry passes (it needs to be at least 5 minutes from creation), then open it after the time passes. The page shows **"This link has expired"** and preview/download return `410 SHARE_EXPIRED`. In **Shared links** the link shows **Expired** and can be made active again by setting a new expiry.

**Say:** "Share-link expiry only stops the link. The original file stays in the owner's library. File deletion is separate."

### Step 7 — Trash, restore and permanent delete (1–2 min)

1. In **My files**, click the trash icon on the DOCX and confirm. The file moves to **Trash**; any share link for it was revoked.
2. Open **Trash**: show the item, its delete date and "Deletes in 30 days". Notice storage still counts Trash files (the dashboard note says so).
3. Click **Restore**: the file returns to My files. Its old share link stays revoked.
4. Move a file to Trash again and click **Delete forever**: confirm the storage usage decreases.
5. Show the **Empty trash** button when there are items in Trash.

**Say:** "Delete is a soft delete first. The cleanup job runs daily in production through Vercel Cron and permanently removes Trash items older than 30 days, but only when the cleanup safety variables are configured. Without them the job skips destructive work. Permanent deletion destroys the Cloudinary asset and reduces the user's storage atomically."

### Step 8 — Dashboard and activity (1 min)

1. Open **Overview**: total files, storage used/available, shared files, active links, total downloads, storage donut chart and file-type bar chart — all from real database data.
2. Open **Activity**: uploads, downloads, shares and deletes grouped by day.
3. Open **Settings**: update your name, show the password change form (do not change the password unless you want to), show the storage plan panel.

### Step 9 — Security: cross-user isolation (1–2 min)

1. In the incognito window sign in as your second account.
2. Open the first account's file link while it is active, or use a direct API check. Simplest live demo: the second account's **My files** is empty and its dashboard shows 0 files and 0 storage, even though the first account has files.
3. If you want an exact API demo, run this in a terminal while replacing the values:

   ```bash
   # File id from the first account, token from the second account
   curl -i -H "Authorization: Bearer <TOKEN_B>" https://vaultly-api2.vercel.app/api/files/<FILE_ID>
   # -> 404 {"message":"File not found...","code":"FILE_NOT_FOUND"}
   ```

   Also mention that an unknown browser origin gets 403 from CORS.

**Say:** "Every database query for files, trash, shares, dashboard and activity includes the signed-in owner's id. A second user gets 404 for another user's file on view, download, preview, rename, delete, share and restore. We tested this across the whole API."

### Step 10 — API and deployment (30 seconds)

Open https://vaultly-api2.vercel.app/api/health in the browser and show the JSON: database is MongoDB, storage is Cloudinary. Mention the frontend and API are separate Vercel projects, MongoDB Atlas stores metadata, and Cloudinary stores the private file bytes.

---

## 3. Requirement mapping (for the evaluator)

| Internship requirement | Where it is implemented | How it was verified |
| --- | --- | --- |
| File upload system | `client/src/components/UploadModal.jsx`, `server/src/controllers/files.controller.js` (`uploadSignature`, `uploadFinalize`, `uploadFile`), `server/src/utils/fileValidation.js` | Isolated automated suite: all 20 supported extensions uploaded, previewed, downloaded and shared against the real Express app with an in-memory database and a mocked Cloudinary store. PDF, DOCX, PNG, TXT and ZIP were also tested earlier through the real Cloudinary path. |
| Cloud storage logic | `server/src/services/storage.service.js` — private `authenticated` uploads, signed URL only on the server, streamed delivery, delete on purge | Isolated suite: previews/downloads matched original bytes, Range 206 worked, private only, assets removed on permanent delete and on rejected uploads. Read-only production checks confirmed Cloudinary configuration. |
| Node APIs | Express routes in `server/src/routes/`, controllers in `server/src/controllers/`, deployed as a Vercel serverless function | Isolated suite (33 tests) against the real app; production health/meta/CORS/security-header checks (read-only) |
| Authentication | `server/src/controllers/auth.controller.js`, `server/src/middleware/auth.js`, `server/src/utils/tokens.js`, `client/src/context/AuthContext.jsx` | Register, duplicate email, wrong password, `/me`, missing/invalid token, logout invalidating the old token, sign in again |
| Generate shareable download links | `server/src/controllers/shares.controller.js`, `client/src/components/ShareModal.jsx`, `client/src/pages/SharePage.jsx` | Created links, copied URL, unlocked public page, previewed and downloaded with a grant |
| File management dashboard | `client/src/pages/DashboardPage.jsx`, `FilesPage.jsx`, `server/src/controllers/dashboard.controller.js` | Dashboard totals and storage usage checked against database records; search/filter/sort/pagination exist in `FilesPage.jsx` |
| Expiry logic for files | `server/src/services/share.service.js` (`computeExpiry`, `loadShareContext`), expiry checks in `server/src/controllers/publicShare.controller.js` | 7-day and custom expiry values checked; past and under-5-minute custom expiry rejected; expired link rejected with `410 SHARE_EXPIRED` for metadata, preview and download |

---

## 4. Likely evaluator questions and accurate answers

### Architecture and general

**Q: What happens, step by step, when I upload a file?**
A: In production the browser first asks `POST /api/files/upload-signature` for permission. The API checks the extension, the size against the 50 MB limit and the remaining quota, and returns a Cloudinary API key, timestamp, signature, a random `public_id` and `type: 'authenticated'`. The browser then uploads the file directly to Cloudinary with those parameters and shows progress. Finally the browser calls `POST /api/files/upload-finalize`. The API checks that the `public_id` is inside the user's folder, reads the asset back from Cloudinary through a signed URL, verifies the size and the real content, reserves storage atomically, and creates the MongoDB record. On any failure it destroys the asset and releases the storage reservation. In local development (no `VITE_API_URL`) the browser uploads to `POST /api/files` with multipart form data instead, and the server does the same validation and storage call.

**Q: Why upload directly to Cloudinary instead of through your API?**
A: Vercel serverless functions limit request body size, and a 50 MB upload through the function would be slow and fragile. Direct upload solves both. Security is kept because the upload uses a signature made with the API secret on the server, the `public_id` is fixed inside the user's folder, and the finalize step re-reads the file and validates its real content before it exists in the user's library.

**Q: Where is the data stored?**
A: MongoDB Atlas stores users, file metadata, share links and activity. Cloudinary stores the file bytes as private `authenticated` assets. Nothing is stored in the browser except the session token and the view preference (grid/list).

**Q: Why does the browser never see a Cloudinary storage URL?**
A: Downloads and previews go through the API. The server finds the file by owner and id, builds a short-lived signed Cloudinary URL on the server, fetches the bytes and streams them back with the correct headers. The URL and the public ID never appear in any API response or in the browser.

### Security

**Q: How are passwords stored?**
A: With bcrypt, 12 rounds. Only `passwordHash` is stored and it is excluded from queries by default (`select: false`). Plain passwords are never logged or saved.

**Q: How does authentication work?**
A: On sign-in or registration the server returns a JWT signed with `HS256` and the server's `JWT_SECRET`. It contains the user id, a token version and the scope `auth`, and expires in 7 days by default. The client sends it as `Authorization: Bearer <token>`. `requireAuth` verifies the signature and issuer, checks the scope, loads the user and compares the token version.

**Q: What happens when I sign out?**
A: `POST /api/auth/logout` increases the user's `tokenVersion` in the database. Every older token has the old version, so it is rejected with `SESSION_ENDED`. Password change and password reset also increase the version, so other sessions end.

**Q: Can User A access User B's file if they know the file id?**
A: No. Every file query includes both `_id` and `owner: req.user._id`. A different owner gets `404 FILE_NOT_FOUND` for view, download, preview, rename, delete, share and restore. The same pattern protects shares and Trash. In our test run, user B received 404 for every one of those operations on user A's file and share.

**Q: How are share links protected?**
A: The link token is 32 random bytes encoded as base64url, so it cannot be guessed. An optional password is hashed with bcrypt. After unlocking (or automatically for links without a password), the visitor gets a short-lived grant JWT (1 hour by default) bound to the share id, the file id and the link's access version. Preview and download verify the grant and re-check the share: revoked, deleted file and expired states are rejected with 410. Changing or removing the password, or revoking the link, increases the access version, so old grants stop working.

**Q: How do you stop someone uploading a virus or a fake file type?**
A: Vaultly validates in layers. The extension must be in the allow-list. `file-type` reads the actual bytes (magic numbers for binary formats, ZIP container inspection for DOCX/XLSX/PPTX, compound-file headers for legacy Office, strict UTF-8 checks for text, and JSON parsing for `.json`). The declared MIME type must match, and the content must match the extension. In production finalize validates the bytes read back from Cloudinary. File names are cleaned of path parts and unsafe characters. It is not an antivirus, but it blocks disguised executables, HTML pretending to be text, SVG pretending to be an image, and mismatched files.

**Q: How is the API protected against abuse?**
A: `express-rate-limit` limits the general API to 1200 requests per 15 minutes per IP, sign-in failures to 20 per 15 minutes, registrations to 20 per hour, password reset requests to 8 per hour, share password attempts to 30 failures per 15 minutes, change-password failures to 10 per 15 minutes, and share emails to 20 per hour per user. Helmet adds security headers and a strict Content-Security-Policy in production. CORS allows only `CLIENT_URL` in production (plus localhost in development). `TRUST_PROXY` is set to 1 on Vercel so rate limits see the real visitor IP.

**Q: How do you prevent NoSQL injection?**
A: Every request body and query string is parsed with a Zod schema. Objects such as `{ "$ne": "" }` fail schema validation before they reach a query. Search input for the name filter is escaped before it becomes a regular expression.

**Q: Does any secret reach the browser?**
A: No. The Cloudinary API secret, MongoDB URI, JWT secret, share-grant secret, SMTP password and cron secret stay in server environment variables. The frontend build contains only the public API origin. `GET /api/health` and `GET /api/meta` return labels and limits, not credentials. We also checked the deployed JavaScript bundle for secret values and found none.

### Files, storage and quota

**Q: How is the storage quota calculated?**
A: Each user has `storageUsed` and `storageLimit` (5 GB by default). Uploads reserve space with one atomic MongoDB update that only succeeds if `storageUsed + size <= storageLimit`, so two parallel uploads cannot both pass the check and exceed the quota. Permanent deletion subtracts the file size, never below zero. Trash items keep counting until they are permanently deleted. The reconcile endpoint (`/api/internal/reconcile-storage`) recalculates `storageUsed` from the retained file records, including Trash.

**Q: What happens if an upload fails halfway?**
A: If validation, quota check or the database write fails in finalize or in the multipart upload, the code releases the reserved storage and destroys the Cloudinary asset (or the local file). The user sees a specific error and can retry. An interrupted direct upload that never reaches finalize is not in the database; the production cleanup job can remove such unreferenced Cloudinary assets older than 24 hours, but only when cleanup is enabled and confirmed with the cleanup safety variables.

**Q: What happens if I upload two files with the same name?**
A: The second one is saved with a numeric suffix, for example `report (2).pdf`, so the first file is never overwritten. A partial unique index on owner + name for active files prevents duplicates even if two uploads finish at the same time; the code picks the next free name and retries.

**Q: Why do previews of text files use a Range request?**
A: The preview modal asks for the first 200 KB only, so large text files open fast. The API supports `Range` on preview and download. Cloudinary ignores `Range` for raw assets and sends the full file with status 200, so the storage service slices the requested bytes itself and replies with a correct `206 Partial Content` and `Content-Range`. For local storage the file stream handles the range directly.

**Q: Does previewing a file count as a download?**
A: No. Only a completed full download (a non-Range request that finishes) increases the download counter, for both owner downloads and share-link downloads. Share-link previews do not increase the share's download count either.

### Sharing and expiry

**Q: What is the difference between Revoke and Delete for a share link?**
A: Revoke keeps the share record and marks it revoked with a timestamp. The link shows **Revoked**, returns `410 SHARE_REVOKED`, rejects old grants, and can never become active again. Delete with confirmation removes only the share record. The token then returns `404 SHARE_NOT_FOUND` and is permanently unusable. In both cases the uploaded file, its MongoDB file record, its Cloudinary asset and all other share links stay unchanged. Backend calls also enforce ownership.

**Q: What is the difference between share-link expiry, Trash retention and permanent deletion?**
A: Share-link expiry stops the link at `expiresAt`; the file stays in the library and the owner can create a new link, change the expiry, or the link stays expired. Trash retention keeps a soft-deleted file restorable for 30 days while it still uses storage; the cleanup job permanently deletes it after that. Permanent deletion (Delete forever or Empty Trash) immediately removes the record, destroys the stored asset and releases storage. They are separate features in separate code paths.

**Q: Are files automatically deleted when a share link expires?**
A: No. That is intentional. Expiry only controls the link. The original file belongs to the owner and is deleted only by the owner, or by the Trash retention job after the owner moves it to Trash.

**Q: How do you handle time zones for expiry?**
A: The UI uses a local date-time input. Before sending a custom expiry, the browser converts it with `new Date(localValue).toISOString()`, which is a UTC timestamp. Presets are computed on the server with `Date.now() + preset`. MongoDB stores a UTC `Date`. Every comparison is between UTC instants, and the UI displays them in the viewer's local time. So a viewer in another time zone sees the correct local time and the link expires at the same instant everywhere.

**Q: What are the limits on custom expiry?**
A: It must be at least 5 minutes in the future and at most 5 years ahead. Invalid or too-early values return `422 INVALID_EXPIRY`. Default is 7 days. A link can also be set to never expire and revoked manually.

**Q: Can a revoked link be restored by editing it?**
A: No. Revoked links cannot be edited or un-revoked (`409 SHARE_REVOKED` on update). The owner creates a new link. Restoring a file from Trash does not reactivate revoked links either.

**Q: What if a visitor unlocks a link and then the owner changes the password?**
A: The old grant becomes invalid because changing the password increases the share's `accessVersion`, and every grant carries the version it was issued with. The visitor must enter the new password.

### Trash and cleanup

**Q: How does the cleanup job run?**
A: Cleanup is fail-closed. In production, Vercel Cron calls `GET /api/internal/cleanup` daily at 03:00 UTC. The endpoint requires `CRON_SECRET` (sent as `Authorization: Bearer <secret>` by Vercel Cron, or `x-cron-secret` manually); without it the endpoint returns 401. It also does nothing unless `CLEANUP_ALLOW_WRITES=true` and the running MongoDB database name and Cloudinary folder match `CLEANUP_EXPECTED_DB_NAME` and `CLEANUP_EXPECTED_FOLDER`. Otherwise it returns `skipped: true` and changes nothing, and the long-running server's scheduled purge also skips. Abandoned-upload cleanup is a dry run unless `CLEANUP_ABANDONED_DRY_RUN=false`; it never deletes an asset referenced by any file record (including Trash), skips when the confirmed database has no Cloudinary records, and aborts above 25 candidates.

When the checks pass, the job claims each expired Trash item with a timestamp (`purgeClaimedAt`) so restore and cleanup cannot both act on the same file. It deletes the stored asset, deletes the database record, and releases storage. If the database does not support transactions (for example a standalone MongoDB), the code falls back to non-transactional execution and logs a warning; MongoDB Atlas replica sets support transactions.

**Q: How do you make sure duplicates and concurrent actions do not corrupt data?**
A: Storage reservation is one atomic update. Permanent deletion uses a claim timestamp and conditional delete, and restore refuses while a purge claim is active. Share revoke/edit only affects the owner's shares. Upload name conflicts retry with the next free name. File and share creates rely on unique indexes (storage key, active owner + name, share token).

### Frontend

**Q: How does DOCX preview work and is it safe?**
A: The browser downloads the DOCX bytes through the authenticated API endpoint (`/files/:id/preview`, or `/share/:token/preview?grant=...`), then lazy-loads Mammoth (`mammoth.browser.min.js`) and converts the document to HTML in the browser. DOMPurify sanitizes the HTML with a restricted profile and forbids tags such as `style`, `script`, `iframe`, `object`, `embed`, `form` and `input`, plus event-handler attributes. Only the sanitized HTML is rendered. Files over 15 MB are not previewed. The preview never increases download counts. Unsupported types show a clear "Preview isn't available" fallback and keep the download button.

**Q: How does the frontend handle expired sessions or errors?**
A: The Axios interceptor adds the token to requests. If the API returns 401 with `AUTH_INVALID`, `SESSION_ENDED` or `AUTH_REQUIRED` for a private request, the client clears the token and returns to sign-in. Error messages prefer the API's `message` field, so the user sees specific text such as "File not found", "There is not enough storage space for this file", or the Cloudinary PDF/ZIP message. Production hides unexpected server errors, while intentional `ApiError` messages are kept.

**Q: Does the UI support mobile?**
A: Yes. The sidebar becomes a slide-over drawer under 1024 px, tables scroll horizontally, modals become bottom sheets on small screens, and the pages use responsive grids. Visual layout checks in a browser were not repeated for this revision; the build and the API were verified.

---

## 5. Failure and edge-case demos (optional, if asked)

| Scenario | What to do | What the evaluator should see |
| --- | --- | --- |
| Wrong file content | Rename a TXT file to `.pdf` and upload it | Specific upload error, no file in the library, storage unchanged |
| File too large | Try a file over 50 MB (do not create a huge file; explain the limit) | "This file is larger than the 50 MB limit" or the API 413 message |
| Unsupported type | Try an `.exe` file | "This file type is not supported" before any upload |
| Duplicate name | Upload the same-named file twice | Second file saved as `name (2).ext`; first file untouched |
| Expired link | Open a prepared expired link | "This link has expired"; preview/download rejected 410 |
| Revoked link | Revoke a link, reload the public page | "This link was turned off" |
| Trashed file link | Move a shared file to Trash, open its link | File no longer available / link revoked |
| Cross-user access | Sign in as account B and call the API with A's file id | `404 FILE_NOT_FOUND` |
| Cleanup protection | Call `/api/internal/cleanup` from a browser without the secret | `401 Unauthorized.` |
| Cleanup disabled | With the secret, when cleanup safety variables are missing | Response has `skipped: true`; no files or storage are changed |

---

## 6. Honest notes for the demo

- Do not claim that real emails are sent: SMTP is not configured in production. The share dialog has no email fields; show the Copy Link button and the "Link copied successfully." message instead.
- Do not claim a full browser click-through of production if you have not done it. What was verified for this revision: 33 isolated automated checks against the real Express app with an in-memory MongoDB and a mocked Cloudinary store (no production credentials, no Cloudinary network calls); the frontend production build; and read-only production checks (health, meta, CORS, security headers, SPA route refresh, API URL in the deployed bundle).
- Do not demo files larger than 50 MB as supported.
- Do not say that files are deleted when a link expires. Explain the three separate concepts (link expiry, Trash retention, permanent deletion).
- If the live site does not show the Copy Link, Delete and email-free share dialog changes yet, say that the newest commit is not deployed yet and show the local source.
- If something fails during the demo, show the error message: Vaultly now shows specific, safe messages for storage problems instead of a generic message.
