import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { addDays, type Dates, type Status, type Task } from './data.ts';

/** O que vai para o servidor e volta nos outros aparelhos. */
export interface Snapshot {
  status: Record<string, Status>;
  /** Datas que você mudou (adiantou ou adiou), por tarefa. */
  dates: Record<string, Dates>;
  /** Quests marcadas, por dia (YYYY-MM-DD). */
  quests: Record<string, string[]>;
  /** Hora (ms) da última mudança feita por você; 0 = nunca mexeu. */
  updatedAt: number;
}

interface RoteiroState extends Snapshot {
  cycle: (id: string) => void;
  setAside: (id: string, aside: boolean) => void;
  /** Começa hoje; o prazo só anda se já tivesse passado. */
  bringForward: (t: Task, today: string) => void;
  /** Empurra início, prazo e folga em n dias. */
  postpone: (t: Task, n: number) => void;
  resetDates: (id: string) => void;
  toggleQuest: (day: string, id: string) => void;
  /** Troca tudo pelo que veio de outro aparelho. */
  applyRemote: (s: Snapshot) => void;
}

const NEXT: Record<Status, Status> = { todo: 'doing', doing: 'done', done: 'todo', aside: 'todo' };
const now = () => Date.now();

export const snapshot = (s: Snapshot): Snapshot => ({ status: s.status, dates: s.dates, quests: s.quests, updatedAt: s.updatedAt });

/** Fica salvo neste aparelho e é sincronizado com a conta por ./sync.ts. */
export const useRoteiro = create<RoteiroState>()(
  persist<RoteiroState, [], [], Snapshot>(
    (set) => ({
      status: {},
      dates: {},
      quests: {},
      updatedAt: 0,
      cycle: (id) => set((s) => ({ status: { ...s.status, [id]: NEXT[s.status[id] ?? 'todo'] }, updatedAt: now() })),
      setAside: (id, aside) => set((s) => ({ status: { ...s.status, [id]: aside ? 'aside' : 'todo' }, updatedAt: now() })),
      bringForward: (t, today) => set((s) => {
        const due = t.due < today ? today : t.due;
        return { dates: { ...s.dates, [t.id]: { start: today, due, slack: t.slack < due ? due : t.slack } }, updatedAt: now() };
      }),
      postpone: (t, n) => set((s) => ({ dates: { ...s.dates, [t.id]: { start: addDays(t.start, n), due: addDays(t.due, n), slack: addDays(t.slack, n) } }, updatedAt: now() })),
      resetDates: (id) => set((s) => { const { [id]: _, ...rest } = s.dates; return { dates: rest, updatedAt: now() }; }),
      toggleQuest: (day, id) => set((s) => {
        const list = s.quests[day] ?? [];
        return { quests: { ...s.quests, [day]: list.includes(id) ? list.filter((q) => q !== id) : [...list, id] }, updatedAt: now() };
      }),
      applyRemote: (r) => set({ status: r.status ?? {}, dates: r.dates ?? {}, quests: r.quests ?? {}, updatedAt: r.updatedAt ?? 0 }),
    }),
    {
      name: 'roteiro:v1',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: snapshot,
      // Versão 0 não tinha updatedAt: o que já estava marcado conta como mudança recente, para subir para a conta.
      migrate: (old, v) => {
        const o = (old ?? {}) as Partial<Snapshot>;
        if (v >= 1) return o as RoteiroState;
        const has = Object.keys(o.status ?? {}).length + Object.keys(o.dates ?? {}).length + Object.keys(o.quests ?? {}).length > 0;
        return { status: o.status ?? {}, dates: o.dates ?? {}, quests: o.quests ?? {}, updatedAt: has ? now() : 0 } as RoteiroState;
      },
    },
  ),
);
