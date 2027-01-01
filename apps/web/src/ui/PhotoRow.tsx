import { useState } from 'react';
import { shrinkPhoto } from '../core/photo.ts';
import { IconPhoto, IconTrash } from './icons.tsx';

/** Rows to choose or remove a profile picture. */
export function PhotoRow({ has, of, onChange }: { has: boolean; of: string; onChange: (photo: string | null) => Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function save(get: () => Promise<string | null>) {
    setBusy(true);
    setError(false);
    try { await onChange(await get()); } catch { setError(true); } finally { setBusy(false); }
  }
  return (
    <>
      <label className="row photo-pick" aria-busy={busy}>
        <IconPhoto /><span className="grow"><strong>{busy ? 'Salvando…' : has ? 'Trocar foto' : 'Colocar foto'}</strong>{error && <span role="alert" className="hint" style={{ color: 'var(--danger)' }}>Não deu pra salvar essa foto. Tente outra.</span>}</span>
        <input type="file" accept="image/*" className="sr-only" aria-label={`Foto de ${of}`} disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void save(() => shrinkPhoto(f, 256, true)); }} />
      </label>
      {has && <button type="button" className="row" aria-label={`Remover foto de ${of}`} disabled={busy} onClick={() => save(async () => null)}><IconTrash /><span className="grow"><strong>Remover foto</strong></span></button>}
    </>
  );
}
