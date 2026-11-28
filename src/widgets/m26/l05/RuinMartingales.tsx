import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, LineChart, RichText, rng, num, pct } from '@/widgets/kit';

const COUNT = 400;
const MAX_STEPS = 500;
type Mode = 'capital' | 'square' | 'exponential';
type Point = [number, number];

interface Walk {
  path: Int16Array;
  stop: number;
  won: boolean;
}

/** Simula cada apuesta hasta salir o alcanzar el horizonte máximo; el capital parado se conserva. */
function simulate(k: number, N: number, p: number): Walk[] {
  const random = rng(2605001);
  return Array.from({ length: COUNT }, () => {
    const path = new Int16Array(MAX_STEPS + 1);
    let x = k;
    let stop = Infinity;
    path[0] = x;
    for (let t = 1; t <= MAX_STEPS; t++) {
      if (stop === Infinity) {
        x += random.uniform() < p ? 1 : -1;
        if (x === 0 || x === N) stop = t;
      }
      path[t] = x;
    }
    return { path, stop, won: x === N };
  });
}

function winProbability(k: number, N: number, p: number) {
  if (Math.abs(p - 0.5) < 1e-12) return k / N;
  const logR = Math.log((1 - p) / p);
  return Math.expm1(k * logR) / Math.expm1(N * logR);
}

function value(mode: Mode, x: number, elapsed: number, ratio: number) {
  if (mode === 'capital') return x;
  if (mode === 'square') return x * x - elapsed;
  return ratio ** x;
}

export default function RuinMartingales({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [N, setN] = useState(12);
  const [k, setK] = useState(5);
  const [p, setP] = useState(0.5);
  const [horizon, setHorizon] = useState(100);
  const [mode, setMode] = useState<Mode>('capital');
  const walks = useMemo(() => simulate(k, N, p), [k, N, p]);
  const ratio = (1 - p) / p;
  const fair = Math.abs(p - 0.5) < 1e-12;
  const valid = mode === 'exponential' || fair;
  const success = winProbability(k, N, p);
  const expectedTime = fair ? k * (N - k) : (N * success - k) / (2 * p - 1);
  const complete = walks.filter((w) => w.stop <= horizon);
  const wins = complete.filter((w) => w.won).length;
  const censored = COUNT - complete.length;
  const truncatedMean = walks.reduce((sum, w) => sum + Math.min(w.stop, horizon), 0) / COUNT;
  const initial = value(mode, k, 0, ratio);

  const meanPoints: Point[] = [];
  let endpointSumSquares = 0;
  for (let t = 0; t <= horizon; t++) {
    let sum = 0;
    let squares = 0;
    for (const w of walks) {
      const m = value(mode, w.path[t], Math.min(w.stop, t), ratio);
      sum += m;
      squares += m * m;
    }
    meanPoints.push([t, sum / COUNT]);
    if (t === horizon) endpointSumSquares = squares;
  }
  const empirical = meanPoints[horizon][1];
  const se = Math.sqrt(Math.max(0, (endpointSumSquares - COUNT * empirical ** 2) / (COUNT - 1)) / COUNT);
  const colors = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)'];
  const pathSeries = walks.slice(0, 4).map((w, i) => ({
    name: `${en ? "Path " : "Trayectoria "}${i + 1}`, color: colors[i],
    points: Array.from(w.path.slice(0, horizon + 1), (x, t): Point => [t, x]),
  }));
  const formula = mode === 'capital'
    ? fair
      ? (en ? String.raw`$S_{n\wedge\tau}$ is a martingale. Since $S_\tau$ is $N$ with probability $h$ and $0$ under ruin, $k=\mathbb{E}[S_\tau]=Nh$ and $h=k/N$.` : String.raw`$S_{n\wedge\tau}$ es martingala. Como $S_\tau$ vale $N$ con probabilidad $h$ y $0$ si hay ruina, $k=\mathbb{E}[S_\tau]=Nh$ y $h=k/N$.`)
      : (en ? String.raw`With $p\ne 1/2$, $S_n$ has drift $2p-1$: it is not a martingale and $k=Nh$ cannot be deduced from it. The centered version $S_n-(2p-1)n$ is a martingale.` : String.raw`Con $p\ne 1/2$, $S_n$ tiene deriva $2p-1$: no es martingala y $k=Nh$ no se puede deducir de ella. La versión centrada $S_n-(2p-1)n$ sí es martingala.`)
    : mode === 'square'
      ? fair
        ? (en ? String.raw`With a fair coin, $S_n^2-n$ is a martingale. Stopping at $\tau$, $k^2=\mathbb{E}[S_\tau^2]-\mathbb{E}[\tau]=N^2h-\mathbb{E}[\tau]$. Using $h=k/N$ gives $\mathbb{E}[\tau]=k(N-k)$.` : String.raw`Con moneda justa, $S_n^2-n$ es martingala. Parando en $\tau$, $k^2=\mathbb{E}[S_\tau^2]-\mathbb{E}[\tau]=N^2h-\mathbb{E}[\tau]$. Con $h=k/N$ resulta $\mathbb{E}[\tau]=k(N-k)$.`)
        : (en ? String.raw`With $p\ne 1/2$, $S_n^2-n$ is not a martingale: its conditional increment has mean $2S_n(2p-1)$. The symmetric duration equation does not apply.` : String.raw`Con $p\ne 1/2$, $S_n^2-n$ no es martingala: su incremento condicional tiene media $2S_n(2p-1)$. La ecuación de duración simétrica no se aplica.`)
      : fair
        ? (en ? String.raw`Here $q/p=1$: $(q/p)^{S_n}=1$ is a constant martingale, but its stopping identity $1=1$ does not determine $h$. For a fair coin use $S_n$.` : String.raw`Aquí $q/p=1$: $(q/p)^{S_n}=1$ es una martingala constante, pero su identidad de parada $1=1$ no determina $h$. Para la moneda justa usa $S_n$.`)
        : (en ? String.raw`With $q=1-p$ and $r=q/p$, $r^{S_n}$ is a martingale: $pr+q/r=1$. On stopping, $r^k=(1-h)+h r^N$, so $h=(1-r^k)/(1-r^N)$.` : String.raw`Con $q=1-p$ y $r=q/p$, $r^{S_n}$ es martingala: $pr+q/r=1$. Al parar, $r^k=(1-h)+h r^N$, así que $h=(1-r^k)/(1-r^N)$.`);

  return (
    <Widget locale={locale}
      hint={tr("Cambia la moneda y la martingala; compara la identidad teórica con las medias de las trayectorias paradas.")}
      onReset={() => { setN(12); setK(5); setP(0.5); setHorizon(100); setMode('capital'); }}
      controls={
        <>
          <Slider label={tr("Objetivo N")} value={N} min={4} max={20} step={1} onChange={(v) => { setN(v); setK((old) => Math.min(old, v - 1)); }} />
          <Slider label={tr("Capital inicial k")} value={k} min={1} max={N - 1} step={1} onChange={setK} />
          <Slider label={tr("Probabilidad de ganar p")} value={p} min={0.4} max={0.6} step={0.01} onChange={setP} format={(v) => num(v, 2)} />
          <Slider label={tr("Horizonte de observación")} value={horizon} min={20} max={MAX_STEPS} step={10} onChange={setHorizon} />
          <Segmented label={tr("Proceso que se para")} value={mode} onChange={setMode} options={[
            { value: 'capital', label: '$S_n$' },
            { value: 'square', label: '$S_n^2-n$' },
            { value: 'exponential', label: '$(q/p)^{S_n}$' },
          ]} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Proceso seleccionado")} value={valid ? tr("Martingala") : tr("No es martingala con este p")} emphasis />
          <Readout label={tr("Probabilidad exacta de alcanzar N")} value={pct(success, 2)} />
          <Readout label={tr("Tiempo esperado exacto de salida")} value={num(expectedTime, 2)} />
          <Readout label={tr("Alcanzan N antes del horizonte")} value={`${wins}/${COUNT} (${pct(wins / COUNT, 1)})`} />
          <Readout label={tr("Sin salida observada")} value={`${censored}/${COUNT} (${pct(censored / COUNT, 1)})`} />
          <Readout label={tr("Media del tiempo truncado")} value={num(truncatedMean, 2)} />
          <Readout label={tr("Media del proceso parado ± error estándar")} value={`${num(empirical, 3)} ± ${num(se, 3)}`} />
        </>
      }
    >
      <div style={{ minWidth: 0, padding: '0.25rem' }}>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.5rem' }}>
          {"\n          "}{tr("Cuatro de las")}{" "}{COUNT} {" "}{tr("trayectorias simuladas. Cada apuesta suma o resta 1 y el juego se detiene al llegar a 0 o N.")}{"\n        "}</p>
        <LineChart series={pathSeries} x={{ label: tr("apuestas"), domain: [0, horizon] }} y={{ label: 'capital', domain: [0, N] }} height={220} endDots={false} hover={false} />
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.7rem 0 0.5rem' }}>
          {"\n          "}{tr("Media empírica del proceso seleccionado en el instante parado y valor inicial teórico. El error estándar del último corte aparece en las lecturas.")}{"\n        "}</p>
        <LineChart series={[
          { name: tr("Media empírica"), color: 'var(--viz-1)', points: meanPoints },
          { name: tr("Valor inicial"), color: 'var(--ink-2)', dashed: true, points: [[0, initial], [horizon, initial]] },
        ]} x={{ label: tr("apuestas"), domain: [0, horizon] }} height={220} endDots={false} hover={false} />
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0 0' }}><RichText text={formula} /></p>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.45rem 0 0' }}>
          {"\n          "}{tr("Las cifras exactas usan salida por 0 o N y")}{" "}{num(p, 2)} {" "}{tr("de probabilidad de subir. Para 0 < p < 1 y N finito, la salida ocurre casi seguramente y su esperanza es finita. Las identidades de parada requieren justificar el límite desde tiempos truncados; no se obtienen solo porque la esperanza de τ sea finita en cualquier problema. La simulación tiene semilla fija. Las trayectorias sin salida hasta el horizonte están censuradas y pueden salir después: la media del tiempo truncado no es la duración completa.")}{"\n        "}</p>
      </div>
    </Widget>
  );
}
