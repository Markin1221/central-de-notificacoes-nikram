import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Photo } from '@central/shared';
import { photoUrl } from '../core/photo.ts';

/** Photo inside a bubble; its space is reserved from the known size so the chat does not jump. Tap to see it whole. */
export function MessagePhoto({ photo, alt }: { photo: Photo; alt: string }) {
  const [open, setOpen] = useState(false);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);
  if (missing) return <span className="photo-gone">Foto não disponível</span>;
  const src = photoUrl(photo.id);
  const ratio = Math.min(1.9, Math.max(0.65, photo.width / photo.height));
  return (
    <>
      <button type="button" className="photo" style={{ aspectRatio: ratio }} aria-label={`Abrir foto${alt ? `: ${alt}` : ''}`} onClick={(e) => { e.stopPropagation(); setOpen(true); }} onKeyDown={(e) => e.stopPropagation()}>
        <img src={src} alt="" onError={() => setMissing(true)} />
      </button>
      {open && createPortal(
        <div className="photo-view" role="dialog" aria-modal="true" aria-label="Foto" onClick={(e) => { e.stopPropagation(); setOpen(false); }}>
          <img src={src} alt={alt || 'Foto'} />
          <button type="button" autoFocus>Fechar</button>
        </div>, document.body)}
    </>
  );
}
