import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** Text sits high in its line box, so the last line gets a bit more room below to look balanced. */
const EXTRA_BOTTOM = 4;

type Line = { l: number; r: number; t: number; b: number };

/** Rounds every corner of a closed polygon (convex corners bulge out, concave ones curve in). */
function roundedPath(pts: [number, number][], radius: number) {
  const n = pts.length;
  let d = '';
  for (let i = 0; i < n; i++) {
    const [px, py] = pts[(i - 1 + n) % n];
    const [x, y] = pts[i];
    const [nx, ny] = pts[(i + 1) % n];
    const lin = Math.hypot(x - px, y - py);
    const lout = Math.hypot(nx - x, ny - y);
    const k = Math.min(radius, lin / 2, lout / 2);
    const ax = x + ((px - x) / lin) * k, ay = y + ((py - y) / lin) * k;
    const bx = x + ((nx - x) / lout) * k, by = y + ((ny - y) / lout) * k;
    d += `${i ? 'L' : 'M'}${ax},${ay} Q${x},${y} ${bx},${by} `;
  }
  return d + 'Z';
}

function outline(lines: Line[], radius: number) {
  // Lines whose edges almost line up get snapped together, so tiny differences don't make jagged steps.
  for (let i = 1; i < lines.length; i++) {
    if (Math.abs(lines[i].r - lines[i - 1].r) < radius) lines[i].r = lines[i - 1].r = Math.max(lines[i].r, lines[i - 1].r);
    if (Math.abs(lines[i].l - lines[i - 1].l) < radius) lines[i].l = lines[i - 1].l = Math.min(lines[i].l, lines[i - 1].l);
  }
  // Where a wider line overhangs a narrower neighbour, the step sits at the wider line's own
  // padded edge, so the overhang keeps padding under (or over) its text instead of being cut thin.
  const pts: [number, number][] = [];
  lines.forEach((ln, i) => {
    if (i === 0) { pts.push([ln.r, ln.t]); return; }
    const up = lines[i - 1];
    if (ln.r === up.r) return;
    const y = up.r > ln.r ? Math.min(up.b, ln.b - 4) : Math.max(ln.t, up.t + 4);
    pts.push([up.r, y], [ln.r, y]);
  });
  const last = lines[lines.length - 1];
  pts.push([last.r, last.b], [last.l, last.b]);
  for (let i = lines.length - 1; i >= 0; i--) {
    const ln = lines[i];
    if (i === 0) { pts.push([ln.l, ln.t]); break; }
    const up = lines[i - 1];
    if (ln.l === up.l) continue;
    const y = ln.l < up.l ? Math.max(ln.t, up.t + 4) : Math.min(up.b, ln.b - 4);
    pts.push([ln.l, y], [up.l, y]);
  }
  return roundedPath(pts, radius);
}

/** Bubble whose outline hugs each line of text: long / short / long lines give a matching silhouette. */
export function ShapeBubble({ children, className, padX = 15, padY = 7, radius = 16, onClick }: { children: ReactNode; className?: string; padX?: number; padY?: number; radius?: number; onClick?: () => void }) {
  const gid = 'g' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const box = useRef<HTMLDivElement>(null);
  const txt = useRef<HTMLSpanElement>(null);
  const [shape, setShape] = useState<{ d: string; w: number; h: number } | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      if (!box.current || !txt.current) return;
      const base = box.current.getBoundingClientRect();
      // Measure word by word (skipping whitespace) so hanging spaces and newlines don't widen a line.
      const rects: DOMRect[] = [];
      const walker = document.createTreeWalker(txt.current, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      if (typeof range.getClientRects !== 'function') return; // jsdom
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const t = node.textContent ?? '';
        for (const mt of t.matchAll(/\S+/g)) {
          range.setStart(node, mt.index!);
          range.setEnd(node, mt.index! + mt[0].length);
          rects.push(...Array.from(range.getClientRects()));
        }
      }
      for (const el of Array.from(txt.current.querySelectorAll('svg'))) rects.push(el.getBoundingClientRect());
      const rows: Line[] = [];
      for (const r of rects) {
        if (r.width < 1) continue;
        const ln = { l: r.left - base.left, r: r.right - base.left, t: r.top - base.top, b: r.bottom - base.top };
        const mid = (ln.t + ln.b) / 2;
        const cur = rows.find((x) => mid > x.t && mid < x.b);
        if (cur) { cur.l = Math.min(cur.l, ln.l); cur.r = Math.max(cur.r, ln.r); cur.t = Math.min(cur.t, ln.t); cur.b = Math.max(cur.b, ln.b); }
        else rows.push(ln);
      }
      const lines = rows.sort((a, b) => a.t - b.t).map((l) => ({ l: l.l - padX, r: l.r + padX, t: l.t - padY, b: l.b + padY }));
      if (!lines.length) return;
      lines[lines.length - 1].b += EXTRA_BOTTOM;
      setShape({ d: outline(lines, radius), w: base.width, h: base.height });
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(box.current!);
    if (box.current?.parentElement) ro?.observe(box.current.parentElement);
    const raf = requestAnimationFrame(measure);
    const tm = setTimeout(measure, 400);
    void document.fonts?.ready.then(measure);
    document.fonts?.addEventListener?.('loadingdone', measure);
    return () => { ro?.disconnect(); document.fonts?.removeEventListener?.('loadingdone', measure); cancelAnimationFrame(raf); clearTimeout(tm); };
  }, [children, padX, padY, radius]);

  return (
    <div ref={box} className={`shape-bubble ${className ?? ''}`} style={{ padding: `${padY}px ${padX}px ${padY + EXTRA_BOTTOM}px`, overflowWrap: 'anywhere' }} role="button" tabIndex={0} onClick={onClick}>
      {shape && <svg className="shape-bg" width={shape.w} height={shape.h} aria-hidden="true"><defs><linearGradient id={gid} x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" className="g1" /><stop offset="1" className="g2" /></linearGradient></defs><path d={shape.d} style={{ ['--gfill' as string]: `url(#${gid})` }} /></svg>}
      <span ref={txt} className="shape-txt">{children}</span>
    </div>
  );
}
