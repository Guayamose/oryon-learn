import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, Callout, RichText, Tex, useWidth, r2, fmt } from '@/widgets/kit';
import { tn } from './lib';

type EdgeKey = 'xy' | 'xu' | 'yu' | 'xz' | 'yz' | 'uz';
type NodeKey = 'x' | 'y' | 'u' | 'z';

/** y = sin x, u = x·y, z = x² + y + u². Derivadas locales de cada arista (la parcial del nodo de llegada respecto al de salida). */
function values(x: number) {
  const y = Math.sin(x);
  const u = x * y;
  const z = x * x + y + u * u;
  const d: Record<EdgeKey, number> = { xy: Math.cos(x), xu: y, yu: x, xz: 2 * x, yz: 1, uz: 2 * u };
  return { y, u, z, d };
}
const zOf = (x: number) => {
  const y = Math.sin(x);
  return x * x + y + (x * y) ** 2;
};

const EDGES: { key: EdgeKey; from: NodeKey; to: NodeKey; tex: string; formula: string }[] = [
  { key: 'xy', from: 'x', to: 'y', tex: '∂y/∂x', formula: 'cos x' },
  { key: 'xu', from: 'x', to: 'u', tex: '∂u/∂x', formula: 'y' },
  { key: 'yu', from: 'y', to: 'u', tex: '∂u/∂y', formula: 'x' },
  { key: 'xz', from: 'x', to: 'z', tex: '∂z/∂x', formula: '2x' },
  { key: 'yz', from: 'y', to: 'z', tex: '∂z/∂y', formula: "1" },
  { key: "uz", from: "u", to: "z", tex: "∂z/∂u", formula: "2u" },
];

const PATHS: { edges: EdgeKey[]; name: string; tex: string; color: string }[] = [
  { edges: ['xz'], name: 'x → z', tex: '\\pd{z}{x}', color: 'var(--viz-1)' },
  { edges: ['xy', 'yz'], name: 'x → y → z', tex: '\\pd{z}{y}\\pd{y}{x}', color: 'var(--viz-2)' },
  { edges: ['xu', 'uz'], name: 'x → u → z', tex: '\\pd{z}{u}\\pd{u}{x}', color: 'var(--viz-3)' },
  { edges: ['xy', 'yu', 'uz'], name: 'x → y → u → z', tex: '\\pd{z}{u}\\pd{u}{y}\\pd{y}{x}', color: 'var(--viz-7)' },
];

const ALL_ON: Record<EdgeKey, boolean> = { xy: true, xu: true, yu: true, xz: true, yz: true, uz: true };
const X0 = 1.3;
const H = 270;
const R = 19;

/**
 * Interactivo 3 de m03-l08: la derivada total como suma sobre caminos.
 * Grafo x → y = sin x, u = x·y, z = x² + y + u². El lector activa o desactiva aristas; la suma de los productos a lo largo de los
 * caminos que siguen completos se compara con unas diferencias finitas de z(x), y el panel nombra los caminos que faltan.
 */
export default function TotalDerivativePaths({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [x, setX] = useState(X0);
  const [on, setOn] = useState<Record<EdgeKey, boolean>>(ALL_ON);
  const [hover, setHover] = useState<number | null>(null);
  const [ref, W] = useWidth<HTMLDivElement>(600, 280);

  const { y, u, z, d } = values(x);
  const h = 1e-5;
  const fd = (zOf(x + h) - zOf(x - h)) / (2 * h);
  const contrib = PATHS.map((p) => p.edges.reduce((acc, e) => acc * d[e], 1));
  const active = PATHS.map((p) => p.edges.every((e) => on[e]));
  const sum = contrib.reduce((acc, c, i) => acc + (active[i] ? c : 0), 0);
  const missing = PATHS.map((p, i) => ({ ...p, c: contrib[i], i })).filter((_, i) => !active[i]);
  const ok = Math.abs(sum - fd) < 1e-6 * Math.max(1, Math.abs(fd));

  const narrow = W < 480;
  // K4 dibujado sin cruces: y arriba, u dentro del triángulo x, y, z, y la arista directa x → z como arco por debajo
  const pos: Record<NodeKey, [number, number]> = {
    x: [r2(R + 8), r2(H * 0.4)],
    y: [r2(W * 0.5), r2(H * 0.15)],
    u: [r2(W * 0.5), r2(H * 0.6)],
    z: [r2(W - R - 8), r2(H * 0.4)],
  };
  const val: Record<NodeKey, number> = { x, y, u, z };

  const hl = hover !== null ? new Set(PATHS[hover].edges) : null;
  const edgeColor = (k: EdgeKey) => {
    if (hover !== null && hl!.has(k)) return PATHS[hover].color;
    return on[k] ? 'var(--ink-2)' : 'var(--ink-3)';
  };

  /** geometría de cada arista: recta entre centros recortada por los círculos, salvo x → z, que es un arco por abajo */
  const geom = (k: EdgeKey, from: NodeKey, to: NodeKey) => {
    const [x1, y1] = pos[from];
    const [x2, y2] = pos[to];
    if (k === 'xz') {
      const cx = (x1 + x2) / 2;
      const cy = H * 1.22;
      const q = (t: number): [number, number] => [(1 - t) ** 2 * x1 + 2 * (1 - t) * t * cx + t * t * x2, (1 - t) ** 2 * y1 + 2 * (1 - t) * t * cy + t * t * y2];
      // recorta el arco por los círculos de los extremos
      let t0 = 0;
      while (Math.hypot(q(t0)[0] - x1, q(t0)[1] - y1) < R && t0 < 0.5) t0 += 0.002;
      let t1 = 1;
      while (Math.hypot(q(t1)[0] - x2, q(t1)[1] - y2) < R + 2 && t1 > 0.5) t1 -= 0.002;
      // subcurva de Bézier entre t0 y t1 (de Casteljau): punto de control
      const p0 = q(t0);
      const p2 = q(t1);
      const d0: [number, number] = [2 * (1 - t0) * (cx - x1) + 2 * t0 * (x2 - cx), 2 * (1 - t0) * (cy - y1) + 2 * t0 * (y2 - cy)];
      const s = (t1 - t0) / 2;
      const ctrl: [number, number] = [p0[0] + d0[0] * s, p0[1] + d0[1] * s];
      const mid = q(0.5);
      const pre = q(t1 - 0.02);
      return {
        d: `M${r2(p0[0])},${r2(p0[1])} Q${r2(ctrl[0])},${r2(ctrl[1])} ${r2(p2[0])},${r2(p2[1])}`,
        mid: [r2(mid[0]), r2(mid[1] + 18)] as [number, number],
        anchor: 'middle' as const,
        tip: p2,
        dir: Math.atan2(p2[1] - pre[1], p2[0] - pre[0]),
      };
    }
    const L = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / L;
    const uy = (y2 - y1) / L;
    const a: [number, number] = [x1 + ux * R, y1 + uy * R];
    const b: [number, number] = [x2 - ux * (R + 2), y2 - uy * (R + 2)];
    const m: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    // etiqueta hacia fuera del triángulo (o a la derecha de la arista vertical y → u)
    if (k === 'yu') return { d: `M${r2(a[0])},${r2(a[1])} L${r2(b[0])},${r2(b[1])}`, mid: [r2(m[0] + 9), r2(m[1] + 4)] as [number, number], anchor: 'start' as const, tip: b, dir: Math.atan2(uy, ux) };
    const off = k === 'xy' || k === 'yz' ? 13 : -13;
    const mid: [number, number] = [r2(m[0] + uy * off), r2(m[1] - ux * off + (off > 0 ? 0 : 6))];
    return { d: `M${r2(a[0])},${r2(a[1])} L${r2(b[0])},${r2(b[1])}`, mid, anchor: 'middle' as const, tip: b, dir: Math.atan2(uy, ux) };
  };

  return (
    <Widget
      locale={locale}
      hint={en ? "Click an edge (or use the switches) to remove it. Hover over a path in the table to see it in the graph." : "Pulsa una arista (o usa los interruptores) para quitarla. Pasa el puntero por un camino de la tabla para verlo en el grafo."}
      onReset={() => {
        setX(X0);
        setOn(ALL_ON);
        setHover(null);
      }}
      controls={
        <>
          <Slider label={en ? "Point $x$" : "Punto $x$"} value={x} min={-2} max={2} step={0.01} onChange={setX} color="var(--ink-2)" />
          {EDGES.map((e) => (
            <Toggle key={e.key} label={`${en ? 'Edge' : 'Arista'} $${e.from} \\to ${e.to}$`} checked={on[e.key]} onChange={(v) => setOn({ ...on, [e.key]: v })} />
          ))}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Sum of complete paths" : "Suma de los caminos completos"} value={fmt(sum, 5)} emphasis color={ok ? 'var(--status-good, var(--viz-3))' : 'var(--viz-8)'} />
          <Readout label={en ? "Centered finite differences, $h = 10^{-5}$" : "Diferencias finitas centradas, $h = 10^{-5}$"} value={fmt(fd, 5)} />
          <Readout label={en ? "Partial $\\partial z / \\partial x$ with $y, u$ fixed" : "Parcial $\\partial z / \\partial x$ con $y, u$ fijos"} value={fmt(d.xz, 5)} />
          {ok ? (
            <Callout tone="good">
              <RichText text={missing.length ? (en ? 'Matches, even with missing paths: their sum is zero at this point. Move $x$.' : 'Coincide, aunque falten caminos: en este punto lo que falta suma cero. Mueve $x$.') : (en ? 'Matches: the total derivative is the sum of the four paths.' : 'Coincide: la derivada total es la suma de los cuatro caminos.')} />
            </Callout>
          ) : (
            <Callout tone="warn">
              <RichText text={`${en ? 'Does not match.' : 'No coincide.'} ${missing.length === 1 ? (en ? 'Missing path' : 'Falta el camino') : (en ? 'Missing paths' : 'Faltan los caminos')} ${missing.map((m) => `${m.name} (${en ? 'contributes' : 'aporta'} ${fmt(m.c, 3)})`).join(', ')}.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? "Dependency graph of z with respect to x" : "Grafo de dependencias de z respecto de x"} style={{ display: 'block' }}>
          {EDGES.map((e) => {
            const g = geom(e.key, e.from, e.to);
            const c = edgeColor(e.key);
            const hs = 9;
            const [tx, ty] = g.tip;
            const head = `M${r2(tx)},${r2(ty)} L${r2(tx - hs * Math.cos(g.dir) + hs * 0.55 * Math.sin(g.dir))},${r2(ty - hs * Math.sin(g.dir) - hs * 0.55 * Math.cos(g.dir))} L${r2(tx - hs * Math.cos(g.dir) - hs * 0.55 * Math.sin(g.dir))},${r2(ty - hs * Math.sin(g.dir) + hs * 0.55 * Math.cos(g.dir))} Z`;
            const strong = hover !== null && hl!.has(e.key);
            return (
              <g key={e.key} style={{ cursor: 'pointer' }} onClick={() => setOn({ ...on, [e.key]: !on[e.key] })}>
                <path d={g.d} stroke="transparent" strokeWidth={18} fill="none" />
                <path d={g.d} stroke={c} strokeWidth={strong ? 3.5 : on[e.key] ? 2 : 1.25} fill="none" strokeDasharray={on[e.key] ? undefined : '4 5'} opacity={on[e.key] ? 1 : 0.6} />
                <path d={head} fill={c} opacity={on[e.key] ? 1 : 0.6} />
                <text x={g.mid[0]} y={g.mid[1]} textAnchor={g.anchor} style={{ fontSize: narrow ? 11 : 12.5, fill: on[e.key] ? 'var(--ink)' : 'var(--ink-3)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 4, strokeLinejoin: 'round' }}>
                  {narrow ?`${e.formula} = ${fmt(d[e.key], 2)}` : `${e.tex} = ${e.formula} = ${fmt(d[e.key], 2)}`}
                </text>
              </g>
            );
          })}
          {(Object.keys(pos) as NodeKey[]).map((k) => (
            <g key={k}>
              <circle cx={pos[k][0]} cy={pos[k][1]} r={R} fill="var(--surface, var(--viz-surface))" stroke={k === 'x' || k === 'z' ? 'var(--viz-5)' : 'var(--ink-2)'} strokeWidth={2} />
              <text x={pos[k][0]} y={r2(pos[k][1] + 5)} textAnchor="middle" style={{ fontSize: 16, fontStyle: 'italic', fill: 'var(--ink)', fontFamily: 'var(--font-serif, serif)' }}>
                {k}
              </text>
              <text x={pos[k][0]} y={r2(pos[k][1] + (k === 'u' ? R + 16 : -R - 7))} textAnchor="middle" style={{ fontSize: 11, fill: 'var(--ink-3)' }}>
                {fmt(val[k], 3)}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', textAlign: 'center', margin: '0.1rem 0 0.6rem' }}>
        <RichText text="$y = \sin x$, $\quad u = x\,y$, $\quad z = x^2 + y + u^2$" />
      </div>
      <div role="table" aria-label={en ? "Contribution of each path" : "Contribución de cada camino"} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 8rem) minmax(0, 1fr) minmax(0, 3.5rem)', gap: '0.55rem 0.75rem', fontSize: 'var(--text-sm)', alignItems: 'center' }}>
        {PATHS.map((p, i) => {
          const live = active[i];
          return [
            <div key={`n${i}`} role="cell" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0, opacity: live ? 1 : 0.5, cursor: 'default' }}>
              <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 2, background: p.color, flex: '0 0 auto' }} />
              <span style={{ whiteSpace: 'nowrap', textDecoration: live ? undefined : 'line-through' }}>{p.name}</span>
            </div>,
            <div key={`t${i}`} role="cell" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} style={{ minWidth: 0, overflowX: 'auto', overflowY: 'hidden', opacity: live ? 1 : 0.5 }}>
              <Tex>{`${narrow ? '' : `\\displaystyle ${p.tex} = `}${[...p.edges].reverse().map((k) => tn(d[k], 2)).join(' \\cdot ')}`}</Tex>
            </div>,
            <div key={`v${i}`} role="cell" style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: live ? 'var(--ink)' : 'var(--ink-3)' }}>
              {fmt(contrib[i], 3)}
            </div>,
          ];
        })}
      </div>
    </Widget>
  );
}
