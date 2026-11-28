import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Draggable,
  Segment,
  PointMark,
  Slider,
  Select,
  Toggle,
  Button,
  Readout,
  Legend,
  usePlot,
  useAnimationFrame,
  num,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { WAVE_PRESETS, waveF, waveFodd, waveCoef, MODES, clamp, r2, sci, PlotText, type WaveKey } from './lib';

/*
  Interactivo 4 de m03-l19: ondas frente a calor.
  Pregunta: ¿qué hace cada EDP con la misma condición inicial en un intervalo con extremos fijos?
  Arriba, la cuerda u_tt = u_xx con u_t(x, 0) = 0, por d'Alembert (extensión impar): dos ondas viajeras de media altura
  que conservan su forma y rebotan con el signo cambiado. En medio, el calor u_t = kappa u_xx con extremos a cero,
  por la suma de senos con e^{-kappa m² t}. Abajo, los coeficientes de cada modo: oscilan (ondas) o decaen (calor).
  El pulso tiene soporte compacto: la onda vale exactamente 0 fuera de su cono, el calor no.
*/

const NX = 181;
const NB = 10; // modos mostrados
const TMAX = 2 * Math.PI;

function ModalBars({ b, t, kappa }: { b: number[]; t: number; kappa: number }) {
  const { sx, sy } = usePlot();
  const y0 = sy(0);
  const hw = 0.19;
  return (
    <g>
      {b.slice(0, NB).map((bm, i) => {
        const m = i + 1;
        const wv = bm * Math.cos(m * t);
        const ht = bm * Math.exp(-kappa * m * m * t);
        const bar = (c: number, v: number, fill: string) => {
          const ya = sy(v);
          return <rect x={r2(sx(c - hw))} y={r2(Math.min(ya, y0))} width={Math.max(2, r2(sx(c + hw) - sx(c - hw)))} height={Math.max(0.5, r2(Math.abs(ya - y0)))} fill={fill} opacity={0.9} />;
        };
        return (
          <g key={m}>
            {bar(m - 0.2, bm, 'var(--ink-3)')}
            {bar(m - 0.2, wv, ROLE.u)}
            {bar(m + 0.2, ht, ROLE.w)}
          </g>
        );
      })}
    </g>
  );
}

export default function WaveVsHeat({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<WaveKey>('pulse');
  const [a, setA] = useState(1.1);
  const [kappa, setKappa] = useState(0.25);
  const [t, setT] = useState(0.7);
  const [playing, setPlaying] = useState(false);
  const [travel, setTravel] = useState(true);
  const [probe, setProbe] = useState(2.6);

  const xs = useMemo(() => Array.from({ length: NX }, (_, i) => (Math.PI * i) / (NX - 1)), []);
  const SIN = useMemo(() => {
    const T: Float64Array[] = [];
    for (let m = 1; m <= MODES; m++) {
      const r = new Float64Array(NX);
      for (let i = 0; i < NX; i++) r[i] = Math.sin(m * xs[i]);
      T.push(r);
    }
    return T;
  }, [xs]);
  const b = useMemo(() => Array.from({ length: MODES }, (_, i) => waveCoef(preset, a, i + 1)), [preset, a]);

  const f0: Vec2[] = useMemo(() => xs.map((x) => [x, waveF(preset, a, x)] as Vec2), [xs, preset, a]);
  const wave: Vec2[] = xs.map((x) => [x, 0.5 * (waveFodd(preset, a, x - t) + waveFodd(preset, a, x + t))] as Vec2);
  const nz = (v: number): number => (v === 0 ? NaN : v);
  const right: Vec2[] = travel ? xs.map((x) => [x, nz(0.5 * waveFodd(preset, a, x - t))] as Vec2) : [];
  const left: Vec2[] = travel ? xs.map((x) => [x, nz(0.5 * waveFodd(preset, a, x + t))] as Vec2) : [];

  const heatAt = (i: number) => {
    let s = 0;
    for (let m = 1; m <= MODES; m++) {
      const d = Math.exp(-kappa * m * m * t);
      if (d < 1e-20) break;
      s += b[m - 1] * d * SIN[m - 1][i];
    }
    return s;
  };
  const heat: Vec2[] = xs.map((x, i) => [x, heatAt(i)] as Vec2);

  useAnimationFrame((_, dt) => {
    setT((v) => {
      const n = v + dt * 0.8;
      return n > TMAX ? 0 : n;
    });
  }, playing);

  const xp = clamp(probe, 0.1, Math.PI - 0.1);
  const uW = 0.5 * (waveFodd(preset, a, xp - t) + waveFodd(preset, a, xp + t));
  let uH = 0;
  for (let m = 1; m <= MODES; m++) {
    const d = Math.exp(-kappa * m * m * t);
    if (d < 1e-20) break;
    uH += b[m - 1] * d * Math.sin(m * xp);
  }

  let eW = 0;
  let eH = 0;
  for (let m = 1; m <= MODES; m++) {
    eW += (Math.PI / 4) * m * m * b[m - 1] ** 2;
    eH += (Math.PI / 2) * b[m - 1] ** 2 * Math.exp(-2 * kappa * m * m * t);
  }
  // la serie de m² b_m² del pellizco decae solo como 1/m²: con 120 modos falla en la tercera cifra; se usa la forma
  // cerrada E = ½ ∫ f'² dx = ½ (1/a + 1/(π − a))
  if (preset === 'pluck') eW = 0.5 * (1 / a + 1 / (Math.PI - a));
  const bmax = Math.max(0.1, ...b.slice(0, NB).map((v) => Math.abs(v))) * 1.2;
  const hot = Math.max(...heat.map((p) => Math.abs(p[1])));

  const reset = () => {
    setPreset('pulse');
    setA(1.1);
    setKappa(0.25);
    setT(0.7);
    setPlaying(false);
    setTravel(true);
    setProbe(2.6);
  };

  const common = { x: [0, Math.PI] as [number, number], equal: false, xStep: 0.5, yStep: 0.5, margin: { left: 44, bottom: 30, right: 12, top: 8 } };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Play time. Same initial condition, same interval with fixed endpoints, two equations. Drag the yellow probe to an area where nothing has arrived yet." : "Reproduce el tiempo. La misma condición inicial, el mismo intervalo con extremos fijos, dos ecuaciones. Arrastra la sonda amarilla hasta una zona a la que todavía no ha llegado nada."}
      controls={
        <>
          <Select label={en ? "Initial condition $u(x, 0)$" : "Condición inicial $u(x, 0)$"} value={preset} options={en ? WAVE_PRESETS.map((v) => ({ ...v, label: ({ pulse: 'Local pulse', pluck: 'Plucked string', square: 'Rectangular pulse', mode3: 'Pure mode: sin 3x' } as const)[v.value] })) : WAVE_PRESETS} onChange={setPreset} />
          <Slider label={preset === 'pluck' ? (en ? 'Peak position' : 'Posición del pico') : (en ? 'Center position' : 'Posición del centro')} value={a} min={preset === 'pluck' ? 0.3 : 0.9} max={preset === 'pluck' ? Math.PI - 0.3 : Math.PI - 0.9} step={0.01} onChange={setA} format={(v) => num(v, 2)} disabled={preset === 'mode3'} />
          <Slider label={en ? "Time $t$ (with $c = 1$)" : "Tiempo $t$ (con $c = 1$)"} value={t} min={0} max={TMAX} step={0.005} onChange={(v) => { setT(v); setPlaying(false); }} format={(v) => num(v, 2)} color={ROLE.u} />
          <Button variant="primary" onClick={() => setPlaying((p) => !p)}>
            {playing ? (en ? 'Pause' : 'Pausa') : (en ? 'Play' : 'Reproducir')}
          </Button>
          <Slider label={en ? "Heat diffusivity $\\kappa$" : "Difusividad $\\kappa$ del calor"} value={kappa} min={0.03} max={1} step={0.01} onChange={setKappa} format={(v) => num(v, 2)} color={ROLE.w} />
          <Toggle label={en ? "Show both traveling waves" : "Mostrar las dos ondas viajeras"} checked={travel} onChange={setTravel} color={ROLE.e1} />
        </>
      }
      readouts={
        <>
          <Readout label={(en ? 'Wave probe: $u(x_0, t)$' : 'Sonda en la onda: $u(x_0, t)$')} value={uW === 0 ? (en ? '0 (exact)' : '0 (exacto)') : sci(uW, 2)} color={ROLE.u} />
          <Readout label={(en ? 'Heat probe: $u(x_0, t)$' : 'Sonda en el calor: $u(x_0, t)$')} value={uH === 0 ? '0' : sci(uH, 2)} color={ROLE.w} emphasis />
          <Readout label={(en ? 'Wave energy $\\tfrac12\\int(u_t^2 + u_x^2)\\,\\dd x$' : 'Energía de la onda $\\tfrac12\\int(u_t^2 + u_x^2)\\,\\dd x$')} value={preset === 'square' ? (en ? '∞ (initial data has jumps)' : '∞ (el dato tiene saltos)') : num(eW, 4)} />
          <Readout label={(en ? 'Heat: $\\int u^2\\,\\dd x$ (decreases)' : 'Calor: $\\int u^2\\,\\dd x$ (decrece)')} value={num(eH, 4)} />
          <Readout label={(en ? 'Maximum heat height' : 'Altura máxima del calor')} value={num(hot, 3)} />
        </>
      }
    >
      <Plot {...common} y={[-1.25, 1.25]} height={170} xLabel="x" yLabel={en ? "wave u" : "onda u"} ariaLabel={en ? "Vibrating string" : "Cuerda vibrante"}>
        <Curve points={f0} color="var(--ink-3)" width={1.4} dashed />
        <Curve points={wave} color={ROLE.u} width={travel ? 3.6 : 3} opacity={travel ? 0.5 : 1} />
        {travel && <Curve points={right} color={ROLE.e1} width={2.2} />}
        {travel && <Curve points={left} color={ROLE.e2} width={2.2} />}
        <PointMark at={[0, 0]} color="var(--ink)" r={3.5} />
        <PointMark at={[Math.PI, 0]} color="var(--ink)" r={3.5} />
        <Segment from={[xp, -1.25]} to={[xp, 1.25]} color="var(--viz-4)" width={1.2} dashed opacity={0.8} />
        <Draggable value={[xp, uW]} onChange={(p) => setProbe(clamp(p[0], 0.1, Math.PI - 0.1))} color="var(--viz-4)" r={6} name={en ? "Probe x0" : "Sonda x0"} />
      </Plot>
      <div style={{ marginTop: '0.3rem' }}>
        <Plot {...common} y={[-1.25, 1.25]} height={170} xLabel="x" yLabel={en ? "heat u" : "calor u"} ariaLabel={en ? "Heated bar" : "Barra con calor"}>
          <Curve points={f0} color="var(--ink-3)" width={1.4} dashed />
          <Curve points={heat} color={ROLE.w} width={3} />
          <PointMark at={[0, 0]} color="var(--ink)" r={3.5} />
          <PointMark at={[Math.PI, 0]} color="var(--ink)" r={3.5} />
          <Segment from={[xp, -1.25]} to={[xp, 1.25]} color="var(--viz-4)" width={1.2} dashed opacity={0.8} />
          <PointMark at={[xp, uH]} color="var(--viz-4)" r={5} />
        </Plot>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Plot x={[0.3, NB + 0.7]} y={[-bmax, bmax]} equal={false} height={140} grid={false} ticks={false} margin={{ left: 44, bottom: 24, right: 12, top: 6 }} ariaLabel={en ? "Mode coefficients" : "Coeficientes de los modos"}>
          <ModalBars b={b} t={t} kappa={kappa} />
          <Segment from={[0.3, 0]} to={[NB + 0.7, 0]} color="var(--ink-2)" width={1} />
          {Array.from({ length: NB }, (_, i) => (
            <PlotText key={i} at={[i + 1, -bmax]} offset={[0, -9]} style={{ fontSize: 11 }}>{String(i + 1)}</PlotText>
          ))}
          <PlotText at={[NB + 0.65, bmax * 0.82]} anchor="end">{preset === 'mode3' ? (en ? 'mode m (only m = 3)' : 'modo m (solo m = 3)') : (en ? 'mode m = 1, ..., 10' : 'modo m = 1, ..., 10')}</PlotText>
        </Plot>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: '$u(x, 0)$', color: 'var(--ink-3)', kind: 'dash' },
            { label: en ? 'wave $u_{tt} = u_{xx}$' : 'onda $u_{tt} = u_{xx}$', color: ROLE.u, kind: 'line' },
            { label: en ? 'right-traveling: $\\tfrac12 f_{\\text{odd}}(x - t)$' : 'viajera hacia la derecha: $\\tfrac12 f_{\\text{impar}}(x - t)$', color: ROLE.e1, kind: 'line' },
            { label: en ? 'left-traveling: $\\tfrac12 f_{\\text{odd}}(x + t)$' : 'viajera hacia la izquierda: $\\tfrac12 f_{\\text{impar}}(x + t)$', color: ROLE.e2, kind: 'line' },
            { label: en ? 'heat $u_t = \\kappa u_{xx}$' : 'calor $u_t = \\kappa u_{xx}$', color: ROLE.w, kind: 'line' },
            { label: en ? 'bars: initial $b_m$ (gray), $b_m\\cos mt$ (blue), $b_m e^{-\\kappa m^2 t}$ (magenta)' : 'barras: $b_m$ inicial (gris), $b_m\\cos mt$ (azul), $b_m e^{-\\kappa m^2 t}$ (magenta)', color: ROLE.u, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
