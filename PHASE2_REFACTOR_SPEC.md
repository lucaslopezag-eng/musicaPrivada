# ARCHITECTURAL REFACTORING SPECIFICATION — PHASE 2
## MusicaPrivada (v2.1.0)

Full-stack self-hosted personal music streaming PWA (Node.js/Express + React/Vite + SQLite).
Phase 1 addressed critical security, SQLite WAL mode, SSRF protection, and modular route decoupling.
Your mission in **Phase 2** is to implement the **high and medium priority architectural upgrades** outlined in `FUTURE_IMPROVEMENTS_AND_RECOMMENDATIONS.md`.

---

### CORE RULES
1. **Preserve 100% existing functionality**:
   - HTTP Range streaming (`206 Partial Content`), audio caching, offline PWA capability.
   - Synchronized WebVTT lyrics, AI recommendation mode, annual Wrapped/stats engine.
   - Library sync, single/batch song import, visual themes, dark mode aesthetics.
2. **Deterministic Quality & Zero Breakage**:
   - `npm run check` (syntax check), `npm test` (unit/integration suite), and `cd frontend && npm run build` MUST exit with code 0 and zero errors.
3. **Packaging**:
   - Return a single `.zip` containing the complete modified project ready for drop-in deployment, along with a concise changelog.

---

### IMPLEMENTATION REQUIREMENTS

#### 1. Decouple `frontend/src/App.jsx` (~2,900 lines) into Modular Architecture
The current monolithic `App.jsx` blends rendering, player audio engine, auth state, and API logic.

- **Component Decomposition (`frontend/src/components/`)**:
  - `components/auth/LoginScreen.jsx`: Clean dark-theme login form with credentials and error states.
  - `components/layout/Sidebar.jsx`: Navigation shortcuts (Home, Search, Themes, Wrapped/Stats, PWA install, Library).
  - `components/library/PlaylistGrid.jsx`: User playlist card grid.
  - `components/library/SongList.jsx`: Searchable, filterable song collection.
  - `components/library/SongRow.jsx`: Memoized song item (`React.memo`) with pointer drag handles and action triggers.
  - `components/player/PlayerBar.jsx`: Persistent bottom player (cover, title/artist, scrub bar, transport controls, volume, queue button).
  - `components/player/QueuePanel.jsx`: Slide-out/modal queue manager (active tracks, history, AI recommendations).
  - `components/dialogs/AppDialog.jsx`: Accessible modals for prompts/confirmations.
  - `components/dialogs/TrimEditor.jsx`: Audio trimming modal with visual range selectors.
  - `components/dialogs/ContextMenu.jsx`: Floating action menu (Add to playlist, Replace track, Edit info, Delete).
  - `components/views/SearchTab.jsx`: Instant library filter + YouTube external search.
  - `components/views/ThemesTab.jsx`: Visual background and accent switcher.
  - `components/views/LyricsView.jsx`: Fullscreen real-time synced WebVTT lyrics display.

- **Custom Hooks (`frontend/src/hooks/`)**:
  - `hooks/useAuth.js`: Session state, login, logout, token refresh, authenticated `apiFetch`.
  - `hooks/usePlayer.js`: Player state machine powered by **`useReducer`**.
    - Replace ~15 scattered `useState` and manual refs with formal reducer actions:
      `SET_TRACK`, `PLAY`, `PAUSE`, `NEXT_TRACK`, `PREV_TRACK`, `SEEK_TO`, `SET_VOLUME`, `SET_QUEUE`, `TOGGLE_SHUFFLE`, `CYCLE_REPEAT`.
    - Centralize MediaSession API synchronization, stall watchdog, and beacon tracking (`/api/stats/listen`).
  - `hooks/useLibrary.js`: Songs and playlists data fetching, version hash invalidation, optimistic updates.
  - `hooks/useSubtitles.js`: Request, parse, and synchronize `.vtt` cue tracks.
  - `hooks/useOfflineCache.js`: Service worker caching interface for offline audio playback.

- **Virtualization in `SongList.jsx`**:
  - Implement list virtualization (using `react-window` or lightweight custom virtualizer) to mount only visible rows in the DOM. Essential for 60 FPS scrolling and low memory on mobile devices with 500+ songs.

---

#### 2. Persistent Job Queue in SQLite (`src/services/tasks.js`)
Currently, download and import queues reside in process memory. A PM2 reload or server reboot loses active tasks.
- Add migration in `src/migrations.js` for table `jobs`:
  ```sql
  CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    type TEXT NOT NULL, -- 'import', 'download', 'scrape'
    status TEXT NOT NULL, -- 'pending', 'running', 'completed', 'failed'
    progress INTEGER DEFAULT 0,
    payload TEXT, -- JSON
    result TEXT,  -- JSON
    error_message TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_jobs_user_status ON jobs(username, status);
  ```
- Adapt `src/services/tasks.js` to persist queue status to SQLite and recover or fail incomplete jobs on server restart.

---

#### 3. Database Atomicity (`better-sqlite3` or Optimized SQLite Driver)
- Transition `src/db.js` to `better-sqlite3` for synchronous, truly atomic transactions (`db.transaction(...)`).
- Maintain WAL mode (`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;`).

---

#### 4. Database User Management (`users` Table)
- Add migration for `users` table:
  ```sql
  CREATE TABLE IF NOT EXISTS users (
    username TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user', -- 'admin' or 'user'
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    password_updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  ```
- In `src/auth.js`, auto-seed users from `.env` (`APP_USERS`, `ADMIN_USERS`) on first boot without breaking existing credentials.
- Add endpoints:
  - `POST /api/auth/change-password`: Self-service password change (bcrypt hashed).
  - `GET /api/auth/sessions`: List active session tokens.
  - `DELETE /api/auth/sessions/:id`: Revoke a specific session.

---

#### 5. Scraper RAM Optimization (Eliminate Puppeteer / Chromium)
- Puppeteer launches a full Chromium browser consuming 500 MB – 1 GB RAM, causing OOM kills on memory-constrained servers.
- Replace Puppeteer in `scraper/` and `routes/importer.js` with lightweight HTTP requests using the public Spotify Web API token endpoint (`https://open.spotify.com/get_access_token`) or official Spotify Web API client credentials, parsing tracks cleanly via JSON `fetch` without launching headless browsers.

---

#### 6. Security Hardening & Input Validation
- Integrate `helmet` in `server.js` with a strict Content-Security-Policy compliant with PWA service workers and inline themes.
- Implement strict schema validation (using `zod` or centralized validators) across all mutation endpoints.

---

#### 7. Leveled Structured Logging
- Implement structured leveled logging (`debug`, `info`, `warn`, `error`) with size-based rotation.

---

### VERIFICATION
Before delivering:
1. `npm run check` $\rightarrow$ must pass 100% syntax validation.
2. `npm test` $\rightarrow$ all unit/integration tests must pass.
3. `cd frontend && npm run build` $\rightarrow$ production bundle must build cleanly with no errors.
