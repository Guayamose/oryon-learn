import type { Locale } from '@/lib/i18n';
import { useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Select, Button, Readout, Legend, Callout, RichText, rng, useNarrow } from '@/widgets/kit';
import { tableStats, redistribute, flat, unflat, r2, f2 } from './lib';

/*
  Interactivo 3 de m07-l01: tabla conjunta y regla de la cadena.
  Pregunta: ¿cómo se reparte la incertidumbre de un par (X, Y) y por qué H(Y|X) nunca supera a H(Y) aunque
  H(Y|X = x) sí pueda hacerlo para un x concreto?
  Una tabla 4×4 que se edita arrastrando cada celda (la masa sale de las demás o va a ellas). A la derecha, H(Y|X = x)
  por fila frente a H(Y) (discontinua) y a la media H(Y|X) (continua). Debajo, barras apiladas: H(X) + H(Y|X) y
  H(Y) + H(X|Y) miden lo mismo, H(X,Y). Estado inicial: una fila rara y uniforme que supera a H(Y).
*/

const N = 4;
const COLX = 'var(--viz-1)';
const COLYX = 'var(--viz-2)';
const COLY = 'var(--viz-3)';
const COLXY = 'var(--viz-5)';

type Key = 'raro' | 'indep' | 'copia' | 'ruido' | 'funcion' | 'azar';
const PRESET_LABELS: { value: Key; label: string; labelEn: string }[] = [
  { value: 'raro', label: 'Una fila rara (por defecto)', labelEn: 'One rare row (default)' },
  { value: 'indep', label: 'Independientes', labelEn: 'Independent' },
  { value: 'copia', label: 'Copia: Y = X', labelEn: 'Copy: Y = X' },
  { value: 'ruido', label: 'Canal ruidoso', labelEn: 'Noisy channel' },
  { value: 'funcion', label: 'Y = f(X), con f no inyectiva', labelEn: 'Y = f(X), with noninjective f' },
  { value: 'azar', label: 'Aleatoria', labelEn: 'Random' },
];

const outer = (a: number[], b: number[]) => a.map((x) => b.map((y) => x * y));
function make(key: Key, seed: number): number[][] {
  switch (key) {
    case 'raro':
      return [
        [0.38, 0.04, 0.02, 0.01],
        [0.03, 0.17, 0.03, 0.02],
        [0.02, 0.02, 0.12, 0.02],
        [0.03, 0.03, 0.03, 0.03],
      ];
    case 'indep':
      return outer([0.4, 0.3, 0.2, 0.1], [0.1, 0.2, 0.3, 0.4]);
    case 'copia':
      return [0.4, 0.3, 0.2, 0.1].map((v, i) => Array.from({ length: N }, (_, j) => (i === j ? v : 0)));
    case 'ruido':
      return Array.from({ length: N }, (_, i) => Array.from({ length: N }, (_, j) => (i === j ? 0.175 : 0.025)));
    case 'funcion':
      return [
        [0.3, 0, 0, 0],
        [0.3, 0, 0, 0],
        [0, 0.25, 0, 0],
        [0, 0, 0.15, 0],
      ];
    default: {
      const r = rng(seed).uniform;
      const raw = Array.from({ length: N * N }, () => -Math.log(1 - r() * 0.999));
      const s = raw.reduce((a, b) => a + b, 0);
      return unflat(raw.map((v) => v / s), N);
    }
  }
}

// geometría del diagrama de la tabla
const TX = 36;
const TY = 56;
const CS = 48;
const TW = CS * N;
const PXX = TX + TW + 10;
const BX = 290;
const BS = 66; // píxeles por bit en las barras por fila
const VBW = 478;
const VBH = 286;
// geometría de las barras apiladas
const SB = 250;
const SU = 50; // píxeles por bit
const SW = 350;
const SH = 292;

export default function JointTableChainRule({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('raro');
  const [seed, setSeed] = useState(7);
  const [t, setT] = useState<number[][]>(() => make('raro', 7));
  const svgT = useRef<SVGSVGElement>(null);
  const drag = useRef<{ k: number; base: number[]; y0: number } | null>(null);

  const st = tableStats(t);
  const { px, py, HX, HY, HXY, HYgx, HYgX, HXgY, I } = st;
  const over = HYgx.map((h) => Number.isFinite(h) && h > HY + 1e-9);
  const nOver = over.filter(Boolean).length;
  const maxCell = Math.max(...t.flat());

  const load = (k: Key, s = seed) => {
    setKey(k);
    setT(make(k, s));
  };

  const onDown = (k: number) => (e: RPointerEvent<SVGRectElement>) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { k, base: flat(t), y0: e.clientY };
  };
  const onMove = (e: RPointerEvent<SVGRectElement>) => {
    const d = drag.current;
    if (!d) return;
    const r = svgT.current!.getBoundingClientRect();
    const dy = ((d.y0 - e.clientY) * VBW) / r.width;
    const target = Math.min(0.97, Math.max(0, d.base[d.k] + dy / 160));
    setT(unflat(redistribute(d.base, d.k, target, 0), N));
  };
  const onUp = () => {
    drag.current = null;
  };
  const onKey = (k: number) => (e: KeyboardEvent) => {
    const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const base = flat(t);
    setT(unflat(redistribute(base, k, Math.min(0.97, Math.max(0, base[k] + d * 0.01 * (e.shiftKey ? 5 : 1)))), N));
  };

  const msg =
    nOver > 0
      ? {
          tone: 'warn' as const,
          text: (en ? `${nOver > 1 ? 'Rows' : 'Row'} ${over.map((o, i) => (o ? `$x_${i + 1}$` : null)).filter(Boolean).join(', ')} ${nOver > 1 ? 'have' : 'has'} $H(Y\\mid X{=}x) > H(Y)$. Knowing this value of $X$ increases uncertainty about $Y$. The average still satisfies $H(Y\\mid X) = ${f2(HYgX, 2)} \\le H(Y) = ${f2(HY, 2)}$.` : `${nOver > 1 ? 'Las filas' : 'La fila'} ${over.map((o, i) => (o ? `$x_${i + 1}$` : null)).filter(Boolean).join(', ')} ${nOver > 1 ? 'tienen' : 'tiene'} $H(Y\\mid X{=}x) > H(Y)$: saber que $X$ vale ese $x$ te deja MÁS incertidumbre sobre $Y$. Pero la media $H(Y\\mid X) = ${f2(HYgX, 2)} \\le H(Y) = ${f2(HY, 2)}$.`),
        }
      : I < 1e-6
        ? { tone: 'good' as const, text: (en ? "$X$ and $Y$ are independent. $H(Y\\\\mid X) = H(Y)$ and every row equals $p(y)$." : "$X$ e $Y$ son independientes: $H(Y\\\\mid X) = H(Y)$, y todas las filas son iguales a $p(y)$.") }
        : { tone: 'info' as const, text: (en ? `Every row is at or below $H(Y)$. Drag mass toward a low-probability, diffuse row until a row exceeds it.` : `Ninguna fila supera a $H(Y)$ aquí. Arrastra masa hacia una fila poco probable y repartida hasta que alguna lo haga.`) };

  // segmentos de las barras apiladas
  const sy = (v: number) => r2(v * SU);
  const lab = (a: number, b: number): [number, number] => {
    const ya = SB - sy(a / 2);
    let yb = SB - sy(a + b / 2);
    if (ya - yb < 14) yb = ya - 14;
    // que la etiqueta superior no quede tachada por la línea discontinua de H(X,Y)
    const yl = SB - sy(HXY);
    if (Math.abs(yb - yl) < 9) yb = ya - yl >= 26 ? yl + 12 : yl - 12;
    return [r2(ya), r2(yb)];
  };
  const [l1a, l1b] = lab(HX, HYgX);
  const [l2a, l2b] = lab(HY, HXgY);
  const C1 = 46;
  const C2 = 196;
  const BW2 = 52;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setSeed(7);
        load('raro', 7);
      }}
      hint={en ? "Drag a cell up or down to change its mass and rescale the others. Each row compares $H(Y\\mid X{=}x)$ with $H(Y)$." : "Arrastra una celda hacia arriba o abajo: su masa sube o baja y las demás se reescalan. Cada fila muestra $H(Y\\mid X{=}x)$ frente a $H(Y)$."}
      controls={
        <>
          <Select label={en ? "Starting table" : "Tabla de partida"} value={key} onChange={(k) => { load(k); }} options={PRESET_LABELS.map(({ value, label, labelEn }) => ({ value, label: en ? labelEn : label }))} />
          <Button
            onClick={() => {
              const s = seed + 1;
              setSeed(s);
              load('azar', s);
            }}
          >
            {en ? 'Another random table' : 'Otra tabla aleatoria'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label="$H(X)$ (bits)" value={f2(HX, 3)} color={COLX} />
          <Readout label="$H(Y\mid X)$" value={f2(HYgX, 3)} color={COLYX} />
          <Readout label="$H(X) + H(Y\mid X)$" value={f2(HX + HYgX, 3)} emphasis />
          <Readout label="$H(Y)$" value={f2(HY, 3)} color={COLY} />
          <Readout label="$H(X\mid Y)$" value={f2(HXgY, 3)} color={COLXY} />
          <Readout label="$H(Y) + H(X\mid Y)$" value={f2(HY + HXgY, 3)} emphasis />
          <Readout label={en ? "$H(X,Y)$ from the table" : "$H(X,Y)$ de la tabla"} value={f2(HXY, 3)} />
          <Readout label={en ? "Reduction $H(Y) - H(Y\\mid X)$" : "Reducción $H(Y) - H(Y\\mid X)$"} value={f2(I, 3)} />
          <Callout tone={msg.tone}>
            <RichText text={msg.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.45fr) minmax(0, 1fr)', gap: '0.5rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <svg ref={svgT} viewBox={`0 0 ${VBW} ${VBH}`} style={{ display: 'block', width: '100%', height: 'auto', touchAction: 'none' }} role="group" aria-label={en ? "Editable joint table and conditional entropy of each row" : "Tabla conjunta editable y entropía condicional de cada fila"}>
            {Array.from({ length: N }, (_, j) => (
              <text key={'h' + j} x={r2(TX + CS * (j + 0.5))} y={TY - 10} textAnchor="middle" fontSize={12} fill="var(--ink-2)">
                y<tspan fontSize={9} dy={3}>{j + 1}</tspan>
              </text>
            ))}
            {/* referencias H(Y) y H(Y|X), debajo de las barras y de los números */}
            <line x1={BX} x2={BX} y1={TY} y2={TY + TW} stroke="var(--viz-axis)" strokeWidth={1} />
            <line x1={r2(BX + HY * BS)} x2={r2(BX + HY * BS)} y1={TY - 6} y2={TY + TW + 4} stroke="var(--ink)" strokeWidth={1.5} strokeDasharray="5 3" />
            <text x={r2(BX + HY * BS)} y={TY - 12} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--ink)">
              H(Y)
            </text>
            <line x1={r2(BX + HYgX * BS)} x2={r2(BX + HYgX * BS)} y1={TY - 2} y2={TY + TW + 10} stroke="var(--ink)" strokeWidth={2.25} />
            <text x={r2(BX + HYgX * BS)} y={TY + TW + 24} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--ink)">
              H(Y|X)
            </text>
            {Array.from({ length: N }, (_, i) => (
              <g key={'r' + i}>
                <text x={TX - 8} y={r2(TY + CS * (i + 0.5) + 4)} textAnchor="end" fontSize={12} fill="var(--ink-2)">
                  x<tspan fontSize={9} dy={3}>{i + 1}</tspan>
                </text>
                <text x={PXX} y={r2(TY + CS * (i + 0.5) + 4)} fontSize={12.5} fill="var(--ink)">
                  {f2(px[i], 2)}
                </text>
                {Number.isFinite(HYgx[i]) && (
                  <>
                    <rect x={BX} y={r2(TY + CS * i + 11)} width={r2(Math.max(1, HYgx[i] * BS))} height={26} rx={3} fill={over[i] ? 'var(--viz-8)' : 'var(--viz-2)'} opacity={0.85} />
                    <text x={BX + 2 * BS + 8} y={r2(TY + CS * (i + 0.5) + 4)} fontSize={12.5} fontWeight={over[i] ? 700 : 400} fill="var(--ink)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
                      {f2(HYgx[i], 2)}
                      {over[i] ? ' ▲' : ''}
                    </text>
                  </>
                )}
              </g>
            ))}
            <text x={PXX} y={TY - 10} fontSize={12} fill="var(--ink-2)">
              p(x)
            </text>
            <text x={BX} y={TY - 28} fontSize={12} fill="var(--ink-2)">
              H(Y | X = x) por fila, en bits
            </text>
            {t.map((row, i) =>
              row.map((v, j) => {
                const k = i * N + j;
                const a = v <= 0 ? 0.03 : 0.1 + 0.85 * Math.sqrt(v / Math.max(maxCell, 0.25));
                return (
                  <g key={k}>
                    <rect x={r2(TX + CS * j + 1.5)} y={r2(TY + CS * i + 1.5)} width={CS - 3} height={CS - 3} rx={4} fill="var(--viz-1)" opacity={Math.min(1, a)} stroke="var(--line-strong)" strokeWidth={1} />
                    <text x={r2(TX + CS * (j + 0.5))} y={r2(TY + CS * (i + 0.5) + 4)} textAnchor="middle" fontSize={12.5} fontWeight={600} fill="var(--ink)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, pointerEvents: 'none' }}>
                      {f2(v, 2)}
                    </text>
                    <rect
                      x={r2(TX + CS * j)}
                      y={r2(TY + CS * i)}
                      width={CS}
                      height={CS}
                      fill="transparent"
                      style={{ cursor: 'ns-resize' }}
                      tabIndex={0}
                      role="slider"
                      aria-label={(en ? `Mass in cell x${i + 1}, y${j + 1}` : `Masa de la celda x${i + 1}, y${j + 1}`)}
                      aria-valuemin={0}
                      aria-valuemax={1}
                      aria-valuenow={Number(v.toFixed(3))}
                      onPointerDown={onDown(k)}
                      onPointerMove={onMove}
                      onPointerUp={onUp}
                      onPointerCancel={onUp}
                      onKeyDown={onKey(k)}
                    />
                  </g>
                );
              }),
            )}
            {py.map((v, j) => (
              <text key={'py' + j} x={r2(TX + CS * (j + 0.5))} y={TY + TW + 18} textAnchor="middle" fontSize={12.5} fill="var(--ink)">
                {f2(v, 2)}
              </text>
            ))}
            <text x={TX - 8} y={TY + TW + 18} textAnchor="end" fontSize={12} fill="var(--ink-2)">
              p(y)
            </text>
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <svg viewBox={`0 0 ${SW} ${SH}`} style={{ display: 'block', width: '100%', height: 'auto', maxWidth: 420, margin: '0 auto' }} role="img" aria-label={en ? "Two stacked-bar decompositions of joint entropy" : "Dos descomposiciones de la entropía conjunta en barras apiladas"}>
            {[0, 1, 2, 3, 4].map((b) => (
              <g key={b}>
                <line x1={32} x2={SW - 6} y1={SB - sy(b)} y2={SB - sy(b)} stroke="var(--viz-grid)" strokeWidth={1} />
                <text x={26} y={SB - sy(b) + 4} textAnchor="end" fontSize={12} fill="var(--viz-text)">
                  {b}
                </text>
              </g>
            ))}
            <text x={8} y={r2(SB - sy(2))} fontSize={12} fill="var(--viz-text)" textAnchor="middle" transform={`rotate(-90 8 ${r2(SB - sy(2))})`}>
              bits
            </text>
            {/* columna 1: H(X) + H(Y|X) */}
            <rect x={C1} y={r2(SB - sy(HX))} width={BW2} height={sy(HX)} fill={COLX} opacity={0.88} />
            <rect x={C1} y={r2(SB - sy(HX + HYgX))} width={BW2} height={sy(HYgX)} fill={COLYX} opacity={0.88} />
            <text x={C1 + BW2 + 6} y={l1a + 4} fontSize={12} fill="var(--ink)">
              H(X) {f2(HX, 2)}
            </text>
            <text x={C1 + BW2 + 6} y={l1b + 4} fontSize={12} fill="var(--ink)">
              H(Y|X) {f2(HYgX, 2)}
            </text>
            {/* columna 2: H(Y) + H(X|Y) */}
            <rect x={C2} y={r2(SB - sy(HY))} width={BW2} height={sy(HY)} fill={COLY} opacity={0.88} />
            <rect x={C2} y={r2(SB - sy(HY + HXgY))} width={BW2} height={sy(HXgY)} fill={COLXY} opacity={0.88} />
            <text x={C2 + BW2 + 6} y={l2a + 4} fontSize={12} fill="var(--ink)">
              H(Y) {f2(HY, 2)}
            </text>
            <text x={C2 + BW2 + 6} y={l2b + 4} fontSize={12} fill="var(--ink)">
              H(X|Y) {f2(HXgY, 2)}
            </text>
            {/* total */}
            <line x1={32} x2={SW - 6} y1={r2(SB - sy(HXY))} y2={r2(SB - sy(HXY))} stroke="var(--ink)" strokeWidth={1.75} strokeDasharray="6 4" />
            <text x={SW - 8} y={r2(SB - sy(HXY) - 6)} textAnchor="end" fontSize={12.5} fontWeight={600} fill="var(--ink)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
              H(X,Y) = {f2(HXY, 2)}
            </text>
            <text x={C1 + BW2 / 2} y={SB + 18} textAnchor="middle" fontSize={12} fill="var(--ink-2)">
              X primero
            </text>
            <text x={C2 + BW2 / 2} y={SB + 18} textAnchor="middle" fontSize={12} fill="var(--ink-2)">
              Y primero
            </text>
            <line x1={32} x2={SW - 6} y1={SB} y2={SB} stroke="var(--viz-axis)" strokeWidth={1} />
          </svg>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: '$H(X)$', color: COLX, kind: 'area' },
            { label: '$H(Y\\mid X)$', color: COLYX, kind: 'area' },
            { label: '$H(Y)$', color: COLY, kind: 'area' },
            { label: '$H(X\\mid Y)$', color: COLXY, kind: 'area' },
            { label: (en ? "row with $H(Y\\\\mid X{=}x) > H(Y)$ (▲)" : "fila con $H(Y\\\\mid X{=}x) > H(Y)$ (▲)"), color: 'var(--viz-8)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
