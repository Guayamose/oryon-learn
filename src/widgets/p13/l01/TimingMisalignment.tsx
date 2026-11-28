import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Segment,
  Slider,
  Segmented,
  Readout,
  Legend,
  Callout,
  RichText,
  LineChart,
  usePlot,
  useNarrow,
  num,
  type Vec2,
} from '@/widgets/kit';
import { r2 } from '@/widgets/kit';
import { simulateAlignment, H, K_GAIN, RHO } from './lib';

/*
  Interactivo 2 de p13-l01: desalinear observaciones y acciones.
  Pregunta: ¿qué aprende una política si cada acción se empareja con una imagen tomada en otro instante?
  Un experto proporcional (a = k·e, k = 6 s⁻¹, control a 10 Hz) sigue una consigna a saltos. Una cámara a otra
  frecuencia y con un desfase en sus marcas de tiempo proporciona las observaciones; el grabador empareja cada
  acción con el último fotograma cuya marca no supera el instante de la acción. Se ajusta la ganancia por mínimos
  cuadrados y se despliega la política aprendida, que ya recibe el estado en su instante correcto.
*/

const C_TRUE = 'var(--ink-2)';
const C_CAM = 'var(--viz-3)';
const C_FIT = 'var(--viz-8)';
const C_GOAL = 'var(--ink-3)';

type Preset = 'ok' | 'future' | 'slow' | 'late';
const PRESETS: Record<Preset, { tau: number; fps: number }> = {
  ok: { tau: 0, fps: 30 },
  future: { tau: -100, fps: 30 },
  slow: { tau: 0, fps: 5 },
  late: { tau: 150, fps: 30 },
};

function Dots({ pts, color, r = 3 }: { pts: Vec2[]; color: string; r?: number }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.map((p, i) => (
        <circle key={i} cx={r2(sx(p[0]))} cy={r2(sy(p[1]))} r={r} fill={color} fillOpacity={0.75} stroke="var(--viz-surface)" strokeWidth={0.75} />
      ))}
    </g>
  );
}

export default function TimingMisalignment({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [tau, setTau] = useState(-100);
  const [fps, setFps] = useState(30);
  const narrow = useNarrow();
  const sim = useMemo(() => simulateAlignment(tau / 1000, fps), [tau, fps]);

  const preset = (Object.keys(PRESETS) as Preset[]).find((p) => PRESETS[p].tau === tau && PRESETS[p].fps === fps);
  const wh = sim.w * H;
  const pole = 1 - wh;
  const verdict =
    Math.abs(pole) >= 1
      ? { tone: 'warn' as const, text: en ? `Pole $1 - wh = ${num(pole, 2)}$: the learned policy is **unstable** although the expert was not.` : `Polo $1 - wh = ${num(pole, 2)}$: la política aprendida es **inestable** aunque el experto no lo era.` }
      : pole < 0
        ? { tone: 'warn' as const, text: en ? `Pole $1 - wh = ${num(pole, 2)} < 0$: the learned policy **overshoots and oscillates** around the setpoint.` : `Polo $1 - wh = ${num(pole, 2)} < 0$: la política aprendida **sobrepasa y oscila** alrededor de la consigna.` }
        : sim.w < 0.85 * K_GAIN
          ? { tone: 'info' as const, text: en ? 'Underestimated gain: the learned policy converges, but **more slowly** than the expert.' : 'Ganancia infraestimada: la política aprendida converge, pero **más despacio** que el experto.' }
          : { tone: 'good' as const, text: en ? 'Learned gain is close to the expert: pairing preserves the relationship between what was seen and what was done.' : 'Ganancia aprendida próxima a la del experto: el emparejamiento conserva la relación entre lo que se vio y lo que se hizo.' };

  // ventana temporal de la figura superior
  const T0 = 0;
  const T1 = narrow ? 3 : 4.5;
  const traj: Vec2[] = sim.trajectory.filter((p) => p[0] >= T0 && p[0] <= T1);
  const goal: Vec2[] = sim.goalSteps.filter((p) => p[0] <= T1);
  const pairs = sim.pairs.filter((p) => p.t <= T1);

  const scatter: Vec2[] = sim.pairs.map((p) => [p.o, p.a]);
  const oMax = Math.max(...scatter.map((p) => Math.abs(p[0])), 1);
  const aMax = Math.max(...scatter.map((p) => Math.abs(p[1])), 1);
  const ext = 1.1 * Math.max(oMax, aMax / K_GAIN);

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setTau(-100);
        setFps(30);
      }}
      hint={en ? 'Change camera timestamp offset and frequency. Inspect which frame each action receives (thin lines), the fitted regression gain, and learned policy behavior.' : 'Mueve el desfase de las marcas de la cámara y su frecuencia. Mira qué fotograma recibe cada acción (líneas finas), la ganancia que ajusta la regresión y cómo se comporta la política aprendida.'}
      controls={
        <>
          <Segmented<Preset | 'custom'>
            label={en ? 'Cases' : 'Casos'}
            value={preset ?? 'custom'}
            onChange={(v) => {
              if (v === 'custom') return;
              setTau(PRESETS[v].tau);
              setFps(PRESETS[v].fps);
            }}
            options={[
              { value: 'ok', label: en ? 'Aligned' : 'Alineado' },
              { value: 'future', label: en ? 'Later image' : 'Imagen posterior' },
              { value: 'late', label: en ? 'Delayed image' : 'Imagen atrasada' },
              { value: 'slow', label: en ? 'Camera at 5 Hz' : 'Cámara a 5 Hz' },
            ]}
          />
          <Slider label={en ? "Camera timestamp offset $\\tau$ (ms)" : "Desfase de las marcas de la cámara $\\tau$ (ms)"} value={tau} min={-110} max={250} step={10} onChange={setTau} format={(v) => num(v, 0)} color={C_CAM} />
          <Slider label={en ? 'Camera frequency (Hz)' : 'Frecuencia de la cámara (Hz)'} value={fps} min={5} max={60} step={1} onChange={setFps} format={(v) => num(v, 0)} color={C_CAM} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Mean age of paired image' : 'Antigüedad media de la imagen emparejada'} value={`${num(sim.meanLag * 1000, 0)} ms`} />
          <Readout label={en ? 'Learned gain $w / k$' : 'Ganancia aprendida $w / k$'} value={num(sim.w / K_GAIN, 3)} emphasis />
          <Readout label={en ? 'Closed-loop pole $1 - wh$ (expert: $0.40$)' : 'Polo en lazo cerrado $1 - wh$ (experto: $0.40$)'} value={num(pole, 2)} />
          <Readout label={en ? 'Learned policy separation from expert (cm, RMS)' : 'Separación de la política aprendida respecto al experto (cm, media cuadrática)'} value={num(sim.rmseGap, 2)} />
          <Readout label={en ? 'Setpoint tracking error (cm): learned / expert' : 'Error de seguimiento de la consigna (cm): aprendida / experto'} value={`${num(sim.rmseLearned, 2)} / ${num(sim.rmseExpert, 2)}`} />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', margin: '0 0 0.2rem' }}>
          {en ? 'Expert trajectory, camera frames, and pairing with each action' : 'Trayectoria del experto, fotogramas de la cámara y emparejamiento con cada acción'}
        </div>
        <Plot x={[T0, T1]} y={[-9.5, 9.5]} equal={false} height={narrow ? 190 : 210} grid="major" xLabel="t (s)" yLabel="x (cm)" margin={{ left: 40, bottom: 34, top: 8, right: 10 }} xStep={0.5} yStep={4} ariaLabel={en ? 'Expert trajectory and paired frames' : 'Trayectoria del experto y fotogramas emparejados'}>
          <Curve points={goal} color={C_GOAL} width={1.5} dashed />
          <Curve points={traj} color={C_TRUE} width={2} />
          {pairs.map((p, i) => (
            <Segment key={i} from={[p.t, p.xAtAction]} to={[p.s, p.xSeen]} color={C_FIT} width={1} opacity={0.65} />
          ))}
          <Dots pts={sim.frames.filter((f) => f[0] <= T1)} color={C_CAM} r={2.6} />
          <Dots pts={pairs.map((p) => [p.t, p.xAtAction] as Vec2)} color={C_TRUE} r={2.2} />
        </Plot>
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.85fr) minmax(0, 1.15fr)',
          gap: '0.75rem',
          marginTop: '0.6rem',
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', margin: '0 0 0.2rem' }}>
            <RichText text={en ? 'Pairs (observed error $e$, action $a$) and fit' : 'Pares (error observado $e$, acción $a$) y ajuste'} />
          </div>
          <Plot x={[-ext, ext]} y={[-ext * K_GAIN, ext * K_GAIN]} equal={false} height={narrow ? 200 : 230} grid="major" xLabel="e (cm)" yLabel="a (cm/s)" margin={{ left: 44, bottom: 34, top: 8, right: 10 }} ariaLabel={en ? 'Scatter plot of pairs and fitted lines' : 'Diagrama de dispersión de pares y rectas ajustadas'}>
            <Dots pts={scatter} color={C_CAM} r={2.4} />
            <Segment from={[-ext, -ext * K_GAIN]} to={[ext, ext * K_GAIN]} color={C_TRUE} width={1.75} dashed />
            <Segment from={[-ext, -ext * sim.w]} to={[ext, ext * sim.w]} color={C_FIT} width={2.25} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', margin: '0 0 0.2rem' }}>{en ? 'Rollout: expert versus learned policy' : 'Despliegue: experto frente a política aprendida'}</div>
          <LineChart
            height={narrow ? 200 : 230}
            series={[
              { name: en ? 'setpoint' : 'consigna', points: sim.goalSteps.filter((p) => p[0] <= 6), color: C_GOAL, dashed: true },
              { name: en ? 'expert' : 'experto', points: sim.rollExpert.filter((p) => p[0] <= 6), color: C_TRUE },
              { name: en ? 'learned' : 'aprendida', points: sim.rollLearned.filter((p) => p[0] <= 6), color: C_FIT },
            ]}
            x={{ label: 't (s)', domain: [0, 6] }}
            y={{ label: 'x (cm)', domain: [-12, 12] }}
            endDots={false}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'expert $x(t)$' : 'experto $x(t)$', color: C_TRUE, kind: 'line' },
            { label: en ? 'setpoint' : 'consigna', color: C_GOAL, kind: 'dash' },
            { label: en ? 'camera frames' : 'fotogramas de la cámara', color: C_CAM, kind: 'dot' },
            { label: en ? 'pairing and fitted gain $w$' : 'emparejamiento y ganancia ajustada $w$', color: C_FIT, kind: 'line' },
            { label: `${en ? 'expert gain' : 'ganancia del experto'} $k = ${K_GAIN}$`, color: C_TRUE, kind: 'dash' },
          ]}
        />
      </div>
      <div style={{ fontSize: '0.78rem', color: 'var(--ink-3)', marginTop: '0.3rem' }}>
        <RichText text={en ? `Control at ${num(1 / H, 0)} Hz with $kh = ${num(K_GAIN * H, 1)}$, that is, $\\rho = 1 - kh = ${num(RHO, 1)}$. If the paired image is exactly $\\Delta$ steps behind, each pair in a constant-setpoint segment satisfies $a = k\\rho^{\\Delta} e$, and regression gives $w = k\\rho^{\\Delta}$ ($\\Delta < 0$ if the image follows the action).` : `Control a ${num(1 / H, 0)} Hz con $kh = ${num(K_GAIN * H, 1)}$, es decir, $\\rho = 1 - kh = ${num(RHO, 1)}$. Si la imagen emparejada va exactamente $\\Delta$ pasos por detrás, cada par de un tramo de consigna constante cumple $a = k\\rho^{\\Delta} e$, y la regresión da $w = k\\rho^{\\Delta}$ ($\\Delta < 0$ si la imagen es posterior a la acción).`} />
      </div>
    </Widget>
  );
}
