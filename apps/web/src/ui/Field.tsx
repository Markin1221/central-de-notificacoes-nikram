import { useId, type InputHTMLAttributes } from 'react';

export function Field({ label, error, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string | null }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-invalid={!!error || undefined} aria-describedby={error ? id + '-e' : undefined} {...rest} />
      {error && <span id={id + '-e'} className="error" role="alert">{error}</span>}
    </div>
  );
}
