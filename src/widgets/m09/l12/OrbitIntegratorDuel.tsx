import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Plot, Curve, Parametric, PointMark, Slider, Segmented, Readout, Callout, RichText, LineChart, Legend, Player, useStepper, useNarrow, num, fmtCount, type Series } from '@/widgets/kit';
import { integrateKepler, keplerOrbitFrom, type FixedKey, sci } from './lib';

/*
  Interactivo 2 de m09-l12: duelo de integradores en una órbita.
  Pregunta: ¿qué le pasa a la energía de una órbita de Kepler integrada durante cientos de vueltas?
  Euler explícito, RK4 y leapfrog (Störmer-Verlet) integran a la vez la misma órbita (μ = 1, semieje 1,
  periodo 2π) desde el perihelio. El lector elige la excentricidad, los pasos por vuelta y si compara a igual
  paso o a igual coste (RK4 evalúa la fuerza 4 veces por paso). Arriba, la vuelta que recorre cada método en el
  instante elegido; abajo, el error relativo de energía (máximo en cada ventana) frente al número de vueltas.
  Todo se calcula en vivo con keplerStep de lib.ts.
*/

const METHODS: { key: FixedKey; label: string; color: string }[] = [
  { key: 'euler', label: 'Euler explícito', color: 'var(--viz-8)' },
  { key: 'rk4', label: 'RK4', color: 'var(--viz-1)' },
  { key: 'leapfrog', label: 'Leapfrog', color: 'var(--viz-3)' },
];
const FRAMES = 200;
const TWO_PI = 2 * Math.PI;

export default function OrbitIntegratorDuel({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [e, setE] = useState(0.5);
  const [logN, setLogN] = useState(Math.log10(100));
  const [logOrbits, setLogOrbits] = useState(3);
  const [mode, setMode] = useState<'paso' | 'coste'>('paso');
  const stepper = useStepper(FRAMES + 1, { interval: 60 });
  useEffect(() => stepper.setStep(FRAMES), []); // eslint-disable-line react-hooks/exhaustive-deps

  const N = Math.round(10 ** logN); // pasos de RK4 por vuelta
  const orbits = Math.round(10 ** logOrbits);
  const hRK = TWO_PI / N;
  const hOf = (k: FixedKey) => (mode === 'coste' && k !== 'rk4' ? hRK / 4 : hRK);

  const runs = useMemo(() => {
    const out = {} as Record<FixedKey, ReturnType<typeof integrateKepler>>;
    for (const m of METHODS) {
      const h = mode === 'coste' && m.key !== 'rk4' ? hRK / 4 : hRK;
      out[m.key] = integrateKepler(m.key, e, h, Math.round((orbits * TWO_PI) / h), FRAMES);
    }
    return out;
  }, [e, hRK, orbits, mode]);

  const k = Math.min(stepper.step, FRAMES);
  const tNow = (k / FRAMES) * orbits;
  const series: Series[] = METHODS.map((m) => ({ name: m.label, color: m.color, points: runs[m.key].energy.map(([t, v]) => [t, Math.max(1e-16, Math.min(10, v))] as [number, number]) }));
  const orbitsNow = METHODS.map((m) => {
    const st = runs[m.key].frames[k];
    return { m, st, path: keplerOrbitFrom(m.key, st, hOf(m.key)) };
  });
  const b = Math.sqrt(1 - e * e);
  const energyAt = (key: FixedKey) => {
    const pts = runs[key].energy;
    let best = 0;
    for (const [t, v] of pts) if (t <= tNow + 1e-9) best = v;
    return best;
  };

  const lf = Math.abs(runs.leapfrog.finalRel);
  const rk = Math.abs(runs.rk4.finalRel);
  const status = (() => {
    if (locale === 'en') {
      const eu = runs.euler.escapedAt !== null ? `Euler gains energy each orbit until the orbit opens (energy $\\ge 0$) at orbit ${num(runs.euler.escapedAt, 1)}. ` : '';
      if (runs.rk4.escapedAt !== null) return `${eu}With so few steps per orbit, RK4 also loses the orbit.`;
      if (lf < rk) return `${eu}At the end, leapfrog conserves energy better than RK4 (${sci(lf, 2)} versus ${sci(rk, 2)}): its error does not grow over time, while RK4’s does.`;
      return `${eu}For now RK4 conserves energy better (${sci(rk, 2)} versus ${sci(lf, 2)}), but its error grows linearly with orbit count, unlike leapfrog’s. Extend the integration.`;
    }
    const eu = runs.euler.escapedAt !== null ? `Euler gana energía en cada vuelta hasta que la órbita se abre (energía $\\ge 0$) en la vuelta ${num(runs.euler.escapedAt, 1)}. ` : '';
    if (runs.rk4.escapedAt !== null) return `${eu}Con tan pocos pasos por vuelta, también RK4 pierde la órbita.`;
    if (lf < rk) return `${eu}Al final, leapfrog conserva mejor la energía que RK4 (${sci(lf, 2)} frente a ${sci(rk, 2)}): su error no crece con el tiempo y el de RK4 sí.`;
    return `${eu}Por ahora RK4 conserva mejor la energía (${sci(rk, 2)} frente a ${sci(lf, 2)}), pero su error crece de forma lineal con el número de vueltas y el de leapfrog no. Alarga la integración.`;
  })();

  return (
    <Widget locale={locale}
      onReset={() => {
        setE(0.5);
        setLogN(2);
        setLogOrbits(3);
        setMode('paso');
        stepper.setPlaying(false);
        stepper.setStep(FRAMES);
      }}
      hint={tr("Reproduce la animación o arrastra el reproductor: arriba ves la vuelta que recorre cada método en ese instante. Cambia a «mismo coste» para dar a todos el mismo número de evaluaciones de la fuerza.", "Play the animation or drag the player: above is the orbit each method traces at that instant. Switch to “same cost” to give each the same number of force evaluations.")}
      controls={
        <>
          <Slider label={tr("Excentricidad $e$", "Eccentricity $e$")} value={e} min={0} max={0.9} step={0.01} onChange={setE} format={(v) => num(v, 2)} />
          <Slider label={tr("Pasos de RK4 por vuelta", "RK4 steps per orbit")} value={logN} min={Math.log10(25)} max={Math.log10(400)} step={0.01} onChange={setLogN} format={(v) => String(Math.round(10 ** v))} />
          <Slider label={tr("Vueltas", "Orbits")} value={logOrbits} min={1} max={3} step={0.01} onChange={setLogOrbits} format={(v) => String(Math.round(10 ** v))} />
          <Segmented
            label={tr("Comparación", "Comparison")}
            value={mode}
            options={[
              { value: 'paso', label: tr("mismo paso", "same step") },
              { value: 'coste', label: tr("mismo coste", "same cost") },
            ]}
            onChange={setMode}
          />
          <Player stepper={stepper} label={(s) => `${tr('vuelta', 'orbit')} ${num((Math.min(s, FRAMES) / FRAMES) * orbits, 0)} ${tr('de', 'of')} ${orbits}`} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Paso: RK4 / los otros", "Step: RK4 / others")} value={`${sci(hRK, 3)} / ${sci(hOf('leapfrog'), 3)}`} />
          {METHODS.map((m) => (
            <Readout
              key={m.key}
              label={`${m.label}: $\\abs{\\Delta E / E_0}$`}
              value={runs[m.key].escapedAt !== null && tNow >= runs[m.key].escapedAt! ? tr("escapa", "escapes") : sci(energyAt(m.key), 2)}
              color={m.color}
            />
          ))}
          <Readout label={tr("Evaluaciones de la fuerza: RK4 / leapfrog", "Force evaluations: RK4 / leapfrog")} value={`${fmtCount(runs.rk4.evals)} / ${fmtCount(runs.leapfrog.evals)}`} />
          <Callout tone="info">
            <RichText text={status} />
          </Callout>
        </>
      }
    >
      <Plot x={[-2.7, 1.5]} y={[-1.55, 1.55]} height={narrow ? 250 : 320} grid={false} axes={false} ticks={false} ariaLabel={tr("Órbitas de Kepler integradas con tres métodos", "Kepler orbits integrated by three methods")}>
        <Parametric f={(t) => [Math.cos(t) - e, b * Math.sin(t)]} t={[0, TWO_PI]} color="var(--ink-2)" width={1.4} dashed />
        {orbitsNow.map(({ m, path }) => (
          <Curve key={m.key} points={path} color={m.color} width={m.key === 'euler' ? 1.6 : 2} opacity={0.9} />
        ))}
        <PointMark at={[0, 0]} color="var(--viz-4)" r={6} />
        {orbitsNow.map(({ m, st }) => (Number.isFinite(st[0]) && Math.abs(st[0]) < 3 && Math.abs(st[1]) < 2 ? <PointMark key={`p${m.key}`} at={[st[0], st[1]]} color={m.color} r={4.5} /> : null))}
      </Plot>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: tr("órbita exacta", "exact orbit"), color: 'var(--ink-2)', kind: 'dash' },
            ...METHODS.map((m) => ({ label: m.label, color: m.color })),
            { label: tr("Sol (foco)", "Sun (focus)"), color: 'var(--viz-4)', kind: 'dot' as const },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <LineChart height={narrow ? 220 : 240} series={series} marker={tNow} x={{ label: tr("vueltas", "orbits"), domain: [0, orbits] }} y={{ label: '|ΔE / E₀|', log: true, domain: [1e-12, 10] }} />
      </div>
    </Widget>
  );
}
