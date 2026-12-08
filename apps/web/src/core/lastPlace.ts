import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';

const KEY = 'central:last-path';
const OUTSIDE = ['/login', '/register', '/forgot', '/reset', '/verify'];
let restored = false;

const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const save = (p: string) => { try { localStorage.setItem(KEY, p); } catch { /* ignore */ } };
const inside = (p: string) => !OUTSIDE.some((o) => p === o || p.startsWith(o + '/'));

/**
 * Lembra a última tela (Central ou Roteiro). O app instalado no iPhone sempre reabre em "/",
 * então na primeira tela da sessão voltamos para onde a pessoa estava.
 */
export function RememberPlace() {
  const loc = useLocation();
  const nav = useNavigate();
  const here = loc.pathname + loc.search;
  useEffect(() => {
    if (!restored) {
      restored = true;
      const last = read();
      if (loc.pathname === '/' && last && last !== '/' && inside(last)) { nav(last, { replace: true }); return; }
    }
    if (inside(loc.pathname)) save(here);
  }, [here]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** Só para testes: permite restaurar de novo. */
export function resetRememberPlace() { restored = false; }
