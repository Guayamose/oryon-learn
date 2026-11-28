import type { Locale } from '@/lib/i18n';
const LABEL_EN: Record<string, string> = {
  "Exponencial (λ = 1)": "Exponential (λ = 1)",
  "Discreta (4 átomos)": "Discrete (4 atoms)",
  "Mixta: átomo en 0 y exponencial": "Mixed: atom at 0 and exponential",
  "Cantor (escalera del diablo)": "Cantor (devil's staircase)",
  "1 por segundo": "1 per second",
  "4 por segundo": "4 per second",
  "30 por segundo": "30 per second",
  "200 por segundo": "200 per second",
  "1000 por segundo": "1000 per second"
};
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Segment,
  PointMark,
  Segmented,
  Select,
  Toggle,
  Button,
  Readout,
  Legend,
  RichText,
  Callout,
  useAnimationFrame,
  rng,
  ROLE,
} from '@/widgets/kit';
import {
  expLaw,
  cauchyLaw,
  discreteLaw,
  mixedLaw,
  cantorLaw,
  MonoCurve,
  cdfBreaks,
  Bars,
  PlotText,
  panelTitle,
  useNarrow,
  ksDistance,
  fx,
  prefersReducedMotion,
  type Law,
} from './lib';

/*
  Interactivo 2 de m04-l04: uniformes que rebotan en la función de distribución.
  Pregunta: ¿por qué F⁻¹(U) tiene función de distribución F, y por qué F(X) solo es uniforme si F es continua?
  Modo «inversión»: un U uniforme sube por el eje vertical, rebota en la gráfica de F y cae sobre el eje x; el
  histograma de las caídas reproduce la ley. Donde F salta aparece un átomo; donde es plana, un hueco.
  Modo «PIT»: el camino inverso, X → F(X). Con F continua el resultado es uniforme; con saltos se amontona en unos
  pocos valores, y la versión aleatorizada (un punto uniforme dentro de cada salto) lo arregla.
*/

const MAXN = 5000;
const LAWS: Record<string, () => Law> = {
  exp: () => expLaw(1),
  cauchy: cauchyLaw,
  disc: () => discreteLaw([{ x: 0, p: 0.15 }, { x: 1, p: 0.35 }, { x: 2, p: 0.3 }, { x: 4, p: 0.2 }], [-1, 5]),
  mixed: mixedLaw,
  cantor: cantorLaw,
};
const LAW_LABEL: Record<string, string> = {
  exp: 'Exponencial (λ = 1)',
  cauchy: 'Cauchy',
  disc: 'Discreta (4 átomos)',
  mixed: 'Mixta: átomo en 0 y exponencial',
  cantor: 'Cantor (escalera del diablo)',
};
const RATES: Record<string, { label: string; rate: number }> = {
  '1': { label: '1 por segundo', rate: 1 },
  '4': { label: '4 por segundo', rate: 4 },
  '30': { label: '30 por segundo', rate: 30 },
  '200': { label: '200 por segundo', rate: 200 },
  '1000': { label: '1000 por segundo', rate: 1000 },
};

export default function InverseTransformSampler({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [lawKey, setLawKey] = useState('exp');
  const [mode, setMode] = useState<'inv' | 'pit'>('inv');
  const [rand, setRand] = useState(false);
  const [rateKey, setRateKey] = useState('4');
  const [running, setRunning] = useState(false);
  const [pos, setPos] = useState(60);
  const narrow = useNarrow();

  const law = useMemo(() => LAWS[lawKey](), [lawKey]);
  const [x0, x1] = law.view;

  // flujo fijo de uniformes y de las cantidades derivadas (reproducible)
  const stream = useMemo(() => {
    const r = rng(2024);
    return { u: Array.from({ length: MAXN }, () => Math.min(1 - 1e-9, Math.max(1e-9, r.uniform()))), w: Array.from({ length: MAXN }, () => r.uniform()) };
  }, []);
  const xsAll = useMemo(() => stream.u.map((u) => law.Q(u)), [stream, law]);
  const vAll = useMemo(
    () =>
      xsAll.map((x, j) => {
        const hi = law.F(x);
        if (!rand) return hi;
        const lo = law.Fl(x);
        return lo + stream.w[j] * (hi - lo);
      }),
    [xsAll, law, rand, stream],
  );

  const n = Math.min(MAXN, Math.floor(pos));
  const frac = pos - Math.floor(pos);
  const slow = RATES[rateKey].rate <= 4 && n < MAXN;

  useAnimationFrame(
    (_t, dt) => {
      setPos((p) => {
        const np = Math.min(MAXN, p + dt * RATES[rateKey].rate);
        if (np >= MAXN) setRunning(false);
        return np;
      });
    },
    running,
  );

  const add = (k: number) => setPos((p) => Math.min(MAXN, Math.floor(p) + k));

  // histogramas
  const BINS = mode === 'inv' ? 60 : 20;
  const [h0, h1] = mode === 'inv' ? [x0, x1] : [0, 1];
  const bw = (h1 - h0) / BINS;
  const hist = useMemo(() => {
    const vals = mode === 'inv' ? xsAll : vAll;
    const emp = new Array(BINS).fill(0);
    const atomXs = mode === 'inv' ? law.atoms.map((a) => a.x) : [];
    const atomCnt = atomXs.map(() => 0);
    let outside = 0;
    for (let j = 0; j < n; j++) {
      const v = vals[j];
      const ai = atomXs.indexOf(v);
      if (ai >= 0) atomCnt[ai]++;
      else if (v < h0 || v > h1) outside++;
      else emp[Math.min(BINS - 1, Math.max(0, Math.ceil((v - h0) / bw) - 1))]++;
    }
    const atomCum = (x: number) => law.atoms.reduce((s, a) => s + (a.x <= x ? a.p : 0), 0);
    const th = emp.map((_, b) => {
      const lo = h0 + b * bw;
      const hi = lo + bw;
      return mode === 'inv' ? law.F(hi) - atomCum(hi) - (law.F(lo) - atomCum(lo)) : bw;
    });
    const nn = Math.max(1, n);
    return { emp: emp.map((c) => c / nn), th, atomEmp: atomCnt.map((c) => c / nn), outside, atomXs };
  }, [mode, xsAll, vAll, n, law, BINS, h0, h1, bw]);

  const yMax = Math.max(0.05, ...hist.emp, ...hist.th, ...hist.atomEmp, ...(mode === 'inv' ? law.atoms.map((a) => a.p) : [])) * 1.2;

  // diagnóstico: sup |F_n - F| de las X, o distancia del supremo de las V a la uniforme
  const diag = useMemo(() => {
    const vals = (mode === 'inv' ? xsAll : vAll).slice(0, n).sort((a, b) => a - b);
    return mode === 'inv' ? ksDistance(vals, law.F, law.Fl) : ksDistance(vals, (x) => Math.min(1, Math.max(0, x)), (x) => Math.min(1, Math.max(0, x)));
  }, [mode, xsAll, vAll, n, law]);
  const distinct = useMemo(() => new Set(vAll.slice(0, n).map((v) => v.toFixed(9))).size, [vAll, n]);

  // trazos recientes
  const recent = Math.min(n, slow ? 8 : 22);
  const ids = Array.from({ length: recent }, (_, i) => n - 1 - i).filter((j) => j >= 0);
  const clampX = (x: number) => Math.min(x1, Math.max(x0, x));
  const showFlight = slow && n < MAXN && (running || frac > 0);

  const margin = { left: 34, right: 12, top: 10, bottom: 24 };
  const reset = () => {
    setPos(60);
    setRunning(false);
  };

  const flight = (j: number, f: number, key: string) => {
    const u = stream.u[j];
    const x = clampX(xsAll[j]);
    const v = vAll[j];
    if (mode === 'inv') {
      const a = Math.min(1, f / 0.45);
      const b = Math.max(0, (f - 0.5) / 0.5);
      return (
        <g key={key}>
          <Segment from={[x0, u]} to={[x0 + (x - x0) * a, u]} color="var(--viz-2)" width={2} />
          {b > 0 && <Segment from={[x, u]} to={[x, u * (1 - b)]} color="var(--viz-3)" width={2} />}
          <PointMark at={[x0, u]} color="var(--viz-2)" r={4} />
        </g>
      );
    }
    const a = Math.min(1, f / 0.45);
    const b = Math.max(0, (f - 0.5) / 0.5);
    return (
      <g key={key}>
        <Segment from={[x, 0]} to={[x, v * a]} color="var(--viz-3)" width={2} />
        {b > 0 && <Segment from={[x, v]} to={[x + (x0 - x) * b, v]} color="var(--viz-2)" width={2} />}
        <PointMark at={[x, 0]} color="var(--viz-3)" r={4} />
      </g>
    );
  };

  const recentLines = ids.map((j, i) => {
    const age = i / Math.max(1, recent);
    const op = slow ? 0.18 + 0.5 * (1 - age) : 0.1 + 0.4 * (1 - age);
    const x = clampX(xsAll[j]);
    if (mode === 'inv') {
      const u = stream.u[j];
      return (
        <g key={j} opacity={op}>
          <Segment from={[x0, u]} to={[x, u]} color="var(--viz-2)" width={1.25} />
          <Segment from={[x, u]} to={[x, 0]} color="var(--viz-3)" width={1.25} />
          <PointMark at={[x0, u]} color="var(--viz-2)" r={2.5} />
        </g>
      );
    }
    const v = vAll[j];
    return (
      <g key={j} opacity={op}>
        <Segment from={[x, 0]} to={[x, v]} color="var(--viz-3)" width={1.25} />
        <Segment from={[x, v]} to={[x0, v]} color="var(--viz-2)" width={1.25} />
        <PointMark at={[x0, v]} color="var(--viz-2)" r={2.5} />
      </g>
    );
  });

  const maxAtom = law.atoms.length ? Math.max(...law.atoms.map((a) => a.p)) : 0;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Press Play or add batches of samples. In inversion mode, see what happens with the exponential, jumps and flat stretches; in PIT mode, see what happens to $F(X)$ when $F$ jumps." : "Pulsa «Reproducir» o añade lotes de muestras. En modo inversión mira qué pasa con la exponencial, con los saltos y con los tramos planos; en modo PIT, qué pasa con $F(X)$ cuando $F$ salta."}
      controls={
        <>
          <Select label={en ? "Law" : "Ley"} value={lawKey} options={Object.keys(LAWS).map((k) => ({ value: k, label: en ? (LABEL_EN[LAW_LABEL[k]] ?? LAW_LABEL[k]) : LAW_LABEL[k] }))} onChange={(k) => setLawKey(k)} />
          <Segmented
            label={en ? "Direction" : "Sentido"}
            value={mode}
            options={[{ value: 'inv', label: (en ? "Inversion: U → X" : 'Inversión: U → X') }, { value: 'pit', label: 'PIT: X → F(X)' }]}
            onChange={(m) => setMode(m)}
          />
          <Toggle label={en ? "Randomize within each jump" : "Aleatorizar dentro de cada salto"} checked={rand} onChange={setRand} disabled={mode === 'inv'} />
          <Select label={en ? "Speed" : "Velocidad"} value={rateKey} options={Object.keys(RATES).map((k) => ({ value: k, label: en ? (LABEL_EN[RATES[k].label] ?? RATES[k].label) : RATES[k].label }))} onChange={setRateKey} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button
              variant="primary"
              onClick={() => {
                if (prefersReducedMotion()) add(100);
                else setRunning((r) => !r);
              }}
            >
              {running ? (en ? 'Pause' : 'Pausa') : (en ? "Play" : 'Reproducir')}
            </Button>
            <Button onClick={() => add(100)}>+100</Button>
            <Button onClick={() => add(1000)}>+1000</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Samples $n$" : "Muestras $n$"} value={String(n)} emphasis />
          <Readout label={mode === 'inv' ? '$\\sup_x \\abs{F_n(x) - F(x)}$' : '$\\sup_v \\abs{G_n(v) - v}$'} value={`${fx(diag, 4)}  (1/√n = ${fx(1 / Math.sqrt(Math.max(1, n)), 4)})`} />
          {mode === 'pit' && <Readout label={en ? "Distinct values of $F(X)$" : "Valores distintos de $F(X)$"} value={String(distinct)} />}
          {mode === 'inv' && hist.outside > 0 && <Readout label={en ? "Outside the view" : "Fuera de la vista"} value={`${fx((100 * hist.outside) / Math.max(1, n), 1)} %`} />}
          {mode === 'inv' && maxAtom > 0 && <Readout label={en ? "Largest atom: empirical and exact" : "Mayor átomo: empírico y exacto"} value={`${fx(Math.max(...hist.atomEmp), 3)} ${en ? "and" : "y"} ${fx(maxAtom, 3)}`} />}
          {mode === 'pit' && law.atoms.length > 0 && !rand && (
            <Callout tone="warn">
              <RichText text={en ? "With jumps, $F(X)$ is not uniform: it only takes the values $F(x_k)$. Enable randomization." : "Con saltos, $F(X)$ no es uniforme: solo toma los valores $F(x_k)$. Activa la aleatorización."} />
            </Callout>
          )}
          {mode === 'pit' && law.atoms.length > 0 && rand && (
            <Callout tone="good">
              <RichText text={en ? "A uniform point within each jump restores uniformity." : "Un punto uniforme dentro de cada salto devuelve la uniformidad."} />
            </Callout>
          )}
          {mode === 'pit' && law.atoms.length === 0 && (
            <Callout tone="good">
              <RichText text={en ? "Continuous $F$: $F(X)$ is uniform (here $F(F^{-1}(U)) = U$)." : "$F$ continua: $F(X)$ es uniforme (aquí vale $F(F^{-1}(U)) = U$)."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={mode === 'inv' ? (en ? "A $U$ enters from the left at height $U$, bounces off $F$ and falls onto the $x$ axis" : 'Un $U$ entra desde la izquierda a la altura $U$, rebota en $F$ y cae sobre el eje $x$') : (en ? "An $X$ rises to $F$ and exits left at height $F(X)$" : 'Un $X$ sube hasta $F$ y sale hacia la izquierda a la altura $F(X)$')} />
        </div>
        <Plot x={[x0, x1]} y={[0, 1.06]} equal={false} height={narrow ? 260 : 330} grid="major" yStep={0.25} margin={margin} ariaLabel={en ? "Distribution function and sample trajectories" : "Función de distribución y trayectorias de las muestras"}>
          <MonoCurve f={law.F} breaks={cdfBreaks(law)} t0={x0} t1={x1} color={ROLE.u} samples={law.key === 'cantor' ? 500 : 260} />
          {recentLines}
          {showFlight && flight(n, frac, 'flight')}
        </Plot>
      </div>
      <div style={{ marginTop: '0.4rem', minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={mode === 'inv' ? (en ? "Frequency of $X = F^{-1}(U)$ per bin (bars) and exact mass of $F$ (marks)" : 'Frecuencia de las $X = F^{-1}(U)$ por casilla (barras) y masa exacta de $F$ (marcas)') : (en ? "Frequency of $V = F(X)$ per bin of width $0.05$ (bars); the line shows a uniform law" : 'Frecuencia de $V = F(X)$ por casilla de anchura $0.05$ (barras); una uniforme da la línea')} />
        </div>
        <Plot x={[h0, h1]} y={[0, yMax]} equal={false} height={narrow ? 150 : 175} grid={false} margin={margin} ariaLabel={en ? "Sample histogram" : "Histograma de las muestras"}>
          <Bars x0s={hist.emp.map((_, b) => h0 + b * bw)} x1s={hist.emp.map((_, b) => h0 + (b + 1) * bw)} hs={hist.emp} color="var(--viz-3)" />
          {mode === 'inv'
            ? hist.th.map((m, b) => m > 0 && <Segment key={b} from={[h0 + (b + 0.12) * bw, m]} to={[h0 + (b + 0.88) * bw, m]} color="var(--ink)" width={2} />)
            : <Segment from={[0, bw]} to={[1, bw]} color="var(--ink)" width={2} dashed />}
          {mode === 'inv' &&
            law.atoms.map((a, i) => (
              <g key={i}>
                <Bars x0s={[a.x - 0.05 * (x1 - x0) / 6]} x1s={[a.x + 0.05 * (x1 - x0) / 6]} hs={[hist.atomEmp[i]]} color="var(--viz-3)" gap={0} />
                <PointMark at={[a.x, a.p]} color="var(--ink)" r={4} hollow />
                <PlotText at={[a.x, a.p]} offset={[0, -14]}>{fx(a.p, 2)}</PlotText>
              </g>
            ))}
        </Plot>
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: '$F$', color: ROLE.u, kind: 'line' },
            { label: mode === 'inv' ? (en ? "uniform $U$" : '$U$ uniforme') : '$F(X)$', color: 'var(--viz-2)', kind: 'dot' },
            { label: mode === 'inv' ? '$X = F^{-1}(U)$' : '$X$', color: 'var(--viz-3)', kind: 'dot' },
            { label: (en ? "exact mass" : 'masa exacta'), color: 'var(--ink)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
