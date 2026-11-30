import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useApi } from '../core/context.tsx';
import { ApiError } from '../core/api.ts';
import { Button } from '../ui/Button.tsx';
import { Field } from '../ui/Field.tsx';
import { AuthLayout } from './AuthLayout.tsx';

export function Forgot() {
  const api = useApi();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    await api.forgot(email.trim()).catch(() => {});
    setBusy(false);
    setSent(true);
  }
  return (
    <AuthLayout title="Esqueci a senha" subtitle="Vamos mandar um link por email">
      {sent ? <div className="card" role="status">Se existir uma conta com esse email, o link chega em alguns minutos. Confira também o spam.</div> : (
        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button variant="primary" type="submit" loading={busy}>Enviar link</Button>
        </form>
      )}
      <p style={{ textAlign: 'center', margin: 0 }}><Link to="/login">Voltar para entrar</Link></p>
    </AuthLayout>
  );
}

export function Reset() {
  const api = useApi();
  const [params] = useSearchParams();
  const [password, setPassword] = useState('');
  const [state, setState] = useState<{ done?: boolean; error?: string; busy?: boolean }>({});
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setState({ error: 'Use pelo menos 8 caracteres' });
    setState({ busy: true });
    try { await api.reset(params.get('token') ?? '', password); setState({ done: true }); }
    catch (err) { setState({ error: err instanceof ApiError && err.status === 400 ? 'Link inválido ou expirado. Peça outro.' : 'Não deu pra salvar. Tente de novo.' }); }
  }
  return (
    <AuthLayout title="Nova senha" subtitle="Escolha uma senha nova">
      {state.done ? <div className="card" role="status">Senha alterada. Entre com a nova senha.</div> : (
        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Field label="Nova senha" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} error={state.error} />
          <Button variant="primary" type="submit" loading={state.busy}>Salvar senha</Button>
        </form>
      )}
      <p style={{ textAlign: 'center', margin: 0 }}><Link to="/login">Ir para entrar</Link></p>
    </AuthLayout>
  );
}

export function Verify() {
  const api = useApi();
  const [params] = useSearchParams();
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    void api.verify(params.get('token') ?? '').then(() => setOk(true)).catch(() => setOk(false));
  }, [api, params]);
  return (
    <AuthLayout title="Confirmar email" subtitle="">
      <div className="card" role="status">{ok === null ? 'Confirmando…' : ok ? 'Email confirmado.' : 'Link inválido ou expirado.'}</div>
      <p style={{ textAlign: 'center', margin: 0 }}><Link to="/">Abrir a Central</Link></p>
    </AuthLayout>
  );
}
