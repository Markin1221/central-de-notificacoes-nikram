import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useApi } from '../core/context.tsx';
import { useSession } from '../core/session.ts';
import { ApiError } from '../core/api.ts';
import { Button } from '../ui/Button.tsx';
import { Field } from '../ui/Field.tsx';
import { AuthLayout } from './AuthLayout.tsx';
import { useQuery } from '@tanstack/react-query';

export function Login() {
  const api = useApi();
  const nav = useNavigate();
  const loc = useLocation();
  const expired = useSession((s) => s.expired);
  const setUser = useSession((s) => s.setUser);
  const features = useQuery({ queryKey: ['features'], queryFn: api.features, retry: false });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setUser(await api.login(email.trim(), password));
      nav((loc.state as { from?: string } | null)?.from ?? '/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? 'Email ou senha incorretos' : 'Não deu pra conectar. Tente de novo.');
    } finally { setBusy(false); }
  }

  return (
    <AuthLayout title="Entrar" subtitle="Sua central de notificações">
      {expired && <div className="card" role="status" style={{ borderColor: 'var(--danger)', color: 'var(--on-danger-soft)' }}>Sua sessão expirou. Entre de novo.</div>}
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Field label="Email" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@exemplo.com" />
        <Field label="Senha" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} error={error} />
        <Button variant="primary" type="submit" loading={busy}>Entrar</Button>
      </form>
      {features.data?.mail && <p style={{ textAlign: 'center', margin: 0 }}><Link to="/forgot">Esqueci a senha</Link></p>}
      <p className="muted" style={{ textAlign: 'center', margin: 0 }}>Ainda não tem conta? <Link to="/register">Criar conta</Link></p>
    </AuthLayout>
  );
}
