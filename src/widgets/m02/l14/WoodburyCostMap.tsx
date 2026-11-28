import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Widget, Plot, Slider, Segmented, Readout, Legend, Draggable, Segment, Label, Curve, LineChart, RichText, usePlot, clamp } from '@/widgets/kit';
import { cheapest, errorExperiment, flopsLabel, intLabel, sciTex, sup, strategyFlops, type ErrorPoint, type StrategyId } from './lib';

/*
  ¿Cuándo compensa Woodbury?
  Mapa del plano (n, k) en escala logarítmica: para resolver m sistemas con A + U Uᵀ (A simétrica definida
  positiva ya factorizada), qué estrategia hace menos operaciones: refactorizar, Woodbury o actualizar el
  factor de Cholesky k veces. Debajo, el error medido en el navegador con las tres estrategias cuando A está
  mal condicionada: Woodbury hereda κ(A) aunque A + U Uᵀ esté bien condicionada.
*/

const COLORS: Record<StrategyId, string> = {
  refactor: 'var(--viz-1)',
  woodbury: 'var(--viz-2)',
  cholup: 'var(--viz-3)',
};
const NAMES: Record<StrategyId, string> = {
  refactor: 'Refactorizar',
  woodbury: 'Woodbury',
  cholup: 'Actualizar Cholesky',
};
const XD: [number, number] = [1, 5];
const YD: [number, number] = [0, 5];
const NE = 80;
const KE = 4;
const KAPPAS = Array.from({ length: 15 }, (_, i) => 10 ** i);

/** Regiones del mapa como columnas de rectángulos y fronteras entre estrategias. */
function RegionMap({ m }: { m: number }) {
  const { sx, sy } = usePlot();
  const { rects, borders } = useMemo(() => {
    const NX = 150;
    const NY = 220;
    const rects: ReactNode[] = [];
    const borders: Record<string, [number, number][]> = {};
    const dx = (XD[1] - XD[0]) / NX;
    for (let i = 0; i < NX; i++) {
      const x0 = XD[0] + i * dx;
      const xc = x0 + dx / 2;
      const n = 10 ** xc;
      let runStart = YD[0];
      let runId: StrategyId | 'none' | null = null;
      const flush = (yEnd: number) => {
        if (runId && runId !== 'none') {
          rects.push(
            <rect
              key={`${i}-${runStart.toFixed(3)}`}
              x={sx(x0)}
              y={sy(yEnd)}
              width={sx(x0 + dx) - sx(x0) + 0.6}
              height={sy(runStart) - sy(yEnd) + 0.6}
              fill={COLORS[runId]}
              fillOpacity={1}
              shapeRendering="crispEdges"
            />,
          );
        }
      };
      for (let j = 0; j <= NY; j++) {
        const y = YD[0] + ((YD[1] - YD[0]) * j) / NY;
        const k = 10 ** y;
        const id: StrategyId | 'none' = k > n ? 'none' : cheapest(n, k, m);
        if (id !== runId) {
          if (runId !== null) {
            flush(y);
            if (runId !== 'none' && id !== 'none') {
              const key = [runId, id].sort().join('|');
              (borders[key] ??= []).push([xc, y]);
            }
          }
          runStart = y;
          runId = id;
        }
      }
      flush(YD[1]);
    }
    return { rects, borders };
  }, [m, sx, sy]);
  return (
    <g>
      {/* opacidad en el grupo: los solapes de medio píxel entre columnas no se oscurecen */}
      <g opacity={0.22}>{rects}</g>
      {Object.entries(borders).map(([key, pts]) => (
        <Curve key={key} points={pts} color="var(--ink-2)" width={1.3} />
      ))}
    </g>
  );
}

/** Marca de eje logarítmico como potencia de diez con superíndice (10⁻¹⁰), más corta que 1e-10. */
const pow10 = (v: number) => {
  const e = Math.round(Math.log10(v));
  return e === 0 ? '1' : `10${sup(e)}`;
};

const pow = (e: number) => `10^{${Number.isInteger(e) ? e : e.toFixed(1)}}`;

/**
 * Mapa de costes (n, k) de refactorizar, Woodbury y actualizar Cholesky, más el error medido de las tres
 * estrategias frente a κ(A).
 */
export default function WoodburyCostMap({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const names: Record<StrategyId, string> = en ? { refactor: 'Refactor', woodbury: 'Woodbury', cholup: 'Update Cholesky' } : NAMES;
  const [ln, setLn] = useState(4);
  const [lk, setLk] = useState(1);
  const [lm, setLm] = useState(0);
  const [mode, setMode] = useState<'fix' | 'generic'>('fix');

  const n = Math.round(10 ** ln);
  const k = Math.max(1, Math.round(10 ** Math.min(lk, ln)));
  const m = Math.round(10 ** lm);
  const f = strategyFlops(n, k, m);
  const best = cheapest(n, k, m);
  const sorted = (Object.keys(f) as StrategyId[]).sort((a, b) => f[a] - f[b]);

  // el experimento se calcula solo en el cliente: errores del orden de 10⁻¹⁶ dependen del último bit
  // de Math.* y el servidor podría dibujar una curva distinta (desajuste de hidratación)
  const [data, setData] = useState<ErrorPoint[]>([]);
  useEffect(() => {
    setData(errorExperiment(NE, KE, KAPPAS, mode));
  }, [mode]);
  const series = useMemo(() => {
    const pick = (key: 'refactor' | 'woodbury' | 'cholup') => data.filter((d) => Number.isFinite(d[key]) && d[key] > 0).map((d) => [d.kappa, Math.max(d[key], 1e-17)] as [number, number]);
    return [
      { name: en ? 'Refactor' : 'Refactorizar', points: pick('refactor'), color: COLORS.refactor },
      { name: 'Woodbury', points: pick('woodbury'), color: COLORS.woodbury },
      { name: en ? 'Update Cholesky' : 'Actualizar Cholesky', points: pick('cholup'), color: COLORS.cholup },
      { name: 'u·κ(A)', points: KAPPAS.map((kk) => [kk, Math.min(1, 1.1e-16 * kk)] as [number, number]), color: 'var(--ink-3)', dashed: true },
    ];
  }, [data, en]);
  const condM = data.length ? data[data.length - 1].condM : NaN;

  const reset = () => {
    setLn(4);
    setLk(1);
    setLm(0);
    setMode('fix');
  };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Drag the point $(n, k)$ around the map or use the sliders; increase $m$ to reveal the third strategy." : "Arrastra el punto $(n, k)$ por el mapa o usa los deslizadores; sube $m$ para ver aparecer la tercera estrategia."}
      controls={
        <>
          <Slider label={en ? "Dimension $n$" : "Dimensión $n$"} value={ln} min={1} max={5} step={0.05} onChange={(v) => setLn(v)} format={() => `n = ${intLabel(n)}`} />
          <Slider label={en ? "Rank $k$" : "Rango $k$"} value={Math.min(lk, ln)} min={0} max={ln} step={0.05} onChange={setLk} format={() => `k = ${intLabel(k)}`} />
          <Slider label={en ? "Systems $m$" : "Sistemas $m$"} value={lm} min={0} max={4} step={0.25} onChange={setLm} format={() => `m = ${intLabel(m)}`} />
        </>
      }
      readouts={
        <>
          {sorted.map((s) => (
            <Readout key={s} label={names[s]} value={`${flopsLabel(f[s])} flops`} color={COLORS[s]} emphasis={s === best} />
          ))}
          <Readout label={en ? "Woodbury / refactor" : "Woodbury / refactorizar"} value={`${(f.woodbury / f.refactor).toFixed(f.woodbury / f.refactor < 0.01 ? 4 : 2)}`} />
          <Readout label="$k/n$" value={(k / n).toFixed(k / n < 0.01 ? 4 : 2)} />
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', padding: '0 4px' }}>
          <RichText text={en ? "Operations to solve $m$ systems with $\\mat{A} + \\mat{U}\\mat{U}\\T$, with the Cholesky factor of $\\mat{A}$ already computed. Logarithmic axes." : "Operaciones para resolver $m$ sistemas con $\\mat{A} + \\mat{U}\\mat{U}\\T$, con el factor de Cholesky de $\\mat{A}$ ya calculado. Ejes logarítmicos."} />
        </div>
        <Plot x={XD} y={YD} equal={false} aspect={0.62} ticks={false} axes={false} grid={false} margin={{ left: 40, bottom: 30, top: 8, right: 12 }}>
          <RegionMap m={m} />
          <Segment from={[1, 1]} to={[5, 5]} color="var(--ink-3)" width={1.2} dashed />
          <Label at={[4.55, 4.55]} text="k = n" offset={[-34, -16]} size={12} color="var(--ink-2)" />
          {[1, 2, 3, 4, 5].map((e) => (
            <Label key={`x${e}`} at={[e, 0]} tex={pow(e)} offset={[-10, 6]} size={12} />
          ))}
          {[0, 1, 2, 3, 4, 5].map((e) => (
            <Label key={`y${e}`} at={[1, e]} tex={e === 0 ? '1' : pow(e)} offset={[-36, -9]} size={12} />
          ))}
          <Label at={[3, 0]} text={en ? "dimension n" : "dimensión n"} offset={[-34, 22]} size={12} color="var(--ink-2)" />
          <Draggable
            value={[ln, Math.min(lk, ln)]}
            onChange={(p) => {
              setLn(clamp(Math.round(p[0] * 20) / 20, 1, 5));
              setLk(clamp(Math.round(p[1] * 20) / 20, 0, clamp(p[0], 1, 5)));
            }}
            color="var(--ink)"
            name={en ? "point (n, k)" : "punto (n, k)"}
          />
        </Plot>
        <Legend items={(['refactor', 'woodbury', 'cholup'] as StrategyId[]).map((s) => ({ label: names[s], color: COLORS[s], kind: 'area' as const }))} />
        <div style={{ borderTop: '1px solid var(--line)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', maxWidth: '40ch' }}>
              <RichText text={(en ? `**Error measured** in your browser now ($n = ${NE}$, $k = ${KE}$): $\\lVert \\hat{\\vb{x}} - \\vb{x} \\rVert / \\lVert \\vb{x} \\rVert$ against $\\kappa(\\mat{A})$.` : `**Error medido** ahora, en tu navegador ($n = ${NE}$, $k = ${KE}$): $\\lVert \\hat{\\vb{x}} - \\vb{x} \\rVert / \\lVert \\vb{x} \\rVert$ frente a $\\kappa(\\mat{A})$.`)} />
            </div>
            <Segmented
              value={mode}
              onChange={setMode}
              options={[
                { value: 'fix', label: (en ? "U corrects A" : "U corrige A") },
                { value: 'generic', label: (en ? "Generic U" : "U genérica") },
              ]}
            />
          </div>
          <LineChart series={series} x={{ label: 'κ(A)', log: true, domain: [1, 1e14], format: pow10 }} y={{ label: (en ? "relative error" : "error relativo"), log: true, domain: [1e-17, 1], format: pow10 }} height={230} />
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', lineHeight: 1.5 }}>
            <RichText
              text={
                mode === 'fix'
                  ? (en ? `$\\mat{A}$ has ${KE} eigenvalues equal to $1/\\kappa$ and $\\mat{U}$ points in those directions: $\\kappa(\\mat{A} + \\mat{U}\\mat{U}\\T) \\approx ${Number.isFinite(condM) ? condM.toFixed(1) : '2'}$ for every $\\kappa$. The problem is easy, but Woodbury passes through $\\mat{A}^{-1}$ and loses the digits corresponding to $\\kappa(\\mat{A})$.` : `$\\mat{A}$ tiene ${KE} autovalores iguales a $1/\\kappa$ y $\\mat{U}$ apunta a esas direcciones: $\\kappa(\\mat{A} + \\mat{U}\\mat{U}\\T) \\approx ${Number.isFinite(condM) ? condM.toFixed(1) : '2'}$ para todo $\\kappa$. El problema es fácil, pero Woodbury pasa por $\\mat{A}^{-1}$ y pierde los dígitos que corresponden a $\\kappa(\\mat{A})$.`)
                  : (en ? `Spectrum of $\\mat{A}$ distributed between $1$ and $1/\\kappa$ and small random $\\mat{U}$: now $\\mat{A} + \\mat{U}\\mat{U}\\T$ is as ill-conditioned as $\\mat{A}$ (at the end, $\\kappa \\approx ${sciTex(condM, 2)}$) and the three strategies lose similar numbers of digits.` : `Espectro de $\\mat{A}$ repartido entre $1$ y $1/\\kappa$ y $\\mat{U}$ aleatoria pequeña: ahora $\\mat{A} + \\mat{U}\\mat{U}\\T$ está tan mal condicionada como $\\mat{A}$ (al final, $\\kappa \\approx ${sciTex(condM, 2)}$) y las tres estrategias pierden dígitos parecidos.`)
              }
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
