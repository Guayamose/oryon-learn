import { useId, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Select, Segmented, Button, Readout, Legend, Callout, RichText, rng, useNarrow } from '@/widgets/kit';
import { tableStats, redistribute, flat, unflat, distForOverlap, r2, f2 } from './lib';

/*
  Interactivo 1 de m07-l03: diagrama de información en vivo.
  Pregunta: ¿cuánto de la incertidumbre sobre X se lleva Y, y cómo se ve eso en una tabla?
  Una tabla conjunta 3×3 editable (se arrastra cada celda). A la derecha, dos círculos con área exactamente
  proporcional a H(X) y H(Y) y un solape de área I(X;Y): las lunas son H(X|Y) y H(Y|X). Las celdas pueden
  mostrar su contribución a la divergencia entre la conjunta y el producto de marginales (con signo).
  Estado inicial: dependencia moderada. Los preajustes recorren independientes, Y = f(X), biyección y canal ruidoso.
*/

const N = 3;
const COLX = 'var(--viz-1)';
const COLI = 'var(--viz-5)';
const COLY = 'var(--viz-3)';

type Key = 'dep' | 'indep' | 'funcion' | 'biyeccion' | 'ruido' | 'azar';
const PRESETS: { value: Key; label: string }[] = [
  { value: 'dep', label: 'Dependencia moderada' },
  { value: 'indep', label: 'Independientes' },
  { value: 'funcion', label: 'Y = f(X), f no inyectiva' },
  { value: 'biyeccion', label: 'Y = f(X), f biyectiva' },
  { value: 'ruido', label: 'Canal ruidoso simétrico' },
  { value: 'azar', label: 'Aleatoria' },
];

const outer = (a: number[], b: number[]) => a.map((x) => b.map((y) => x * y));
function make(key: Key, seed: number): number[][] {
  switch (key) {
    case 'dep':
      return [
        [0.2, 0.08, 0.05],
        [0.05, 0.22, 0.05],
        [0.03, 0.07, 0.25],
      ];
    case 'indep':
      return outer([0.5, 0.3, 0.2], [0.2, 0.3, 0.5]);
    case 'funcion':
      return [
        [0.3, 0, 0],
        [0.3, 0, 0],
        [0, 0.4, 0],
      ];
    case 'biyeccion':
      return [
        [0, 0.5, 0],
        [0, 0, 0.3],
        [0.2, 0, 0],
      ];
    case 'ruido':
      return Array.from({ length: N }, (_, i) => Array.from({ length: N }, (_, j) => (i === j ? 0.8 / 3 : 0.1 / 3)));
    default: {
      const r = rng(seed);
      const raw = Array.from({ length: N * N }, () => -Math.log(1 - r.uniform() * 0.999));
      const s = raw.reduce((a, b) => a + b, 0);
      return unflat(raw.map((v) => v / s), N);
    }
  }
}

// geometría de la tabla
const TX = 34;
const TY = 40;
const CS = 56;
const TW = CS * N;
const PXX = TX + TW + 8;
const TVW = 262;
const TVH = TY + TW + 34;
// geometría del diagrama
const VW = 340;
const VH = 250;
const CY = 128;
const RMAX = 72;
const HMAX = Math.log2(3);
const rad = (h: number) => RMAX * Math.sqrt(Math.max(0, h) / HMAX);

export default function MiVennBuilder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const uid = useId().replace(/:/g, '');
  const [key, setKey] = useState<Key>('dep');
  const [seed, setSeed] = useState(11);
  const [mode, setMode] = useState<'p' | 'c'>('p');
  const [t, setT] = useState<number[][]>(() => make('dep', 11));
  const svgT = useRef<SVGSVGElement>(null);
  const drag = useRef<{ k: number; base: number[]; y0: number } | null>(null);

  const { px, py, HX, HY, HXY, HXgY, HYgX, I, contrib, Ikl } = tableStats(t);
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
    if (!d || !svgT.current) return;
    const r = svgT.current.getBoundingClientRect();
    const dy = ((d.y0 - e.clientY) * TVW) / r.width;
    const target = Math.min(0.98, Math.max(0, d.base[d.k] + dy / 150));
    setT(unflat(redistribute(d.base, d.k, target), N));
  };
  const onUp = () => {
    drag.current = null;
  };
  const onKey = (k: number) => (e: KeyboardEvent) => {
    const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const base = flat(t);
    setT(unflat(redistribute(base, k, Math.min(0.98, Math.max(0, base[k] + d * 0.01 * (e.shiftKey ? 5 : 1)))), N));
  };

  // diagrama de información con áreas exactas
  const rx = rad(HX);
  const ry = rad(HY);
  const unit = (Math.PI * RMAX * RMAX) / HMAX;
  const d = distForOverlap(rx, ry, Math.max(0, I) * unit);
  const span = rx + d + ry;
  const x1 = r2((VW - span) / 2 + rx);
  const x2 = r2(x1 + d);
  const leftEdge = x1 - rx;
  const rightEdge = x2 + ry;
  const lensL = Math.max(x1 - rx, x2 - ry);
  const lensR = Math.min(x1 + rx, x2 + ry);
  const wl = lensL - leftEdge;
  const wm = lensR - lensL;
  const wr = rightEdge - lensR;

  const eps = 1e-6;
  const msg = (() => {
    if (HX < eps || HY < eps) return { tone: 'info' as const, text: en ? 'One variable is constant: no uncertainty can be reduced and $I(X;Y) = 0$.' : 'Una de las variables es constante: no hay incertidumbre que reducir y $I(X;Y) = 0$.' };
    if (I < eps) return { tone: 'good' as const, text: en ? 'Independent: $I(X;Y) = 0$. The circles touch without overlapping and every cell contribution is zero.' : 'Independientes: $I(X;Y) = 0$. Los círculos se tocan sin solaparse y todas las contribuciones de las celdas valen cero.' };
    if (HYgX < eps && HXgY < eps) return { tone: 'good' as const, text: en ? 'Bijection: each variable determines the other. Both circles coincide and $I(X;Y) = H(X) = H(Y)$.' : 'Biyección: cada variable determina a la otra. Los dos círculos coinciden y $I(X;Y) = H(X) = H(Y)$.' };
    if (HYgX < eps) return { tone: 'good' as const, text: en ? '$Y = f(X)$: the $Y$ circle lies inside $X$ and $H(Y\\mid X) = 0$. Knowing $X$ determines $Y$, but not conversely: $H(X\\mid Y) = ' + f2(HXgY, 2) + '$.' : '$Y = f(X)$: el círculo de $Y$ queda dentro del de $X$ y $H(Y\\mid X) = 0$. Conocer $X$ lo dice todo sobre $Y$, pero no al revés: $H(X\\mid Y) = ' + f2(HXgY, 2) + '$.' };
    if (HXgY < eps) return { tone: 'good' as const, text: en ? '$X = g(Y)$: the $X$ circle lies inside $Y$ and $H(X\\mid Y) = 0$.' : '$X = g(Y)$: el círculo de $X$ queda dentro del de $Y$ y $H(X\\mid Y) = 0$.' };
    return { tone: 'info' as const, text: en ? 'Mutual information occupies ' + f2((100 * I) / Math.min(HX, HY), 0) + '% of the smaller circle. It reaches 100% only with $Y = f(X)$ or $X = g(Y)$.' : 'La información mutua ocupa el ' + f2((100 * I) / Math.min(HX, HY), 0) + ' % del menor de los dos círculos. Solo con $Y = f(X)$ o $X = g(Y)$ llegaría al 100 %.' };
  })();

  const cellFill = (i: number, j: number) => {
    const v = t[i][j];
    if (mode === 'p') {
      const a = v <= 0 ? 0.03 : 0.1 + 0.85 * Math.sqrt(v / Math.max(maxCell, 0.25));
      return { fill: 'var(--viz-1)', op: Math.min(1, a) };
    }
    const c = contrib[i][j];
    const a = Math.min(0.95, 0.05 + 2.2 * Math.sqrt(Math.abs(c)));
    return { fill: c >= 0 ? 'var(--viz-1)' : 'var(--viz-8)', op: Math.abs(c) < 1e-9 ? 0.04 : a };
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setSeed(11);
        setMode('p');
        load('dep', 11);
      }}
      hint={en ? 'Drag a cell up or down: its mass changes and the others rescale. Switch to “contribution” to see which cells add or subtract information.' : 'Arrastra una celda hacia arriba o hacia abajo: su masa cambia y las demás se reescalan. Cambia a «contribución» para ver qué celdas aportan información y cuáles restan.'}
      controls={
        <>
          <Select label={en ? 'Starting table' : 'Tabla de partida'} value={key} onChange={(k) => load(k)} options={PRESETS.map((p, i) => ({ ...p, label: en ? ['Moderate dependence', 'Independent', 'Y = f(X), f not injective', 'Y = f(X), f bijective', 'Symmetric noisy channel', 'Random'][i] : p.label }))} />
          <Segmented
            label={en ? 'Cells show' : 'Las celdas muestran'}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'p', label: en ? 'probability' : 'probabilidad' },
              { value: 'c', label: en ? 'contribution to I' : 'contribución a I' },
            ]}
          />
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
          <Readout label="$H(Y)$" value={f2(HY, 3)} color={COLY} />
          <Readout label="$H(X,Y)$" value={f2(HXY, 3)} />
          <Readout label="$H(X\mid Y)$" value={f2(HXgY, 3)} color={COLX} />
          <Readout label="$H(Y\mid X)$" value={f2(HYgX, 3)} color={COLY} />
          <Readout label="$H(X) - H(X\mid Y)$" value={f2(HX - HXgY, 3)} color={COLI} emphasis />
          <Readout label="$H(Y) - H(Y\mid X)$" value={f2(HY - HYgX, 3)} color={COLI} emphasis />
          <Readout label="$H(X) + H(Y) - H(X,Y)$" value={f2(I, 3)} color={COLI} emphasis />
          <Readout label="$\KL(p_{XY}\,\|\,p_X p_Y)$" value={f2(Ikl, 3)} color={COLI} emphasis />
          <Callout tone={msg.tone}>
            <RichText text={msg.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.9fr) minmax(0, 1.1fr)', gap: '0.5rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <svg ref={svgT} viewBox={`0 0 ${TVW} ${TVH}`} style={{ display: 'block', width: '100%', height: 'auto', maxWidth: 380, margin: '0 auto', touchAction: 'none' }} role="group" aria-label={en ? 'Editable 3 by 3 joint table' : 'Tabla conjunta 3 por 3 editable'}>
            {Array.from({ length: N }, (_, j) => (
              <text key={'h' + j} x={r2(TX + CS * (j + 0.5))} y={TY - 12} textAnchor="middle" fontSize={12} fill="var(--ink-2)">
                y<tspan fontSize={9} dy={3}>{j + 1}</tspan>
              </text>
            ))}
            {Array.from({ length: N }, (_, i) => (
              <g key={'r' + i}>
                <text x={TX - 8} y={r2(TY + CS * (i + 0.5) + 4)} textAnchor="end" fontSize={12} fill="var(--ink-2)">
                  x<tspan fontSize={9} dy={3}>{i + 1}</tspan>
                </text>
                <text x={PXX} y={r2(TY + CS * (i + 0.5) + 4)} fontSize={12.5} fill="var(--ink)">
                  {f2(px[i], 2)}
                </text>
              </g>
            ))}
            <text x={PXX} y={TY - 12} fontSize={12} fill="var(--ink-2)">
              p(x)
            </text>
            {t.map((row, i) =>
              row.map((v, j) => {
                const k = i * N + j;
                const { fill, op } = cellFill(i, j);
                const shown = mode === 'p' ? v : contrib[i][j];
                return (
                  <g key={k}>
                    <rect x={r2(TX + CS * j + 1.5)} y={r2(TY + CS * i + 1.5)} width={CS - 3} height={CS - 3} rx={4} fill={fill} opacity={op} stroke="var(--line-strong)" strokeWidth={1} />
                    <text x={r2(TX + CS * (j + 0.5))} y={r2(TY + CS * (i + 0.5) + 4)} textAnchor="middle" fontSize={12.5} fontWeight={600} fill="var(--ink)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, pointerEvents: 'none' }}>
                      {f2(shown, 2)}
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
                      aria-label={en ? `Mass of cell x${i + 1}, y${j + 1}` : `Masa de la celda x${i + 1}, y${j + 1}`}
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
            <text x={PXX} y={TY + TW + 18} fontSize={12.5} fontWeight={600} fill={mode === 'c' ? COLI : 'var(--ink-2)'}>
              {mode === 'c' ? 'Σ = ' + f2(Ikl, 2) : '1'}
            </text>
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <svg viewBox={`0 0 ${VW} ${VH}`} style={{ display: 'block', width: '100%', height: 'auto', maxWidth: 460, margin: '0 auto' }} role="img" aria-label={en ? 'Two circles with areas proportional to entropies and overlap equal to mutual information' : 'Dos círculos de áreas proporcionales a las entropías, con un solape de área igual a la información mutua'}>
            <defs>
              <clipPath id={`cx-${uid}`}>
                <circle cx={x1} cy={CY} r={r2(rx)} />
              </clipPath>
            </defs>
            {rx > 0.5 ? <circle cx={x1} cy={CY} r={r2(rx)} fill={COLX} opacity={0.3} /> : <circle cx={x1} cy={CY} r={3} fill={COLX} />}
            {ry > 0.5 ? <circle cx={x2} cy={CY} r={r2(ry)} fill={COLY} opacity={0.3} /> : <circle cx={x2} cy={CY} r={3} fill={COLY} />}
            {rx > 0.5 && ry > 0.5 && I > 1e-4 && (
              <g clipPath={`url(#cx-${uid})`}>
                <circle cx={x2} cy={CY} r={r2(ry)} fill={COLI} opacity={0.62} />
              </g>
            )}
            {rx > 0.5 && <circle cx={x1} cy={CY} r={r2(rx)} fill="none" stroke={COLX} strokeWidth={2} />}
            {ry > 0.5 && <circle cx={x2} cy={CY} r={r2(ry)} fill="none" stroke={COLY} strokeWidth={2} />}
            <text x={r2(x1 - rx * 0.72 - 4)} y={r2(CY - rx * 0.72 - 6)} textAnchor="end" fontSize={15} fontWeight={700} fill={COLX}>
              X
            </text>
            <text x={r2(x2 + ry * 0.72 + 4)} y={r2(CY - ry * 0.72 - 6)} textAnchor="start" fontSize={15} fontWeight={700} fill={COLY}>
              Y
            </text>
            {[
              { w: wl, cx: leftEdge + wl / 2, v: HXgY, name: 'H(X|Y)' },
              { w: wm, cx: lensL + wm / 2, v: I, name: 'I(X;Y)' },
              { w: wr, cx: lensR + wr / 2, v: HYgX, name: 'H(Y|X)' },
            ].map((s) =>
              s.w >= 34 ? (
                <g key={s.name}>
                  <text x={r2(s.cx)} y={CY - 2} textAnchor="middle" fontSize={14} fontWeight={700} fill="var(--ink)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
                    {f2(s.v, 2)}
                  </text>
                  <text x={r2(s.cx)} y={CY + 13} textAnchor="middle" fontSize={10} fill="var(--ink-2)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
                    {s.name}
                  </text>
                </g>
              ) : null,
            )}
            <text x={VW / 2} y={VH - 8} textAnchor="middle" fontSize={11} fill="var(--viz-text)">
              {en ? 'area = bits: circles H(X), H(Y), overlap I(X;Y)' : 'área = bits: círculos H(X) y H(Y), solape I(X;Y)'}
            </text>
          </svg>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? '$H(X\\mid Y)$: what remains of $X$ after seeing $Y$' : '$H(X\\mid Y)$: lo que queda de $X$ al ver $Y$', color: COLX, kind: 'area' },
            { label: en ? '$I(X;Y)$: shared information' : '$I(X;Y)$: lo compartido', color: COLI, kind: 'area' },
            { label: '$H(Y\\mid X)$', color: COLY, kind: 'area' },
            ...(mode === 'c'
              ? [
                  { label: en ? 'positive cell: $p(x,y) > p(x)p(y)$' : 'celda que aporta: $p(x,y) > p(x)p(y)$', color: 'var(--viz-1)', kind: 'area' as const },
                  { label: en ? 'negative cell: $p(x,y) < p(x)p(y)$' : 'celda que resta: $p(x,y) < p(x)p(y)$', color: 'var(--viz-8)', kind: 'area' as const },
                ]
              : []),
          ]}
        />
      </div>
    </Widget>
  );
}
