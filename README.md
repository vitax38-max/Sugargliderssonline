# Sugar Gliders Online

Videojuego 3D multijugador online protagonizado por petauros del azúcar (*sugar gliders*), construido con **React 19**, **Three.js**, **Socket.io**, **WebRTC** y **Firebase**. Compatible con PC y móviles (controles multitáctiles) e instalable como **PWA en modo pantalla completa horizontal**.

## Características principales

- **Movimiento y cámara 3D**: Primera y tercera persona intercambiables (`V`), caminar, correr (`Shift`), saltar y planear (`Espacio`), escalar troncos, colgarse y desplazarse por ramas y balancearse entre árboles con lianas.
- **Multijugador en tiempo real**: Salas públicas y privadas con Socket.io, nombres personalizados, gestos, frutas compartibles y sincronización de minijuegos y actividades.
- **Chat y voz espacial**: Chat de texto, voz de proximidad con audio espacial WebRTC (HRTF) y canal de voz normal de sala (el audio nunca pasa por Firebase).
- **Casa del Árbol y 5 mapas grandes**: Lobby interactivo (mirador, fogata, columpios, hamacas, ping pong con física real, marimba musical, burbujas, frutas y **ajedrez FIDE completo** online o contra Bot), más bosques Tropical, Nocturno, Otoñal y Nevado.
- **Personalización física en el lobby**: Cambia pelaje, colores, patrones, ojos, orejas y accesorios tocando o saltando sobre el espejo, tazones de tinte, palanca y percheros.
- **9 minijuegos jugables**: La Mancha (*Tag*) con bots y sincronización online, Escondite, Balanceo Aéreo, Carrera de Planeo, Recolección de Frutas, Circuito de Obstáculos, Escalada al Gran Árbol, Supervivencia Cooperativa y Exploración Grupal.
- **PWA horizontal y multitáctil**: Instalable en Android, iOS y escritorio en orientación horizontal, con joystick y botones multitáctiles independientes y pellizco para acercar la cámara.

## Requisitos

- **Node.js 22.6+** (para ejecutar `npm start` directamente con `node server.ts`).
- **npm** (o **bun**).

## Desarrollo local

```bash
npm install
npm run dev
```

El servidor de desarrollo (Express + Vite + Socket.io) se inicia en `http://localhost:3000`.

## Scripts disponibles

- `npm run dev` — Inicia el servidor y la app en modo desarrollo (`tsx server.ts`).
- `npm run build` — Compila la aplicación web y el Service Worker PWA en `dist/`.
- `npm start` — Ejecuta el servidor en modo producción (`node server.ts`, usa `PORT` o `3000`).
- `npm run lint` — Verifica tipos con TypeScript (`tsc --noEmit`).
- `npm test` — Ejecuta las pruebas unitarias de física, ping pong y reglas de ajedrez.

## Variables de entorno

Copia `.env.example` a `.env` si necesitas definir variables locales:

- `PORT` — Puerto HTTP del servidor en producción (por defecto `3000`).
- `APP_URL` — URL pública del despliegue.
- `GEMINI_API_KEY` — Opcional (no requerida para jugar).

## Firebase

La configuración pública de cliente web está en `firebase-applet-config.json` y las reglas de seguridad en `firestore.rules`. Si haces un fork para usar tu propio proyecto de Firebase, reemplaza `firebase-applet-config.json` con la configuración web de tu consola de Firebase, habilita Authentication (Google) y Cloud Firestore, y despliega `firestore.rules`.

## Despliegue desde GitHub

Al incluir un servidor Node.js con Socket.io (`server.ts`), puedes desplegarlo fácilmente desde GitHub en servicios compatibles con Node.js y WebSockets (por ejemplo **Render**, **Railway**, **Fly.io** o un VPS):

- **Comando de build**: `npm install && npm run build`
- **Comando de inicio**: `NODE_ENV=production npm start`
- **Puerto**: el servidor toma automáticamente `process.env.PORT`.
