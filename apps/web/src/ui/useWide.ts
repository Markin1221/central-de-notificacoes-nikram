import { useEffect, useState } from 'react';

export const WIDE = '(min-width: 900px)';

/** True on tablet landscape / desktop: sidebar navigation and split chat view. */
export function useWide() {
  const get = () => typeof window !== 'undefined' && window.matchMedia(WIDE).matches;
  const [wide, setWide] = useState(get);
  useEffect(() => {
    const mq = window.matchMedia(WIDE);
    const on = () => setWide(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return wide;
}
