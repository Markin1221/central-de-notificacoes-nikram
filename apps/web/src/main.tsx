import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import './ui/theme/a.css';
import { App } from './App.tsx';
import { AppProviders } from './core/context.tsx';
import { createApi } from './core/api.ts';
import { useSession } from './core/session.ts';

const api = createApi({ onUnauthorized: () => useSession.getState().markExpired() });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AppProviders api={api}><App /></AppProviders>
    </BrowserRouter>
  </StrictMode>,
);
