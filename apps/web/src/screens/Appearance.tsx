import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { HOME_SECTIONS, PRESETS, type BubbleStyle, type HomeSection, type LayoutConfig, type PresetId } from '@central/shared';
import { useLayoutEditor } from '../theme/useLayoutEditor.ts';
import { contrast } from '../theme/contrast.ts';
import { listRendererTypes } from '../plugins/registry.ts';
import { Screen } from '../ui/Screen.tsx';
import { Button } from '../ui/Button.tsx';
import { IconBack } from '../ui/icons.tsx';

const SWATCHES = ['#25D366', '#7C5CFF', '#FFB547', '#2DB7F5', '#FF5C8A', '#F5F5F5'];
const SECTION_NAME: Record<HomeSection, string> = { pending: 'Precisam de você', conversations: 'Conversas', stats: 'Resumo' };
const BUBBLES: [BubbleStyle, string][] = [['flat', 'Sem bolha'], ['shape', 'Segue o texto'], ['pill', 'Pílula'], ['outline', 'Contorno']];
const HEX = /^#[0-9a-fA-F]{6}$/;

function BubbleColor({ value, onChange }: { value?: string; onChange: (v: string | undefined) => void }) {
  const [draft, setDraft] = useState(value ?? '');
  useEffect(() => setDraft(value ?? ''), [value]);
  const valid = HEX.test(draft);
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
      <input type="color" aria-label="Escolher cor das suas mensagens" value={(value ?? '#2B2F33').toLowerCase()} onChange={(e) => onChange(e.target.value.toUpperCase())} style={{ width: 44, height: 44, border: 'none', background: 'none', padding: 0 }} />
      <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span className="sr-only">Código hex da cor</span>
        <input className="field" value={draft} placeholder="#3A7BD5" maxLength={7} spellCheck={false} autoCapitalize="characters" aria-invalid={draft !== '' && !valid}
          onChange={(e) => { const v = e.target.value.startsWith('#') ? e.target.value : '#' + e.target.value; setDraft(v === '#' ? '' : v); if (HEX.test(v)) onChange(v.toUpperCase()); }}
          style={{ width: 120, minHeight: 44, fontFamily: 'var(--font-mono)' }} />
      </label>
      {value && <button type="button" className="btn" style={{ minHeight: 40 }} onClick={() => onChange(undefined)}>Usar a padrão</button>}
      {draft !== '' && !valid && <span role="alert" style={{ color: 'var(--danger)', fontSize: 13, width: '100%' }}>Use o formato #RRGGBB, por exemplo #3A7BD5.</span>}
    </div>
  );
}

const card = { display: 'flex', flexDirection: 'column' as const, gap: 12 };
const h2 = { margin: 0, fontSize: 17 };

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: 'flex', gap: 6, background: 'var(--bg)', borderRadius: 'var(--radius-button)', padding: 4 }}>
      {options.map(([v, l]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)} style={{ flex: 1, minHeight: 40, border: 'none', borderRadius: 'var(--radius-button)', fontWeight: 700, background: value === v ? 'var(--surface-3)' : 'transparent', color: value === v ? 'var(--text)' : 'var(--text-2)' }}>{l}</button>
      ))}
    </div>
  );
}

function Slider({ label, value, min, max, step, onChange, format }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format: (v: number) => string }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}><span>{label}</span><span className="muted">{format(value)}</span></span>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ accentColor: 'var(--accent)', width: '100%', height: 32 }} />
    </label>
  );
}

function PresetCard({ id, active, onPick }: { id: PresetId; active: boolean; onPick: () => void }) {
  const t = PRESETS[id].tokens;
  return (
    <button type="button" role="radio" aria-checked={active} onClick={onPick} style={{ flex: '1 1 0', minWidth: 0, padding: 10, borderRadius: 18, border: `2px solid ${active ? 'var(--accent)' : 'var(--border)'}`, background: t['--bg'], color: t['--text'], display: 'flex', flexDirection: 'column', gap: 8, textAlign: 'left' }}>
      <div style={{ height: 56, borderRadius: 12, background: t['--surface'], padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ width: '70%', height: 10, borderRadius: 5, background: t['--surface-3'] }} />
        <div style={{ width: '45%', height: 14, borderRadius: 7, background: t['--accent'] }} />
      </div>
      <span style={{ fontWeight: 800, fontSize: 13 }}>{id} · {PRESETS[id].name}</span>
    </button>
  );
}

export function Appearance() {
  const { cfg, onlyDevice, update, setOnlyDevice, reset } = useLayoutEditor();
  const accent = cfg.theme.accent ?? PRESETS[cfg.preset].tokens['--accent'];
  const lowContrast = contrast(accent, PRESETS[cfg.preset].tokens['--bg']) < 3;
  const theme = (p: Partial<LayoutConfig['theme']>) => update((c) => ({ ...c, theme: { ...c.theme, ...p } }));
  const move = (s: HomeSection, d: -1 | 1) => update((c) => {
    const a = [...c.home.sections]; const i = a.indexOf(s); const j = i + d;
    if (j < 0 || j >= a.length) return c;
    [a[i], a[j]] = [a[j], a[i]];
    return { ...c, home: { ...c.home, sections: a } };
  });
  const toggleHidden = (s: HomeSection) => update((c) => ({ ...c, home: { ...c.home, hidden: c.home.hidden.includes(s) ? c.home.hidden.filter((x) => x !== s) : [...c.home.hidden, s] } }));
  const plugins = listRendererTypes();

  return (
    <Screen title={<div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Link to="/ajustes" aria-label="Voltar" style={{ color: 'var(--text)', display: 'flex', width: 'var(--touch)', height: 'var(--touch)', alignItems: 'center', justifyContent: 'center' }}><IconBack /></Link><h1 style={{ margin: 0, fontSize: 28, fontWeight: 800 }}>Aparência</h1></div>}>
      <section className="card" style={card} aria-labelledby="ap-estilo">
        <h2 id="ap-estilo" style={h2}>Estilo</h2>
        <div role="radiogroup" aria-label="Estilo" style={{ display: 'flex', gap: 8 }}>
          {(['A', 'B', 'C'] as PresetId[]).map((id) => <PresetCard key={id} id={id} active={cfg.preset === id} onPick={() => update({ preset: id, theme: { ...cfg.theme, accent: undefined } })} />)}
        </div>
      </section>

      <section className="card" style={card} aria-labelledby="ap-cor">
        <h2 id="ap-cor" style={h2}>Cor de destaque</h2>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {SWATCHES.map((c) => <button key={c} type="button" aria-label={`Cor ${c}`} aria-pressed={accent.toUpperCase() === c} onClick={() => theme({ accent: c })} style={{ width: 44, height: 44, borderRadius: 22, background: c, border: accent.toUpperCase() === c ? '3px solid var(--text)' : '2px solid var(--border)' }} />)}
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="color" aria-label="Cor personalizada" value={accent.toLowerCase()} onChange={(e) => theme({ accent: e.target.value })} style={{ width: 44, height: 44, border: 'none', background: 'none', padding: 0 }} />
            <span className="muted" style={{ fontSize: 13 }}>Outra</span>
          </label>
          {cfg.theme.accent && <button type="button" className="btn" style={{ minHeight: 40 }} onClick={() => theme({ accent: undefined })}>Usar a do estilo</button>}
        </div>
        {lowContrast && <span role="alert" style={{ color: 'var(--danger)', fontSize: 13 }}>Essa cor tem pouco contraste com o fundo e pode ficar difícil de ver.</span>}
      </section>

      <section className="card" style={card} aria-labelledby="ap-bolha">
        <h2 id="ap-bolha" style={h2}>Balões da conversa</h2>
        <Segmented label="Formato dos balões" value={cfg.theme.bubble} options={BUBBLES} onChange={(v) => theme({ bubble: v })} />
        <span style={{ fontSize: 14, fontWeight: 700 }}>Cor das suas mensagens</span>
        <BubbleColor value={cfg.theme.bubbleColor} onChange={(v) => theme({ bubbleColor: v })} />
      </section>

      <section className="card" style={card} aria-labelledby="ap-tam">
        <h2 id="ap-tam" style={h2}>Tamanhos</h2>
        <Slider label="Tamanho do texto" value={cfg.theme.fontScale} min={0.85} max={1.3} step={0.01} onChange={(v) => theme({ fontScale: v })} format={(v) => `${Math.round(v * 100)}%`} />
        <Slider label="Cantos arredondados" value={cfg.theme.radius} min={0.5} max={1.5} step={0.1} onChange={(v) => theme({ radius: v })} format={(v) => `${Math.round(v * 100)}%`} />
        <Segmented label="Espaçamento" value={cfg.theme.density} options={[['compact', 'Compacto'], ['normal', 'Normal'], ['comfortable', 'Folgado']]} onChange={(v) => theme({ density: v })} />
      </section>

      <section className="card" style={card} aria-labelledby="ap-nav">
        <h2 id="ap-nav" style={h2}>Navegação</h2>
        <Segmented label="Navegação" value={cfg.nav} options={[['auto', 'Do estilo'], ['bottom', 'Barra inferior'], ['rail', 'Trilho de bots']]} onChange={(v) => update({ nav: v })} />
      </section>

      <section className="card" style={card} aria-labelledby="ap-home">
        <h2 id="ap-home" style={h2}>Tela inicial</h2>
        {cfg.home.sections.map((s, i) => (
          <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ flex: 1, fontWeight: 700, opacity: cfg.home.hidden.includes(s) ? 0.5 : 1 }}>{SECTION_NAME[s]}</span>
            <button type="button" className="btn" style={{ minHeight: 40, padding: '0 12px' }} aria-label={`Subir ${SECTION_NAME[s]}`} disabled={i === 0} onClick={() => move(s, -1)}>↑</button>
            <button type="button" className="btn" style={{ minHeight: 40, padding: '0 12px' }} aria-label={`Descer ${SECTION_NAME[s]}`} disabled={i === HOME_SECTIONS.length - 1} onClick={() => move(s, 1)}>↓</button>
            <button type="button" className="btn" style={{ minHeight: 40, padding: '0 12px' }} aria-pressed={!cfg.home.hidden.includes(s)} onClick={() => toggleHidden(s)}>{cfg.home.hidden.includes(s) ? 'Mostrar' : 'Ocultar'}</button>
          </div>
        ))}
      </section>

      {plugins.length > 0 && (
        <section className="card" style={card} aria-labelledby="ap-plug">
          <h2 id="ap-plug" style={h2}>Tipos de mensagem</h2>
          {plugins.map((p) => {
            const on = !cfg.plugins.disabled.includes(p);
            return <label key={p} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 }}><span>{p}</span><input type="checkbox" checked={on} onChange={() => update((c) => ({ ...c, plugins: { disabled: on ? [...c.plugins.disabled, p] : c.plugins.disabled.filter((x) => x !== p) } }))} style={{ width: 22, height: 22, accentColor: 'var(--accent)' }} /></label>;
          })}
        </section>
      )}

      <section className="card" style={card}>
        <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, minHeight: 44 }}>
          <span><strong>Só neste aparelho</strong><br /><span className="muted" style={{ fontSize: 13 }}>Ligado, as mudanças valem só aqui. Desligado, valem em todos os seus aparelhos.</span></span>
          <input type="checkbox" role="switch" aria-label="Só neste aparelho" checked={onlyDevice} onChange={(e) => void setOnlyDevice(e.target.checked)} style={{ width: 24, height: 24, accentColor: 'var(--accent)', flexShrink: 0 }} />
        </label>
        <Button onClick={() => { if (window.confirm('Voltar a aparência para o padrão?')) void reset(); }}>Restaurar padrão</Button>
      </section>
    </Screen>
  );
}
