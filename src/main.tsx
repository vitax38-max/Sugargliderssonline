import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Clear any stale dev-mode service worker that could serve old cached bundles
if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => {
      regs.forEach((reg) => {
        reg.unregister().catch(() => {});
      });
    })
    .catch(() => {});
}

// Recover cleanly if a newly deployed build invalidated an old cached chunk
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  window.location.reload();
});

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<App />);
}
