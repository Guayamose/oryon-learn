import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Polygon,
  Curve,
  TransformedGrid,
  MatrixInput,
  Slider,
  Select,
  Toggle,
  Button,
  Readout,
  Callout,
  Legend,
  LiveTex,
  RichText,
  ControlGroup,
  LineChart,
  useAnimationFrame,
  useNarrow,
  ROLE,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { expm2, mv, tr2, det2m, num, tn, ClientOnly, prefersReducedMotion } from './lib';

/*
  Interactivo 2 de m03-l17: el flujo de e^{tA}.
  Pregunta: ¿qué hace e^{tA} a una figura y por qué el área se multiplica por e^{t·tr A}?
  Una letra F (quiral, para que se vea si se invierte la orientación) se transporta por e^{tA}. El lector elige
  A antisimétrica (rotación), nilpotente (cizalla), diagonal (escalado) o una general, mueve el tiempo y lee el
  área medida con la fórmula del cordón de los vértices frente a e^{t·tr A}: la fórmula de Liouville.
*/

const F: Vec2[] = [
  [0, 0],
  [0.28, 0],
  [0.28, 0.45],
  [0.74, 0.45],
  [0.74, 0.72],
  [0.28, 0.72],
  [0.28, 0.95],
  [0.92, 0.95],
  [0.92, 1.25],
  [0, 1.25],
];
const OFFSET: Vec2 = [0.5, -0.7];
const SCALE = 1.5;
const SHAPE: Vec2[] = F.map((p) => [Math.round((p[0] * SCALE + OFFSET[0]) * 1000) / 1000, Math.round((p[1] * SCALE + OFFSET[1]) * 1000) / 1000] as Vec2);
const TMAX = 3;

const area = (pts: Vec2[]) => {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
};

const PRESETS: Record<string, { label: string; A: Mat2 }> = {
  rot: { label: 'Rotación: A antisimétrica', A: [[0, -1], [1, 0]] },
  shear: { label: 'Cizalla: bloque de Jordan nilpotente', A: [[0, 1], [0, 0]] },
  saddle: { label: 'Silla: diag(1, −1)', A: [[1, 0], [0, -1]] },
  scale: { label: 'Escalado: diag(0.5, 0.25)', A: [[0.5, 0], [0, 0.25]] },
  spiral: { label: 'Espiral hacia fuera', A: [[0.3, -1], [1, 0.3]] },
  jordan: { label: 'Jordan estable: λ = −0.4', A: [[-0.4, 1], [0, -0.4]] },
};

const warp = (pts: Vec2[], E: Mat2): Vec2[] => pts.map((p) => mv(E, p));

export default function MatrixExponentialFlow({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [A, setA] = useState<Mat2>(PRESETS.spiral.A);
  const [preset, setPreset] = useState('spiral');
  const [t, setT] = useState(1.2);
  const [playing, setPlaying] = useState(false);
  const [grid, setGrid] = useState(true);

  const tau = tr2(A);
  const E = useMemo(() => expm2(A, t), [A, t]);
  const detE = det2m(E);
  const shape = useMemo(() => warp(SHAPE, E), [E]);
  const a0 = area(SHAPE);
  const measured = area(shape) / a0;
  const predicted = Math.exp(t * tau);

  const trails = useMemo(() => {
    const idx = [0, 3, 7, 9];
    return idx.map((i) => {
      const n = 48;
      return Array.from({ length: n + 1 }, (_, k) => {
        const q = mv(expm2(A, (t * k) / n), SHAPE[i]);
        return [Math.round(q[0] * 1000) / 1000, Math.round(q[1] * 1000) / 1000] as Vec2;
      });
    });
  }, [A, t]);

  const series = useMemo(() => {
    const N = 40;
    const pts: [number, number][] = [];
    const th: [number, number][] = [];
    for (let i = 0; i <= N; i++) {
      const ti = (TMAX * i) / N;
      pts.push([ti, Math.max(1e-6, area(warp(SHAPE, expm2(A, ti))) / a0)]);
      th.push([ti, Math.exp(ti * tau)]);
    }
    return { pts, th };
  }, [A, tau, a0]);

  useAnimationFrame(
    (_t, dt) => {
      const nx = t + dt * 0.7;
      if (nx >= TMAX) {
        setT(TMAX);
        setPlaying(false);
      } else setT(nx);
    },
    playing,
  );

  const play = () => {
    if (prefersReducedMotion()) return;
    if (t >= TMAX - 0.01) setT(0);
    setPlaying(!playing);
  };

  const yLo = Math.min(0.5, Math.exp(TMAX * tau) * 0.7);
  const yHi = Math.max(2, Math.exp(TMAX * tau) * 1.4);
  const tex = `e^{t\\mat{A}} = \\begin{bmatrix} ${tn(E[0][0])} & ${tn(E[0][1])} \\\\ ${tn(E[1][0])} & ${tn(E[1][1])} \\end{bmatrix}`;

  const status =
    Math.abs(tau) < 1e-9
      ? { tone: 'info' as const, text: (en ? '$\\tr\\mat{A} = 0$: the flow preserves area while deforming the figure (rotation, shear, or stretching in one direction and compression in the other).' : '$\\tr\\mat{A} = 0$: el flujo conserva el área aunque deforme la figura (gira, o la corta y desliza, o la estira en una dirección y la comprime en la otra).') }
      : tau > 0
        ? { tone: 'warn' as const, text: (en ? '$\\tr\\mat{A} > 0$: the flow expands area at a constant rate on a logarithmic scale.' : '$\\tr\\mat{A} > 0$: el flujo dilata el área, a ritmo constante en escala logarítmica.') }
        : { tone: 'good' as const, text: (en ? '$\\tr\\mat{A} < 0$: the flow contracts area at a constant rate on a logarithmic scale.' : '$\\tr\\mat{A} < 0$: el flujo contrae el área, a ritmo constante en escala logarítmica.') };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setPreset('spiral');
        setA(PRESETS.spiral.A);
        setT(1.2);
        setPlaying(false);
        setGrid(true);
      }}
      hint={en ? "Move $t$ or press play. Change $\\mat{A}$ and compare the figure’s area with $e^{t\\,\\tr\\mat{A}}$: they always agree." : "Mueve $t$ o pulsa reproducir. Cambia $\\mat{A}$ y compara el área de la figura con $e^{t\\,\\tr\\mat{A}}$: coinciden siempre."}
      controls={
        <>
          <Select
            label={en ? "Examples" : "Ejemplos"}
            value={preset}
            options={Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: en ? ({ rot: 'Rotation: skew-symmetric A', shear: 'Shear: nilpotent Jordan block', saddle: 'Saddle: diag(1, −1)', scale: 'Scaling: diag(0.5, 0.25)', spiral: 'Outward spiral', jordan: 'Stable Jordan: λ = −0.4' } as Record<string, string>)[k] : v.label }))}
            onChange={(k) => {
              setPreset(k);
              setA(PRESETS[k].A);
              setPlaying(false);
            }}
          />
          <ControlGroup title={en ? "Entries of A" : "Entradas de A"}>
            <ClientOnly minHeight={64}>
              <MatrixInput
                value={A}
                onChange={(m) => {
                  setA(m as Mat2);
                  setPreset('');
                }}
                step={0.05}
                min={-2}
                max={2}
                name="A"
                columnColors={[ROLE.e1, ROLE.e2]}
              />
            </ClientOnly>
          </ControlGroup>
          <Slider label={en ? "Time $t$" : "Tiempo $t$"} value={t} min={0} max={TMAX} step={0.01} onChange={(v) => setT(v)} format={(v) => num(v, 2)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={play}>
              {playing ? (en ? 'Pause' : 'Pausar') : (en ? 'Play' : 'Reproducir')}
            </Button>
          </div>
          <Toggle label={en ? "Transported grid" : "Rejilla transportada"} checked={grid} onChange={setGrid} />
        </>
      }
      readouts={
        <>
          <Readout label="$\tr\mat{A}$" value={num(tau, 2)} />
          <Readout label={en ? "Current / initial area (measured)" : "Área actual / inicial (medida)"} value={num(measured, 4)} emphasis />
          <Readout label="$e^{t\,\tr\mat{A}}$" value={num(predicted, 4)} />
          <Readout label="$\det e^{t\mat{A}}$" value={num(detE, 4)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.05fr) minmax(0, 0.95fr)', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-3.6, 3.6]} y={[-3.6, 3.6]} height={narrow ? 320 : 400} grid={false} ticks={false} ariaLabel={en ? "Letter F transported by the matrix exponential" : "Una letra F transportada por la exponencial de la matriz"}>
            {grid && <TransformedGrid matrix={E} step={1} extent={8} color="var(--viz-1)" opacity={0.25} width={1} highlightAxes />}
            <Curve points={SHAPE} closed color="var(--ink-3)" width={1.25} dashed opacity={0.8} />
            {trails.map((tr, i) => (
              <Curve key={i} points={tr} color={ROLE.w} width={1.5} opacity={0.55} />
            ))}
            <Polygon points={shape} fill={ROLE.u} fillOpacity={0.35} stroke={ROLE.u} width={2.25} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
            <RichText text={en ? "Relative area versus $t$ (logarithmic scale)" : "Área relativa según $t$ (escala logarítmica)"} />
          </div>
          <LineChart
            height={narrow ? 220 : 260}
            marker={t}
            series={[
              { name: en ? 'measured polygon area' : 'área medida del polígono', points: series.pts, color: ROLE.u },
              { name: '$e^{t\\,\\tr\\mat{A}}$ (Liouville)', points: series.th, color: 'var(--ink-2)', dashed: true },
            ]}
            x={{ label: 't', domain: [0, TMAX] }}
            y={{ label: en ? 'area(t) / area(0)' : 'área(t) / área(0)', log: true, domain: [yLo, yHi] }}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1.25rem', alignItems: 'center' }}>
        <Legend
          items={[
            { label: en ? 'figure at time $t$' : 'figura en el instante $t$', color: ROLE.u, kind: 'area' },
            { label: en ? 'initial figure' : 'figura inicial', color: 'var(--ink-3)', kind: 'dash' },
            { label: en ? 'paths of four vertices' : 'trayectorias de cuatro vértices', color: ROLE.w, kind: 'line' },
          ]}
        />
        <LiveTex tex={tex} />
      </div>
    </Widget>
  );
}
