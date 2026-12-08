import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Link } from 'react-router';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { Screen } from '../ui/Screen.tsx';
import { IconBack } from '../ui/icons.tsx';

export const DOC_URL = '/guia/api-bots.md';
const FILE_NAME = 'central-api-bots.md';

/** GitHub-style heading slug, so the table of contents links keep working. */
const slug = (t: string) => t.toLowerCase().trim().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s/g, '-');

export function ApiDocs() {
  const [md, setMd] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const origin = typeof location !== 'undefined' ? location.origin : 'https://SEU-SERVIDOR';

  useEffect(() => {
    let alive = true;
    fetch(DOC_URL)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((t) => { if (alive) setMd(t.replaceAll('https://SEU-SERVIDOR', origin)); })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [origin]);

  const html = useMemo(() => (md ? DOMPurify.sanitize(marked.parse(md, { async: false }) as string) : ''), [md]);
  const download = useMemo(() => (md && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' })) : DOC_URL), [md]);
  useEffect(() => () => { if (download.startsWith('blob:')) URL.revokeObjectURL(download); }, [download]);

  useEffect(() => {
    body.current?.querySelectorAll('h1, h2, h3').forEach((h) => { h.id = slug(h.textContent ?? ''); });
  }, [html]);

  function onClick(e: MouseEvent<HTMLDivElement>) {
    const a = (e.target as HTMLElement).closest('a');
    const href = a?.getAttribute('href');
    if (!href?.startsWith('#')) return;
    e.preventDefault();
    body.current?.querySelector(`[id="${CSS.escape(decodeURIComponent(href.slice(1)))}"]`)?.scrollIntoView({ block: 'start' });
  }

  return (
    <Screen title={<div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Link to="/ajustes" aria-label="Voltar" style={{ color: 'var(--text)', display: 'flex', width: 'var(--touch)', height: 'var(--touch)', alignItems: 'center', justifyContent: 'center' }}><IconBack /></Link><h1 style={{ margin: 0, fontSize: 28, fontWeight: 800 }}>API de bots</h1></div>}>
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span className="muted" style={{ fontSize: 14 }}>Guia completo para mandar notificações e conversar com o app a partir dos seus projetos. Os exemplos já usam o endereço deste servidor.</span>
        <div className="adm-actions">
          <a className="btn btn-primary" href={download} download={FILE_NAME} aria-disabled={!md}>Baixar documentação (.md)</a>
          <a className="btn" href="/docs" target="_blank" rel="noopener noreferrer">Abrir Swagger</a>
        </div>
      </section>
      {error && <p role="alert" style={{ color: 'var(--danger)' }}>Não foi possível carregar a documentação. Confira a conexão e abra de novo.</p>}
      {!md && !error && <p className="muted">Carregando…</p>}
      {/* eslint-disable-next-line react/no-danger -- sanitized with DOMPurify above */}
      {md && <div ref={body} className="card doc" onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />}
    </Screen>
  );
}
