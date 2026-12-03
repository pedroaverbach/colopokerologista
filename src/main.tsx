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
  window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js'));
}
