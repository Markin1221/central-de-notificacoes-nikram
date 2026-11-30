import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useApi } from '../core/context.tsx';
import { useSession } from '../core/session.ts';
import { ApiError } from '../core/api.ts';
import { Button } from '../ui/Button.tsx';
import { Field } from '../ui/Field.tsx';
import { AuthLayout } from './AuthLayout.tsx';

const MESSAGES: Record<number, string> = { 409: 'Esse email já tem conta', 403: 'Cadastro fechado ou convite inválido' };

export function Register() {
  const api = useApi();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const setUser = useSession((s) => s.setUser);
  const features = useQuery({ queryKey: ['features'], queryFn: api.features, retry: false });
  const [form, setForm] = useState({ name: '', email: '', password: '', invite: params.get('invite') ?? '' });
  const [errors, setErrors] = useState<{ password?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const showInvite = !!form.invite || features.data?.registration === 'invite';
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (form.password.length < 8) return setErrors({ password: 'Use pelo menos 8 caracteres' });
    setBusy(true);
    setErrors({});
    try {
      setUser(await api.register(form.email.trim(), form.password, form.name.trim(), form.invite || undefined));
      nav('/', { replace: true });
    } catch (err) {
      setErrors({ form: err instanceof ApiError ? MESSAGES[err.status] ?? err.description : 'Não deu pra conectar. Tente de novo.' });
    } finally { setBusy(false); }
  }

  return (
    <AuthLayout title="Criar conta" subtitle="Leva menos de um minuto">
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Field label="Nome" autoComplete="name" required value={form.name} onChange={set('name')} placeholder="Como quer ser chamado" />
        <Field label="Email" type="email" autoComplete="email" inputMode="email" required value={form.email} onChange={set('email')} placeholder="voce@exemplo.com" />
        <Field label="Senha" type="password" autoComplete="new-password" required value={form.password} onChange={set('password')} error={errors.password} />
        {showInvite && <Field label="Convite" value={form.invite} onChange={set('invite')} placeholder="Código do convite" />}
        {errors.form && <div role="alert" style={{ color: 'var(--danger)' }}>{errors.form}</div>}
        <Button variant="primary" type="submit" loading={busy}>Criar conta</Button>
      </form>
      <p className="muted" style={{ textAlign: 'center', margin: 0 }}>Já tem conta? <Link to="/login">Entrar</Link></p>
    </AuthLayout>
  );
}
