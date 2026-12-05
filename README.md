# MusicaPrivada

Biblioteca musical privada autoalojada: API Express 5 + SQLite que sirve una PWA React (Vite) con reproducción en segundo plano, letras sincronizadas (.vtt), playlists, recomendaciones IA y modo offline.

## Estructura

```
server.js                 Arranque: config → BD/migraciones → usuarios → rutas → tareas → listen
src/
  config.js               Variables de entorno validadas (.env)
  auth.js                 Sesiones, bcrypt, cookie HttpOnly, limitador, cambio de contraseña
  users.js                Usuarios en la tabla `users` (sembrados desde APP_USERS)
  db.js                   better-sqlite3 (o node:sqlite): transacciones síncronas, backup online
  migrations.js           Esquema (users, jobs, sessions…) + migraciones de datos idempotentes
  security.js             helmet: CSP estricta, X-Frame-Options, HSTS, Permissions-Policy
  schema.js, validation.js  Esquemas de validación de todas las rutas de mutación
  paths.js                Resolución segura de rutas (anti path traversal)
  logger.js               Log estructurado por niveles (texto/JSON) con rotación
  http.js                 Validación de ids y propiedad (playlists/canciones)
  media/                  Range RFC 9110, streaming, duración, WebVTT
  net/                    Protección SSRF, lista blanca de URLs de yt-dlp
  services/               Biblioteca, cola de trabajos persistente, yt-dlp, subtítulos,
                          géneros, IA, lector de Spotify por HTTP (sin Chromium)
routes/                   Endpoints HTTP por dominio
jobs/durationBackfill.js  Relleno de duraciones sin shell
scripts/                  setup, user (gestión de usuarios), hash-password, backup-db, check-syntax
deploy/update.sh          Actualización en producción
tools/                    Utilidades (remote_ops.py, worker de subtítulos, etc.)
test/                     Pruebas node:test (sin dependencias externas)
frontend/                 PWA (React 19 + Vite)
  src/hooks/              usePlayer (useReducer), useAuth, useLibrary, useSubtitles,
                          useOfflineCache, useAiRecommendations, useVirtualList…
  src/components/         auth, layout, library (SongList virtualizada), player,
                          dialogs, views, pwa
```

## Instalación

Requisitos: Node ≥ 20 y PM2 (`npm i -g pm2`). Ya no hace falta Puppeteer/Chromium: las playlists de Spotify se leen por HTTP. Para importar playlists completas (más de ~100 pistas) crea una app gratuita en developer.spotify.com y rellena `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET`.

```bash
npm install                  # dependencias del servidor
npm run setup                # crea .env: usuarios (bcrypt), token del worker, claves API
npm run build                # compila el frontend en frontend/dist
pm2 startOrReload ecosystem.config.js && pm2 save
```

Desarrollo local: `bash dev.sh` (API en :3001 y Vite con proxy `/api` en :8084).

## Actualizar una instalación existente (versión anterior a 2.0)

1. **Rotar credenciales** (estaban en el repositorio en texto plano): token de GitHub, contraseña SSH del servidor, claves de Gemini y Last.fm y contraseñas de los usuarios de la app. Revocar las antiguas en cada proveedor.
2. Limpiar el historial de git de `token`, `nya` y `deploy*.py` / `get_logs.py` / `check_db.py` (`git filter-repo --invert-paths --path token --path nya ...`) y forzar el push. Quitar el token de la URL del remoto: `git remote set-url origin git@github.com:<usuario>/<repo>.git`.
3. Dejar de versionar la base de datos: `git rm --cached database.sqlite && git commit`.
4. En el servidor: `git pull`, `npm install`, `npm run setup` (o copiar `.env.example` a `.env` y rellenarlo).
5. `bash deploy/update.sh` (hace copia online de la BD, instala, compila y sustituye los procesos `spotify-api`/`spotify-web` por el proceso único `musica-privada`).
6. Worker de subtítulos del PC: usar `tools/pc_subtitle_worker.py` (o añadir la cabecera `X-Worker-Token` al worker actual) con el valor de `SUBTITLE_WORKER_TOKEN`.

Al primer arranque las migraciones (registradas en `schema_migrations`) normalizan rutas, fusionan dos filas duplicadas heredadas, deduplican recomendaciones IA y activan WAL. Los clientes con un token antiguo vuelven a la pantalla de login una vez. La caché offline de canciones se vuelve a descargar una vez (ahora es por usuario).

## Operación

| Tarea | Comando |
|---|---|
| Copia de seguridad en caliente | `npm run backup` (→ `backups/`, conserva `BACKUP_KEEP`) |
| Pruebas | `npm test` |
| Comprobación de sintaxis | `npm run check` |
| Cambiar mi contraseña / cerrar sesiones | En la app: **Instalar App → Cuenta** |
| Usuarios (alta, contraseña, rol, baja) | `npm run user -- list \| add <u> [--admin] \| passwd <u> \| role <u> admin\|user \| remove <u>` |
| Logs más detallados | `LOG_LEVEL=debug` (incluye cada petición con su `X-Request-Id`); `LOG_FORMAT=json` para jq/Loki |
| Desplegar desde el PC | `python tools/remote_ops.py deploy` (clave SSH, host verificado) |
| Logs de producción | `pm2 logs musica-privada` o `python tools/remote_ops.py logs` |

## Actualizar desde 2.0.x (Fase 2)

1. `bash deploy/update.sh` (o `git pull && npm install && npm run build`). `npm install` regenera `package-lock.json` (cambian las dependencias: `better-sqlite3` y `helmet` sustituyen a `sqlite3`; conviene versionar el lock nuevo).
2. En el primer arranque se crean las tablas `users` y `jobs` y los usuarios de `APP_USERS` se copian a la BD. Las sesiones abiertas siguen siendo válidas.
3. A partir de ahí las contraseñas viven en la BD: cambiarlas en `.env` ya no tiene efecto sobre usuarios existentes (usa la app o `npm run user -- passwd <usuario>`). `APP_USERS` puede vaciarse; `ADMIN_USERS` sigue decidiendo quién es administrador.
4. Opcional: `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` para importar playlists completas. Se puede borrar `scraper/node_modules` (lo hace `update.sh`).

El detalle de los cambios de la Fase 2 está en `CHANGELOG_PHASE2.md`; el de la Fase 1, en `REFACTOR_REPORT.md`; las mejoras pendientes, en `FUTURE_IMPROVEMENTS_AND_RECOMMENDATIONS.md`.
