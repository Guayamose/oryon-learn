import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, RichText, Button, num, useWidth, useNarrow } from '@/widgets/kit';
import { correlated, gaussMI, histMI, ksg, niceTicks, normalPairs, px, ranks } from './lib';

/*
  Interactivo 4 de m07-l17: transforma y verás.
  Pregunta: si I(X; g(Y)) = I(X; Y) para toda g invertible, ¿dan los estimadores lo mismo antes y después de transformar?
  Muestra de n = 500 pares de una gaussiana con correlación ρ; se aplica g a Y (identidad, cúbica, exponencial,
  arcotangente). Arriba, la nube (x, g(y)) con la rejilla del histograma. Abajo, para las cuatro transformaciones a la
  vez, tres estimaciones: histograma de B × B celdas de igual anchura, KSG sobre los datos y KSG sobre los rangos
  (transformación cópula). La verdad no cambia; el histograma baila, KSG se mueve algo y KSG sobre rangos no se mueve nada.
*/

type G = 'id' | 'cubo' | 'exp' | 'atan';
const GS: G[] = ['id', 'cubo', 'exp', 'atan'];
const LABEL: Record<G, string> = { id: 'identidad', cubo: 'cúbica', exp: 'exponencial', atan: 'arcotangente' };
const LABEL_EN: Record<G, string> = { id: 'identity', cubo: 'cubic', exp: 'exponential', atan: 'arctangent' };
const TEXG: Record<G, string> = { id: 'y', cubo: 'y^3', exp: 'e^{y}', atan: '\\arctan(2y)' };
const fn: Record<G, (v: number) => number> = { id: (v) => v, cubo: (v) => v * v * v, exp: (v) => Math.exp(v), atan: (v) => Math.atan(2 * v) };
const N = 500;
const KNN = 3;

export default function InvarianceTest({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const labels = en ? LABEL_EN : LABEL;
  const [rho, setRho] = useState(0.8);
  const [g, setG] = useState<G>('cubo');
  const [B, setB] = useState(10);
  const [seed, setSeed] = useState(5);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const z = useMemo(() => normalPairs(N, seed), [seed]);
  const base = useMemo(() => correlated(z, rho), [z, rho]);
  const truth = gaussMI(rho);

  const table = useMemo(() => {
    if (!mounted) return null;
    const rx = ranks(base.x);
    const out = {} as Record<G, { hist: number; ksg: number; rank: number }>;
    for (const t of GS) {
      const gy = base.y.map(fn[t]);
      out[t] = { hist: histMI(base.x, gy, B), ksg: ksg(base.x, gy, KNN).mi, rank: ksg(rx, ranks(gy), KNN).mi };
    }
    return out;
  }, [mounted, base, B]);

  const gy = useMemo(() => base.y.map(fn[g]), [base, g]);
  const cur = table?.[g];

  // ---------- diagrama de dispersión ----------
  const sm = { l: 44, r: 12, t: 8, b: 26 };
  const sH = narrow ? 230 : 270;
  const sw = w - sm.l - sm.r;
  const sh = sH - sm.t - sm.b;
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < N; i++) {
    x0 = Math.min(x0, base.x[i]);
    x1 = Math.max(x1, base.x[i]);
    y0 = Math.min(y0, gy[i]);
    y1 = Math.max(y1, gy[i]);
  }
  const SX = (v: number) => px(sm.l + ((v - x0) / (x1 - x0)) * sw);
  const SY = (v: number) => px(sm.t + sh * (1 - (v - y0) / (y1 - y0)));

  // ---------- gráfico de puntos ----------
  const all = table ? GS.flatMap((t) => [table[t].hist, table[t].ksg, table[t].rank]) : [];
  const lo = Math.min(0, truth, ...all);
  const hi = Math.max(truth, ...all, 0.2);
  const pad = 0.08 * (hi - lo);
  const dm = { l: narrow ? 82 : 96, r: 14 };
  const rowH = 30;
  const dTop = 6;
  const dH = dTop + GS.length * rowH + 30;
  const dw = w - dm.l - dm.r;
  const DX = (v: number) => px(dm.l + ((v - (lo - pad)) / (hi - lo + 2 * pad)) * dw);

  const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

  const reset = () => {
    setRho(0.8);
    setG('cubo');
    setB(10);
    setSeed(5);
  };

  const spread = table ? Math.max(...GS.map((t) => table[t].hist)) - Math.min(...GS.map((t) => table[t].hist)) : 0;
  const spreadK = table ? Math.max(...GS.map((t) => table[t].ksg)) - Math.min(...GS.map((t) => table[t].ksg)) : 0;

  return (
    <Widget
      onReset={reset}
      hint={en ? "Change the transformation and bin count. Notice that the magenta triangles always align." : "Cambia la transformación y el número de celdas. Fíjate en que los triángulos magenta están siempre alineados."}
      controls={
        <>
          <Segmented
            label={en ? "Transformation of $Y$" : "Transformación de $Y$"}
            value={g}
            options={GS.map((t) => ({ value: t, label: labels[t] }))}
            onChange={setG}
          />
          <Slider label={en ? "Correlation $\\rho$" : "Correlación $\\rho$"} value={rho} min={0} max={0.95} step={0.01} onChange={setRho} color="var(--viz-1)" />
          <Slider label={en ? "Bins per axis $B$" : "Celdas por eje $B$"} value={B} min={3} max={40} step={1} onChange={setB} format={(v) => String(v)} color="var(--viz-2)" />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'New sample' : 'Nueva muestra'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "True $I$ (independent of $g$)" : "$I$ verdadera (no depende de $g$)"} value={num(truth, 3)} />
          <Readout label={`${en ? 'Histogram' : 'Histograma'} $${B}\\times${B}$`} value={cur ? num(cur.hist, 3) : '…'} color="var(--viz-2)" />
          <Readout label={en ? "KSG on data" : "KSG sobre los datos"} value={cur ? num(cur.ksg, 3) : '…'} color="var(--viz-1)" />
          <Readout label={en ? "KSG on ranks" : "KSG sobre los rangos"} value={cur ? num(cur.rank, 3) : '…'} color="var(--viz-5)" emphasis />
          <Readout label={en ? "Range across transformations: histogram" : "Rango entre transformaciones: histograma"} value={num(spread, 3)} />
          <Readout label={en ? "Range across transformations: KSG" : "Rango entre transformaciones: KSG"} value={num(spreadK, 3)} />
          <Callout tone={spread > 0.1 ? 'warn' : 'info'}>
            <RichText
              text={
                en ? (spread > 0.1
                  ? `The fixed-width histogram changes by ${num(spread, 2)} nats merely by relabeling $Y$: with a $g$ that stretches tails, nearly all points fall into a few bins.`
                  : truth < 0.05
                    ? `With almost no dependence the histogram has only positive sampling bias, of order $(B-1)^2/(2n) = ${num(((B - 1) * (B - 1)) / (2 * N), 3)}$ nats. Increase $B$ and it grows quadratically.`
                    : 'With few bins the histogram is stable but downward biased (discretization loses information); increase them and the opposite bias appears.')
                : spread > 0.1
                  ? `El histograma de anchura fija cambia ${num(spread, 2)} nats solo por reetiquetar $Y$: con una $g$ que estira las colas, casi todos los puntos caen en unas pocas celdas.`
                  : truth < 0.05
                    ? `Sin apenas dependencia el histograma solo tiene el sesgo de muestreo, que es positivo: del orden de $(B-1)^2/(2n) = ${num(((B - 1) * (B - 1)) / (2 * N), 3)}$ nats. Sube $B$ y crecerá con el cuadrado.`
                    : 'Con pocas celdas el histograma es estable pero está sesgado hacia abajo (la discretización pierde información); súbelas y aparecerá el sesgo contrario.'
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
          <RichText text={en ? `Cloud $(x, g(y))$ with $g(y) = ${TEXG[g]}$ and histogram grid` : `Nube $(x, g(y))$ con $g(y) = ${TEXG[g]}$ y la rejilla del histograma`} />
        </div>
        <svg width={w} height={sH} role="img" aria-label={en ? "Transformed point cloud with histogram grid" : "Nube de puntos transformada con la rejilla del histograma"} style={{ display: 'block', maxWidth: '100%' }}>
          <rect x={sm.l} y={sm.t} width={px(sw)} height={px(sh)} fill="none" stroke="var(--viz-axis)" />
          {Array.from({ length: B - 1 }, (_, q) => (
            <g key={q}>
              <line x1={px(sm.l + ((q + 1) * sw) / B)} x2={px(sm.l + ((q + 1) * sw) / B)} y1={sm.t} y2={sm.t + sh} stroke="var(--viz-2)" strokeOpacity={0.35} />
              <line x1={sm.l} x2={sm.l + sw} y1={px(sm.t + ((q + 1) * sh) / B)} y2={px(sm.t + ((q + 1) * sh) / B)} stroke="var(--viz-2)" strokeOpacity={0.35} />
            </g>
          ))}
          {Array.from({ length: N }, (_, i) => (
            <circle key={i} cx={SX(base.x[i])} cy={SY(gy[i])} r={2.2} fill="var(--viz-1)" opacity={0.6} />
          ))}
          {niceTicks(y0, y1, 4).map((t) => (
            <text key={t} x={sm.l - 6} y={SY(t)} textAnchor="end" dominantBaseline="middle" style={txt}>
              {num(t, Math.abs(y1 - y0) < 5 ? 1 : 0)}
            </text>
          ))}
          {niceTicks(x0, x1, 5).map((t) => (
            <text key={t} x={SX(t)} y={sH - 8} textAnchor="middle" style={txt}>
              {num(t, 0)}
            </text>
          ))}
        </svg>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.1rem 0.25rem' }}>
          {en ? 'Estimates for all four transformations (nats)' : 'Estimaciones para las cuatro transformaciones (nats)'}
        </div>
        <svg width={w} height={dH} role="img" aria-label={en ? "Mutual information estimates for each transformation" : "Estimaciones de información mutua para cada transformación"} style={{ display: 'block', maxWidth: '100%' }}>
          {GS.map((t, r) => {
            const yy = dTop + r * rowH + rowH / 2;
            return (
              <g key={t}>
                {t === g && <rect x={0} y={dTop + r * rowH + 2} width={w} height={rowH - 4} rx={4} fill="var(--accent)" opacity={0.08} />}
                <text x={dm.l - 10} y={yy} textAnchor="end" dominantBaseline="middle" style={{ ...txt, fill: t === g ? 'var(--ink)' : 'var(--ink-2)', fontWeight: t === g ? 700 : 400 }}>
                  {labels[t]}
                </text>
                <line x1={dm.l} x2={w - dm.r} y1={yy} y2={yy} stroke="var(--viz-grid)" />
                {table && (
                  <>
                    <rect x={DX(table[t].hist) - 5} y={yy - 5} width={10} height={10} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
                    <circle cx={DX(table[t].ksg)} cy={yy} r={5.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
                    <path d={`M${DX(table[t].rank)},${px(yy - 7)}L${px(DX(table[t].rank) + 6.5)},${px(yy + 5)}L${px(DX(table[t].rank) - 6.5)},${px(yy + 5)}Z`} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.5} />
                  </>
                )}
              </g>
            );
          })}
          <line x1={DX(truth)} x2={DX(truth)} y1={dTop} y2={dTop + GS.length * rowH} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="5 4" />
          {niceTicks(lo - pad, hi + pad, narrow ? 4 : 6).map((t) => (
            <text key={t} x={DX(t)} y={dH - 8} textAnchor="middle" style={txt}>
              {num(t, hi - lo < 1 ? 2 : 1)}
            </text>
          ))}
        </svg>
        <Legend
          items={[
            { label: `${en ? 'histogram' : 'histograma'} ${B} × ${B}`, color: 'var(--viz-2)', kind: 'area' },
            { label: 'KSG ($k = 3$)', color: 'var(--viz-1)', kind: 'dot' },
            { label: en ? 'KSG on ranks' : 'KSG sobre rangos', color: 'var(--viz-5)', kind: 'dot' },
            { label: en ? 'true $I$' : '$I$ verdadera', color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
