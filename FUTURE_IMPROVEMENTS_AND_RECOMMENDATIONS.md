# Mejoras futuras y recomendaciones

> **Estado tras la Fase 2 (v2.1.0)** — ver `CHANGELOG_PHASE2.md`. Hechas: división de `App.jsx` (hooks + componentes, reproductor con `useReducer`), lista virtualizada, cola de tareas persistente (`jobs`), `better-sqlite3`, usuarios en BD con cambio de contraseña y revocación de sesiones, lector de Spotify sin Puppeteer, `helmet` + CSP estricta, validación por esquemas en todas las mutaciones, logs estructurados por niveles. Siguen pendientes: unificar `songs.playlist_order` con `playlist_songs`, tokens por worker de subtítulos, persistir también la cola de subtítulos, TypeScript, OpenAPI, i18n, E2E con Playwright en CI y pruebas de componentes.

## 1. Errores adicionales encontrados y corregidos (fuera del grafo de auditoría)

### Backend y datos
1. **`songs.added_at` nunca existió.** `ALTER TABLE … ADD COLUMN added_at DATETIME DEFAULT CURRENT_TIMESTAMP` falla siempre en SQLite (default no constante) y el error se ignoraba. Ahora se crea sin default y el upsert la rellena al insertar.
2. **Dos canciones duplicadas en la BD real** (`0377_Black Betty…`, `0384_LEMONADE…`) con `file_path` sin prefijo: la migración antigua fallaba en cada arranque por la restricción UNIQUE. Se fusionan en la fila canónica (playlists, historial, metadatos).
3. **Recomendaciones IA borradas en silencio.** `migrateLegacyFiles` movía en cada arranque los archivos de `.ai_music/` a `.ai_music/skiper/` sin actualizar `ai_recommendations.file_path`; después `/api/ai-recommendations` borraba esas filas por "archivo inexistente". Ahora la migración es única y actualiza las rutas, y el resolvedor localiza los archivos por nombre.
4. **Rutas absolutas de otra máquina** en `ai_recommendations` (`/home/lucas/spotify/musicaPrivada/.ai_music/…`) no coincidían con el directorio de despliegue (`/home/lucas/spotify`). Se normalizan a rutas relativas.
5. **Carrera de arranque:** `syncMusicFolder()` se ejecutaba al cargar el módulo, antes de que terminase `CREATE TABLE` en una BD nueva. Ahora el arranque es secuencial y asíncrono.
6. **Portadas IA con 404 garantizado:** además del sombreado de rutas (M-1), `res.sendFile` ignora por defecto rutas con segmentos que empiezan por punto (`.ai_music`).
7. **Resumen v2 sin `skipStats`:** las diapositivas de tasa de salto y lealtad mostraban siempre 0 %.
8. **"Descubierta por IA" falsa:** `aiTopSong` recurría a `topSongs[4]` aunque no hubiera ninguna canción de IA.
9. **Diapositiva del maratón sin audio:** la consulta no devolvía `top_song_id`.
10. **Consulta de "bucle" no determinista** con marcas de tiempo empatadas; ordenada por `(played_at, id)`.
11. **Filas huérfanas en `playlist_songs`** al borrar canciones; ahora se borran en la misma transacción (y se limpiaron las existentes).
12. **`/api/sync` resincronizaba a todos los usuarios** a petición de cualquiera; ahora solo al solicitante.
13. **Recomendaciones IA atascadas en `pending`** para siempre si la descarga fallaba; ahora pasan a `failed`.
14. **Consulta a MusicBrainz rota** con comillas en el título (sintaxis Lucene); se eliminan.
15. **El cuerpo JSON se parseaba antes de autenticar** (superficie de DoS pre-auth); ahora después.
16. **`cors()` abierto a cualquier origen**; ahora desactivado salvo `CORS_ORIGINS`.
17. **`/api/songs` registraba una línea por cada archivo ausente en cada petición**; ahora un resumen.
18. **Borrar una canción no borraba su `.vtt`.**
19. **`tools/import_manual.js` (antes en raíz) nunca funcionó:** insertaba en columnas inexistentes (`image`, `url`) con ids de texto.
20. **Scraper:** no cerraba Chromium si fallaba, no devolvía código de error y todas las importaciones compartían `canciones.txt`.
21. **Despliegue:** `bajar.sh` hacía `git reset --hard` con la BD potencialmente versionada y restauraba con `mv` en caliente; el proceso `spotify-web` servía Vite preview en paralelo a Express.

### Frontend
22. **Generación IA duplicada:** `setPlaybackMode('ai')` y el `useEffect` de `shuffleMode` llamaban ambos a `fetchAiRecs`.
23. **Pulgar abajo enviaba dos rechazos** (`rejectAiRec` + `handleNext`).
24. **Repetir-una perdía la contabilidad:** tras `onEnded`, `listenStartTime` quedaba a `null` y la segunda vuelta no contaba.
25. **El watchdog que fuerza la siguiente pista no registraba la escucha.**
26. **Resumen:** temporizador de la diapositiva 26 que accedía a `audioRef.current` nulo tras cerrar (TypeError); fuga de elementos `Audio` de precarga; comparación de URL relativa vs absoluta que recargaba siempre el audio.
27. **Texto corrupto "Γû╢"** en el botón "Reproducir Resumen" (mojibake de "▶").
28. **Editor de recorte:** `play()` sin `catch` (promesa rechazada sin manejar) y audio huérfano que podía reabrir el modal.
29. **"Añadida a la playlist" y "Quitada de la playlist"** se mostraban aunque la petición fallara.
30. **Borrar canción no comprobaba `response.ok`:** `fetch` no lanza en 4xx/5xx, así que la UI la daba por borrada.
31. **Service Worker:** abortaba a los 3 s la carga del shell y, sin caché, devolvía "App offline" en redes lentas (primer acceso desde móvil).
32. **No existía cierre de sesión;** el token solo se limpiaba con un 401.
33. **Usuarios no administradores perdían el progreso de importación** al restringir `/api/logs`: ahora ven el log de sus propias tareas.

### Detectados en la revisión independiente posterior (también corregidos)
34. Una sustitución en cola usaba una copia de la fila tomada al recibir la petición: dos sustituciones seguidas, o sustituir una canción borrada mientras esperaba, dejaban huérfanos o resucitaban la canción. Ahora se relee dentro del cerrojo y se aborta si no existe o el `UPDATE` no afecta a una fila.
35. El recorte se aplicaba sobre la fila leída fuera del cerrojo; ahora se relee dentro y el cliente envía la `rev` esperada (409 si cambió).
36. Recortar la canción en reproducción dejaba el `<audio>` pidiendo rangos de la URL anterior sobre el archivo nuevo; ahora se recarga con la nueva revisión.
37. La portada antigua seguía en caché tras sustituir con el mismo nombre de archivo: las portadas se versionan con `?v=rev`.
38. Una escritura de otra petición lanzada durante una transacción abierta quedaba dentro de ella (y se perdía con un ROLLBACK): las escrituras externas esperan a que terminen las transacciones (AsyncLocalStorage).
39. Trabajos de subtítulos de audios recortados, sustituidos o borrados podían escribir un `.vtt` desfasado: se cancelan.
40. En modo IA, las recomendaciones escuchadas enteras se volvían a ofrecer y la cola nunca se rellenaba al agotarse: ahora se marcan como `played` y se pide una nueva tanda.
41. Una canción de la cola explícita sonaba dos veces si se pulsaba en el panel.
42. Al cerrar sesión, el último tramo de escucha se enviaba después de revocar la sesión (401).
43. Sin `SUBTITLE_WORKER_TOKEN`, el worker quedaba abierto a internet detrás de un proxy local que no enviara `X-Forwarded-For` (como el de Vite); ahora solo se exime si `HOST` es loopback, y el proxy de Vite reenvía `X-Forwarded-For`.

## 2. Refactorizaciones arquitectónicas recomendadas

### Prioridad alta
- **Dividir `App.jsx` (~2.900 líneas).** Propuesta:
  - Hooks: `useAuth` (sesión, logout, `apiFetch`), `usePlayer` (audio, colas, `handleNext/Prev`, contabilidad de escucha, MediaSession, keep-alive, watchdog), `useLibrary` (canciones, playlists, versión), `useSubtitles`, `useAiRecommendations`, `useOfflineCache`.
  - Componentes: `LoginScreen`, `Sidebar`, `PlaylistGrid`, `SongList` (+ `SongRow` memorizado con `React.memo`), `PlayerBar`, `QueuePanel`, `LyricsView`, `TrimEditor`, `ContextMenu`, `SearchTab`, `ThemesTab`, `InstallTab`.
  - El estado del reproductor (cola, autoQueue, historial, modo, repetición, recomendación actual) encaja en un `useReducer` con acciones explícitas (`NEXT`, `PREV`, `ENDED`, `PLAY_SONG`…); hoy está repartido en ~15 `useState` y refs sincronizados a mano, origen de casi todos los cierres obsoletos encontrados.
- **Cola de tareas persistente.** Las tareas (`src/services/tasks.js`) y la cola de subtítulos viven en memoria: un reinicio pierde importaciones en curso. Una tabla `jobs` en SQLite con estado y reintentos basta para este volumen.
- **`better-sqlite3` en lugar de `sqlite3`.** Su API síncrona hace que una transacción sea atómica respecto al event loop. Con `sqlite3` asíncrono hay que mantener a mano la cola de transacciones y el aislamiento de escrituras externas (`src/db.js`); las lecturas ajenas durante una transacción todavía ven datos sin confirmar.
- **Lista virtualizada** (`react-window`) para bibliotecas de 500+ canciones: hoy cada fila se monta en el DOM.

### Prioridad media
- **Unificar el orden de la biblioteca:** `/api/playlist/reorder` escribe `songs.playlist_order` mientras que las playlists usan `playlist_songs.playlist_order`; "Mi Biblioteca" ya es una playlist, así que el primero sobra.
- **Gestión de usuarios en BD** (tabla `users` con hash, rol y fecha de cambio de contraseña) en lugar de `APP_USERS`; endpoint para cambiar contraseña y listado/revocación de sesiones activas.
- **Sustituir el scraper de puppeteer** (selectores `data-testid` frágiles, Chromium completo en el servidor) por la Web API de Spotify con credenciales de cliente.
- **Cabeceras de seguridad** (Content-Security-Policy, `Permissions-Policy`) con `helmet`, una vez extraídos los estilos en línea.
- **Logs estructurados** (pino) con niveles e identificador de petición.
- **Worker de subtítulos:** tokens por worker (revocables) y prioridad por usuario.

### Prioridad baja
- Estilos en línea → CSS Modules o clases; hoy dificultan los temas y una CSP estricta.
- Especificación OpenAPI de la API (tipos compartidos con el frontend).
- Internacionalización de cadenas (mezcla español/inglés en la UI y en los logs del worker).

## 3. Limpieza, tipado y pruebas

### Tipado
- Migrar a **TypeScript** empezando por los módulos puros del backend (`src/media`, `src/net`, `src/paths.js`, `src/config.js`) y por `pwa.js`/`lib/` en el frontend. `tsc` ya detecta, sin configurar nada, accesos a propiedades globales sin declarar (`window.__keepAliveAudio`, `__deferredInstallPrompt`) que conviene encapsular en un módulo.
- Validación de entrada con esquemas (zod/valibot) en las rutas en lugar de comprobaciones manuales.

### Pruebas
Existentes (`npm test`, sin dependencias): parser Range, protección SSRF, rutas seguras, WebVTT, lista blanca de URLs, configuración, parser de importación, streaming HTTP real (200/206/304/404/416), colas.

Recomendadas:
- **API con supertest** sobre una BD temporal: login/limitador, IDOR en playlists, propiedad en `/stream`, traversal en `/cover`, `/stats/listen` con canción ajena, worker sin token.
- **Migraciones** contra una copia anonimizada de la BD de producción en CI.
- **E2E con Playwright** (Chromium ya disponible en el entorno): login → reproducir → siguiente → repetir-una → logout; reproducción offline con Range (206) y precarga abortada por cuota (se puede simular con `navigator.storage` en un perfil limitado).
- **Componentes** con Testing Library para `SongList` (arrastre con filtro desactivado, asa táctil) cuando se extraiga.

### Integración continua
- GitHub Actions: `npm ci`, `npm test`, `npm run check`, `npm --prefix frontend run lint`, `npm --prefix frontend run build`.
- Escaneo de secretos (gitleaks) como paso obligatorio, dado el historial del repositorio.

### Operación
- Programar `npm run backup` (cron o `pm2 start scripts/backup-db.js --cron "0 4 * * *" --no-autorestart`) y copiar `backups/` fuera del servidor.
- Los restos de descargas interrumpidas (`*/.staging` con más de 6 h) se limpian en cada arranque; si el servidor no se reinicia en semanas, conviene una limpieza periódica.

## 4. Limitaciones conocidas tras esta versión
- **Detección de desconexión de auriculares:** se basa en `navigator.mediaDevices` `devicechange`, que algunos navegadores solo emiten con permiso de medios concedido. Donde no llega el evento, el comportamiento es el anterior (intento de reanudación).
- **Primera ejecución tras actualizar:** cada cliente vuelve a iniciar sesión una vez y la caché offline de audio se descarga de nuevo (las cachés pasan a ser por usuario y por revisión).
- **Artwork de la pantalla de bloqueo:** las portadas exigen la cookie de sesión. Chromium la envía al descargar el artwork de MediaSession (mismo origen); si algún navegador no lo hiciera, la carátula del bloqueo aparecería vacía sin afectar a la reproducción.
- La verificación de esta entrega se hizo sin instalar dependencias (requisito del encargo): no se ejecutó `vite build` ni el servidor completo. Antes de desplegar: `npm install && npm test && npm run build`, y una pasada manual de reproducción en móvil.
