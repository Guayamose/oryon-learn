import { useId, useState, type ReactNode } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Button } from '@/widgets/kit';
import { SUB, useElementWidth } from './lib';

/*
  El gran cuadro como flujo de dimensiones.
  Pregunta: ¿cómo se reparten las dimensiones entre los cuatro subespacios para cualquier forma m×n y rango r?
  Cada casilla es una dimensión. A la izquierda, Rⁿ = espacio fila (r) ⊕ núcleo (n − r); a la derecha,
  Rᵐ = espacio columna (r) ⊕ núcleo izquierdo (m − r). A lleva las r dimensiones del espacio fila, una a una,
  a las r del espacio columna (es biyectiva entre ellos) y aplasta las n − r del núcleo en el vector 0.
  Las m − r del núcleo izquierdo no las alcanza nada. Con Aᵀ el flujo se invierte.
*/

const MAXD = 10;

interface Geo {
  W: number;
  H: number;
  cell: number;
  gap: number;
  xL: number;
  xR: number;
  colW: number;
  top: number;
}

function layout(W: number, m: number, n: number): Geo {
  const narrow = W < 520;
  const labelW = narrow ? 80 : 182;
  const colW = narrow ? 28 : 40;
  const gap = 4;
  const top = 38;
  const rows = Math.max(m, n);
  // las casillas crecen para llenar la altura disponible, con un máximo
  const cell = Math.round(Math.max(narrow ? 20 : 26, Math.min(narrow ? 30 : 60, ((narrow ? 340 : 500) - top - 24) / rows - gap)));
  const H = top + rows * (cell + gap) + 24;
  return { W, H, cell, gap, xL: labelW, xR: W - labelW - colW, colW, top };
}

export default function BigPicture({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [m, setM] = useState(3);
  const [n, setN] = useState(4);
  const [r, setR] = useState(2);
  const [dir, setDir] = useState<'A' | 'AT'>('A');
  const [ref, W] = useElementWidth<HTMLDivElement>(640);
  const gid = useId().replace(/:/g, '');

  const rr = Math.min(r, m, n);
  const setMm = (v: number) => {
    setM(v);
    if (r > Math.min(v, n)) setR(Math.min(v, n));
  };
  const setNn = (v: number) => {
    setN(v);
    if (r > Math.min(m, v)) setR(Math.min(m, v));
  };
  const reset = () => {
    setM(3);
    setN(4);
    setR(2);
    setDir('A');
  };

  const g = layout(Math.max(300, W), m, n);
  const y = (i: number) => g.top + i * (g.cell + g.gap);
  const mid = (i: number) => y(i) + g.cell / 2;
  const blockH = (k: number) => (k > 0 ? k * (g.cell + g.gap) - g.gap : 0);

  // posiciones: izquierda Rⁿ (fila arriba, núcleo abajo); derecha Rᵐ (columna arriba, núcleo izquierdo abajo)
  const left = Array.from({ length: n }, (_, i) => ({ i, kind: i < rr ? 'row' : 'null' }));
  const right = Array.from({ length: m }, (_, i) => ({ i, kind: i < rr ? 'col' : 'left' }));
  const fwd = dir === 'A';
  const xa = g.xL + g.colW; // borde derecho de la columna izquierda
  const xb = g.xR; // borde izquierdo de la columna derecha
  const xm = (xa + xb) / 2;

  // nodo del vector cero (en el lado de llegada), bajo el bloque de llegada de dimensión r
  const zeroY = fwd ? (n - rr > 0 ? y(rr) + blockH(n - rr) / 2 : 0) : m - rr > 0 ? y(rr) + blockH(m - rr) / 2 : 0;
  const zeroX = fwd ? xb - Math.min(48, (xb - xa) * 0.18) : xa + Math.min(48, (xb - xa) * 0.18);

  const ribbon = (y1: number, y2: number, h1: number, h2: number, x1: number, x2: number) => {
    const c1 = x1 + (x2 - x1) * 0.45;
    const c2 = x2 - (x2 - x1) * 0.45;
    return `M${x1},${y1} C${c1},${y1} ${c2},${y2} ${x2},${y2} L${x2},${y2 + h2} C${c2},${y2 + h2} ${c1},${y1 + h1} ${x1},${y1 + h1} Z`;
  };

  const flows: ReactNode[] = [];
  for (let k = 0; k < rr; k++) {
    flows.push(<path key={`f${k}`} d={ribbon(y(k), y(k), g.cell, g.cell, xa + 2, xb - 2)} fill={`url(#${gid}-${fwd ? 'rc' : 'cr'})`} opacity={0.32} />);
  }
  const killed = fwd ? n - rr : m - rr;
  for (let k = 0; k < killed; k++) {
    const i = rr + k;
    const yy = y(i);
    const x1 = fwd ? xa + 2 : xb - 2;
    // cuña: de la casilla al punto cero
    const d = fwd
      ? `M${x1},${yy} C${x1 + 40},${yy} ${zeroX - 30},${zeroY} ${zeroX},${zeroY} C${zeroX - 30},${zeroY} ${x1 + 40},${yy + g.cell} ${x1},${yy + g.cell} Z`
      : `M${x1},${yy} C${x1 - 40},${yy} ${zeroX + 30},${zeroY} ${zeroX},${zeroY} C${zeroX + 30},${zeroY} ${x1 - 40},${yy + g.cell} ${x1},${yy + g.cell} Z`;
    flows.push(<path key={`k${k}`} d={d} fill={fwd ? SUB.null : SUB.leftNull} opacity={0.22} />);
  }

  const cellRect = (x: number, i: number, color: string, dashed: boolean, key: string) => (
    <rect key={key} x={x} y={y(i)} width={g.colW} height={g.cell} rx={4} fill={color} fillOpacity={dashed ? 0.06 : 0.22} stroke={color} strokeWidth={1.5} strokeDasharray={dashed ? '4 3' : undefined} />
  );
  const colorOf = (k: string) => (k === 'row' ? SUB.row : k === 'null' ? SUB.null : k === 'col' ? SUB.col : SUB.leftNull);

  // etiquetas HTML (KaTeX) superpuestas
  const labels: { x: number; y: number; align: 'left' | 'right' | 'center'; tex: string; sub?: string }[] = [];
  const narrow = W < 520;
  const unreached = narrow ? '' : (en ? ' · not reached' : ' · no se alcanza');
  if (rr > 0) labels.push({ x: g.xL - 10, y: y(0) + blockH(rr) / 2, align: 'right', tex: narrow ? '$\\col(\\mat{A}\\T)$' : (en ? 'row space $\\col(\\mat{A}\\T)$' : 'espacio fila $\\col(\\mat{A}\\T)$'), sub: `dim ${rr}` });
  if (n - rr > 0) labels.push({ x: g.xL - 10, y: y(rr) + blockH(n - rr) / 2, align: 'right', tex: narrow ? '$\\nullsp(\\mat{A})$' : (en ? 'null space $\\nullsp(\\mat{A})$' : 'núcleo $\\nullsp(\\mat{A})$'), sub: `dim ${n - rr}${fwd ? '' : unreached}` });
  if (rr > 0) labels.push({ x: g.xR + g.colW + 10, y: y(0) + blockH(rr) / 2, align: 'left', tex: narrow ? '$\\col(\\mat{A})$' : (en ? 'column space $\\col(\\mat{A})$' : 'espacio columna $\\col(\\mat{A})$'), sub: `dim ${rr}` });
  if (m - rr > 0) labels.push({ x: g.xR + g.colW + 10, y: y(rr) + blockH(m - rr) / 2, align: 'left', tex: narrow ? '$\\nullsp(\\mat{A}\\T)$' : (en ? 'left null space $\\nullsp(\\mat{A}\\T)$' : 'núcleo izquierdo $\\nullsp(\\mat{A}\\T)$'), sub: `dim ${m - rr}${fwd ? unreached : ''}` });
  // perpendicularidad entre los dos bloques de cada lado
  if (rr > 0 && n - rr > 0) labels.push({ x: g.xL + g.colW / 2, y: y(rr) - g.gap / 2, align: 'center', tex: '$\\perp$' });
  if (rr > 0 && m - rr > 0) labels.push({ x: g.xR + g.colW / 2, y: y(rr) - g.gap / 2, align: 'center', tex: '$\\perp$' });
  labels.push({ x: g.xL + g.colW / 2, y: 14, align: 'center', tex: `$\\R^{${n}}$` });
  labels.push({ x: g.xR + g.colW / 2, y: 14, align: 'center', tex: `$\\R^{${m}}$` });
  labels.push({ x: xm, y: 14, align: 'center', tex: fwd ? '$\\xrightarrow{\\ \\mat{A}\\ }$' : '$\\xleftarrow{\\ \\mat{A}\\T\\ }$' });

  const kind = rr === m && rr === n ? (en ? 'invertible square' : 'cuadrada invertible') : rr === n ? (en ? 'full column rank' : 'rango completo por columnas') : rr === m ? (en ? 'full row rank' : 'rango completo por filas') : (en ? 'rank deficient' : 'rango deficiente');
  let sol: string;
  if (rr === m && rr === n) sol = 'exactamente una para cada $\\vb{b}$.';
  else if (rr === n) sol = 'ninguna o una. Hay solución solo si $\\vb{b} \\in \\col(\\mat{A})$, y es única porque $\\nullsp(\\mat{A}) = \\{\\vb{0}\\}$.';
  else if (rr === m) sol = `infinitas para cada $\\vb{b}$, que forman un subespacio afín de dimensión ${n - rr}.`;
  else sol = `ninguna (si $\\vb{b} \\notin \\col(\\mat{A})$) o infinitas, que forman un subespacio afín de dimensión ${n - rr}.`;


  if (en) {
    if (rr === m && rr === n) sol = 'exactly one for every $\\vb{b}$.';
    else if (rr === n) sol = 'none or one. A solution exists only if $\\vb{b} \\in \\col(\\mat{A})$, and is unique because $\\nullsp(\\mat{A}) = \\{\\vb{0}\\}$.';
    else if (rr === m) sol = `infinitely many for every $\\vb{b}$, forming an affine subspace of dimension ${n - rr}.`;
    else sol = `none (if $\\vb{b} \\notin \\col(\\mat{A})$) or infinitely many, forming an affine subspace of dimension ${n - rr}.`;
  }

  const PRESETS: { name: string; m: number; n: number; r: number }[] = [
    { name: (en ? 'Example 3 × 4' : 'Ejemplo 3 × 4'), m: 3, n: 4, r: 2 },
    { name: (en ? 'Tall' : 'Alta'), m: 8, n: 3, r: 3 },
    { name: (en ? 'Wide' : 'Ancha'), m: 3, n: 8, r: 3 },
    { name: (en ? 'Bottleneck' : 'Cuello de botella'), m: 8, n: 8, r: 2 },
  ];

  return (
    <Widget
      locale={locale}
      hint={en ? "Change the shape $m \\times n$ and rank $r$; switch between $\\mat{A}$ and $\\mat{A}\\T$." : "Cambia la forma $m \\times n$ y el rango $r$; alterna entre $\\mat{A}$ y $\\mat{A}\\T$."}
      onReset={reset}
      controls={
        <>
          <Slider label={en ? "Rows $m$ (output dimension)" : "Filas $m$ (dimensión de salida)"} value={m} min={1} max={MAXD} step={1} onChange={setMm} format={(v) => String(v)} />
          <Slider label={en ? "Columns $n$ (input dimension)" : "Columnas $n$ (dimensión de entrada)"} value={n} min={1} max={MAXD} step={1} onChange={setNn} format={(v) => String(v)} />
          <Slider label={en ? "Rank $r \\le \\min(m, n)$" : "Rango $r \\le \\min(m, n)$"} value={rr} min={0} max={Math.min(m, n)} step={1} onChange={setR} format={(v) => String(v)} />
          <Segmented
            label={en ? "Apply" : "Aplicar"}
            value={dir}
            onChange={setDir}
            options={[
              { value: 'A', label: '$\\mat{A}$' },
              { value: 'AT', label: '$\\mat{A}\\T$' },
            ]}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {PRESETS.map((p) => (
              <Button
                key={p.name}
                onClick={() => {
                  setM(p.m);
                  setN(p.n);
                  setR(p.r);
                }}
              >
                {p.name}
              </Button>
            ))}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\dim\col(\mat{A}\T) = r$" value={String(rr)} color={SUB.row} />
          <Readout label="$\dim\nullsp(\mat{A}) = n - r$" value={String(n - rr)} color={SUB.null} />
          <Readout label="$\dim\col(\mat{A}) = r$" value={String(rr)} color={SUB.col} />
          <Readout label="$\dim\nullsp(\mat{A}\T) = m - r$" value={String(m - rr)} color={SUB.leftNull} />
          <Callout tone="info">
            <RichText text={(en ? `**${kind[0].toUpperCase() + kind.slice(1)}.** Solutions of $\\mat{A}\\vb{x} = \\vb{b}$: ${sol}` : `**${kind[0].toUpperCase() + kind.slice(1)}.** Soluciones de $\\mat{A}\\vb{x} = \\vb{b}$: ${sol}`)} />
          </Callout>
        </>
      }
    >
      <div style={{ height: '100%', display: 'flex', alignItems: 'center' }}>
      <div ref={ref} style={{ position: 'relative', width: '100%' }}>
        <svg width={g.W} height={g.H} viewBox={`0 0 ${g.W} ${g.H}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? `Dimension flow for a matrix ${m} by ${n} of rank ${rr}` : `Flujo de dimensiones de una matriz ${m} por ${n} de rango ${rr}`}>
          <defs>
            <linearGradient id={`${gid}-rc`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" style={{ stopColor: SUB.row }} />
              <stop offset="100%" style={{ stopColor: SUB.col }} />
            </linearGradient>
            <linearGradient id={`${gid}-cr`} x1="1" x2="0" y1="0" y2="0">
              <stop offset="0%" style={{ stopColor: SUB.col }} />
              <stop offset="100%" style={{ stopColor: SUB.row }} />
            </linearGradient>
          </defs>
          {flows}
          {left.map((c) => cellRect(g.xL, c.i, colorOf(c.kind), false, `l${c.i}`))}
          {right.map((c) => cellRect(g.xR, c.i, colorOf(c.kind), fwd ? c.kind === 'left' : false, `r${c.i}`))}
          {!fwd && left.map((c) => (c.kind === 'null' ? cellRect(g.xL, c.i, SUB.null, true, `ld${c.i}`) : null))}
          {/* insignia de perpendicularidad entre los dos bloques de cada lado */}
          {rr > 0 && n - rr > 0 && <circle cx={g.xL + g.colW / 2} cy={y(rr) - g.gap / 2} r={9} fill="var(--viz-surface)" stroke="var(--line-strong)" />}
          {rr > 0 && m - rr > 0 && <circle cx={g.xR + g.colW / 2} cy={y(rr) - g.gap / 2} r={9} fill="var(--viz-surface)" stroke="var(--line-strong)" />}
          {killed > 0 && (
            <g>
              <circle cx={zeroX} cy={zeroY} r={9} fill="var(--viz-surface)" stroke="var(--ink-2)" strokeWidth={1.5} />
              <text x={zeroX} y={zeroY + 4} textAnchor="middle" fontSize={12} fontFamily="var(--font-serif)" fontWeight={700} fill="var(--ink)">
                0
              </text>
            </g>
          )}
        </svg>
        {labels.map((l, i) => (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: l.x,
              top: l.y,
              transform: `translate(${l.align === 'right' ? '-100%' : l.align === 'center' ? '-50%' : '0'}, -50%)`,
              textAlign: l.align,
              fontSize: l.sub === undefined && l.y < 20 ? 'var(--text-sm)' : 'var(--text-xs)',
              color: 'var(--ink)',
              lineHeight: 1.25,
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            <RichText text={l.tex} />
            {l.sub && <div style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-mono)', fontSize: '0.7rem' }}>{l.sub}</div>}
          </div>
        ))}
      </div>
      </div>
    </Widget>
  );
}
