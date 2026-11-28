import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, LineChart, VIZ } from '@/widgets/kit';
import { alphaBetaImplicit, kmLeaves, pearlR } from './lib';

/*
  Interactivo 2 de m10-l05: cuánto poda alfa-beta.
  Pregunta: con un presupuesto fijo de hojas, ¿qué profundidad alcanza cada versión?
  Deslizadores b y presupuesto. Curvas en escala logarítmica: minimax (b^d), alfa-beta con orden perfecto
  (b^⌈d/2⌉ + b^⌊d/2⌋ − 1, Knuth y Moore) y alfa-beta con orden aleatorio MEDIDO en vivo sobre árboles uniformes de
  hojas iid uniformes (hash con semilla), donde el coste lo permite; como referencia, la regla b^{3d/4}.
  Descubre: con orden perfecto la profundidad alcanzable se duplica; con orden aleatorio solo crece en torno a 4/3.
  Datos: fórmulas del texto y medición en vivo (lib.ts, alphaBetaImplicit), nunca números fijados a mano.
*/

const DMAX = 12;
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (n: number) => String(n).split('').map((c) => (c === '-' ? '⁻' : SUP[Number(c)])).join('');
const pow10 = (v: number) => {
  const k = Math.round(Math.log10(v));
  return Math.abs(Math.log10(v) - k) < 1e-9 ? `10${sup(k)}` : '';
};

/** hojas medias de alfa-beta con orden aleatorio, para cada d donde el coste es razonable */
function measure(b: number): { d: number; leaves: number; trees: number }[] {
  const out: { d: number; leaves: number; trees: number }[] = [];
  for (let d = 1; d <= DMAX; d++) {
    if (Math.pow(b, d) > 2 ** 50) break;
    const est = Math.pow(b, 0.8 * d);
    if (est > 3e5) break;
    const trees = Math.max(3, Math.min(16, Math.floor(1.5e6 / Math.max(1, est))));
    let sum = 0;
    for (let s = 0; s < trees; s++) sum += alphaBetaImplicit(b, d, 1000 * b + 17 * d + s).leaves;
    out.push({ d, leaves: sum / trees, trees });
  }
  return out;
}

export default function MinimalTreeCounter({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [b, setB] = useState(8);
  const [logN, setLogN] = useState(6);
  const N = Math.pow(10, logN);

  const meas = useMemo(() => measure(b), [b]);
  const R = useMemo(() => pearlR(b), [b]);

  const ds = Array.from({ length: DMAX }, (_, i) => i + 1);
  const series = [
    { name: 'minimax: $b^d$', color: VIZ(8), points: ds.map((d) => [d, Math.pow(b, d)] as [number, number]) },
    { name: en ? 'random order, measured' : 'orden aleatorio, medido', color: VIZ(1), points: meas.map((m) => [m.d, m.leaves] as [number, number]) },
    { name: en ? 'rule $b^{3d/4}$' : 'regla $b^{3d/4}$', color: VIZ(1), dashed: true, points: ds.map((d) => [d, Math.pow(b, 0.75 * d)] as [number, number]) },
    { name: en ? 'perfect order: $b^{\\lceil d/2\\rceil} + b^{\\lfloor d/2\\rfloor} - 1$' : 'orden perfecto: $b^{\\lceil d/2\\rceil} + b^{\\lfloor d/2\\rfloor} - 1$', color: VIZ(3), points: ds.map((d) => [d, kmLeaves(b, d)] as [number, number]) },
    { name: en ? 'budget' : 'presupuesto', color: 'var(--ink-2)', dashed: true, points: [[1, N], [DMAX, N]] as [number, number][] },
  ];

  // profundidades alcanzables con el presupuesto
  const dMM = Math.floor(Math.log(N) / Math.log(b) + 1e-9);
  let dKM = 0;
  while (kmLeaves(b, dKM + 1) <= N) dKM++;
  const dRule = Math.floor(Math.log(N) / (0.75 * Math.log(b)) + 1e-9);
  const last = meas[meas.length - 1];
  const expMeas = last ? Math.log(last.leaves) / Math.log(b) / last.d : NaN;
  // pendiente local entre los dos últimos puntos medidos de la misma paridad
  const slope = meas.length >= 3 ? Math.log(meas[meas.length - 1].leaves / meas[meas.length - 3].leaves) / Math.log(b) / 2 : NaN;

  const ratio = dMM > 0 ? dKM / dMM : NaN;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setB(8);
        setLogN(6);
      }}
      hint={en ? 'Adjust branching factor and leaf budget: compare where each curve crosses the budget line.' : 'Mueve el factor de ramificación y el presupuesto de hojas: compara dónde corta cada curva la línea del presupuesto.'}
      controls={
        <>
          <Slider label={en ? 'Branching factor $b$' : 'Factor de ramificación $b$'} value={b} min={2} max={40} step={1} onChange={(v) => setB(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Slider label={en ? 'Leaf budget' : 'Presupuesto de hojas'} value={logN} min={3} max={12} step={0.5} onChange={setLogN} format={(v) => (Number.isInteger(v) ? `1e${v}` : `${(Math.pow(10, v) / Math.pow(10, Math.floor(v))).toFixed(1)}e${Math.floor(v)}`)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Depth with minimax' : 'Profundidad con minimax'} value={String(dMM)} />
          <Readout label={en ? 'With alpha-beta and perfect order' : 'Con alfa-beta y orden perfecto'} value={String(dKM)} emphasis />
          <Readout label={en ? 'With random order ($b^{3d/4}$ rule)' : 'Con orden aleatorio (regla $b^{3d/4}$)'} value={String(dRule)} />
          <Readout label={en ? String.raw`Measured exponent, $\log_b(\text{leaves})/d$` : String.raw`Exponente medido, $\log_b(\text{hojas})/d$`} value={Number.isFinite(expMeas) ? `${expMeas.toFixed(3)} (d = ${last.d})` : '−'} />
          <Readout label={en ? 'Measured slope in last levels' : 'Pendiente medida en los últimos niveles'} value={Number.isFinite(slope) ? slope.toFixed(3) : '−'} />
          <Readout label={en ? String.raw`Pearl, $\log_b R_b$ (asymptotic)` : String.raw`Pearl, $\log_b R_b$ (asintótico)`} value={(Math.log(R) / Math.log(b)).toFixed(3)} />
          <Callout tone="info">
            <RichText
              text={
                en ? (dMM > 0
                  ? `With ${pow10(N) || N.toExponential(1)} leaves, perfect order reaches depth ${dKM} versus ${dMM} for minimax: ${ratio.toFixed(2)} times deeper.`
                  : `With this budget minimax cannot complete even one level; alpha-beta with perfect order reaches ${dKM}.`) : dMM > 0
                  ? `Con ${pow10(N) || N.toExponential(1)} hojas, el orden perfecto llega a profundidad ${dKM} frente a ${dMM} de minimax: ${ratio.toFixed(2)} veces más hondo.`
                  : `Con este presupuesto minimax no completa ni un nivel; alfa-beta con orden perfecto llega a ${dKM}.`
              }
            />
          </Callout>
        </>
      }
    >
      <LineChart
        series={series}
        height={320}
        hover={false}
        endDots={false}
        x={{ label: en ? 'depth d' : 'profundidad d', domain: [1, DMAX], ticks: 6, format: (v) => String(v) }}
        y={{ label: en ? 'evaluated leaves' : 'hojas evaluadas', log: true, domain: [1, Math.max(1e4, Math.pow(b, DMAX))], format: (v) => pow10(v) }}
      />
      <div style={{ font: '400 0.75rem var(--font-sans)', color: 'var(--ink-3)', marginTop: 4 }}>
        <RichText text={en ? `Random order: mean alpha-beta over ${meas.length ? `${Math.min(...meas.map((m) => m.trees))} to ${Math.max(...meas.map((m) => m.trees))}` : '0'} uniform trees (more when cheaper) with iid uniform leaves in $[0, 1)$, measured in your browser up to $d = ${last ? last.d : 0}$.` : `Orden aleatorio: media de alfa-beta sobre ${meas.length ? `${Math.min(...meas.map((m) => m.trees))} a ${Math.max(...meas.map((m) => m.trees))}` : '0'} árboles uniformes (más cuanto más baratos) con hojas iid uniformes en $[0, 1)$, medidos en tu navegador hasta $d = ${last ? last.d : 0}$.`} />
      </div>
    </Widget>
  );
}
