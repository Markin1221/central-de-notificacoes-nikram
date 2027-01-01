import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import './ui/theme/a.css';
import { App } from './App.tsx';
import { AppProviders } from './core/context.tsx';
import { createApi } from './core/api.ts';
import { useSession } from './core/session.ts';

const api = createApi({ onUnauthorized: () => useSession.getState().markExpired() });

// After a deploy the open page may ask for a file that no longer exists: load the new version, once.
window.addEventListener('vite:preloadError', () => {
  const last = Number(sessionStorage.getItem('central-reload') ?? 0);
  if (Date.now() - last < 30_000) return;
  sessionStorage.setItem('central-reload', String(Date.now()));
  location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AppProviders api={api}><App /></AppProviders>
    </BrowserRouter>
  </StrictMode>,
);
