import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { useSession } from './core/session.ts';
import { Login } from './screens/Login.tsx';
import { Register } from './screens/Register.tsx';
import { Home } from './screens/Home.tsx';
import { Conversations } from './screens/Conversations.tsx';
import { Chat } from './screens/Chat.tsx';
import { Bots } from './screens/Bots.tsx';
import { Settings } from './screens/Settings.tsx';
import { Forgot, Reset, Verify } from './screens/Recover.tsx';
import { Appearance } from './screens/Appearance.tsx';
import './plugins/builtin.tsx';
import { AppShell } from './ui/AppShell.tsx';

function Protected({ children }: { children: ReactNode }) {
  const status = useSession((s) => s.status);
  const loc = useLocation();
  if (status === 'loading') return <div aria-busy="true" style={{ padding: 40, textAlign: 'center' }} className="muted">Carregando…</div>;
  if (status === 'out') return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  return <AppShell>{children}</AppShell>;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const status = useSession((s) => s.status);
  if (status === 'in') return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot" element={<Forgot />} />
      <Route path="/reset" element={<Reset />} />
      <Route path="/verify" element={<Verify />} />
      <Route path="/" element={<Protected><Home /></Protected>} />
      <Route path="/conversas" element={<Protected><Conversations /></Protected>} />
      <Route path="/c/:botId" element={<Protected><Chat /></Protected>} />
      <Route path="/bots" element={<Protected><Bots /></Protected>} />
      <Route path="/ajustes" element={<Protected><Settings /></Protected>} />
      <Route path="/ajustes/aparencia" element={<Protected><Appearance /></Protected>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
