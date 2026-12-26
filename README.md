# Sugar Gliders Online

Videojuego 3D multijugador online protagonizado por petauros del azúcar (*sugar gliders*), construido con **React 19**, **Three.js**, **PeerJS (WebRTC P2P)** y **Firebase**. Compatible con PC y móviles (controles multitáctiles) e instalable como **PWA en modo pantalla completa horizontal**.

## Multijugador sin servidor propio (PeerJS · hasta 5 jugadores)

El juego funciona **100% desde hosting estático** (sin terminal, sin tarjeta y sin servidores que mantener):

- **Salas de hasta 5 jugadores**: públicas (`BOSQUE-1`, `COPA-2`, `SELVA-3`, `LUNA-4`) o privadas con código propio.
- **Invitación por enlace**: toca **Invitar** en la pestaña **Salas** para copiar un enlace `?sala=CODIGO` y compartirlo con amigos desde el celular.
- **Chat de texto en tiempo real** y sincronización de movimientos, gestos, frutas compartidas, marimba, Ping Pong, La Mancha (*Tag*) y Ajedrez FIDE.
- **Voz de proximidad y canal de sala**: audio P2P real mediante **PeerJS + WebRTC** con **audio espacial HRTF** (el volumen baja con la distancia y se oye desde la dirección del jugador). El audio nunca pasa por Firebase.

## Publicación automática desde GitHub (sin terminal y desde el celular)

El repositorio ya viene listo para desplegarse **automáticamente** con cualquier push:

### Opción 1 — GitHub Pages (gratis, directo en GitHub)
1. Abre tu repositorio en GitHub -> **Settings** -> **Pages**.
2. En **Build and deployment -> Source**, elige **GitHub Actions**.
3. El flujo `.github/workflows/deploy.yml` compila y publica el juego automáticamente en `https://<tu-usuario>.github.io/<tu-repo>/`.

### Opción 2 — Vercel (gratis, sin tarjeta)
1. Entra en [vercel.com](https://vercel.com), inicia sesión con GitHub y pulsa **Add New -> Project**.
2. Selecciona este repositorio y pulsa **Deploy** (`vercel.json` ya está configurado).

### Opción 3 — Netlify (gratis, sin tarjeta)
1. Entra en [netlify.com](https://netlify.com), inicia sesión con GitHub y pulsa **Add new site -> Import an existing project**.
2. Selecciona este repositorio y pulsa **Deploy site** (`netlify.toml` ya está configurado).

## Scripts disponibles (opcional en PC)

- `npm run dev` — Servidor local de desarrollo (`tsx server.ts`).
- `npm run build` — Compila la aplicación estática y el Service Worker PWA en `dist/`.
- `npm run lint` — Verifica tipos con TypeScript (`tsc --noEmit`).
- `npm test` — Ejecuta pruebas unitarias (física, ping pong, ajedrez y salas PeerJS de 5 jugadores).

## Firebase (opcional para cuentas y amigos)

La configuración pública web está en `firebase-applet-config.json` y las reglas en `firestore.rules`. Si haces un fork con tu propio proyecto, reemplaza ese archivo con el de tu consola de Firebase, activa Google Authentication y Firestore, y añade tu dominio publicado en **Authentication -> Settings -> Authorized domains**.
