import type { ReactNode } from 'react';
import { PHASES, QUESTS, TASKS, monthLabel, shortDate, timing, todayKey, withDates, type Status, type Task, type Timing } from '../roteiro/data.ts';
import { useRoteiro } from '../roteiro/store.ts';
import { Screen } from '../ui/Screen.tsx';

const STATUS_LABEL: Record<Status, string> = { todo: 'A fazer', doing: 'Fazendo', done: 'Feito', aside: 'De lado' };
const STATUS_STYLE: Record<Status, { background: string; color: string; border: string }> = {
  todo: { background: 'transparent', color: 'var(--text-2)', border: '1px solid var(--border-strong)' },
  doing: { background: 'rgba(90, 169, 255, .18)', color: '#8EC3FF', border: '1px solid rgba(90, 169, 255, .5)' },
  done: { background: 'var(--accent-soft)', color: 'var(--accent)', border: '1px solid transparent' },
  aside: { background: 'var(--surface-3)', color: 'var(--text-2)', border: '1px dashed var(--border-strong)' },
};
const ORANGE = '#FFA24C';
const NONE: string[] = [];

function PhaseChip({ task }: { task: Task }) {
  const p = PHASES[task.phase];
  return (
    <span style={{ alignSelf: 'flex-start', fontSize: 11, fontWeight: 800, letterSpacing: 0.2, color: p.color, background: `color-mix(in srgb, ${p.color} 16%, transparent)`, borderRadius: 999, padding: '2px 9px' }}>
      {p.label}
    </span>
  );
}

function When({ task, t }: { task: Task; t: Timing }) {
  if (t === 'delado') return <span>Deixada de lado</span>;
  if (t === 'estourou') return <span style={{ color: 'var(--danger)', fontWeight: 800 }}>Passou da folga ({shortDate(task.slack)})</span>;
  if (t === 'atrasada') return <span style={{ color: ORANGE, fontWeight: 800 }}>Prazo passou · folga até {shortDate(task.slack)}</span>;
  const range = task.start === task.due ? shortDate(task.due) : `${shortDate(task.start)} → ${shortDate(task.due)}`;
  const folga = task.slack !== task.due ? ` · folga até ${shortDate(task.slack)}` : '';
  return <span>{range}{folga}</span>;
}

const small = { minHeight: 36, borderRadius: 999, fontSize: 13, fontWeight: 700, padding: '0 12px', background: 'var(--surface-2)', border: '1px solid var(--border-strong)', color: 'var(--text)' };

function Actions({ task, status, today, moved }: { task: Task; status: Status; today: string; moved: boolean }) {
  const { setAside, bringForward, postpone, resetDates } = useRoteiro.getState();
  const open = status === 'todo' || status === 'doing';
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {open && task.start > today && <button type="button" style={small} onClick={() => bringForward(task, today)}>Adiantar pra hoje</button>}
      {open && <button type="button" style={small} onClick={() => postpone(task, 1)}>Adiar 1 dia</button>}
      {open && <button type="button" style={small} onClick={() => postpone(task, 7)}>Adiar 1 semana</button>}
      {status === 'aside'
        ? <button type="button" style={{ ...small, color: 'var(--accent)' }} onClick={() => setAside(task.id, false)}>Retomar</button>
        : open && <button type="button" style={{ ...small, color: 'var(--text-2)' }} onClick={() => setAside(task.id, true)}>Deixar de lado</button>}
      {moved && <button type="button" style={{ ...small, color: 'var(--text-2)' }} onClick={() => resetDates(task.id)}>Voltar às datas originais</button>}
    </div>
  );
}

function TaskCard({ task, today }: { task: Task; today: string }) {
  const status = useRoteiro((s) => s.status[task.id] ?? 'todo');
  const moved = useRoteiro((s) => !!s.dates[task.id]);
  const cycle = useRoteiro((s) => s.cycle);
  const t = timing(task, status, today);
  const pause = task.phase === 'pausa';
  const edge = t === 'estourou' ? 'var(--danger)' : t === 'atrasada' ? ORANGE : t === 'agora' ? 'var(--accent)' : 'var(--border)';
  return (
    <article className="card" aria-label={task.title} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', borderLeft: `4px solid ${edge}`, opacity: t === 'feita' || t === 'delado' ? 0.6 : 1, background: pause ? 'color-mix(in srgb, #FFD54A 7%, var(--surface))' : undefined }}>
      <details style={{ flex: 1, minWidth: 0 }}>
        <summary style={{ listStyle: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 5 }}>
          <PhaseChip task={task} />
          <span style={{ fontWeight: 800, fontSize: 16, textDecoration: t === 'feita' ? 'line-through' : 'none' }}>{task.title}</span>
          <span className="muted" style={{ fontSize: 13 }}><When task={task} t={t} />{moved && ' · datas mudadas'}</span>
        </summary>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12, fontSize: 14 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-2)', marginBottom: 2 }}>COMO FAZER</div>
            {task.how}
          </div>
          {task.done && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-2)', marginBottom: 2 }}>PRONTO QUANDO</div>
              {task.done}
            </div>
          )}
          {task.hours > 0 && <div className="muted" style={{ fontSize: 13 }}>{String(task.hours).replace('.', ',')} h por dia</div>}
          {!pause && <Actions task={task} status={status} today={today} moved={moved} />}
        </div>
      </details>
      {!pause && (
        <button type="button" onClick={() => cycle(task.id)} aria-label={`Status de ${task.title}: ${STATUS_LABEL[status]}`}
          style={{ flexShrink: 0, minHeight: 36, minWidth: 84, borderRadius: 999, fontSize: 13, fontWeight: 800, padding: '0 12px', ...STATUS_STYLE[status] }}>
          {STATUS_LABEL[status]}
        </button>
      )}
    </article>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h2 style={{ margin: '8px 4px 0', fontSize: 13, fontWeight: 800, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: 0.6 }}>{title}</h2>
      {children}
    </section>
  );
}

function Quests({ today }: { today: string }) {
  const checked = useRoteiro((s) => s.quests[today] ?? NONE);
  const all = useRoteiro((s) => s.quests);
  const toggle = useRoteiro((s) => s.toggleQuest);
  const keys = QUESTS.filter((q) => q.key).map((q) => q.id);
  const won = (list: string[]) => keys.every((k) => list.includes(k));
  const days = Object.values(all).filter(won).length;
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {QUESTS.map((q) => (
        <label key={q.id} style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44, cursor: 'pointer' }}>
          <input type="checkbox" checked={checked.includes(q.id)} onChange={() => toggle(today, q.id)} style={{ width: 22, height: 22, accentColor: 'var(--accent)' }} />
          <span style={{ textDecoration: checked.includes(q.id) ? 'line-through' : 'none', color: checked.includes(q.id) ? 'var(--text-2)' : 'var(--text)' }}>{q.label}</span>
        </label>
      ))}
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
        <span style={{ fontWeight: 800, color: won(checked) ? 'var(--accent)' : 'var(--text-2)' }}>{won(checked) ? 'Dia ganho!' : 'Dia ganho = as 2 primeiras'}</span>
        <span className="muted">Dias ganhos: {days}</span>
      </div>
    </div>
  );
}

export function Roteiro({ now }: { now?: Date } = {}) {
  const today = todayKey(now);
  const status = useRoteiro((s) => s.status);
  const dates = useRoteiro((s) => s.dates);
  const tasks = TASKS.map((t) => withDates(t, dates[t.id]));
  const st = (t: Task) => status[t.id] ?? 'todo';
  const tm = (t: Task) => timing(t, st(t), today);
  const work = tasks.filter((t) => t.phase !== 'pausa' && st(t) !== 'aside');
  const aside = tasks.filter((t) => st(t) === 'aside');
  const doneCount = work.filter((t) => st(t) === 'done').length;
  const pause = tasks.find((t) => t.phase === 'pausa' && today >= t.start && today <= t.due);
  const current = work.filter((t) => ['agora', 'atrasada', 'estourou'].includes(tm(t))).sort((a, b) => a.due.localeCompare(b.due));
  const next = work.filter((t) => tm(t) === 'futura').sort((a, b) => a.start.localeCompare(b.start)).slice(0, 3);
  const late = current.filter((t) => tm(t) === 'estourou').length;

  const months = new Map<string, Task[]>();
  for (const t of [...tasks].filter((x) => st(x) !== 'aside').sort((a, b) => a.start.localeCompare(b.start))) {
    const k = t.start.slice(0, 7);
    months.set(k, [...(months.get(k) ?? []), t]);
  }
  const thisMonth = today.slice(0, 7);

  return (
    <Screen title="Roteiro">
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontWeight: 800 }}>Rolê · {shortDate(today)}</span>
          <span className="muted" style={{ fontSize: 13 }}>{doneCount} de {work.length} feitas</span>
        </div>
        <div role="progressbar" aria-label="Progresso do roteiro" aria-valuemin={0} aria-valuemax={work.length} aria-valuenow={doneCount} style={{ height: 8, borderRadius: 4, background: 'var(--surface-3)', overflow: 'hidden' }}>
          <div style={{ width: `${work.length ? (doneCount / work.length) * 100 : 0}%`, height: '100%', background: 'var(--accent)' }} />
        </div>
        {late > 0 && <span style={{ color: 'var(--danger)', fontWeight: 800, fontSize: 13 }}>{late} {late === 1 ? 'tarefa passou' : 'tarefas passaram'} da folga: corte escopo, não a data.</span>}
        <span className="muted" style={{ fontSize: 12 }}>Toque numa tarefa para ver como fazer, adiantar, adiar ou deixar de lado.</span>
      </div>

      {pause && (
        <div className="card" style={{ borderLeft: '4px solid #FFD54A' }}>
          <div style={{ fontWeight: 800 }}>Pausa: {pause.title} até {shortDate(pause.due)}</div>
          <div className="muted" style={{ fontSize: 14 }}>{pause.how}</div>
        </div>
      )}

      <Section title="Agora">
        {current.length > 0 ? current.map((t) => <TaskCard key={t.id} task={t} today={today} />) : (
          <div className="card muted">{next[0] ? `Nada em andamento. Próxima: ${next[0].title} (${shortDate(next[0].start)}).` : 'Roteiro concluído.'}</div>
        )}
      </Section>

      {!pause && (
        <Section title="Quests de hoje">
          <Quests today={today} />
        </Section>
      )}

      {next.length > 0 && (
        <Section title="Próximas">
          {next.map((t) => <TaskCard key={t.id} task={t} today={today} />)}
        </Section>
      )}

      <Section title="Roteiro completo">
        {[...months].map(([k, list]) => {
          const done = list.filter((t) => t.phase !== 'pausa' && st(t) === 'done').length;
          const total = list.filter((t) => t.phase !== 'pausa').length;
          return (
            <details key={k} open={k === thisMonth} style={{ display: 'flex', flexDirection: 'column' }}>
              <summary style={{ cursor: 'pointer', fontWeight: 800, fontSize: 17, padding: '10px 4px', display: 'flex', justifyContent: 'space-between' }}>
                <span>{monthLabel(k)}</span>
                <span className="muted" style={{ fontSize: 13, fontWeight: 600 }}>{done}/{total}</span>
              </summary>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {list.map((t) => <TaskCard key={t.id} task={t} today={today} />)}
              </div>
            </details>
          );
        })}
      </Section>

      {aside.length > 0 && (
        <Section title={`Deixadas de lado · ${aside.length}`}>
          {aside.map((t) => <TaskCard key={t.id} task={t} today={today} />)}
        </Section>
      )}
    </Screen>
  );
}
