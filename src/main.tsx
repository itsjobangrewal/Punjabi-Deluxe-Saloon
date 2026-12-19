import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

/**
 * Register the service worker (public/sw.js) in production only, so the
 * app shell works offline / installs as a PWA. When an updated worker
 * takes control of a page that was already controlled, reload exactly
 * once to pick up the new assets (sessionStorage guard prevents loops;
 * first install never reloads).
 */
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    try {
      if (window.sessionStorage.getItem('deluxe-saloon:sw-reloaded')) return;
      window.sessionStorage.setItem('deluxe-saloon:sw-reloaded', '1');
    } catch {
      // sessionStorage unavailable: the in-memory flag still guards this page
    }
    reloading = true;
    window.location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, {
        scope: import.meta.env.BASE_URL,
      })
      .catch(() => {
        // offline support is progressive enhancement; ignore failures
      });
  });
}
