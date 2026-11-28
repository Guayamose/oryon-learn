import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, LineChart, num, fmtCount } from '@/widgets/kit';

// Modelo explícito (no son datos de entrenamiento):
// pérdida con calendario ajustado L*(N, D) = E + A N^-alpha + B D^-beta, con las constantes
// del ajuste paramétrico de Hoffmann et al. (2022); la lectura intermedia de una ejecución con
// coseno de horizonte D_H añade kappa * u(r), u(r) = (1 + cos(pi r)) / 2, r = D / D_H.
const E = 1.69;
const A = 406.4;
const B = 410.7;
const ALPHA = 0.34;
const BETA = 0.28;
const lossMatched = (n: number, d: number) => E + A * n ** -ALPHA + B * d ** -BETA;
const remaining = (r: number) => (1 + Math.cos(Math.PI * Math.min(Math.max(r, 0), 1))) / 2;

const BUDGETS = [1e18, 3e18, 1e19, 3e19, 1e20, 3e20, 1e21];
const NS = Array.from({ length: 801 }, (_, i) => 10 ** (7 + (4 * i) / 800));
const WINDOW = 0.35;

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
const pow10 = (v: number) => `10${String(Math.round(Math.log10(v))).replace(/./g, (c) => SUP[c] ?? c)}`;
const sci = (v: number) => {
  const k = Math.floor(Math.log10(v) + 1e-9);
  const m = v / 10 ** k;
  return `${num(m, 0)}e${k}`;
};

interface Profile {
  nMatched: number;
  lMatched: number;
  nRead: number;
  lRead: number;
  rRead: number;
  matched: [number, number][];
  read: [number, number][];
}

function profile(c: number, kappa: number, horizon: number): Profile {
  let im = 0;
  let il = -1;
  const lm = NS.map((n) => lossMatched(n, c / (6 * n)));
  const ll = NS.map((n, i) => {
    const r = c / (6 * n) / horizon;
    return r <= 1 ? lm[i] + kappa * remaining(r) : Number.NaN;
  });
  for (let i = 0; i < NS.length; i++) {
    if (lm[i] < lm[im]) im = i;
    if (Number.isFinite(ll[i]) && (il < 0 || ll[i] < ll[il])) il = i;
  }
  const top = lm[im] + WINDOW;
  const matched: [number, number][] = [];
  const read: [number, number][] = [];
  NS.forEach((n, i) => {
    if (lm[i] <= top) matched.push([n, lm[i]]);
    if (lm[i] <= top && Number.isFinite(ll[i]) && ll[i] <= top) read.push([n, ll[i]]);
  });
  return {
    nMatched: NS[im],
    lMatched: lm[im],
    nRead: NS[il],
    lRead: ll[il],
    rRead: c / (6 * NS[il]) / horizon,
    matched,
    read,
  };
}

function slope(xs: number[], ys: number[]): number {
  const lx = xs.map(Math.log10);
  const ly = ys.map(Math.log10);
  const mx = lx.reduce((s, v) => s + v, 0) / lx.length;
  const my = ly.reduce((s, v) => s + v, 0) / ly.length;
  let sxy = 0;
  let sxx = 0;
  lx.forEach((v, i) => {
    sxy += (v - mx) * (ly[i] - my);
    sxx += (v - mx) ** 2;
  });
  return sxy / sxx;
}

type View = 'perfil' | 'ejecucion';
const DEFAULTS = { budget: 3, kappa: 0.1, logH: Math.log10(3e10), view: 'perfil' as View };

export default function ScheduleLengthBias({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [budget, setBudget] = useState(DEFAULTS.budget);
  const [kappa, setKappa] = useState(DEFAULTS.kappa);
  const [logH, setLogH] = useState(DEFAULTS.logH);
  const [view, setView] = useState<View>(DEFAULTS.view);
  const horizon = 10 ** logH;

  const all = useMemo(() => BUDGETS.map((c) => profile(c, kappa, horizon)), [kappa, horizon]);
  const aMatched = slope(BUDGETS, all.map((p) => p.nMatched));
  const aRead = slope(BUDGETS, all.map((p) => p.nRead));
  const c = BUDGETS[budget];
  const p = all[budget];
  const lo = p.lMatched - 0.03;

  // Vista de una ejecución: el modelo óptimo con calendario ajustado para este presupuesto.
  const n = p.nMatched;
  const dRead = c / (6 * n);
  const ds = Array.from({ length: 121 }, (_, i) => horizon * 10 ** (-2 + (2 * i) / 120));
  const runLong: [number, number][] = ds.map((d) => [d, lossMatched(n, d) + kappa * remaining(d / horizon)]);
  const runShort: [number, number][] = ds.map((d) => [d, lossMatched(n, d)]);

  return (
    <Widget
      hint={en ? "Pick a budget and compare the optimum read from the long run with the schedule-matched optimum. Change κ and the horizon to see how the exponent bias can change sign." : "Elige un presupuesto y compara el óptimo leído en la ejecución larga con el del calendario ajustado. Cambia κ y el horizonte: el sesgo del exponente puede cambiar de signo."}
      onReset={() => {
        setBudget(DEFAULTS.budget);
        setKappa(DEFAULTS.kappa);
        setLogH(DEFAULTS.logH);
        setView(DEFAULTS.view);
      }}
      controls={
        <>
          <Segmented
            label={en ? "Top chart" : "Vista superior"}
            value={view}
            onChange={setView}
            options={[
              { value: 'perfil', label: (en ? "IsoFLOP profile" : "Perfil IsoFLOP") },
              { value: 'ejecucion', label: (en ? "Single run" : "Una ejecución") },
            ]}
          />
          <Slider label={en ? "Budget $C$ (FLOPs)" : "Presupuesto $C$ (FLOPs)"} value={budget} min={0} max={BUDGETS.length - 1} step={1} onChange={setBudget} format={(i) => sci(BUDGETS[Math.round(i)])} />
          <Slider label={en ? "Residual loss $\\kappa$ (nats)" : "Exceso sin decaer $\\kappa$ (nats)"} value={kappa} min={0} max={0.2} step={0.01} onChange={setKappa} format={(v) => num(v, 2)} />
          <Slider label={en ? "Long horizon $D_H$ (tokens)" : "Horizonte largo $D_H$ (tokens)"} value={logH} min={10} max={11.5} step={0.05} onChange={setLogH} format={(v) => fmtCount(10 ** v)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Schedule-matched $N^*$" : "$N^*$ ajustado"} value={fmtCount(p.nMatched)} color="var(--viz-1)" />
          <Readout label={en ? "Intermediate-read $N^*$" : "$N^*$ con lectura intermedia"} value={fmtCount(p.nRead)} color="var(--viz-2)" />
          <Readout label={en ? "Read fraction $r$ at the interim minimum" : "Fracción leída $r$ en el mínimo leído"} value={num(p.rRead, 2)} />
          <Readout label={en ? "Schedule-matched exponent $a$" : "Exponente $a$, ajustado"} value={num(aMatched, 3)} color="var(--viz-1)" />
          <Readout label={en ? "Intermediate-read exponent $a$" : "Exponente $a$, lectura intermedia"} value={num(aRead, 3)} color="var(--viz-2)" emphasis />
        </>
      }
    >
      {view === 'perfil' ? (
        <LineChart
          height={230}
          hover={false}
          endDots={false}
          series={[
            { name: (en ? "Matched schedule" : "Calendario ajustado"), color: 'var(--viz-1)', points: p.matched },
            { name: (en ? "Long-schedule readout" : "Lectura del calendario largo"), color: 'var(--viz-2)', points: p.read },
            { name: (en ? "Schedule-matched minimum" : "Mínimo ajustado"), color: 'var(--viz-1)', dashed: true, points: [[p.nMatched, lo], [p.nMatched, p.lMatched]] },
            { name: (en ? "Interim minimum" : "Mínimo leído"), color: 'var(--viz-2)', dashed: true, points: [[p.nRead, lo], [p.nRead, p.lRead]] },
          ]}
          x={{ label: (en ? "parameters N" : "parámetros N"), log: true, format: pow10 }}
          y={{ label: (en ? "loss" : "pérdida"), domain: [lo, p.lMatched + WINDOW], format: (v) => num(v, 2) }}
        />
      ) : (
        <LineChart
          height={230}
          hover={false}
          endDots={false}
          marker={dRead <= horizon ? dRead : undefined}
          series={[
            { name: (en ? "Long run, intermediate loss" : "Ejecución larga, pérdida intermedia"), color: 'var(--viz-2)', points: runLong },
            { name: (en ? "End points of schedule-matched runs" : "Finales de ejecuciones ajustadas"), color: 'var(--viz-1)', points: runShort },
          ]}
          x={{ label: (en ? `tokens D (N = ${fmtCount(n)}; line at D = C/6N)` : `tokens D (N = ${fmtCount(n)}; la línea marca D = C/6N)`), log: true, domain: [horizon / 100, horizon], format: pow10 }}
          y={{ label: (en ? "loss" : "pérdida"), format: (v) => num(v, 2) }}
        />
      )}
      <LineChart
        height={210}
        hover={false}
        marker={c}
        series={[
          { name: (en ? "Schedule-matched $N^*$" : "$N^*$ ajustado"), color: 'var(--viz-1)', points: BUDGETS.map((b, i) => [b, all[i].nMatched]) },
          { name: (en ? "Intermediate-read $N^*$" : "$N^*$ con lectura intermedia"), color: 'var(--viz-2)', points: BUDGETS.map((b, i) => [b, all[i].nRead]) },
        ]}
        x={{ label: (en ? "budget C (FLOPs)" : "presupuesto C (FLOPs)"), log: true, format: pow10 }}
        y={{ label: (en ? "optimal N" : "N óptimo"), log: true, format: pow10 }}
      />
    </Widget>
  );
}
