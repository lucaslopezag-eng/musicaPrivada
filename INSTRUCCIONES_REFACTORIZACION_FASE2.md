# INSTRUCCIONES DE REFACTORIZACIÓN ARQUITECTÓNICA — FASE 2
## MusicaPrivada (v2.1.0)

Este proyecto es una aplicación web PWA completa de streaming de música personal autoalojada (Full-Stack: Node.js/Express + React/Vite + SQLite).
La Fase 1 ya resolvió la seguridad crítica, el modo WAL de SQLite, la protección SSRF y la separación modular de rutas en Express.

Tu misión en esta **Fase 2** es ejecutar las **mejoras arquitectónicas de alta y media prioridad** identificadas en `FUTURE_IMPROVEMENTS_AND_RECOMMENDATIONS.md`, dejando la base de código limpia, modular, de alto rendimiento y lista para producción.

---

### REGLA DE ORO
- **No rompas ninguna funcionalidad existente**: reproducción continua de audio con HTTP Range, Service Worker offline, precarga de canciones, subtítulos sincronizados WebVTT, modo IA / recomendaciones, Wrapped/estadísticas, importación de canciones, temas visuales y modo oscuro.
- **Todo el código debe compilar y pasar las pruebas**: `npm run check`, `npm test` y `npm run build` en `frontend/` deben salir con código de salida 0 y sin errores.
- **Devuelve un único archivo `.zip`** con el proyecto completo modificado listo para sustitución directa y despliegue.

---

### TAREAS REQUERIDAS (FASE 2)

#### 1. Modularización completa del Frontend (`frontend/src/App.jsx`)
`App.jsx` tiene casi 3.000 líneas y mezcla el renderizado de la interfaz con la máquina de estados del reproductor de audio, la autenticación y las llamadas a la API.

- **Crear componentes modulares y limpios en `frontend/src/components/`**:
  - `components/auth/LoginScreen.jsx`: Pantalla de login moderna con selector de usuario y contraseña.
  - `components/layout/Sidebar.jsx`: Barra lateral con accesos rápidos (Inicio, Buscar, Temas, Resumen/Wrapped, Instalar PWA, Mi Biblioteca).
  - `components/library/PlaylistGrid.jsx`: Cuadrícula de playlists del usuario.
  - `components/library/SongList.jsx`: Lista de canciones con cabecera de ordenación, buscador y filtrado.
  - `components/library/SongRow.jsx`: Fila de canción memorizada (`React.memo`) con controles táctiles y menú contextual.
  - `components/player/PlayerBar.jsx`: Barra inferior de reproducción (carátula, título, barra de tiempo interactiva, controles play/pause/skip/repeat/shuffle, volumen, botón de cola).
  - `components/player/QueuePanel.jsx`: Cajón lateral o desplegable de cola de reproducción (canciones en cola, historial y recomendaciones).
  - `components/dialogs/AppDialog.jsx`: Modales de confirmación accesibles (sustituyendo prompts nativos).
  - `components/dialogs/TrimEditor.jsx`: Editor visual de recorte de audio con selector de rango de tiempo.
  - `components/dialogs/ContextMenu.jsx`: Menú flotante para añadir a playlist, sustituir canción, editar metadatos o eliminar.
  - `components/views/SearchTab.jsx`: Búsqueda instantánea en la biblioteca y en YouTube.
  - `components/views/ThemesTab.jsx`: Selector de fondos y temas visuales.
  - `components/views/LyricsView.jsx`: Visualizador a pantalla completa de subtítulos/letras sincronizadas WebVTT.

- **Crear Custom Hooks en `frontend/src/hooks/`**:
  - `hooks/useAuth.js`: Gestión del estado de sesión, login, logout, expiración y helper autenticado `apiFetch`.
  - `hooks/usePlayer.js`: Máquina de estados del reproductor usando **`useReducer`**. Reemplazar los múltiples `useState` dispersos por un reducer con acciones formales:
    - `SET_TRACK`, `PLAY`, `PAUSE`, `NEXT_TRACK`, `PREV_TRACK`, `SEEK_TO`, `SET_VOLUME`, `SET_QUEUE`, `TOGGLE_SHUFFLE`, `CYCLE_REPEAT`.
    - Centralizar la sincronización de MediaSession API, el watchdog anti-cuelgues y el envío de estadísticas de escucha (`sendBeacon` / `/api/stats/listen`).
  - `hooks/useLibrary.js`: Carga y sincronización de canciones, playlists, refresco por versión (`version_hash`) y mutaciones optimistas.
  - `hooks/useSubtitles.js`: Petición, parseo y sincronización en tiempo real de archivos `.vtt`.
  - `hooks/useOfflineCache.js`: Interfaz con el Service Worker y Cache Storage para descarga offline de temas.

- **Virtualización de la lista de canciones en `SongList.jsx`**:
  - Implementar virtualización de renderizado (usando `react-window` o un componente virtualizador ligero) para que las bibliotecas de más de 500 canciones solo monten en el DOM las filas visibles, garantizando 60 FPS estables y mínimo uso de memoria en teléfonos móviles.

---

#### 2. Cola de tareas persistente en SQLite (`src/services/tasks.js`)
Actualmente las tareas de descarga e importación viven en memoria (`downloadQueue`). Si el servidor se reinicia o PM2 recarga, las importaciones en curso se pierden.
- Crear una migración en `src/migrations.js` con la tabla `jobs`:
  ```sql
  CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    type TEXT NOT NULL,
    status TEXT NOT NULL, -- pending, running, completed, failed
    progress INTEGER DEFAULT 0,
    payload TEXT, -- JSON
    result TEXT,  -- JSON
    error_message TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_jobs_user_status ON jobs(username, status);
  ```
- Adaptar `src/services/tasks.js` para persistir el estado de las tareas en SQLite y reanudar o marcar limpiamente las tareas interrumpidas al reiniciar el servidor.

---

#### 3. Migración opcional recomendada a `better-sqlite3`
- La librería asíncrona `sqlite3` actual requiere una cola manual de promesas para serializar transacciones y evitar colisiones `SQLITE_BUSY`.
- Migrar el acceso a datos en `src/db.js` a `better-sqlite3` o asegurar transacciones síncronas atómicas (`db.transaction(...)`), garantizando que la base de datos se mantenga en modo WAL (`journal_mode = WAL`, `synchronous = NORMAL`).

---

#### 4. Gestión de Usuarios en Base de Datos (`users`)
- Crear una migración que cree la tabla `users`:
  ```sql
  CREATE TABLE IF NOT EXISTS users (
    username TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user', -- admin / user
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  ```
- En `src/auth.js`, al arrancar el servidor por primera vez, sembrar automáticamente en `users` los usuarios definidos en el `.env` (`APP_USERS` y `ADMIN_USERS`) para no romper las credenciales existentes.
- Añadir endpoints protegidos:
  - `POST /api/auth/change-password`: Permite al usuario autenticado cambiar su contraseña (hasheada con bcrypt).
  - `GET /api/auth/sessions`: Lista las sesiones activas del usuario.
  - `DELETE /api/auth/sessions/:id`: Revoca una sesión activa específica.

---

#### 5. Optimización del Scraper (Eliminación de Puppeteer)
- En servidores con poca RAM (como el actual, que sufrió OOM Killer), Puppeteer levanta un navegador Chromium completo consumiendo 500 MB – 1 GB de RAM.
- Reemplazar el scraper de Puppeteer en `scraper/` o en `routes/importer.js` por un cliente ligero HTTP basado en la Web API oficial de Spotify (usando `spotify-url-info` optimizado o el endpoint público de tokens de Spotify `https://open.spotify.com/get_access_token`), extrayendo el listado de pistas de playlists y álbumes mediante simples peticiones `fetch`/JSON sin necesidad de lanzar Chromium.

---

#### 6. Cabeceras de Seguridad y Validación de Esquemas
- Integrar `helmet` en `server.js` configurando cabeceras seguras (CSP estricta compatible con PWA, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`).
- Implementar validación de esquemas (con `zod` o comprobaciones centralizadas estrictas) en todas las rutas de mutación (`/api/songs`, `/api/playlists`, `/api/import`, etc.).

---

#### 7. Logging Estructurado
- Reemplazar los logs planos por un logger estructurado por niveles (`debug`, `info`, `warn`, `error`) con rotación automática por tamaño para evitar saturar el disco.

---

### ENTREGABLE FINAL
Al terminar:
1. Comprueba que `npm run check` no devuelve ningún error de sintaxis en los archivos modificados.
2. Comprueba que `npm test` pasa todas las pruebas unitarias y de integración.
3. Comprueba que `cd frontend && npm run build` compila limpiamente sin advertencias ni errores.
4. Genera un archivo `.zip` que contenga todo el proyecto y una breve descripción de los cambios efectuados.
