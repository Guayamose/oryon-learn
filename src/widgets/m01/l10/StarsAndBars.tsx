import { useEffect, useMemo, useRef, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Slider, Segmented, Readout, Player, Callout, RichText, ControlGroup, useStepper, useWidth, r2 } from '@/widgets/kit';
import { binom, partsFromSymbols, symbolsFromParts, barPositions, rankParts, unrankParts, int } from './lib';

/*
  Interactivo 2 de m01-l10: estrellas y barras arrastrables.
  Pregunta: ¿por qué el número de soluciones enteras no negativas de x₁ + ··· + x_k = n es C(n + k − 1, k − 1)?
  El lector arrastra las k − 1 barras entre las n estrellas. Tres vistas alineadas muestran la misma configuración:
  la cadena de estrellas y barras, las cajas con x_i bolas cada una y las posiciones de las barras como subconjunto
  de {1, ..., n + k − 1}. Un contador recorre todas las configuraciones en orden. Con «x_i ≥ 1» se reserva una
  estrella por caja y el problema se reduce al anterior con n − k estrellas.
*/

const GROUP_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-8)'];
const K_OPTS = ['2', '3', '4', '5', '6'] as const;

type Mode = 'nonneg' | 'pos';
const INITIAL = [2, 0, 3, 2];

interface Item {
  kind: 'star' | 'bar' | 'fixed';
  sym: number; // índice en la cadena libre (−1 para las estrellas reservadas)
  group: number;
}

function evenParts(m: number, k: number): number[] {
  const base = Math.floor(m / k);
  return Array.from({ length: k }, (_, i) => base + (i < m % k ? 1 : 0));
}

export default function StarsAndBars({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n, setN] = useState(7);
  const [k, setK] = useState(4);
  const [mode, setMode] = useState<Mode>('nonneg');
  const free = mode === 'pos' ? n - k : n; // estrellas que se reparten libremente
  const feasible = free >= 0;
  const total = feasible ? binom(free + k - 1, k - 1) : 0;
  const stepper = useStepper(Math.max(1, total), { interval: 260 });
  // estado inicial con una caja vacía: (2, 0, 3, 2)
  useEffect(() => {
    stepper.setStep(rankParts(INITIAL));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [drag, setDrag] = useState<number | null>(null); // índice de la barra (0..k−2) que se arrastra

  const rank = Math.min(stepper.step, Math.max(0, total - 1));
  const freeParts = useMemo(() => (feasible ? unrankParts(rank, free, k) : Array(k).fill(0)), [rank, free, k, feasible]);
  const sym = useMemo(() => symbolsFromParts(freeParts), [freeParts]);
  const parts = mode === 'pos' ? freeParts.map((x) => x + 1) : freeParts;
  const L = free + k - 1;

  // vista: lista de símbolos mostrados (con las estrellas reservadas al principio de cada caja si x_i ≥ 1)
  const items: Item[] = useMemo(() => {
    const out: Item[] = [];
    let g = 0;
    if (mode === 'pos') out.push({ kind: 'fixed', sym: -1, group: 0 });
    sym.forEach((b, i) => {
      if (b) {
        out.push({ kind: 'bar', sym: i, group: g });
        g++;
        if (mode === 'pos') out.push({ kind: 'fixed', sym: -1, group: g });
      } else out.push({ kind: 'star', sym: i, group: g });
    });
    return out;
  }, [sym, mode]);

  const pad = 14;
  const slot = Math.min(54, (width - 2 * pad) / Math.max(1, items.length));
  const rowW = slot * items.length;
  const x0 = (width - rowW) / 2;
  const cx = (i: number) => r2(x0 + (i + 0.5) * slot);
  const yRow = 52;
  const yBits = 112;
  const boxTop = 162;
  const maxPart = Math.max(...parts, 1);
  const boxW = Math.min(132, (width - 2 * pad) / k - 8);
  const ballR = Math.max(4, Math.min(10, boxW / 10));
  const perRow = Math.max(1, Math.floor((boxW - 6) / (2 * ballR + 3)));
  const boxH = Math.max(40, Math.ceil(Math.max(maxPart, mode === 'pos' ? 2 : 1, n) / perRow) * (2 * ballR + 3) + 12);
  const H = boxTop + boxH + 34;
  const boxesW = k * (boxW + 8) - 8;
  const bx0 = (width - boxesW) / 2;

  const setFromSym = (s: boolean[]) => {
    stepper.setPlaying(false);
    stepper.setStep(rankParts(partsFromSymbols(s)));
  };

  /** Lleva la barra número b a la posición libre j de la cadena (desplazando el resto). */
  const moveBar = (b: number, j: number) => {
    const pos = barPositions(sym).map((p) => p - 1);
    const i = pos[b];
    if (i === undefined || i === j) return;
    const s = [...sym];
    s.splice(i, 1);
    s.splice(Math.max(0, Math.min(L - 1, j)), 0, true);
    setFromSym(s);
  };

  const symIndexAt = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) * width) / rect.width;
    let d = Math.floor((x - x0) / slot);
    d = Math.max(0, Math.min(items.length - 1, d));
    // una estrella reservada no es una posición libre: usa el símbolo libre más cercano
    if (items[d].kind === 'fixed') {
      let r = d + 1;
      while (r < items.length && items[r].kind === 'fixed') r++;
      let l = d - 1;
      while (l >= 0 && items[l].kind === 'fixed') l--;
      d = r < items.length ? r : l;
      if (d < 0) return null;
    }
    return items[d].sym;
  };

  const onMove = (e: React.PointerEvent) => {
    if (drag === null) return;
    const j = symIndexAt(e.clientX);
    if (j !== null) moveBar(drag, j);
  };

  const changeShape = (nn: number, kk: number, mm: Mode) => {
    const f = mm === 'pos' ? nn - kk : nn;
    stepper.setPlaying(false);
    stepper.setStep(f >= 0 ? rankParts(evenParts(f, kk)) : 0);
  };

  const reset = () => {
    setN(7);
    setK(4);
    setMode('nonneg');
    stepper.setPlaying(false);
    stepper.setStep(rankParts(INITIAL));
  };

  const barNumber = (symIdx: number) => barPositions(sym).indexOf(symIdx + 1);
  const empties = parts.filter((x) => x === 0).length;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Drag the bars (or focus them and use the arrow keys). Each placement is a distinct solution; play the counter to see them all.' : 'Arrastra las barras (o enfócalas y usa las flechas). Cada colocación es una solución distinta; reproduce el contador para verlas todas.'}
      controls={
        <>
          <Slider
            label={en ? 'Stars $n$' : 'Estrellas $n$'}
            value={n}
            min={1}
            max={12}
            step={1}
            onChange={(v) => {
              setN(v);
              changeShape(v, k, mode);
            }}
          />
          <Segmented
            label={en ? 'Boxes $k$' : 'Cajas $k$'}
            options={K_OPTS.map((v) => ({ value: v, label: v }))}
            value={String(k) as (typeof K_OPTS)[number]}
            onChange={(v) => {
              setK(Number(v));
              changeShape(n, Number(v), mode);
            }}
          />
          <Segmented
            label={en ? 'Constraint' : 'Restricción'}
            options={[
              { value: 'nonneg', label: '$x_i \\ge 0$' },
              { value: 'pos', label: '$x_i \\ge 1$' },
            ]}
            value={mode}
            onChange={(v) => {
              setMode(v as Mode);
              changeShape(n, k, v as Mode);
            }}
          />
          <ControlGroup title={en ? 'Traverse all configurations' : 'Recorrer todas las configuraciones'}>
            <Player locale={locale} stepper={stepper} label={(s) => (total ? `${int(Math.min(s, total - 1) + 1)} ${en ? 'of' : 'de'} ${int(total)}` : en ? 'none' : 'ninguna')} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout
            label={en ? 'Solution' : 'Solución'}
            tex
            value={feasible ? `${parts.join(' + ')} = ${n}` : en ? String.raw`\text{none}` : String.raw`\text{ninguna}`}
            emphasis
          />
          {feasible && (
            <Readout
              label={en ? 'Bars at' : 'Barras en'}
              tex
              value={String.raw`\{${barPositions(sym).join(', ')}\} \subseteq \{1, \dots, ${L}\}`}
            />
          )}
          <Readout
            label={mode === 'pos' ? String.raw`${en ? 'Configurations' : 'Configuraciones'}, $\binom{n-1}{k-1}$` : String.raw`${en ? 'Configurations' : 'Configuraciones'}, $\binom{n+k-1}{k-1}$`}
            tex
            value={mode === 'pos' ? String.raw`\binom{${n - 1}}{${k - 1}} = ${int(total)}` : String.raw`\binom{${L}}{${k - 1}} = ${int(total)}`}
          />
          {!feasible && (
            <Callout tone="warn">
              <RichText text={en ? `With $x_i \\ge 1$ at least $k = ${k}$ stars are needed: there are no solutions with $n = ${n}$.` : `Con $x_i \\ge 1$ hacen falta al menos $k = ${k}$ estrellas: no hay soluciones con $n = ${n}$.`} />
            </Callout>
          )}
          {feasible && mode === 'nonneg' && empties > 0 && (
            <Callout tone="info">
              <RichText text={en ? `Two adjacent bars, or one at an edge, leave an empty box: ${empties === 1 ? 'one variable is zero' : `${empties} variables are zero`}.` : `Dos barras juntas, o una en un extremo, dejan una caja vacía: ${empties === 1 ? 'hay una variable nula' : `hay ${empties} variables nulas`}.`} />
            </Callout>
          )}
          {feasible && mode === 'pos' && (
            <Callout tone="info">
              <RichText text={en ? `Each box already has a reserved star (hollow, with a dashed outline). Only $n - k = ${free}$ remain to distribute: this is the problem $y_i = x_i - 1 \\ge 0$.` : `Cada caja tiene ya una estrella reservada (hueca, con borde discontinuo). Solo se reparten $n - k = ${free}$: es el problema $y_i = x_i - 1 \\ge 0$.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg
          ref={svgRef}
          width={width}
          height={H}
          viewBox={`0 0 ${width} ${H}`}
          role="img"
          aria-label={en ? `Stars and bars: ${n} stars in ${k} boxes` : `Estrellas y barras: ${n} estrellas en ${k} cajas`}
          style={{ display: 'block', maxWidth: '100%', touchAction: drag !== null ? 'none' : 'pan-y' }}
          onPointerMove={onMove}
          onPointerUp={() => setDrag(null)}
          onPointerCancel={() => setDrag(null)}
        >
          <text x={pad} y={14} style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? 'stars and bars' : 'estrellas y barras'}
          </text>
          {feasible &&
            items.map((it, d) => {
              const x = cx(d);
              if (it.kind === 'bar') {
                const b = barNumber(it.sym);
                const active = drag === b;
                return (
                  <g
                    key={`b${d}`}
                    tabIndex={0}
                    role="slider"
                    aria-label={`${en ? 'bar' : 'barra'} ${b + 1}`}
                    aria-valuenow={it.sym + 1}
                    aria-valuemin={1}
                    aria-valuemax={L}
                    style={{ cursor: 'ew-resize', outline: 'none' }}
                    onPointerDown={(e) => {
                      (e.currentTarget.ownerSVGElement as SVGSVGElement | null)?.setPointerCapture?.(e.pointerId);
                      stepper.setPlaying(false);
                      setDrag(b);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowLeft' && it.sym > 0) {
                        e.preventDefault();
                        moveBar(b, it.sym - 1);
                      } else if (e.key === 'ArrowRight' && it.sym < L - 1) {
                        e.preventDefault();
                        moveBar(b, it.sym + 1);
                      }
                    }}
                  >
                    <rect x={r2(x - slot / 2)} y={yRow - 30} width={r2(slot)} height={60} fill="transparent" />
                    <rect x={r2(x - 4)} y={yRow - 24} width={8} height={48} rx={3} fill={active ? 'var(--accent)' : 'var(--ink)'} />
                  </g>
                );
              }
              const color = GROUP_COLORS[it.group];
              return (
                <g key={`s${d}`} pointerEvents="none">
                  <Star cx={x} cy={yRow} r={Math.min(17, slot * 0.42)} fill={it.kind === 'fixed' ? 'none' : color} stroke={color} dashed={it.kind === 'fixed'} />
                </g>
              );
            })}
          {/* la misma configuración como palabra binaria: 1 = barra */}
          {feasible && (
            <g>
              <text x={pad} y={yBits - 26} style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>
                {en ? (mode === 'pos' ? 'free positions (1 = bar)' : 'positions (1 = bar)') : mode === 'pos' ? 'posiciones libres (1 = barra)' : 'posiciones (1 = barra)'}
              </text>
              {items.map((it, d) =>
                it.kind === 'fixed' ? null : (
                  <g key={`p${d}`}>
                    <text x={cx(d)} y={yBits + 6} textAnchor="middle" style={{ font: `700 ${slot < 22 ? 11 : 13}px var(--font-mono)`, fill: it.kind === 'bar' ? 'var(--ink)' : 'var(--ink-3)' }}>
                      {it.kind === 'bar' ? '1' : '0'}
                    </text>
                    <text x={cx(d)} y={yBits + 20} textAnchor="middle" style={{ font: `500 ${slot < 22 ? 8.5 : 9.5}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
                      {it.sym + 1}
                    </text>
                  </g>
                ),
              )}
            </g>
          )}
          {/* cajas */}
          {Array.from({ length: k }, (_, g) => {
            const bx = r2(bx0 + g * (boxW + 8));
            const color = GROUP_COLORS[g];
            const v = feasible ? parts[g] : 0;
            return (
              <g key={`box${g}`}>
                <rect x={bx} y={boxTop} width={r2(boxW)} height={r2(boxH)} rx={8} fill="var(--surface-2)" stroke={color} strokeWidth={1.5} />
                {Array.from({ length: v }, (_, j) => {
                  const col = j % perRow;
                  const row = Math.floor(j / perRow);
                  const reserved = mode === 'pos' && j === 0;
                  return (
                    <circle
                      key={j}
                      cx={r2(bx + 6 + ballR + col * (2 * ballR + 3))}
                      cy={r2(boxTop + boxH - 6 - ballR - row * (2 * ballR + 3))}
                      r={r2(ballR)}
                      fill={reserved ? 'none' : color}
                      stroke={color}
                      strokeWidth={1.5}
                      strokeDasharray={reserved ? '2 2' : undefined}
                    />
                  );
                })}
                <text x={r2(bx + boxW / 2)} y={r2(boxTop + boxH + 20)} textAnchor="middle" style={{ font: '600 13px var(--font-sans)', fill: 'var(--ink)' }}>
                  <tspan style={{ fontStyle: 'italic' }}>x</tspan>
                  <tspan dy={4} style={{ fontSize: 9.5 }}>
                    {g + 1}
                  </tspan>
                  <tspan dy={-4}>{` = ${v}`}</tspan>
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </Widget>
  );
}

function Star({ cx, cy, r, fill, stroke, dashed }: { cx: number; cy: number; r: number; fill: string; stroke: string; dashed?: boolean }) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    pts.push(`${r2(cx + rr * Math.cos(a))},${r2(cy + rr * Math.sin(a))}`);
  }
  return <polygon points={pts.join(' ')} fill={fill} stroke={stroke} strokeWidth={1.4} strokeLinejoin="round" strokeDasharray={dashed ? '2 2' : undefined} />;
}
