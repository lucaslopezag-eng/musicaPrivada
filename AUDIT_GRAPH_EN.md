# AUDIT_GRAPH_EN: Architectural Dependency Graph & Defect Matrix
> Source: Technical Audit Report — MusicaPrivada (Claude 3.7/Sonnet 5.5, Oct 16, 2026).
> Format: Token-optimized Topological Directed Acyclic Graph (DAG). All findings preserved with strict fidelity.

```mermaid
graph TD
    subgraph PHASE_0["Phase 0: Secrets & Environment Quarantine"]
        SEC_00["SEC-00 (C-4)<br/>Rotate & Extract Hardcoded Secrets"]
    end

    subgraph PHASE_1["Phase 1: Authentication & Authorization Shield"]
        AUTH_01["AUTH-01 (C-1)<br/>Session Auth & User Model"]
        AUTH_02["AUTH-02 (C-2)<br/>Cover & Static Path Traversal"]
        AUTH_03["AUTH-03 (A-1)<br/>Media Stream Ownership & Auth"]
        AUTH_04["AUTH-04 (A-2)<br/>Playlist IDOR Vulnerabilities"]
        AUTH_05["AUTH-05 (A-8)<br/>SSRF & Command Flags in yt-dlp"]
        AUTH_06["AUTH-06 (M-5d, B-7)<br/>Worker Subtitles & Log Exposure"]
    end

    subgraph PHASE_2["Phase 2: Database & Metadata Integrity"]
        DB_01["DB-01 (A-3)<br/>Eliminate Destructive INSERT OR REPLACE"]
        DB_02["DB-02 (C-3, M-12)<br/>Secure Fast Duration Extraction"]
        DB_03["DB-03 (A-4)<br/>Fix Path Migration User Override"]
        DB_04["DB-04 (M-11)<br/>SQLite Transactions & WAL Mode"]
        DB_05["DB-05 (A-10)<br/>Stats Schema & ID Collision Fix"]
    end

    subgraph PHASE_3["Phase 3: Backend Media Pipeline & Endpoints"]
        MEDIA_01["MEDIA-01 (M-1)<br/>AI Cover Route Registration"]
        MEDIA_02["MEDIA-02 (M-3, M-4)<br/>HTTP Range Parser & Throttle Fix"]
        MEDIA_03["MEDIA-03 (A-7)<br/>Safe Atomic File Operations (Trim/Replace)"]
        MEDIA_04["MEDIA-04 (M-13, M-14)<br/>Error Handlers & Import Queue"]
    end

    subgraph PHASE_4["Phase 4: Service Worker & PWA Caching"]
        PWA_01["PWA-01 (A-9)<br/>Scoped Cache & Timeout Removal"]
        PWA_02["PWA-02 (M-2)<br/>AI Stream URL Query Parameter Fix"]
        PWA_03["PWA-03 (M-10)<br/>Range Request Compatibility & Precache"]
    end

    subgraph PHASE_5["Phase 5: Audio Engine & Core Lifecycle"]
        AUDIO_01["AUDIO-01 (A-5)<br/>Audio Element Mount & Watchdog Re-bind"]
        AUDIO_02["AUDIO-02 (A-6)<br/>SyntheticEvent Next Skip Handler"]
        AUDIO_03["AUDIO-03 (M-9, B-8)<br/>Accurate Playback Accounting & Auto-Resume"]
    end

    subgraph PHASE_6["Phase 6: Frontend State & UI Hardening"]
        UI_01["UI-01 (M-6, M-7)<br/>Filter Drag-and-Drop & Stale Closures"]
        UI_02["UI-02 (M-8)<br/>AI Recommendation Deduplication & Timers"]
        UI_03["UI-03 (M-5a-c)<br/>Subtitle Polling & Cancellation"]
        UI_04["UI-04 (B-1..B-6)<br/>Storage Safeguards, Keys & Dead Code"]
    end

    subgraph PHASE_7["Phase 7: Deployment & Pipeline Consolidation"]
        DEP_01["DEP-01 (M-15)<br/>Unify PM2/Vite Build & Cold DB Backup"]
    end

    SEC_00 --> AUTH_01
    AUTH_01 --> AUTH_02
    AUTH_01 --> AUTH_03
    AUTH_01 --> AUTH_04
    AUTH_01 --> AUTH_06
    AUTH_02 --> MEDIA_01
    AUTH_05 --> MEDIA_03

    SEC_00 --> DB_01
    DB_01 --> DB_02
    DB_01 --> DB_03
    DB_01 --> DB_04
    DB_01 --> DB_05

    DB_02 --> MEDIA_02
    DB_04 --> MEDIA_04
    MEDIA_01 --> PWA_02
    MEDIA_02 --> PWA_03

    AUTH_03 --> PWA_01
    AUTH_01 --> PWA_01
    PWA_01 --> PWA_02
    PWA_02 --> AUDIO_01

    AUTH_01 --> AUDIO_01
    AUDIO_01 --> AUDIO_02
    AUDIO_02 --> AUDIO_03

    AUDIO_03 --> UI_01
    DB_05 --> UI_02
    AUDIO_02 --> UI_03
    UI_01 --> UI_04

    PWA_03 --> DEP_01
    MEDIA_04 --> DEP_01
```

---

## 1. Executive Summary & Baseline Metrics
- **Global Technical Health**: 3/10
- **Maintainability**: 2/10 (Monolithic `server.js` ~1985 lines, `App.jsx` ~2548 lines)
- **Security**: 1/10 (Critical unauthenticated arbitrary file read, forgeable static tokens, cleartext secrets)
- **Data Integrity**: 3/10 (`INSERT OR REPLACE` destroys metadata on sync; unbacked hot SQLite copy)

---

## 2. Structured Node Specifications

### PHASE 0: Secrets & Environment Quarantine

#### [NODE: SEC-00] Credential Exposure & Secret Extraction
- **Audit ID**: C-4
- **Severity**: CRITICAL
- **Targets**: `token`, `nya`, `deploy.py`, `deploy_now.py`, `get_logs.py`, `check_db.py`, `bajar.sh`, `server.js:97-101, 1368-1370`
- **Mechanism**:
  - `token` contains a valid GitHub Personal Access Token (`ghp_`). Not in `.gitignore`; staged by `git add .`.
  - `nya` contains a 40-character secret token.
  - SSH passwords (`[REDACTADO]`), user passwords (`[REDACTADO]`, `[REDACTADO]`), Gemini API keys, and Last.fm secrets are hardcoded in plaintext.
  - `deploy*.py` uses `AutoAddPolicy()` (MITM risk).
  - `bajar.sh` embeds token directly into git remote URL (leaks in `.git/config` and process table).
- **Remediation**:
  1. Move all credentials to `.env` (add `.env` to `.gitignore`).
  2. Implement `dotenv` in `server.js`.
  3. Strip tokens from git history (`git filter-repo` / BFG) and git remote URLs.
  4. Rotate all compromised keys (GitHub PAT, SSH passwords, Gemini keys).
- **Dependencies**: None
- **Blocks**: AUTH-01, DB-01

---

### PHASE 1: Authentication & Authorization Shield

#### [NODE: AUTH-01] Forgeable Authentication & Arbitrary Identity Impersonation
- **Audit ID**: C-1
- **Severity**: CRITICAL
- **Targets**: `server.js:97-135`, `frontend/src/App.jsx:1699-1705`
- **Mechanism**:
  - Single static hardcoded `AUTH_TOKEN = '<redacted>'`.
  - Client token format is trivially forged: `base64(username + ':' + AUTH_TOKEN)`.
  - Auth middleware does not verify user existence in `USERS`. Any string is accepted as `req.user`.
  - `getUserMusicDir(req.user)` executes `fs.mkdirSync(..., { recursive: true })` with unchecked `req.user`, allowing `../` directory creation outside `music/`.
  - Database contains historical records for user `'admin'`, not present in `USERS`.
  - Tokens have no expiry, revocation, or brute-force rate-limiting.
- **Remediation**:
  1. Replace static token with signed, time-limited JWTs or crypto-random session tokens (e.g. `crypto.randomBytes(32)`).
  2. Hash user passwords with `bcrypt`/`argon2` instead of plaintext matching.
  3. Validate `req.user` strictly against existing users list; sanitize `req.user` with alphanumeric regex.
  4. Add login rate limiter (`express-rate-limit`).
- **Dependencies**: SEC-00
- **Blocks**: AUTH-02, AUTH-03, AUTH-04, PWA-01, AUDIO_01

#### [NODE: AUTH-02] Unauthenticated Arbitrary File Read (Path Traversal)
- **Audit ID**: C-2
- **Severity**: CRITICAL
- **Targets**: `server.js:588-595`, `server.js:191-197`
- **Mechanism**:
  - Route `/api/cover/*` is explicitly excluded from authentication (`server.js:116`).
  - Executes `path.join(musicDir, req.params[0])` followed by `res.sendFile()` without checking whether target path remains inside `musicDir`.
  - Express decodes URI components (`..%2f..%2f` -> `../../`), allowing traversal to read `token`, `server.js`, `database.sqlite`, or system files.
  - Secondary flaw: `/api/subtitles/worker/download` checks `startsWith(musicDir)`, allowing access to sibling directories matching the prefix (e.g. `music_backup/`).
- **Remediation**:
  1. Resolve canonical path: `const target = path.resolve(musicDir, req.params[0])`.
  2. Enforce strict boundary check: `if (!target.startsWith(path.resolve(musicDir) + path.sep)) return res.status(403)`.
  3. Apply same boundary check across subtitle download endpoints.
- **Dependencies**: AUTH-01
- **Blocks**: MEDIA-01

#### [NODE: AUTH-03] Unauthenticated Stream & Metadata Ownership Leaks
- **Audit ID**: A-1
- **Severity**: HIGH
- **Targets**: `server.js:115-118, 508-536, 538-586`
- **Mechanism**:
  - `/api/stream/:id` queries solely by numeric autoincrement ID without verifying `songs.username == req.user`.
  - Route excluded from auth headers because native `<audio src="...">` cannot attach headers.
  - AI streaming accepts token via query string `?token=`, leaking permanent credentials in server logs, proxy access logs, and tunnels.
  - Private library tracks of any user can be scraped by sequential ID enumeration.
- **Remediation**:
  1. Introduce short-lived (e.g. 60s) single-use signed stream tickets/tokens for `<audio>` tags or use HttpOnly session cookies.
  2. Verify song ownership: `WHERE id = ? AND username = ?`.
- **Dependencies**: AUTH-01
- **Blocks**: PWA-01

#### [NODE: AUTH-04] Insecure Direct Object References (IDOR) in Playlists
- **Audit ID**: A-2
- **Severity**: HIGH
- **Targets**: `server.js:434-487`, `server.js:797-1016`
- **Mechanism**:
  - `POST/DELETE /api/playlists/:id/songs` and `POST /api/playlists/:id/reorder` do not check if playlist belongs to `req.user`.
  - `DELETE /api/playlists/:id` checks user on playlist table, but downstream `DELETE FROM playlist_songs WHERE playlist_id = ?` executes unconditionally even on unauthorized attempt.
  - `playlistId` in `/import` and `/download-single` is unvalidated.
- **Remediation**:
  1. Add ownership check middleware/clause: `SELECT id FROM playlists WHERE id = ? AND username = ?`.
  2. Reject operations with 403/404 if playlist does not belong to `req.user`.
- **Dependencies**: AUTH-01
- **Blocks**: None

#### [NODE: AUTH-05] SSRF & Option Injection in yt-dlp & Downloader
- **Audit ID**: A-8
- **Severity**: HIGH
- **Targets**: `server.js:1854-1981`, `server.js:900-915`
- **Mechanism**:
  - `url` in `/api/download-single` passed directly to `yt-dlp` without domain allowlist or `--` CLI flag separator (URLs starting with `-` interpreted as CLI options).
  - `coverUrl` and URLs in `/import` fetched with `node-fetch` without verifying IP target, size, or response timeouts (SSRF against localhost and Tailscale network).
  - `noCheckCertificate: true` completely disables TLS verification across downloads.
- **Remediation**:
  1. Add `--` before URL in `yt-dlp` argument array.
  2. Enforce strict URL regex allowlist (e.g. `^https:\/\/(www\.)?(youtube\.com|youtu\.be|spotify\.com)\/`).
  3. Filter internal/private IPs (RFC 1918, 127.0.0.1, Tailscale 100.64.0.0/10) on outbound `node-fetch`.
  4. Enable TLS certificate validation (`noCheckCertificate: false`).
- **Dependencies**: None
- **Blocks**: MEDIA-03

#### [NODE: AUTH-06] Unauthenticated Subtitle Worker Endpoints & Log Exposure
- **Audit ID**: M-5d, B-7
- **Severity**: HIGH / LOW
- **Targets**: `server.js:157-210`, `server.js:768-780`
- **Mechanism**:
  - `/api/subtitles/worker/*` exempted from authentication due to prefix matching `/subtitles`. Any unauthenticated actor can drain queue, inspect absolute server paths, and upload up to 50MB payload before verification (Memory DoS).
  - `/api/logs` exposes full system server log to any logged-in user. `log()` uses synchronous `appendFileSync`; `downloads.log` has no rotation.
- **Remediation**:
  1. Protect `/api/subtitles/worker/*` with a dedicated shared worker secret or internal loopback constraint.
  2. Restrict `/api/logs` to admin role.
  3. Replace `appendFileSync` with asynchronous rotating file stream (e.g. `rotating-file-stream` or `winston`).
- **Dependencies**: AUTH-01
- **Blocks**: None

---

### PHASE 2: Database & Metadata Integrity

#### [NODE: DB-01] Destructive INSERT OR REPLACE Metadata Wiping
- **Audit ID**: A-3
- **Severity**: HIGH
- **Targets**: `server.js:1252-1339`, `server.js:1341-1347`
- **Mechanism**:
  - `INSERT OR REPLACE INTO songs` triggered by `syncMusicFolder()` upon boot, `/api/sync`, and `fs.watch` file events (2s debounce).
  - `REPLACE` in SQLite drops the existing row and recreates it with only specified columns. Unspecified columns (`genre`, `duration`, `chorus_start_ms`, `added_at`, `discovered_via`) reset to NULL/default.
  - `playlist_order` resets to filename prefix number, destroying manual order from `/api/playlist/reorder`.
  - Evidence: 543/544 songs in DB missing genre, 544/544 missing duration. Triggers infinite MusicBrainz API calls (1 req/s) and constant `durationBackfill` re-runs.
- **Remediation**:
  1. Change `INSERT OR REPLACE` to `INSERT ... ON CONFLICT(file_path, username) DO UPDATE SET title = excluded.title, artist = excluded.artist` preserving existing `duration`, `genre`, `chorus_start_ms`, `playlist_order`.
  2. Debounce and scope `fs.watch` to avoid re-syncing whole library on single file writes.
- **Dependencies**: SEC-00
- **Blocks**: DB-02, DB-03, DB-04, DB-05

#### [NODE: DB-02] Command Injection & Inefficient Full-Decode Duration Backfill
- **Audit ID**: C-3, M-12
- **Severity**: CRITICAL / MEDIUM
- **Targets**: `jobs/durationBackfill.js:9-24`, `server.js:356-359`, `server.js:671-698`
- **Mechanism**:
  - `durationBackfill.js` uses `exec()` with unescaped string interpolation: `ffprobe ... "${filePath}"`. Filename sanitization in `server.js` permits `$`, `` ` ``, `;`, `&`, `(`, `)`. Payload `x $(touch ...).opus` executes arbitrary shell commands.
  - Runs automatically 5s after startup across all songs where `duration IS NULL` (all 544 tracks due to A-3).
  - Uses `ffmpeg -i file -f null -` (full file decode) because `ffmpeg-static` lacks `ffprobe`, causing massive CPU spikes on every startup.
- **Remediation**:
  1. Replace `exec()` with `execFile()` or `spawn()` passing arguments as array (immune to shell injection).
  2. Read duration from container headers using native music metadata library (e.g. `music-metadata`) in milliseconds without decoding audio stream.
- **Dependencies**: DB-01
- **Blocks**: MEDIA-02

#### [NODE: DB-03] Unconditional Path Migration Overriding User Ownership
- **Audit ID**: A-4
- **Severity**: HIGH
- **Targets**: `server.js:335-353`
- **Mechanism**:
  - Boot routine iterates over all tracks; if `file_path` does not start with `'skiper/'` or `'alejandro/'`, prepends `'skiper/'` and assigns `username = 'skiper'`.
  - Adding any third user causes their songs to be stolen by `'skiper'` on next server restart.
  - Throws uncaught exception inside callback if `file_path` is NULL.
- **Remediation**:
  1. Remove this one-time legacy migration or restrict it with an idempotency flag table (`migrations`).
  2. Add null-checks for `file_path`.
- **Dependencies**: DB-01
- **Blocks**: None

#### [NODE: DB-04] SQLite Concurrency Conflicts & Transaction Isolation
- **Audit ID**: M-11
- **Severity**: MEDIUM
- **Targets**: `server.js:393-415`, `server.js:1252-1339`, `server.js:250-270`
- **Mechanism**:
  - `/api/playlist/reorder` executes `BEGIN TRANSACTION` on shared singleton SQLite connection without mutex. Concurrent requests cause `cannot start a transaction within a transaction`.
  - Library sync executes individual `db.run` statements per song without transaction wrapping (544 separate fsyncs in journal mode).
- **Remediation**:
  1. Enable WAL mode on startup: `PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;`.
  2. Wrap batch sync inserts in a single transaction (`BEGIN` ... `COMMIT`).
  3. Queue playlist reorders or use statement-level upserts.
- **Dependencies**: DB-01
- **Blocks**: MEDIA-04

#### [NODE: DB-05] Corrupted Cross-User Statistics & ID Collisions
- **Audit ID**: A-10
- **Severity**: HIGH
- **Targets**: `server.js:700-717`, `routes/wrapped.js:15-24, 216`
- **Mechanism**:
  - AI recommendations play history (`ai-12`) saved by parsing prefix as integer `12`, causing JOINs to attribute play history to regular song #12.
  - `wrapped-v2` filters with `WHERE username = ? OR username = 'skiper' OR username IS NULL`, exposing user skiper's listening history to user alejandro.
  - `aiTopSong` attempts to read `discovered_via`, but column is omitted from SELECT query.
  - If < 10 total plays exist, generates mock demo data with IDs 101-107, colliding with real user tracks and playing incorrect audio.
- **Remediation**:
  1. Add dedicated `is_ai` boolean column and `ai_rec_id` foreign key in `play_history`.
  2. Strictly isolate queries by authenticated `username = ?`.
  3. Select `discovered_via` explicitly in Wrapped queries.
  4. Use negative or distinct synthetic IDs for demo fallback data that cannot collide with real song IDs.
- **Dependencies**: DB-01
- **Blocks**: UI-02

---

### PHASE 3: Backend Media Pipeline & Endpoints

#### [NODE: MEDIA-01] Route Shadowing on AI Album Art
- **Audit ID**: M-1
- **Severity**: MEDIUM
- **Targets**: `server.js:588`, `server.js:1669`
- **Mechanism**:
  - Wildcard route `app.get('/api/cover/(.+)', ...)` is registered before `app.get('/api/cover/ai/:id', ...)`.
  - Express matches the first regex route, attempts to load AI cover as local disk file, returns 404 and does not call `next()`. AI cover images never display.
- **Remediation**:
  - Reorder route definitions: declare specific `/api/cover/ai/:id` before generic `/api/cover/*`.
- **Dependencies**: AUTH-02
- **Blocks**: PWA-02

#### [NODE: MEDIA-02] HTTP Range Header Parser Crashes & Global 512KB/s Throttle
- **Audit ID**: M-3, M-4
- **Severity**: MEDIUM
- **Targets**: `server.js:14-22`, `server.js:54-92`
- **Mechanism**:
  - Non-standard Range headers (`bytes=-500`, `bytes=abc`) produce `start = NaN`. Range `bytes=N-` where `N > fileSize` produces negative chunk length. `fs.createReadStream` throws in callback, causing request hanging.
  - Missing `error` event handler on read stream; no HTTP 416 (Range Not Satisfiable) responses.
  - Hardcoded `Throttle(512 * 1024)` rate-limiter applied globally to all streams and PWA offline precaching (caching 1.5GB takes ~50 min). Leaks active `setTimeout` timers on client abort.
  - Streams served with `Cache-Control: no-store`, preventing browser prefetch cache reuse.
- **Remediation**:
  1. Use standard robust range parser (e.g. `range-parser` npm package) and return HTTP 416 on invalid bounds.
  2. Remove artificial 512 KB/s throttle on local/offline stream downloads.
  3. Add `stream.on('error', ...)` and cleanup handlers on `res.on('close', ...)`.
  4. Serve audio with `Cache-Control: public, max-age=31536000, immutable` for static immutable audio files.
- **Dependencies**: DB-02
- **Blocks**: PWA-03

#### [NODE: MEDIA-03] Non-Atomic Destructive Operations (Song Replace, Trim, AI Reject)
- **Audit ID**: A-7
- **Severity**: HIGH
- **Targets**: `server.js:626-669`, `server.js:1754-1776`, `server.js:1854-1900`
- **Mechanism**:
  - Replace song: deletes existing file on disk and DB row *before* starting `yt-dlp` download. If download fails, track is permanently lost and orphan references remain in `playlist_songs`.
  - Skip AI recommendation: skipping track calls `/reject` which deletes audio file from disk. Transport control has destructive side-effect.
  - Trim song: unlinks original file before renaming temporary file; failure causes permanent file loss. `-ss` placed after `-i` with `-c copy` creates imprecise keyframe cuts in Opus. Subtitles `.vtt` become desynchronized.
- **Remediation**:
  1. Download replacement to `.tmp` first; only update DB and replace old file upon download completion in an atomic step.
  2. Soft-delete or archive rejected AI songs instead of immediate unlinking.
  3. Perform trim with backup copy; re-encode keyframe boundary or adjust start timestamps; regenerate or offset `.vtt` subtitles.
- **Dependencies**: AUTH-05
- **Blocks**: None

#### [NODE: MEDIA-04] Blind Import & Process Error Handling
- **Audit ID**: M-13, M-14
- **Severity**: MEDIUM
- **Targets**: `server.js:44-49, 1341-1347`, `server.js:797-1016`, `scraper/scrape.js`
- **Mechanism**:
  - `uncaughtException` and `unhandledRejection` catch errors but do not exit or recover, leaving Node process in corrupted state.
  - `/api/import` returns HTTP 200 immediately without task ID, job status, or error tracking.
  - Concurrent imports share `scraper/canciones.txt` and numeric index `i+1`, causing race conditions and file collisions.
  - `express.json()` default 100KB limit causes silent HTTP 413 on large playlist imports without UI warning.
  - Scraper relies on fragile Spotify `data-testid` and requires separate `puppeteer` installation.
- **Remediation**:
  1. Implement task ID / status endpoint for asynchronous imports (`/api/tasks/:id`).
  2. Increase `express.json({ limit: '10mb' })` and handle 413 with explicit JSON error.
  3. Isolate temporary files per import job (`scraper/canciones_${jobId}.txt`).
  4. Graceful restart on fatal unhandled exceptions.
- **Dependencies**: DB-04
- **Blocks**: DEP_01

---

### PHASE 4: Service Worker & PWA Caching

#### [NODE: PWA-01] Cross-User Cache Leakage & Aggressive 4s API Timeout
- **Audit ID**: A-9
- **Severity**: HIGH
- **Targets**: `frontend/public/sw.js:44-71, 105-124`
- **Mechanism**:
  - `networkFirstApi` aborts any network request (including mutating POST requests) after 4 seconds and responds with HTTP 503 "Offline". Operations like trimming or slow searches appear failed to client while continuing on server.
  - API GET responses cached using URL as key without user context or auth token. On offline fallback, User B receives cached data belonging to User A (`/api/songs`, stats, logs).
- **Remediation**:
  1. Exclude mutating methods (`POST`, `PUT`, `DELETE`) from Service Worker caching or synthetic 503 generation.
  2. Scope cache keys by authenticated user ID (or purge cache on logout / user switch).
  3. Increase or remove arbitrary 4s timeout for long-running endpoints.
- **Dependencies**: AUTH-01, AUTH-03
- **Blocks**: PWA-02

#### [NODE: PWA-02] Malformed AI Stream URL & Double Query Delimiter
- **Audit ID**: M-2
- **Severity**: MEDIUM
- **Targets**: `frontend/src/App.jsx:949, 1096-1109, 1060-1075`, `frontend/public/sw.js:49`
- **Mechanism**:
  - Code appends `?bypass_sw=1` to URL that already contains `?token=...`, producing invalid URLs with two `?` (`/stream/ai/12?token=abc?bypass_sw=1`).
  - SW check `searchParams.has('bypass_sw')` returns `false`. Stream requests route through SW against design.
  - Server token parser receives trailing corrupted characters, breaking authentication if base64 padding differs.
  - AI track prefetch omits token, failing with 401.
- **Remediation**:
  1. Use standard `URL` / `URLSearchParams` API: `url.searchParams.set('bypass_sw', '1')`.
  2. Ensure token is appended to AI prefetch requests.
- **Dependencies**: MEDIA-01, PWA-01
- **Blocks**: AUDIO_01

#### [NODE: PWA-03] Range Request Breakage in Offline Audio & Unbounded Precache
- **Audit ID**: M-10
- **Severity**: MEDIUM
- **Targets**: `frontend/public/sw.js:73-88, 171-235`, `frontend/src/pwa.js:56-65`
- **Mechanism**:
  - SW returns complete HTTP 200 response to audio HTTP Range requests when offline. Breaks playback on Safari/iOS and prevents seeking on Chromium.
  - Full-library precache runs inside `event.waitUntil()`; browsers kill SW on long operations.
  - On `QuotaExceededError`, loop continues failing repeatedly song by song without aborting.
  - `precacheSongs` fails silently if `navigator.serviceWorker.controller` is null on first visit.
- **Remediation**:
  1. Synthesize proper HTTP 206 Partial Content responses from cached blobs using slice notation.
  2. Chunk precache jobs in background client loop rather than monolithic `waitUntil()`.
  3. Abort precache batch immediately upon `QuotaExceededError` and notify user.
- **Dependencies**: MEDIA-02
- **Blocks**: DEP_01

---

### PHASE 5: Audio Engine & Core Lifecycle

#### [NODE: AUDIO-01] Post-Login Audio Element Mount Race & Inactive Watchdogs
- **Audit ID**: A-5
- **Severity**: HIGH
- **Targets**: `frontend/src/App.jsx:175-354`, `frontend/src/App.jsx:1684, 2187-2189`
- **Mechanism**:
  - `useEffect(..., [])` hooks for Android keep-alive, track-end watchdog, and stalled/waiting audio recovery run once on mount.
  - On fresh login or expired token, `App` renders login screen (line 1684); `<audio ref={audioRef}>` is not rendered yet (`audioRef.current === null`).
  - Listeners exit immediately without binding and never re-run after login state changes. Watchdog and keep-alive remain dead until full browser reload.
- **Remediation**:
  1. Mount persistent audio element outside authentication conditional branch, OR
  2. Add `[token]` or `[isAuthenticated]` as dependency to lifecycle hooks, re-binding listeners when audio element mounts.
- **Dependencies**: AUTH-01, PWA-02
- **Blocks**: AUDIO_02

#### [NODE: AUDIO-02] Next Button SyntheticEvent Argument Collision
- **Audit ID**: A-6
- **Severity**: HIGH
- **Targets**: `frontend/src/App.jsx:2393`, `frontend/src/App.jsx:840-908`
- **Mechanism**:
  - `onClick={handleNext}` passes React `SyntheticBaseEvent` (truthy object) as first parameter `isNaturalEnd`.
  - When clicking "Next":
    1. If `repeatMode === 'one'`, song restarts instead of skipping.
    2. Skipped songs never recorded as `completed = false` (skews skip analytics).
    3. At end of queue with repeat off, playback stops instead of returning to start.
    4. AI recommendation is not rejected on user skip.
- **Remediation**:
  - Change button handler to explicit parameterless call: `onClick={() => handleNext(false)}`.
- **Dependencies**: AUDIO_01
- **Blocks**: AUDIO_03, UI_03

#### [NODE: AUDIO-03] Playback Accounting Inaccuracy & Distorted Auto-Resume
- **Audit ID**: M-9, B-8
- **Severity**: MEDIUM / LOW
- **Targets**: `frontend/src/App.jsx:936-973, 1076-1108, 2197-2262`
- **Mechanism**:
  - Playback duration accumulates while `isPlayingRef.current` is true, including time spent buffering or stalled.
  - Final playback chunk lost on window close (no `pagehide` / `navigator.sendBeacon` handler).
  - Server trusts client-reported `listen_duration_ms` blindly.
  - Audio resume handler on "system pause" (line 2197) does not detect audio output route changes (headphone disconnection), blasting audio through speakers.
- **Remediation**:
  1. Accumulate listen time strictly from `timeupdate` deltas or verify audio playing state.
  2. Implement `window.addEventListener('pagehide', ...)` using `navigator.sendBeacon`.
  3. Validate `listen_duration_ms <= song.duration + 5000` on server.
  4. Check `audioDestination` / user interaction before auto-resuming system pauses.
- **Dependencies**: AUDIO_02
- **Blocks**: UI_01

---

### PHASE 6: Frontend State & UI Hardening

#### [NODE: UI-01] Filter Drag-and-Drop Index Mismatch & Stale Closures
- **Audit ID**: M-6, M-7
- **Severity**: MEDIUM
- **Targets**: `frontend/src/App.jsx:1591-1682`, `server.js:393-415, 476-487`
- **Mechanism**:
  - When search filter is active, drag indices originate from `filteredSongs`, but drop handler applies them to `songs` array, corrupting playlist order.
  - HTML5 native drag-and-drop non-functional on mobile touchscreens.
  - `renderedSongs` useMemo omits `shuffleMode`, `currentAiRec`, `token` from dependency array; row click handlers execute with stale closure values until unrelated dependency updates.
- **Remediation**:
  1. Map `filteredSongs` dragged items back to real IDs in `songs` array before computing reordered array.
  2. Disable drag reordering while search filter query is non-empty.
  3. Correct `useMemo` dependency array or move click handlers outside memoization.
  4. Implement pointer/touch event fallback for mobile reordering.
- **Dependencies**: AUDIO_03
- **Blocks**: UI_04

#### [NODE: UI-02] AI Recommendations Race Conditions & Unbounded Memory
- **Audit ID**: M-8
- **Severity**: MEDIUM
- **Targets**: `server.js:1353-1366, 1579-1635, 1778-1830`, `frontend/src/App.jsx:612-640`
- **Mechanism**:
  - No concurrency lock on AI generation: rapid clicks trigger multiple simultaneous LLM calls and downloads.
  - `ai_recommendations` table lacks `UNIQUE` constraint, resulting in duplicate recommendation groups (42 duplicates found in DB).
  - Client creates `setInterval` on each call without clearing on unmount or mode switch.
  - `ai_history.txt` read entirely into memory on every request without rotation or size cap.
- **Remediation**:
  1. Add `isGenerating` mutex / debouncing lock.
  2. Add `UNIQUE(title, artist, username)` constraint to `ai_recommendations`.
  3. Track and clear interval timer in `useEffect` cleanup.
  4. Cap `ai_history.txt` to last 100 entries.
- **Dependencies**: DB-05
- **Blocks**: None

#### [NODE: UI-03] Subtitle Polling Leak, Race Conditions & Orphan Audio
- **Audit ID**: M-5a-c, B-4
- **Severity**: MEDIUM / LOW
- **Targets**: `frontend/src/App.jsx:377-427, 1279-1300, 1367-1390`
- **Mechanism**:
  - If `.vtt` file does not exist, client polls every 10s indefinitely.
  - AI tracks (`id = 'ai-12'`) return 404 immediately without queueing.
  - No cancellation token: delayed response from previous track overwrites subtitles of current track.
  - Trim audio preview elements left orphaned if modal closed before `loadedmetadata`.
  - Unhandled promise rejection on `fetch().then(r => r.json())` without `.catch()`.
- **Remediation**:
  1. Limit subtitle polling retries to 3 attempts with exponential backoff.
  2. Use abort controller / request sequence ID to discard stale subtitle responses.
  3. Clean up trim audio element and listeners in modal unmount effect.
  4. Add proper `.catch()` handlers to all fetch chains.
- **Dependencies**: AUDIO_02
- **Blocks**: None

#### [NODE: UI-04] Defensive Storage Access, Key Collisions & Dead Code Removal
- **Audit ID**: B-1, B-2, B-3, B-5, B-6
- **Severity**: LOW
- **Targets**: `frontend/src/App.jsx`, `server.js:8, 489-506`
- **Mechanism**:
  - Direct `localStorage` calls at lines 121-123 and 2361 lack `try/catch` (crashes if storage blocked).
  - React `key={i}` index keys on dynamic song lists; Toast ID collisions with `Date.now()`.
  - Native blocking `prompt()` / `confirm()` used instead of custom modals.
  - Watchdog checks every 500ms even when audio paused (wastes CPU/battery).
  - Dead code: `smartShuffle` calls nonexistent `/api/ai-shuffle`; unused `getTracks` import; unused `ffprobePath`; duplicate v1 wrapped route.
  - Absolute server paths leaked to client in `GET /api/songs`; synchronous `fs.existsSync` in loop.
- **Remediation**:
  1. Wrap all storage in `safeGetItem` / `safeSetItem`.
  2. Replace index keys with unique compound keys (`song.id` + index); use `crypto.randomUUID()` for toasts.
  3. Pause watchdog timer when audio paused.
  4. Purge dead endpoints, unused imports, and variables.
  5. Strip absolute disk paths before sending song rows to frontend.
- **Dependencies**: UI_01
- **Blocks**: None

---

### PHASE 7: Deployment & Pipeline Consolidation

#### [NODE: DEP-01] Pipeline Unification & Cold SQLite Backups
- **Audit ID**: M-15
- **Severity**: MEDIUM
- **Targets**: `start.sh`, `bajar.sh`, `vite.config.js`, `package.json`
- **Mechanism**:
  - `start.sh` launches Vite dev server with `nohup`; `bajar.sh` compiles production `dist` served by Express via PM2.
  - `bajar.sh` copies SQLite database with raw `cp` and restores with `mv` while Node process holds active write lock, risking database corruption.
  - `bajar.sh` lacks `set -e`, deletes `dist` before compile without verification, and never runs `npm install` for root or scraper dependencies.
- **Remediation**:
  1. Standardize on PM2 serving built `dist` via Express static middleware.
  2. Use SQLite online backup API (`sqlite3` `.backup()` or `sqlite3 database.sqlite ".backup 'backup.sqlite'"`) instead of raw filesystem copies.
  3. Add `set -euo pipefail` to bash scripts; install root and frontend dependencies before build.
- **Dependencies**: PWA-03, MEDIA-04
- **Blocks**: None

---

## 3. Implementation Order (Topological Sort)
1. **SEC-00** (Isolate & rotate credentials)
2. **AUTH-01** -> **AUTH-02** -> **AUTH-03** -> **AUTH-04** -> **AUTH-05** -> **AUTH-06**
3. **DB-01** -> **DB-02** -> **DB-03** -> **DB-04** -> **DB-05**
4. **MEDIA-01** -> **MEDIA-02** -> **MEDIA-03** -> **MEDIA-04**
5. **PWA-01** -> **PWA-02** -> **PWA-03**
6. **AUDIO-01** -> **AUDIO-02** -> **AUDIO-03**
7. **UI-01** -> **UI-02** -> **UI-03** -> **UI-04**
8. **DEP-01**
