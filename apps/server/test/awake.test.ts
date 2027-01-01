import { it, expect } from 'vitest';
import { isAwakeTime } from '../src/awake.ts';

it('fica acordado só das 12h às 17h de São Paulo', () => {
  const at = (hhmm: string) => isAwakeTime(new Date(`2027-01-01T${hhmm}:00-03:00`));
  expect(['00:00', '11:59', '12:00', '16:59', '17:00', '23:00'].map(at)).toEqual([false, false, true, true, false, false]);
});
