import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Parametric,
  PointMark,
  VectorField,
  Draggable,
  Slider,
  Toggle,
  ControlGroup,
  Readout,
  Legend,
  LineChart,
  Player,
  RichText,
  useStepper,
  useNarrow,
  usePlot,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { trajectory, rate, nrm, num, px, ClientOnly, type Method } from './lib';

/*
  Interactivo 1 de m06-l25: la espiral del descenso-ascenso.
  Pregunta: ¿por qué el descenso-ascenso por gradiente no encuentra el punto de silla de f(x, y) = xy?
  El campo del juego F(z) = (∂ₓf, −∂ᵧf) = (y, −x) es una rotación pura (se dibuja −F, la dirección en que se mueve
  el flujo continuo). Desde el mismo z₀ se lanzan GDA simultáneo (espiral hacia fuera, ‖z‖² × (1 + η²) por paso),
  GDA alternado (elipse invariante x² + y² − ηxy), extragradiente y gradiente optimista (espirales hacia dentro) y,
  opcionalmente, el punto proximal. Debajo, ‖z_k‖/‖z₀‖ en escala logarítmica: rectas de pendiente log ρ.
*/

const J: Mat2 = [
  [0, 1],
  [-1, 0],
];
const K = 60;
const Z0: Vec2 = [1.5, 0.5];
const ETA0 = 0.25;

const METHODS: { key: Method; label: string; color: string }[] = [
  { key: 'sim', label: 'GDA simultáneo', color: 'var(--viz-8)' },
  { key: 'alt', label: 'GDA alternado', color: 'var(--viz-2)' },
  { key: 'eg', label: 'Extragradiente', color: 'var(--viz-3)' },
  { key: 'og', label: 'Gradiente optimista', color: 'var(--viz-7)' },
  { key: 'pp', label: 'Punto proximal', color: 'var(--viz-1)' },
];
const ON0: Record<Method, boolean> = { sim: true, alt: true, eg: true, og: true, pp: false };

function Dots({ pts, color, upto }: { pts: Vec2[]; color: string; upto: number }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.slice(0, upto + 1).map((p, i) =>
        Math.abs(p[0]) < 8 && Math.abs(p[1]) < 8 ? (
          <circle key={i} cx={px(sx(p[0]))} cy={px(sy(p[1]))} r={i === upto ? 5.5 : 2.4} fill={color} stroke="var(--viz-surface)" strokeWidth={i === upto ? 2 : 0.8} opacity={i === upto ? 1 : 0.85} />
        ) : null,
      )}
    </g>
  );
}

export default function GdaSpiral({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const methodLabel = (m: Method) => en ? ({sim: 'Simultaneous GDA', alt: 'Alternating GDA', eg: 'Extragradient', og: 'Optimistic gradient', pp: 'Proximal point'} as Record<Method, string>)[m] : METHODS.find(x => x.key === m)!.label;
  const [eta, setEta] = useState(ETA0);
  const [z0, setZ0] = useState<Vec2>(Z0);
  const [on, setOn] = useState<Record<Method, boolean>>(ON0);
  const stepper = useStepper(K + 1, { interval: 110, startAtEnd: true });
  const narrow = useNarrow();
  const k = stepper.step;

  const trajs = useMemo(() => {
    const out = {} as Record<Method, Vec2[]>;
    for (const m of METHODS) out[m.key] = trajectory(J, eta, z0, K, m.key);
    return out;
  }, [eta, z0]);

  const r0 = nrm(z0) || 1;
  const R = 3.2;

  const series = METHODS.filter((m) => on[m.key]).map((m) => ({
    name: methodLabel(m.key),
    color: m.color,
    points: trajs[m.key].map((p, i) => {
      const v = nrm(p) / r0;
      return [i, v > 60 || v < 1e-3 ? NaN : v] as [number, number];
    }),
  }));

  const theory: Record<Method, string> = {
    sim: '\\sqrt{1 + \\eta^2}',
    alt: '1',
    eg: '\\sqrt{1 - \\eta^2 + \\eta^4}',
    og: '',
    pp: '1/\\sqrt{1 + \\eta^2}',
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setEta(ETA0);
        setZ0(Z0);
        setOn(ON0);
        stepper.setPlaying(false);
        stepper.setStep(K);
      }}
      hint={en ? "Play the animation and increase $\\eta$. Drag $\\vb{z}_0$: the size changes, but the shape does not." : "Reproduce la animación y sube $\\eta$. Arrastra $\\vb{z}_0$: el tamaño cambia, la forma no."}
      controls={
        <>
          <Slider label={en ? "Step $\\eta$" : "Paso $\\eta$"} value={eta} min={0.05} max={0.6} step={0.01} onChange={setEta} format={(v) => num(v, 2)} />
          <ControlGroup title={en ? "Methods" : "Métodos"}>
            {METHODS.map((m) => (
              <Toggle key={m.key} label={methodLabel(m.key)} checked={on[m.key]} color={m.color} onChange={(v) => setOn((o) => ({ ...o, [m.key]: v }))} />
            ))}
          </ControlGroup>
          <Player locale={locale} stepper={stepper} label={(s) => `k = ${s}`} />
        </>
      }
      readouts={
        <>
          <div style={{ font: '600 0.74rem var(--font-sans)', color: 'var(--ink-3)', margin: '0 0 0.1rem' }}>
            <RichText text={en ? "$\\|\\vb{z}_k\\| / \\|\\vb{z}_0\\|$  ·  per-step factor $\\rho$" : "$\\|\\vb{z}_k\\| / \\|\\vb{z}_0\\|$  ·  factor por paso $\\rho$"} />
          </div>
          {METHODS.filter((m) => on[m.key]).map((m) => {
            const ratio = nrm(trajs[m.key][k]) / r0;
            const rho = rate(J, eta, m.key);
            return (
              <Readout
                key={m.key}
                label={theory[m.key] ? `${methodLabel(m.key)}, $\\rho = ${theory[m.key]}$` : methodLabel(m.key)}
                value={`${ratio > 999 ? '> 999' : num(ratio, 3)} · ${num(rho, 4)}`}
                color={m.color}
                emphasis={m.key === 'sim'}
              />
            );
          })}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.1fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
      <div style={{ minWidth: 0 }}>
      <Plot x={[-R, R]} y={[-R, R]} height={narrow ? 330 : 400} grid="major" ticks={!narrow} xStep={1} yStep={1} ariaLabel={en ? "Method trajectories in the bilinear game f(x, y) = xy" : "Trayectorias de los métodos en el juego bilineal f(x, y) = xy"}>
        <VectorField f={([x, y]) => [-y, x]} step={0.8} scale={0.42} normalize color="var(--ink-3)" />
        <Parametric f={(t) => [r0 * Math.cos(t), r0 * Math.sin(t)]} t={[0, 2 * Math.PI]} color="var(--ink-3)" width={1.2} dashed />
        {METHODS.filter((m) => on[m.key]).map((m) => (
          <g key={m.key}>
            <Curve points={trajs[m.key].slice(0, k + 1).map((p) => (Math.abs(p[0]) < 8 && Math.abs(p[1]) < 8 ? p : ([NaN, NaN] as Vec2)))} color={m.color} width={1.6} opacity={0.75} />
            <Dots pts={trajs[m.key]} color={m.color} upto={k} />
          </g>
        ))}
        <PointMark at={[0, 0]} color="var(--ink-2)" r={5} hollow label="\vb{z}^\star" labelOffset={[8, 8]} />
        <Draggable
          value={z0}
          onChange={(p) => {
            const n = nrm(p);
            setZ0(n < 0.3 ? [(0.3 * p[0]) / (n || 1), (0.3 * p[1]) / (n || 1)] : n > 2.6 ? [(2.6 * p[0]) / n, (2.6 * p[1]) / n] : p);
            stepper.setPlaying(false);
          }}
          color="var(--ink-2)"
          r={7}
          label="\vb{z}_0"
          labelOffset={[10, -22]}
          name={en ? "starting point z0" : "punto inicial z0"}
        />
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? 'field $-F(\\vb{z}) = (-y, x)$' : 'campo $-F(\\vb{z}) = (-y, x)$', color: 'var(--ink-3)', kind: 'arrow' },
            { label: en ? 'continuous-flow orbit' : 'órbita del flujo continuo', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.25rem 0.25rem' }}>
          <RichText text={en ? "Distance to saddle point, $\\|\\vb{z}_k\\| / \\|\\vb{z}_0\\|$ on a logarithmic scale" : "Distancia al punto de silla, $\\|\\vb{z}_k\\| / \\|\\vb{z}_0\\|$ en escala logarítmica"} />
        </div>
        <ClientOnly minHeight={narrow ? 230 : 360}>
          <LineChart
            series={series}
            x={{ label: en ? 'step k' : 'paso k', domain: [0, K] }}
            y={{ label: '‖z_k‖ / ‖z_0‖', log: true, domain: [0.01, 60] }}
            height={narrow ? 230 : 340}
            marker={k}
            endDots={false}
          />
        </ClientOnly>
      </div>
      </div>
    </Widget>
  );
}
