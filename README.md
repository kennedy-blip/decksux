# Deck Forge

Deck Forge is an offline-first, JavaScript-only presentation editor built with Svelte 5 and Vite. It opens directly into a 10-slide QuantumMesh demo deck.

## Run locally

```powershell
npm install
npm run dev
```

Edits are saved to the browser's IndexedDB. For the offline app shell, use a production build and serve it over localhost or HTTPS:

```powershell
npm test
npm run test:python
npm run build
npm run preview
```

## Deploy to Vercel

Import this folder as a Vercel project. Vercel should detect Vite automatically; use `npm run build` as the build command and `dist` as the output directory. No server-side Python runtime is needed to build or serve the browser app.

The current build includes Markdown slide editing, local persistence, keyboard-controlled presentation mode, timer pacing, simple draggable vector shapes, APCA theme contrast scoring, local poll tally preview, print dialog access, standalone HTML export, and versioned base64url share codes.

The local poll is a preview tally, not a networked audience poll. This build does not include native Android plugins, a production WebRTC signaling flow, microphone speech recognition, or an APK generator.
