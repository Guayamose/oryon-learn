import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Polygon,
  Draggable,
  FunctionGraph,
  Slider,
  Toggle,
  Select,
  Button,
  Readout,
  Legend,
  usePlot,
  useAnimationFrame,
  num,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import {
  HGRID,
  HN,
  HL,
  HEAT_PRESETS,
  heatPreset,
  dft,
  kOf,
  heatSpectral,
  heatConv,
  heatKernel,
  sampleAt,
  mass,
  energy,
  makeSwarm,
  swarmAt,
  swarmHistogram,
  PaintLayer,
  r2,
  sci,
  clamp,
  type HeatPresetKey,
} from './lib';

/*
  Interactivo 1 de m03-l19: la difusión del calor.
  Pregunta: ¿qué le hace el calor a un perfil, en el espacio real y en el de frecuencias?
  El usuario pinta u0. La curva azul evoluciona con la EDP resuelta por Fourier (cada modo k se multiplica por e^{-k²t});
  la naranja discontinua es la convolución con la gaussiana de varianza 2t. Las dos coinciden. Las partículas
  brownianas X = X0 + sqrt(2t) Z reproducen el mismo perfil: es el proceso directo de un modelo de difusión.
*/

const MMAX = 40;
const NPART = 1500;
const BINS = 64;
const DEFAULT_PRESET: HeatPresetKey = 'steps';

/** Barras del espectro: amplitud inicial (clara) y actual (llena). */
function SpecBars({ amp0, t }: { amp0: number[]; t: number }) {
  const { sx, sy } = usePlot();
  const w = kOf(1) * 0.7;
  const base = sy(0);
  return (
    <g>
      {amp0.map((a, i) => {
        const m = i + 1;
        const k = kOf(m);
        const x0 = r2(sx(k - w / 2));
        const wp = Math.max(1.5, r2(sx(k + w / 2) - sx(k - w / 2)));
        const h0 = Math.max(0, base - sy(a));
        const cur = a * Math.exp(-k * k * t);
        const h1 = Math.max(0, base - sy(cur));
        return (
          <g key={m}>
            <rect x={x0} y={r2(base - h0)} width={wp} height={r2(h0)} fill="var(--ink-3)" opacity={0.22} />
            <rect x={x0} y={r2(base - h1)} width={wp} height={r2(h1)} fill={ROLE.u} opacity={0.9} />
          </g>
        );
      })}
    </g>
  );
}

export default function HeatDiffusion({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [u0, setU0] = useState<number[]>(() => heatPreset(DEFAULT_PRESET));
  const [preset, setPreset] = useState<HeatPresetKey | 'custom'>(DEFAULT_PRESET);
  const [t, setT] = useState(0.2);
  const [playing, setPlaying] = useState(false);
  const [showConv, setShowConv] = useState(true);
  const [showSwarm, setShowSwarm] = useState(false);
  const [showKernel, setShowKernel] = useState(true);
  const [probe, setProbe] = useState(1.6);

  const spec = useMemo(() => dft(u0), [u0]);
  const uF = useMemo(() => heatSpectral(spec, t), [spec, t]);
  const uC = useMemo(() => (showConv ? heatConv(u0, t) : null), [u0, t, showConv]);
  const swarm = useMemo(() => (showSwarm ? makeSwarm(u0, NPART, 5) : null), [u0, showSwarm]);
  const hist = useMemo(() => (swarm ? swarmHistogram(swarmAt(swarm, t), BINS, mass(u0)) : null), [swarm, t, u0]);

  const amp0 = useMemo(() => {
    const r: number[] = [];
    for (let m = 1; m <= MMAX; m++) r.push(Math.sqrt(spec.a[m] ** 2 + spec.b[m] ** 2));
    const mx = Math.max(1e-9, ...r);
    return r.map((v) => v / mx);
  }, [spec]);

  useAnimationFrame((_, dt) => {
    setT((v) => {
      const n = v + dt * 0.22;
      return n > 1.5 ? 0.01 : n;
    });
  }, playing);

  const pts = (u: number[]): Vec2[] => HGRID.map((x, i) => [x, u[i]]);
  const x0p = clamp(probe, -HL + 0.5, HL - 0.5);
  // valor exacto de la serie de Fourier en x0 (sin interpolar entre nodos), para compararlo con la media ponderada
  const uProbe = useMemo(() => {
    const M = HN / 2;
    let s = spec.a[0] / 2;
    for (let m = 1; m <= M; m++) {
      const k = kOf(m);
      const w = Math.exp(-k * k * t) * (m === M ? 0.5 : 1);
      if (w < 1e-18) break;
      const ang = k * (x0p + HL);
      s += w * (spec.a[m] * Math.cos(ang) + (m === M ? 0 : spec.b[m] * Math.sin(ang)));
    }
    return s;
  }, [spec, t, x0p]);
  // media ponderada de u0 con el núcleo gaussiano (con imágenes periódicas)
  const avg = useMemo(() => {
    if (t < 1e-6) return sampleAt(u0, x0p);
    let s = 0;
    let w = 0;
    for (let j = 0; j < HN; j++) {
      let g = 0;
      for (let m = -1; m <= 1; m++) g += heatKernel(x0p - HGRID[j] + m * 2 * HL, t);
      s += u0[j] * g;
      w += g;
    }
    return w > 0 ? (s / w) : 0;
  }, [u0, t, x0p]);
  const kernelPts: Vec2[] = useMemo(() => {
    if (t < 1e-6) return [];
    const sc = 0.45;
    return HGRID.map((x) => [x, sc * Math.exp(-((x - x0p) ** 2) / (4 * t))] as Vec2);
  }, [t, x0p]);

  const diff = uC ? Math.max(...uF.map((v, i) => Math.abs(v - uC[i]))) : null;
  const umax = Math.max(0.05, ...u0) * 1.15;
  const yTop = Math.max(1.3, umax);

  const paint = (p: Vec2, prev: Vec2 | null) => {
    const r = 0.45;
    setU0((u) => {
      const out = u.slice();
      const steps = prev ? Math.max(1, Math.ceil(Math.abs(p[0] - prev[0]) / 0.15)) : 1;
      for (let s = 1; s <= steps; s++) {
        const q: Vec2 = prev ? [prev[0] + ((p[0] - prev[0]) * s) / steps, prev[1] + ((p[1] - prev[1]) * s) / steps] : p;
        const val = clamp(q[1], 0, yTop);
        for (let i = 0; i < HN; i++) {
          const d = (HGRID[i] - q[0]) / r;
          if (Math.abs(d) < 3) {
            const wgt = Math.exp(-d * d);
            out[i] = out[i] * (1 - wgt) + val * wgt;
          }
        }
      }
      return out;
    });
    setPreset('custom');
  };

  const reset = () => {
    setPreset(DEFAULT_PRESET);
    setU0(heatPreset(DEFAULT_PRESET));
    setT(0.2);
    setPlaying(false);
    setShowConv(true);
    setShowSwarm(false);
    setShowKernel(true);
    setProbe(1.6);
  };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Draw the initial temperature on the top graph with mouse or finger. Then increase $t$ or press play. Drag the yellow probe." : "Pinta con el ratón o el dedo sobre la gráfica superior para dibujar la temperatura inicial. Después sube $t$ o pulsa reproducir. Arrastra la sonda amarilla."}
      controls={
        <>
          <Select
            label={en ? "Initial profile" : "Perfil inicial"}
            value={preset === 'custom' ? 'steps' : preset}
            options={en ? HEAT_PRESETS.map((v) => ({ ...v, label: ({ steps: 'Two steps', spikes: 'Narrow and wide peaks', comb: 'Comb (high frequency)', noise: 'Smooth noise', delta: 'Almost a delta' } as const)[v.value] })) : HEAT_PRESETS}
            onChange={(k) => {
              setPreset(k);
              setU0(heatPreset(k));
            }}
          />
          <Slider label={en ? "Time $t$" : "Tiempo $t$"} value={t} min={0} max={1.5} step={0.005} onChange={(v) => { setT(v); setPlaying(false); }} format={(v) => num(v, 3)} color={ROLE.u} />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setPlaying((p) => !p)}>
              {playing ? (en ? 'Pause' : 'Pausa') : (en ? 'Play' : 'Reproducir')}
            </Button>
            <Button onClick={() => { setU0(new Array(HN).fill(0)); setPreset('custom'); }}>Vaciar lienzo</Button>
          </div>
          <Toggle label={en ? "Convolution with the Gaussian" : "Convolución con la gaussiana"} checked={showConv} onChange={setShowConv} color={ROLE.model} />
          <Toggle label={en ? "Probe and its Gaussian kernel" : "Sonda y su núcleo gaussiano"} checked={showKernel} onChange={setShowKernel} color="var(--viz-4)" />
          <Toggle label={en ? "Brownian particles (diffusion model)" : "Partículas brownianas (modelo de difusión)"} checked={showSwarm} onChange={setShowSwarm} color={ROLE.w} />
        </>
      }
      readouts={
        <>
          <Readout label={(en ? 'Kernel width $\\sqrt{2t}$' : 'Ancho del núcleo $\\sqrt{2t}$')} value={num(Math.sqrt(2 * t), 3)} />
          <Readout label={(en ? 'Total heat $\\int u\\,\\dd x$ (conserved)' : 'Calor total $\\int u\\,\\dd x$ (se conserva)')} value={num(mass(uF), 4)} />
          <Readout label={(en ? 'Maximum of $u$' : 'Máximo de $u$')} value={num(Math.max(...uF), 3)} />
          <Readout label={(en ? 'Energy $\\int u^2\\,\\dd x$ (decreases)' : 'Energía $\\int u^2\\,\\dd x$ (decrece)')} value={num(energy(uF), 4)} />
          <Readout label={(en ? 'Probe: $u(x_0, t)$ by Fourier' : 'Sonda: $u(x_0, t)$ por Fourier')} value={num(uProbe, 4)} color="var(--viz-4)" />
          <Readout label={(en ? 'Probe: weighted average of $u_0$' : 'Sonda: media ponderada de $u_0$')} value={num(avg, 4)} color="var(--viz-4)" />
          <Readout label={(en ? '$\\max\\lvert$ Fourier $-$ convolution$\\rvert$' : '$\\max\\lvert$ Fourier $-$ convolución$\\rvert$')} value={diff === null ? (en ? 'off' : 'apagada') : sci(diff, 1)} emphasis />
        </>
      }
    >
      <Plot x={[-HL, HL]} y={[-0.08, yTop]} equal={false} height={250} xStep={2} yStep={0.5} xLabel="x" yLabel={en ? "temperature u" : "temperatura u"} margin={{ left: 44, bottom: 34, right: 12, top: 10 }} ariaLabel={en ? "Diffusing temperature profile" : "Perfil de temperatura que se difunde"}>
        {hist &&
          hist.map((b, i) => <HistBar key={i} c={b.c} v={b.v} w={(2 * HL) / BINS} />)}
        {showKernel && kernelPts.length > 0 && <Polygon points={kernelPts} fill="var(--viz-4)" fillOpacity={0.28} stroke="var(--viz-4)" width={1.4} />}
        <Curve points={pts(u0)} color="var(--ink-3)" width={1.6} dashed />
        <Curve points={pts(uF)} color={ROLE.u} width={3} />
        {uC && <Curve points={pts(uC)} color={ROLE.model} width={2} dashed />}
        <PaintLayer onPaint={paint} />
        {showKernel && <Draggable value={[x0p, uProbe]} onChange={(p) => setProbe(clamp(p[0], -HL + 0.5, HL - 0.5))} constrain={(p) => [p[0], p[1]]} color="var(--viz-4)" r={6} name={en ? "Probe x0" : "Sonda x0"} />}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Plot x={[0, kOf(MMAX) + 0.3]} y={[0, 1.15]} equal={false} height={130} xStep={2} yStep={0.5} xLabel={en ? "wavenumber k" : "número de onda k"} yLabel={en ? "amplitude" : "amplitud"} margin={{ left: 44, bottom: 34, right: 12, top: 6 }} ariaLabel={en ? "Fourier spectrum of the profile" : "Espectro de Fourier del perfil"}>
          <SpecBars amp0={amp0} t={t} />
          <FunctionGraph f={(k) => Math.exp(-k * k * t)} domain={[0, kOf(MMAX) + 0.3]} color={ROLE.truth} width={1.6} dashed />
        </Plot>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? '$u_0$ (initial profile)' : '$u_0$ (perfil inicial)', color: 'var(--ink-3)', kind: 'dash' },
            { label: en ? '$u(\\cdot, t)$ by Fourier' : '$u(\\cdot, t)$ por Fourier', color: ROLE.u, kind: 'line' },
            { label: en ? '$G_t * u_0$ (convolution)' : '$G_t * u_0$ (convolución)', color: ROLE.model, kind: 'dash' },
            { label: en ? 'kernel at probe (arbitrary scale)' : 'núcleo en la sonda (escala libre)', color: 'var(--viz-4)', kind: 'area' },
            { label: en ? 'Brownian particles' : 'partículas brownianas', color: ROLE.w, kind: 'area' },
            { label: en ? 'bars: initial $|\\hat u(k)|$ (light) and current; curve: $e^{-k^2 t}$' : 'barras: $|\\hat u(k)|$ inicial (claro) y actual; curva: $e^{-k^2 t}$', color: ROLE.truth, kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}

function HistBar({ c, v, w }: { c: number; v: number; w: number }) {
  const { sx, sy } = usePlot();
  const x = r2(sx(c - w / 2));
  const wp = Math.max(1, r2(sx(c + w / 2) - sx(c - w / 2)) - 1);
  const y = r2(sy(Math.min(v, 5)));
  const h = Math.max(0, r2(sy(0) - sy(Math.min(v, 5))));
  return <rect x={x} y={y} width={wp} height={h} fill={ROLE.w} opacity={0.4} />;
}
