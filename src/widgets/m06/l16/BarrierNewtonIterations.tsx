import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Segmented, Slider, Toggle, Readout, Callout, LineChart, RichText, ControlGroup, useNarrow, type Series } from '@/widgets/kit';
import { randomLP, barrierRun, fnum, type BarrierRun } from './lib';

/*
  Interactivo 2 de m06-l16: iteraciones de Newton por centrado.
  Pregunta: ¿cuánto conviene multiplicar t en cada etapa?
  Método de barrera sobre un LP aleatorio (Ax ≤ b, x0 estrictamente factible, t0 = 1, gap objetivo 10⁻⁶).
  Arriba, la escalera de Boyd y Vandenberghe: la cota m/t frente a las iteraciones de Newton acumuladas, para
  μ = 2, 10, 50 y 200 y un μ libre. Abajo, el total de iteraciones de Newton en función de μ: con μ pequeño hay muchas
  etapas cortas; con μ grande, pocas y largas; el total es casi plano en un rango amplio.
*/

type Size = 'small' | 'large';
const SIZES: Record<Size, { m: number; n: number; label: string }> = {
  small: { m: 50, n: 20, label: 'm = 50, n = 20' },
  large: { m: 150, n: 40, label: 'm = 150, n = 40' },
};
const MUS = [2, 10, 50, 200] as const;
const COLORS: Record<number, string> = { 2: 'var(--viz-1)', 10: 'var(--viz-2)', 50: 'var(--viz-3)', 200: 'var(--viz-7)' };
// valores redondeados: «**» puede diferir en el último bit entre el servidor y el navegador (error de hidratación)
const SWEEP = Array.from({ length: 17 }, (_, i) => Number((1.2 * (2000 / 1.2) ** (i / 16)).toPrecision(4)));
const SEED = 7;

const supTen = (v: number) => {
  const k = Math.round(Math.log10(v));
  const sup = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const digits = String(Math.abs(k))
    .split('')
    .map((d) => sup[Number(d)])
    .join('');
  return `10${k < 0 ? '⁻' : ''}${digits}`;
};

export default function BarrierNewtonIterations({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [size, setSize] = useState<Size>('small');
  const [on, setOn] = useState<Record<number, boolean>>({ 2: true, 10: true, 50: true, 200: true });
  const [logMu, setLogMu] = useState(Math.log10(20));
  const narrow = useNarrow();
  const { m, n } = SIZES[size];
  const mu = Number((10 ** logMu).toPrecision(4));

  const lp = useMemo(() => randomLP(m, n, SEED), [m, n]);
  const runs = useMemo(() => Object.fromEntries(MUS.map((u) => [u, barrierRun(lp, u)])) as Record<number, BarrierRun>, [lp]);
  const free = useMemo(() => barrierRun(lp, mu), [lp, mu]);
  const sweep = useMemo(() => SWEEP.map((u) => [u, barrierRun(lp, u).total] as [number, number]), [lp]);

  const series: Series[] = [
    ...MUS.filter((u) => on[u]).map((u) => ({ name: `μ = ${u}`, points: runs[u].stairs, color: COLORS[u] })),
    { name: `μ = ${fnum(mu, 3)} (${en ? 'custom' : 'libre'})`, points: free.stairs, color: 'var(--viz-8)', dashed: true },
  ];
  const maxX = Math.max(...series.map((s) => s.points[s.points.length - 1][0]));

  const best = [...MUS.map((u) => ({ u, tot: runs[u].total })), { u: mu, tot: free.total }].sort((a, b) => a.tot - b.tot)[0];
  const r2 = runs[2];
  const r200 = runs[200];

  const reset = () => {
    setSize('small');
    setOn({ 2: true, 10: true, 50: true, 200: true });
    setLogMu(Math.log10(20));
  };

  const perStage = (r: BarrierRun) => (r.stages.length > 1 ? (r.total - r.stages[0].newton) / (r.stages.length - 1) : 0);

  const runText = (r: BarrierRun) =>
    narrow ? `${r.stages.length} ${en ? 'centering steps' : 'centrados'} · ${r.total} Newton` : `${r.stages.length} ${en ? 'centering steps' : 'centrados'}, ${r.total} Newton (${fnum(perStage(r), 2)} ${en ? 'per stage' : 'por etapa'})`;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      layout="bottom"
      hint={en ? "Toggle each μ, move the custom μ and change the problem size. Each step is a complete centering." : "Activa y desactiva cada μ, mueve el μ libre y cambia el tamaño del problema. Cada peldaño es un centrado completo."}
      controls={
        <>
          <Segmented<Size> label={en ? "Problem" : "Problema"} value={size} onChange={setSize} options={(Object.keys(SIZES) as Size[]).map((k) => ({ value: k, label: SIZES[k].label }))} />
          <ControlGroup title={en ? "Update factors" : "Factores de actualización"}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 1rem' }}>
              {MUS.map((u) => (
                <Toggle key={u} label={`$\\mu = ${u}$`} checked={on[u]} onChange={(v) => setOn({ ...on, [u]: v })} color={COLORS[u]} />
              ))}
            </div>
          </ControlGroup>
          <Slider label={en ? "Custom $\\mu$" : "$\\mu$ libre"} value={logMu} min={Math.log10(1.2)} max={Math.log10(2000)} step={0.01} onChange={setLogMu} format={(v) => fnum(10 ** v, 3)} color="var(--viz-8)" />
        </>
      }
      readouts={
        <>
          {MUS.filter((u) => on[u]).map((u) => (
            <Readout key={u} label={`$\\mu = ${u}$`} value={runText(runs[u])} color={COLORS[u]} />
          ))}
          <Readout label={`$\\mu = ${fnum(mu, 3)}$ (${en ? 'custom' : 'libre'})`} value={runText(free)} color="var(--viz-8)" emphasis />
          <Callout tone="info">
            <RichText
              text={en ? `With $\\mu = 2$ there are ${r2.stages.length} centering steps of about ${fnum(perStage(r2), 2)} iterations; with $\\mu = 200$, ${r200.stages.length} steps of about ${fnum(perStage(r200), 2)}. The lowest displayed total is ${best.tot}, at $\\mu = ${fnum(best.u, 3)}$.` : `Con $\\mu = 2$ hacen falta ${r2.stages.length} centrados de unas ${fnum(perStage(r2), 2)} iteraciones; con $\\mu = 200$, ${r200.stages.length} centrados de unas ${fnum(perStage(r200), 2)}. El menor total de los que ves es ${best.tot}, con $\\mu = ${fnum(best.u, 3)}$.`}
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.5fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.2rem' }}>
            <RichText text={en ? "Gap bound $m/t$ versus cumulative Newton iterations" : "Cota del gap $m/t$ frente a las iteraciones de Newton acumuladas"} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: '0.5rem' }}>
            {series.map((s) => (
              <div key={s.name} style={{ minWidth: 0 }}>
                <div style={{ font: '600 0.8rem var(--font-sans)' }}>{s.name}</div>
                <LineChart
                  series={[s]}
                  x={{ label: en ? 'Newton iterations' : 'iteraciones de Newton', domain: [0, Math.ceil(maxX / 10) * 10] }}
                  y={{ label: 'm/t', log: true, domain: [1e-7, m > 100 ? 1000 : 100], format: supTen }}
                  height={180}
                  endDots={false}
                />
              </div>
            ))}
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.2rem' }}>
            <RichText text={en ? "Total iterations to $m/t \\le 10^{-6}$ by $\\mu$" : "Total de iteraciones hasta $m/t \\le 10^{-6}$ según $\\mu$"} />
          </div>
          <LineChart
            series={[{ name: en ? 'total Newton iterations' : 'total de Newton', points: sweep, color: 'var(--ink-2)' }]}
            x={{ label: 'μ', log: true, domain: [1, 2000], format: (v) => (v >= 1000 ? `${v / 1000}k` : String(v)) }}
            y={{ label: 'Newton', domain: [0, Math.max(120, Math.ceil(Math.max(...sweep.map((p) => p[1])) / 50) * 50)] }}
            height={narrow ? 210 : 300}
            marker={mu}
            endDots={false}
          />
        </div>
      </div>
    </Widget>
  );
}
