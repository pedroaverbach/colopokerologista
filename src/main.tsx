import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initStore } from './store/gameStore';
import { App } from './ui/App';
import './ui/styles.css';

initStore();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // Versão nova publicada: quando o service worker novo assume, recarrega para não ficar rodando o código antigo.
  // (Na primeira instalação não há controlador anterior, então não recarrega.) O progresso está no IndexedDB.
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    window.location.reload();
  });
  window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }));
}
