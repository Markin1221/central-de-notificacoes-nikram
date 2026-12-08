import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { addDays, type Dates, type Status, type Task } from './data.ts';

interface RoteiroState {
  status: Record<string, Status>;
  /** Datas que você mudou (adiantou ou adiou), por tarefa. */
  dates: Record<string, Dates>;
  /** Quests marcadas, por dia (YYYY-MM-DD). */
  quests: Record<string, string[]>;
  cycle: (id: string) => void;
  setAside: (id: string, aside: boolean) => void;
  /** Começa hoje; o prazo só anda se já tivesse passado. */
  bringForward: (t: Task, today: string) => void;
  /** Empurra início, prazo e folga em n dias. */
  postpone: (t: Task, n: number) => void;
  resetDates: (id: string) => void;
  toggleQuest: (day: string, id: string) => void;
}

const NEXT: Record<Status, Status> = { todo: 'doing', doing: 'done', done: 'todo', aside: 'todo' };

/** Fica salvo neste aparelho (localStorage), sem servidor. */
export const useRoteiro = create<RoteiroState>()(
  persist(
    (set) => ({
      status: {},
      dates: {},
      quests: {},
      cycle: (id) => set((s) => ({ status: { ...s.status, [id]: NEXT[s.status[id] ?? 'todo'] } })),
      setAside: (id, aside) => set((s) => ({ status: { ...s.status, [id]: aside ? 'aside' : 'todo' } })),
      bringForward: (t, today) => set((s) => {
        const due = t.due < today ? today : t.due;
        return { dates: { ...s.dates, [t.id]: { start: today, due, slack: t.slack < due ? due : t.slack } } };
      }),
      postpone: (t, n) => set((s) => ({ dates: { ...s.dates, [t.id]: { start: addDays(t.start, n), due: addDays(t.due, n), slack: addDays(t.slack, n) } } })),
      resetDates: (id) => set((s) => { const { [id]: _, ...rest } = s.dates; return { dates: rest }; }),
      toggleQuest: (day, id) => set((s) => {
        const list = s.quests[day] ?? [];
        return { quests: { ...s.quests, [day]: list.includes(id) ? list.filter((q) => q !== id) : [...list, id] } };
      }),
    }),
    { name: 'roteiro:v1', storage: createJSONStorage(() => localStorage), partialize: (s) => ({ status: s.status, dates: s.dates, quests: s.quests }) },
  ),
);
