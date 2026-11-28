import { useMemo, useState, type SetStateAction } from 'react';
import { Widget, Slider, Select, Button, ControlGroup, Readout, Callout, RichText, Player, useStepper, useWidth, rng } from '@/widgets/kit';
import { px, compact, thousands, matrixChain, candidates, leftToRight, worstChain, catalan } from './lib';

/*
  Interactivo 1 de m08-l16: «El triángulo de la cadena de matrices».
  Pregunta: ¿cómo se organiza el cálculo de m[i, j] y por qué hay que rellenar por longitud?
  La tabla se dibuja girada 45° (como en Cormen et al.): la celda (i, j) queda encima del tramo de matrices que
  representa, y cada «diagonal» de la tabla es una fila horizontal. La animación rellena las filas de abajo arriba.
  Al elegir una celda se ven sus candidatos k y el árbol de parentizado, que vive dentro del propio triángulo:
  sus nodos internos son celdas de la tabla.
*/

const N = 6;
const C_LEFT = 'var(--viz-2)';
const C_RIGHT = 'var(--viz-3)';
const C_ACTIVE = 'var(--viz-5)';
const C_JOIN = 'var(--viz-7)';

type Preset = 'cientos' | 'clrs' | 'vector' | 'fila' | 'libre';
const PRESETS: Record<Exclude<Preset, 'libre'>, { label: string; p: number[] }> = {
  cientos: { label: 'Cien veces peor', p: [100, 1, 100, 4, 20, 100, 1] },
  clrs: { label: 'Ejemplo de Cormen et al.', p: [30, 35, 15, 5, 10, 20, 25] },
  vector: { label: 'Cinco matrices y un vector', p: [100, 100, 100, 100, 100, 100, 1] },
  fila: { label: 'Un vector fila y cinco matrices', p: [1, 100, 100, 100, 100, 100, 100] },
};
const P0 = PRESETS.cientos.p;

const txt = { fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' as const };

function parenTex(s: number[][], i: number, j: number, top = true): string {
  if (i === j) return `A_{${i + 1}}`;
  const k = s[i][j];
  const inner = `${parenTex(s, i, k, false)}${parenTex(s, k + 1, j, false)}`;
  return top ? inner : `(${inner})`;
}

export default function MatrixChainTriangle({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const names: Record<Exclude<Preset, 'libre'>, string> = { cientos: 'A hundred times worse', clrs: 'Cormen et al. example', vector: 'Five matrices and a vector', fila: 'A row vector and five matrices' };
  const [p, setP] = useState<number[]>(P0);
  const [preset, setPreset] = useState<Preset>('cientos');
  const [sel, setSel] = useState<[number, number] | null>(null);
  const [kSel, setKSel] = useState<number | null>(null);
  const [seed, setSeed] = useState(1);
  const [wrapRef, W] = useWidth<HTMLDivElement>(600, 300);

  const res = useMemo(() => matrixChain(p), [p]);
  const total = res.order.length;
  const stepper = useStepper(total, { interval: 650, startAtEnd: true });
  const filledIdx = useMemo(() => {
    const m = new Map<string, number>();
    res.order.forEach(([i, j], t) => m.set(`${i},${j}`, t));
    return m;
  }, [res]);
  const isFilled = (i: number, j: number) => (filledIdx.get(`${i},${j}`) ?? 99) <= stepper.step;

  const active: [number, number] = sel && isFilled(sel[0], sel[1]) ? sel : res.order[stepper.step];
  const [ai, aj] = active;
  const cands = ai < aj ? candidates(p, res.m, ai, aj) : [];
  const bestK = ai < aj ? res.s[ai][aj] : -1;
  const kShow = kSel !== null && kSel >= ai && kSel < aj ? kSel : bestK;

  const opt = res.m[0][N - 1];
  const l2r = leftToRight(p);
  const worst = worstChain(p);
  const complete = stepper.step >= total - 1;

  const setDim = (idx: number, v: number) => {
    const q = p.slice();
    q[idx] = Math.round(v);
    setP(q);
    setPreset('libre');
    setKSel(null);
  };
  const loadPreset = (pr: Preset) => {
    if (pr === 'libre') return;
    setPreset(pr);
    setP(PRESETS[pr].p);
    setSel(null);
    setKSel(null);
    stepper.setPlaying(false);
    stepper.setStep(total - 1);
  };
  const randomize = () => {
    const r = rng(seed * 7919 + 13);
    const vals = [1, 2, 4, 5, 8, 10, 20, 25, 40, 50, 80, 100];
    setP(Array.from({ length: N + 1 }, () => vals[r.int(0, vals.length - 1)]));
    setSeed(seed + 1);
    setPreset('libre');
    setSel(null);
    setKSel(null);
  };

  // ---------- geometría ----------
  const mX = 10;
  const colW = (W - 2 * mX) / N;
  const rowH = Math.max(19, Math.min(30, colW * 0.42));
  const a = colW / 2; // semiancho del rombo
  const b = rowH; // semialto del rombo
  const yTop = 22;
  const yBase = yTop + b + (N - 1) * rowH; // centro de la fila de longitud 1
  const cx = (k: number) => mX + (k + 0.5) * colW;
  const cellXY = (i: number, j: number) => ({ x: px((cx(i) + cx(j)) / 2), y: px(yBase - (j - i) * rowH) });
  const diamond = (i: number, j: number, shrink = 0) => {
    const { x, y } = cellXY(i, j);
    const aa = a - shrink;
    const bb = b - shrink * (b / a);
    return `${px(x)},${px(y - bb)} ${px(x + aa)},${px(y)} ${px(x)},${px(y + bb)} ${px(x - aa)},${px(y)}`;
  };

  // franja de matrices bajo el triángulo
  const yStrip = yBase + b + 14;
  const side = (d: number) => px(6 + (Math.min(colW * 0.62, 40) - 6) * (Math.log10(Math.max(1, d)) / 2));
  const stripH = Math.min(colW * 0.62, 40) + 30;
  const H = yStrip + stripH + 4;

  // árbol del parentizado de la celda activa (con el corte kShow arriba y los óptimos debajo)
  const treeEdges: { from: [number, number]; to: [number, number]; side: 'L' | 'R'; top: boolean }[] = [];
  const treeCells = new Set<string>();
  const walk = (i: number, j: number, top: boolean) => {
    treeCells.add(`${i},${j}`);
    if (i === j) return;
    const k = top ? kShow : res.s[i][j];
    treeEdges.push({ from: [i, j], to: [i, k], side: 'L', top });
    treeEdges.push({ from: [i, j], to: [k + 1, j], side: 'R', top });
    walk(i, k, false);
    walk(k + 1, j, false);
  };
  if (isFilled(ai, aj)) walk(ai, aj, true);

  const cand = cands.find((c) => c.k === kShow);
  const maxTot = Math.max(1, ...cands.map((c) => c.total));

  const ratio = l2r / Math.max(1, opt);
  const narrow = W < 470;

  return (
    <Widget
      hint={en ? 'Click a cell to see its candidates and tree; hover over bars to try other splits k. Play the animation: each triangle row reads only lower rows.' : 'Pulsa una celda para ver sus candidatos y su árbol; pasa por las barras para probar otros cortes k. Reproduce la animación: cada fila del triángulo solo lee filas inferiores.'}
      onReset={() => {
        setP(P0);
        setPreset('cientos');
        setSel(null);
        setKSel(null);
        setSeed(1);
        stepper.setPlaying(false);
        stepper.setStep(total - 1);
      }}
      controls={
        <>
          <Select<Preset>
            label={en ? 'Examples' : 'Ejemplos'}
            value={preset}
            onChange={loadPreset}
            options={[
              ...(preset === 'libre' ? [{ value: 'libre' as Preset, label: en ? 'Custom' : 'Personalizado' }] : []),
              ...(Object.keys(PRESETS) as Exclude<Preset, 'libre'>[]).map((k) => ({ value: k as Preset, label: en ? names[k] : PRESETS[k].label })),
            ]}
          />
          <ControlGroup title={en ? 'Chain dimensions' : 'Dimensiones de la cadena'}>
            {p.map((d, k) => (
              <Slider key={k} label={`p${'₀₁₂₃₄₅₆'[k]}`} value={d} min={1} max={100} step={1} onChange={(v) => setDim(k, v)} format={(v) => String(Math.round(v))} />
            ))}
          </ControlGroup>
          <Button onClick={randomize}>{en ? 'Random dimensions' : 'Dimensiones aleatorias'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Optimal cost m[1, 6]' : 'Coste óptimo m[1, 6]'} value={complete ? thousands(opt) : '…'} emphasis color={C_ACTIVE} />
          <Readout label={en ? 'Left to right' : 'De izquierda a derecha'} value={thousands(l2r)} />
          <Readout label={en ? 'Left to right / optimum' : 'Izquierda a derecha / óptimo'} value={complete ? `${ratio >= 10 ? ratio.toFixed(0) : ratio.toFixed(2)}×` : '…'} emphasis />
          <Readout label={en ? 'Worst parenthesization' : 'Peor parentizado'} value={thousands(worst)} />
          <Readout label={en ? 'Possible parenthesizations' : 'Parentizados posibles'} value={`C₅ = ${catalan(N - 1)}`} />
          {complete && (
            <Callout tone={ratio >= 20 ? 'warn' : 'info'}>
              <RichText text={en ? `Optimum: $${parenTex(res.s, 0, N - 1)}$. ${ratio >= 1.005 ? `Multiplying left to right costs ${ratio >= 10 ? ratio.toFixed(0) : ratio.toFixed(2)} times as much.` : 'Here left-to-right order is already optimal.'}` : `Óptimo: $${parenTex(res.s, 0, N - 1)}$. ${ratio >= 1.005 ? `Multiplicar de izquierda a derecha cuesta ${ratio >= 10 ? ratio.toFixed(0) : ratio.toFixed(2)} veces más.` : 'Aquí el orden de izquierda a derecha ya es óptimo.'}`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? 'Triangular matrix-chain table rotated 45 degrees' : 'Tabla triangular de la cadena de matrices, girada 45 grados'} style={{ display: 'block', maxWidth: '100%' }}>
          <text x={mX} y={13} style={{ ...txt, fontWeight: 600, fontSize: 11 }}>
            {en ? (narrow ? 'm[i, j]: minimum cost of Aᵢ···Aⱼ' : 'Cell (i, j) = minimum cost of Aᵢ···Aⱼ, drawn over its matrix segment') : (narrow ? 'm[i, j]: coste mínimo de Aᵢ···Aⱼ' : 'Celda (i, j) = coste mínimo de Aᵢ···Aⱼ, dibujada sobre su tramo de matrices')}
          </text>
          {/* etiquetas de longitud */}
          {Array.from({ length: N - 1 }, (_, t) => t + 2).map((L) => {
            const room = (L - 1) * a;
            if (room < 34) return null;
            return (
              <text key={L} x={mX} y={px(yBase - (L - 1) * rowH + 3.5)} style={{ ...txt, fontSize: 9.5, fill: 'var(--ink-3)' }}>
                ℓ = {L}
              </text>
            );
          })}
          {/* celdas */}
          {res.order.map(([i, j], t) => {
            const filled = t <= stepper.step;
            const isActive = i === ai && j === aj;
            const isL = cand && i === ai && j === kShow;
            const isR = cand && i === kShow + 1 && j === aj;
            const inTree = treeCells.has(`${i},${j}`);
            const fill = isActive
              ? 'color-mix(in srgb, var(--viz-5) 22%, var(--viz-surface))'
              : isL
                ? 'color-mix(in srgb, var(--viz-2) 24%, var(--viz-surface))'
                : isR
                  ? 'color-mix(in srgb, var(--viz-3) 24%, var(--viz-surface))'
                  : filled
                    ? inTree
                      ? 'color-mix(in srgb, var(--viz-1) 12%, var(--viz-surface))'
                      : 'var(--viz-surface)'
                    : 'var(--surface-2)';
            const val = res.m[i][j];
            return (
              <g
                key={`${i}-${j}`}
                role="button"
                tabIndex={filled ? 0 : -1}
                aria-label={`${en ? 'Cell' : 'Celda'} ${i + 1}, ${j + 1}${filled ? `: ${val}` : en ? ', not calculated' : ', sin calcular'}`}
                onClick={() => {
                  if (!filled) return;
                  setSel([i, j]);
                  setKSel(null);
                }}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && filled) {
                    e.preventDefault();
                    setSel([i, j]);
                    setKSel(null);
                  }
                }}
                style={{ cursor: filled ? 'pointer' : 'default', outline: 'none' }}
              >
                <polygon
                  points={diamond(i, j, 0.8)}
                  fill={fill}
                  stroke={isActive ? C_ACTIVE : isL ? C_LEFT : isR ? C_RIGHT : filled ? 'var(--line-strong)' : 'var(--line)'}
                  strokeWidth={isActive || isL || isR ? 2.2 : 1}
                  strokeDasharray={filled ? undefined : '3 3'}
                />
              </g>
            );
          })}
          {/* árbol del parentizado, dentro del triángulo */}
          {treeEdges.map((e, t) => {
            const f = cellXY(e.from[0], e.from[1]);
            const g = cellXY(e.to[0], e.to[1]);
            const dx = g.x - f.x;
            const dy = g.y - f.y;
            const len = Math.hypot(dx, dy) || 1;
            const cut = 9;
            return (
              <line
                key={t}
                x1={px(f.x + (dx / len) * cut)}
                y1={px(f.y + (dy / len) * cut)}
                x2={px(g.x - (dx / len) * cut)}
                y2={px(g.y - (dy / len) * cut)}
                stroke={e.top ? (e.side === 'L' ? C_LEFT : C_RIGHT) : 'var(--viz-1)'}
                strokeWidth={e.top ? 2.4 : 1.6}
                strokeDasharray={e.top && kShow !== bestK ? '5 3' : undefined}
                opacity={0.9}
                pointerEvents="none"
              />
            );
          })}
          {/* valores, por encima de las aristas del árbol y con un halo del color del fondo */}
          {res.order.map(([i, j], t) => {
            const filled = t <= stepper.step;
            const { x, y } = cellXY(i, j);
            const fs = colW < 52 ? 9.5 : 11;
            const bold = (i === ai && j === aj) || (t === stepper.step && !complete);
            const halo = { paintOrder: 'stroke' as const, stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' as const };
            if (i === j)
              return (
                <text key={`t${i}`} x={x} y={px(y + 4)} textAnchor="middle" pointerEvents="none" style={{ ...txt, ...halo, fontSize: fs, fontWeight: 650, fill: filled ? 'var(--ink)' : 'var(--ink-3)' }}>
                  {`A${i + 1}`}
                </text>
              );
            if (!filled) return null;
            return (
              <text key={`t${i}-${j}`} x={x} y={px(y + 4)} textAnchor="middle" pointerEvents="none" style={{ ...txt, ...halo, fontSize: fs, fontWeight: bold ? 700 : 560, fill: 'var(--ink)' }}>
                {compact(res.m[i][j])}
              </text>
            );
          })}
          {/* franja de matrices */}
          {p.slice(0, N).map((_, k) => {
            const rows = p[k];
            const cols = p[k + 1];
            const hh = side(rows);
            const ww = side(cols);
            const inAct = k >= ai && k <= aj;
            const color = cand && inAct ? (k <= kShow ? C_LEFT : C_RIGHT) : inAct ? C_ACTIVE : 'var(--ink-3)';
            const boxTop = yStrip + (Math.min(colW * 0.62, 40) - hh) / 2;
            return (
              <g key={k}>
                <rect x={px(cx(k) - ww / 2)} y={px(boxTop)} width={ww} height={hh} rx={1.5} fill={inAct ? `color-mix(in srgb, ${color} 26%, var(--viz-surface))` : 'var(--surface-2)'} stroke={color} strokeWidth={inAct ? 1.6 : 1} />
                <text x={px(cx(k))} y={px(yStrip + Math.min(colW * 0.62, 40) + 13)} textAnchor="middle" style={{ ...txt, fontSize: colW < 52 ? 9 : 10, fill: inAct ? 'var(--ink)' : 'var(--ink-3)' }}>
                  {`${rows}×${cols}`}
                </text>
              </g>
            );
          })}
          {cand && (
            <line
              x1={px((cx(kShow) + cx(kShow + 1)) / 2)}
              x2={px((cx(kShow) + cx(kShow + 1)) / 2)}
              y1={px(yStrip - 4)}
              y2={px(yStrip + Math.min(colW * 0.62, 40) + 2)}
              stroke="var(--ink-2)"
              strokeWidth={1.5}
              strokeDasharray="3 2"
            />
          )}
        </svg>
        <div style={{ marginTop: '0.4rem' }}>
          <Player
            stepper={{
              ...stepper,
              setStep: (s: SetStateAction<number>) => {
                setSel(null);
                setKSel(null);
                stepper.setStep(s);
              },
              setPlaying: (v: SetStateAction<boolean>) => {
                setSel(null);
                setKSel(null);
                stepper.setPlaying(v);
              },
            }}
            label={(s) => {
              const [i, j] = res.order[s];
              return `${en ? 'cell' : 'celda'} (${i + 1}, ${j + 1}), ℓ = ${j - i + 1}`;
            }}
          />
        </div>
        {/* candidatos */}
        <div style={{ marginTop: '0.55rem', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
          {ai === aj ? (
            <div style={{ color: 'var(--ink-3)' }}>
              <RichText text={en ? `Cell $(${ai + 1}, ${aj + 1})$: one matrix, cost $0$. This is a base case.` : `Celda $(${ai + 1}, ${aj + 1})$: una sola matriz, coste $0$. Es un caso base.`} />
            </div>
          ) : (
            <>
              <div style={{ marginBottom: '0.3rem' }}>
                <RichText
                  text={`${en ? 'Candidates for' : 'Candidatos para'} $m[${ai + 1}, ${aj + 1}] = \\min_k\\, m[${ai + 1}, k] + m[k+1, ${aj + 1}] + p_{${ai}}\\,p_k\\,p_{${aj + 1}}$`}
                />
              </div>
              {cands.map((c) => {
                const isBest = c.k === bestK;
                const isShow = c.k === kShow;
                const wl = (c.left / maxTot) * 100;
                const wr = (c.right / maxTot) * 100;
                const wj = (c.join / maxTot) * 100;
                return (
                  <div
                    key={c.k}
                    onMouseEnter={() => setKSel(c.k)}
                    onFocus={() => setKSel(c.k)}
                    onClick={() => setKSel(c.k)}
                    tabIndex={0}
                    role="button"
                    aria-label={`${en ? 'Split' : 'Corte'} k = ${c.k + 1}, ${en ? 'cost' : 'coste'} ${c.total}`}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: narrow ? '3.2rem minmax(0, 1fr) 4.2rem' : '9.5rem minmax(0, 1fr) 5.2rem',
                      alignItems: 'center',
                      gap: '0.45rem',
                      padding: '0.12rem 0.3rem',
                      borderRadius: 4,
                      cursor: 'pointer',
                      background: isShow ? 'var(--surface-2)' : 'transparent',
                      outline: 'none',
                    }}
                  >
                    <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: isBest ? 700 : 500, color: isShow ? 'var(--ink)' : 'var(--ink-2)', whiteSpace: 'nowrap', overflow: 'hidden' }}>
                      {narrow ? `k=${c.k + 1}` : `k = ${c.k + 1}: A${ai + 1}..${c.k + 1} | ${c.k + 2}..${aj + 1}`}
                    </span>
                    <span style={{ display: 'flex', height: 12, minWidth: 0, background: 'var(--surface-3)', borderRadius: 3, overflow: 'hidden' }}>
                      <span style={{ width: `${wl}%`, background: C_LEFT, opacity: isShow ? 0.95 : 0.55 }} />
                      <span style={{ width: `${wr}%`, background: C_RIGHT, opacity: isShow ? 0.95 : 0.55 }} />
                      <span style={{ width: `${Math.max(0.6, wj)}%`, background: C_JOIN, opacity: isShow ? 0.95 : 0.55 }} />
                    </span>
                    <span style={{ fontVariantNumeric: 'tabular-nums', textAlign: 'right', fontWeight: isBest ? 700 : 500, color: isBest ? 'var(--ink)' : 'var(--ink-2)' }}>
                      {thousands(c.total)}
                      {isBest ? ' ←' : ''}
                    </span>
                  </div>
                );
              })}
              {cand && (
                <div style={{ marginTop: '0.35rem', fontSize: 'var(--text-xs)', color: 'var(--ink-3)', overflowX: 'auto' }}>
                  <span style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    <b style={{ color: C_LEFT }}>{thousands(cand.left)}</b> + <b style={{ color: C_RIGHT }}>{thousands(cand.right)}</b> +{' '}
                    <b style={{ color: C_JOIN }}>
                      {p[ai]}·{p[kShow + 1]}·{p[aj + 1]}
                    </b>{' '}
                    = <b style={{ color: 'var(--ink)' }}>{thousands(cand.total)}</b>
                  </span>
                  <span style={{ marginLeft: '0.5rem' }}>{kShow === bestK ? (en ? '(the minimum)' : '(el mínimo)') : `(${(cand.total / Math.max(1, res.m[ai][aj])).toFixed(2)} ${en ? 'times the minimum' : 'veces el mínimo'})`}</span>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </Widget>
  );
}
