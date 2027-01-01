import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { isNative, listenNotificationTaps } from './core/native.ts';
import { resyncPush } from './core/push.ts';
import { useApi } from './core/context.tsx';
import { useSession } from './core/session.ts';
import { useLayout } from './theme/store.ts';
import { Login } from './screens/Login.tsx';
import { Register } from './screens/Register.tsx';
import { Home } from './screens/Home.tsx';
import { Conversations } from './screens/Conversations.tsx';
import { Chat } from './screens/Chat.tsx';
import { Bots } from './screens/Bots.tsx';
import { Settings } from './screens/Settings.tsx';
import { Forgot, Reset, Verify } from './screens/Recover.tsx';
import './plugins/builtin.tsx';
import { AppShell } from './ui/AppShell.tsx';
import { RememberPlace } from './core/lastPlace.ts';

const ApiDocs = lazy(() => import('./screens/ApiDocs.tsx').then((m) => ({ default: m.ApiDocs })));
const Admin = lazy(() => import('./screens/Admin.tsx').then((m) => ({ default: m.Admin })));
const Appearance = lazy(() => import('./screens/Appearance.tsx').then((m) => ({ default: m.Appearance })));
const Roteiro = lazy(() => import('./screens/Roteiro.tsx').then((m) => ({ default: m.Roteiro })));

function Protected({ children }: { children: ReactNode }) {
  const status = useSession((s) => s.status);
  const ready = useLayout((s) => s.ready);
  const loc = useLocation();
  if (status === 'out') return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (status === 'loading' || !ready) return null; // splash is on screen
  return <AppShell><Suspense>{children}</Suspense></AppShell>;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const status = useSession((s) => s.status);
  if (status === 'in') return <Navigate to="/" replace />;
  return <>{children}</>;
}

function NativeTaps() {
  const nav = useNavigate();
  useEffect(() => {
    if (!isNative()) return;
    let off: () => void = () => {};
    void listenNotificationTaps(nav).then((f) => { off = f; });
    return () => off();
  }, [nav]);
  return null;
}

function PushResync() {
  const api = useApi();
  const signedIn = useSession((s) => s.status === 'in');
  useEffect(() => { if (signedIn) void resyncPush(api).catch((e) => console.warn('push', e)); }, [api, signedIn]);
  return null;
}

export function App() {
  return (
    <>
    <NativeTaps />
    <PushResync />
    <RememberPlace />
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
      <Route path="/roteiro" element={<Protected><Roteiro /></Protected>} />
      <Route path="/ajustes" element={<Protected><Settings /></Protected>} />
      <Route path="/ajustes/api" element={<Protected><ApiDocs /></Protected>} />
      <Route path="/ajustes/admin" element={<Protected><Admin /></Protected>} />
      <Route path="/ajustes/aparencia" element={<Protected><Appearance /></Protected>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  );
}
