import { useCallback, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Draggable,
  HeatmapImage,
  Segmented,
  Readout,
  Legend,
  Callout,
  RichText,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  useThemeTokens,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { rk4N, Dot, sci, fixed, parseColor, ramp } from './lib';

/*
  Interactivo 3 de m03-l20: densidad que fluye.
  Pregunta: ¿cómo cambia la densidad de una partícula transportada por un campo, y por qué basta la traza del jacobiano?
  Un campo f del plano transporta la gaussiana estándar. El mapa de color es p_t, calculado integrando cada píxel hacia
  atrás hasta t = 0 junto con la integral de la divergencia. Para la partícula elegida se integra
  ℓ(t) = −∫₀ᵗ tr ∂f/∂z ds, y se compara con −log|det J| del mapa de flujo calculado por diferencias finitas.
*/

type Key = 'split' | 'swirl' | 'spiral';
interface Preset {
  label: string;
  f: (x: number, y: number) => Vec2;
  div: (x: number, y: number) => number;
  z0: Vec2;
}
const sech2 = (u: number) => {
  const c = Math.cosh(u);
  return 1 / (c * c);
};
const PRESETS: Record<Key, Preset> = {
  split: {
    label: 'Dos modos',
    f: (x, y) => [1.6 * Math.tanh(2.5 * x) - 0.45 * x, -0.35 * y + 0.25 * x],
    div: (x) => 4 * sech2(2.5 * x) - 0.45 - 0.35,
    z0: [0.25, 0.6],
  },
  swirl: {
    // f = ∇⊥ψ con ψ = 1.6 exp(−|z − m|²/1.6): divergencia nula
    label: 'Remolino incompresible',
    f: (x, y) => {
      const dx = x - 0.7;
      const e = 1.6 * Math.exp(-(dx * dx + y * y) / 1.6);
      return [(-2 * y / 1.6) * e, (2 * dx / 1.6) * e];
    },
    div: () => 0,
    z0: [-0.6, 0.7],
  },
  spiral: {
    // f = A z con tr A = −0.5
    label: 'Espiral contractiva',
    f: (x, y) => [-0.25 * x - 1.0 * y, 1.0 * x - 0.25 * y],
    div: () => -0.5,
    z0: [1.4, 0.6],
  },
};

const T = 2;
const FR = 21;
const XD: [number, number] = [-3.6, 3.6];
const YD: [number, number] = [-2.7, 2.7];
const LOG_P0_MAX = -Math.log(2 * Math.PI);
const logp0 = (x: number, y: number) => LOG_P0_MAX - 0.5 * (x * x + y * y);

/** integra (z, ℓ) con ℓ' = −div f desde (z0, 0) durante tiempo t (t puede ser negativo) */
function flow(p: Preset, z0: Vec2, t: number, n: number): { z: Vec2; ell: number; path: Vec2[]; ells: number[] } {
  const F = (u: number[]) => {
    const v = p.f(u[0], u[1]);
    return [v[0], v[1], -p.div(u[0], u[1])];
  };
  let u = [z0[0], z0[1], 0];
  const path: Vec2[] = [z0];
  const ells = [0];
  const h = t / n;
  for (let i = 0; i < n; i++) {
    u = rk4N(F, u, h);
    path.push([u[0], u[1]]);
    ells.push(u[2]);
  }
  return { z: [u[0], u[1]], ell: u[2], path, ells };
}

export default function DensityFlow({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<Key>('split');
  const [z0, setZ0] = useState<Vec2>(PRESETS.split.z0);
  const stepper = useStepper(FR, { interval: 160, startAtEnd: true });
  const narrow = useNarrow();
  const tok = useThemeTokens();
  const p = PRESETS[key];
  const t = (T * stepper.step) / (FR - 1);

  // trayectoria de la partícula y ℓ(t) = −∫ div
  const part = useMemo(() => flow(p, z0, T, 80), [p, z0]);
  const idx = Math.round((stepper.step / (FR - 1)) * 80);
  const zt = part.path[idx];
  const ellT = part.ells[idx];

  // −log|det J| del mapa de flujo por diferencias finitas centradas
  const fdAt = useCallback(
    (tt: number) => {
      if (tt === 0) return 0;
      const e = 1e-4;
      const n = Math.max(4, Math.round(80 * (tt / T)));
      const px = flow(p, [z0[0] + e, z0[1]], tt, n).z;
      const mx = flow(p, [z0[0] - e, z0[1]], tt, n).z;
      const py = flow(p, [z0[0], z0[1] + e], tt, n).z;
      const my = flow(p, [z0[0], z0[1] - e], tt, n).z;
      const J = [
        [(px[0] - mx[0]) / (2 * e), (py[0] - my[0]) / (2 * e)],
        [(px[1] - mx[1]) / (2 * e), (py[1] - my[1]) / (2 * e)],
      ];
      return -Math.log(Math.abs(J[0][0] * J[1][1] - J[0][1] * J[1][0]));
    },
    [p, z0],
  );
  const fdNow = fdAt(t);
  const fdPts = useMemo(() => Array.from({ length: 41 }, (_, i) => [(T * i) / 40, fdAt((T * i) / 40)] as [number, number]), [fdAt]);

  // densidad en el instante t: cada píxel hacia atrás hasta t = 0
  const nSteps = Math.max(1, Math.round(16 * (t / T)));
  const logpAt = useCallback(
    (x: number, y: number) => {
      if (t === 0) return logp0(x, y);
      const r = flow(p, [x, y], -t, nSteps);
      // log p_t(z) = log p_0(z_0) − ∫_0^t div f = log p_0(z_0) + ℓ(t), y aquí r.ell = +∫ div en el tramo inverso
      return logp0(r.z[0], r.z[1]) - r.ell;
    },
    [p, t, nSteps],
  );
  const stops = useMemo(() => [parseColor(tok.surface), ...tok.seq.map(parseColor)], [tok]);
  const vmax = key === 'spiral' ? Math.exp(LOG_P0_MAX + 0.5 * T) : key === 'split' ? Math.exp(LOG_P0_MAX + 0.8) : Math.exp(LOG_P0_MAX);
  const color = useCallback((lp: number) => ramp(stops, Math.pow(Math.exp(lp) / vmax, 0.6)), [stops, vmax]);

  const pt = Math.exp(logp0(z0[0], z0[1]) + ellT);
  const reset = () => {
    setKey('split');
    setZ0(PRESETS.split.z0);
    stepper.setPlaying(false);
    stepper.setStep(FR - 1);
  };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Play the flow and drag the particle. The orange curve is the integral of $-\\operatorname{tr}\\,\\partial f/\\partial \\vb{z}$; the dashed curve is $-\\log|\\det \\mat{J}|$ by finite differences." : "Reproduce el flujo y arrastra la partícula. La curva naranja es la integral de $-\\operatorname{tr}\\,\\partial f/\\partial \\vb{z}$; la discontinua, $-\\log|\\det \\mat{J}|$ por diferencias finitas."}
      controls={
        <>
          <Segmented
            label={en ? "Field $f$" : "Campo $f$"}
            value={key}
            options={(Object.keys(PRESETS) as Key[]).map((k) => ({ value: k, label: en ? ({ split: 'Two modes', swirl: 'Incompressible swirl', spiral: 'Contractive spiral' } as const)[k] : PRESETS[k].label }))}
            onChange={(k) => {
              setKey(k);
              setZ0(PRESETS[k].z0);
            }}
          />
          <Player locale={locale} stepper={stepper} label={(s) => `t = ${fixed((T * s) / (FR - 1), 1)}`} />
        </>
      }
      readouts={
        <>
          <Readout label="$\ell(t) = -\int_0^t \operatorname{tr}\frac{\partial f}{\partial \vb{z}}\,\mathrm{d}s$" value={fixed(ellT, 5)} emphasis />
          <Readout label={en ? "$-\\log|\\det \\mat{J}_t|$ (finite differences)" : "$-\\log|\\det \\mat{J}_t|$ (diferencias finitas)"} value={fixed(fdNow, 5)} />
          <Readout label={en ? "Difference" : "Diferencia"} value={sci(Math.abs(ellT - fdNow), 1)} />
          <Readout label={en ? "$p_0(\\vb{z}_0)$ and $p_t(\\vb{z}(t))$" : "$p_0(\\vb{z}_0)$ y $p_t(\\vb{z}(t))$"} value={`${fixed(Math.exp(logp0(z0[0], z0[1])), 4)} → ${fixed(pt, 4)}`} />
          <Callout tone={key === 'swirl' ? 'info' : 'good'}>
            <RichText
              text={
                key === 'swirl'
                  ? (en ? 'Zero divergence: the flow deforms the Gaussian but preserves areas, so each particle retains its density ($\\ell \\equiv 0$).' : 'Divergencia nula: el flujo deforma la gaussiana pero conserva áreas, así que cada partícula conserva su densidad ($\\ell \\equiv 0$).')
                  : key === 'spiral'
                    ? (en ? '$\\operatorname{tr}\\mat{A} = -0.5$ everywhere: areas contract as $e^{-0.5t}$ and each particle’s density grows as $e^{0.5t}$.' : '$\\operatorname{tr}\\mat{A} = -0.5$ en todas partes: las áreas se contraen como $e^{-0.5t}$ y la densidad de cada partícula crece como $e^{0.5t}$.')
                    : (en ? 'Where divergence is positive (near $x = 0$) the flow spreads and density drops; elsewhere it accumulates in two modes.' : 'Donde la divergencia es positiva (cerca de $x = 0$) el flujo separa y la densidad baja; fuera, se acumula en dos modos.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={XD} y={YD} height={narrow ? 300 : 360} grid={false} ticks={false} ariaLabel={en ? "Density transported by the flow and particle trajectory" : "Densidad transportada por el flujo y trayectoria de una partícula"}>
            <HeatmapImage f={logpAt} color={color} resolution={narrow ? 72 : 96} />
            <Curve points={part.path} color="var(--ink-3)" width={1.25} dashed />
            <Curve points={part.path.slice(0, idx + 1)} color={ROLE.w} width={2.5} />
            <Dot at={zt} color={ROLE.w} r={5.5} />
            <Draggable value={z0} onChange={(q) => setZ0([Math.max(-3, Math.min(3, q[0])), Math.max(-2.4, Math.min(2.4, q[1]))])} color="var(--ink-2)" r={6.5} label="\vb{z}_0" labelOffset={[10, -12]} name={en ? "initial particle position" : "posición inicial de la partícula"} />
          </Plot>
          <Legend
            items={[
              { label: en ? 'density $p_t$' : 'densidad $p_t$', color: 'var(--seq-500)', kind: 'area' },
              { label: en ? 'particle $\\vb{z}(t)$' : 'partícula $\\vb{z}(t)$', color: ROLE.w, kind: 'line' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 200 : 250}
            marker={t}
            series={[
              { name: 'ℓ(t) = −∫ tr ∂f/∂z', points: part.ells.map((e, i) => [(T * i) / 80, e] as [number, number]), color: ROLE.e1 },
              { name: en ? '−log|det J| (finite differences)' : '−log|det J| (dif. finitas)', points: fdPts, color: 'var(--ink-2)', dashed: true },
            ]}
            x={{ label: 't', domain: [0, T] }}
            y={{ label: en ? 'change in log p' : 'cambio de log p' }}
          />
        </div>
      </div>
    </Widget>
  );
}
