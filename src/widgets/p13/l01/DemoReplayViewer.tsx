import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Segment,
  Segmented,
  Select,
  Toggle,
  Readout,
  Legend,
  Callout,
  RichText,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  useThemeTokens,
  num,
  pct,
  type Vec2,
} from '@/widgets/kit';
import { DATA, PUSHT_SCRIPTED_FINAL } from './data';
import { AGENT_R, ARENA, GOAL_POSE, coverage, placeT, svgPoints, type PushEpisode } from './lib';

/*
  Interactivo 1 de p13-l01: reproducir demostraciones.
  Pregunta: ¿en qué se parecen y en qué se diferencian las demostraciones humanas y las de un experto programado?
  Empuje en T: seis episodios humanos del conjunto lerobot/pusht_keypoints (206 demostraciones de Chi et al.,
  grabadas en el Push-T de Pymunk) y seis del experto programado del laboratorio (Push-T en MuJoCo con la misma geometría,
  meta y unidades), reproducidos paso a paso con estado, acción, cobertura y la imagen de 96 × 96 reconstruida a
  partir del estado. ALOHA: las órdenes articulares de 10 + 10 episodios de transferencia del cubo, humanos y
  programados, en el mismo simulador (lerobot/aloha_sim_transfer_cube_human y _scripted).
*/

type Task = 'pusht' | 'aloha';
type Source = 'human' | 'scripted';
type Joint = 'rg' | 'lg' | 'rw' | 're';

const COLOR: Record<Source, string> = { human: 'var(--viz-2)', scripted: 'var(--viz-1)' };
const NAME: Record<Source, string> = { human: 'humanas', scripted: 'programadas' };
const NAME_EN: Record<Source, string> = { human: 'human', scripted: 'scripted' };
// Medido sobre los conjuntos completos (206 humanas de lerobot/pusht_keypoints, 40 programadas de la ejecución corta)
const FINAL_NOTE: Record<Source, string> = {
  human: 'Cobertura en la última observación: **0.85 de media**, máximo 0.92; ninguna llega al umbral de 0.95.',
  scripted: 'Las 40 terminan en cuanto la cobertura cruza el umbral de 0.95.',
};
const FINAL_NOTE_EN: Record<Source, string> = {
  human: 'Coverage at the last observation: **0.85 on average**, maximum 0.92; none reach the 0.95 threshold.',
  scripted: 'All 40 finish as soon as coverage crosses the 0.95 threshold.',
};
const JOINTS: { value: Joint; label: string; unit: string; domain: [number, number] }[] = [
  { value: 'rg', label: 'Pinza derecha', unit: '', domain: [-0.05, 1.25] },
  { value: 'lg', label: 'Pinza izquierda', unit: '', domain: [-0.05, 1.25] },
  { value: 'rw', label: 'Cintura derecha (rad)', unit: 'rad', domain: [-0.6, 0.6] },
  { value: 're', label: 'Codo derecho (rad)', unit: 'rad', domain: [0.4, 1.8] },
];
const ALOHA_DT = 4 / 50; // una muestra cada cuatro pasos de 50 Hz

const r1 = (v: number) => Math.round(v * 10) / 10;

interface Frame {
  pose: number[];
  agent: number[];
  action: number[] | null; // null en el estado final, cuando ya no se decide nada
}

function Arena({ ep, k, f, overlay, src, all, en }: { ep: PushEpisode; k: number; f: Frame; overlay: boolean; src: Source; all: PushEpisode[]; en: boolean }) {
  const goal = placeT(GOAL_POSE);
  const block = placeT(f.pose);
  const trail = [...ep.agent.slice(0, Math.min(k + 1, ep.agent.length)), ...(k >= ep.agent.length ? [f.agent] : [])].map(([x, y]) => [x, y] as Vec2);
  const a = f.action;
  const g = f.agent;
  return (
    <svg viewBox={`0 0 ${ARENA} ${ARENA}`} role="img" aria-label={en ? 'T-pushing table viewed from above' : 'Mesa del empuje en T vista desde arriba'} style={{ width: '100%', height: 'auto', display: 'block', background: 'var(--surface-sunken)', borderRadius: 8 }}>
      <polygon points={svgPoints(goal)} fill="var(--viz-3)" fillOpacity={0.22} stroke="var(--viz-3)" strokeWidth={2} strokeDasharray="7 5" />
      {overlay &&
        all.map((e, i) => (
          <polyline key={i} points={svgPoints(e.agent.map(([x, y]) => [x, y] as Vec2))} fill="none" stroke={COLOR[src]} strokeWidth={2} strokeOpacity={0.35} strokeLinejoin="round" />
        ))}
      {!overlay && <polygon points={svgPoints(placeT(ep.pose[0]))} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="3 4" />}
      <polygon points={svgPoints(block)} fill={COLOR[src]} fillOpacity={0.55} stroke={COLOR[src]} strokeWidth={2.5} strokeLinejoin="round" />
      <polyline points={svgPoints(trail)} fill="none" stroke="var(--ink-2)" strokeWidth={2} strokeOpacity={0.7} strokeLinejoin="round" />
      {a && <line x1={r1(g[0])} y1={r1(g[1])} x2={r1(a[0])} y2={r1(a[1])} stroke="var(--viz-8)" strokeWidth={2} />}
      <circle cx={r1(g[0])} cy={r1(g[1])} r={AGENT_R} fill="var(--ink-2)" fillOpacity={0.85} stroke="var(--viz-surface)" strokeWidth={2} />
      {a && (
        <g stroke="var(--viz-8)" strokeWidth={3} strokeLinecap="round">
          <line x1={r1(a[0] - 7)} y1={r1(a[1] - 7)} x2={r1(a[0] + 7)} y2={r1(a[1] + 7)} />
          <line x1={r1(a[0] - 7)} y1={r1(a[1] + 7)} x2={r1(a[0] + 7)} y2={r1(a[1] - 7)} />
        </g>
      )}
    </svg>
  );
}

/** Imagen de 96 × 96 que recibiría una política, reconstruida a partir del estado registrado. */
function Camera({ f, src, en }: { f: Frame; src: Source; en: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const tok = useThemeTokens();
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const s = 96 / ARENA;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = tok.surface;
    ctx.fillRect(0, 0, 96, 96);
    const poly = (pts: Vec2[], color: string, alpha: number) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * s, y * s) : ctx.moveTo(x * s, y * s)));
      ctx.closePath();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.fill();
      ctx.globalAlpha = 1;
    };
    poly(placeT(GOAL_POSE), tok.viz[2], 0.45);
    poly(placeT(f.pose), src === 'human' ? tok.viz[1] : tok.viz[0], 0.85);
    ctx.beginPath();
    ctx.arc(f.agent[0] * s, f.agent[1] * s, AGENT_R * s, 0, 2 * Math.PI);
    ctx.fillStyle = tok.ink2;
    ctx.fill();
  }, [f, src, tok]);
  return (
    <figure style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
      <canvas ref={ref} width={96} height={96} style={{ width: 96, height: 96, imageRendering: 'pixelated', borderRadius: 4, border: '1px solid var(--line)' }} />
      <figcaption style={{ fontSize: '0.74rem', color: 'var(--ink-3)', lineHeight: 1.35 }}>
        {en ? '96 × 96 px observation like gym-pusht, reconstructed from recorded state (without textures or shadows).' : 'Observación de 96 × 96 px como la de gym-pusht, reconstruida a partir del estado registrado (sin texturas ni sombras).'}
      </figcaption>
    </figure>
  );
}

function PushTView({ en }: { en: boolean }) {
  const [src, setSrc] = useState<Source>('human');
  const [idx, setIdx] = useState(0);
  const [overlay, setOverlay] = useState(false);
  const narrow = useNarrow();
  const eps = DATA.pusht[src];
  const i = Math.min(idx, eps.length - 1);
  const ep = eps[i];
  const T = ep.action.length;
  // en las programadas se añade el estado que deja la última acción (el que cruza el umbral)
  const fin = src === 'scripted' ? PUSHT_SCRIPTED_FINAL[i] : undefined;
  const F = T + (fin ? 1 : 0);
  const stepper = useStepper(F, { interval: 100 });
  const k = Math.min(stepper.step, F - 1);
  const f: Frame = k < T ? { pose: ep.pose[k], agent: ep.agent[k], action: ep.action[k] } : { pose: fin!.pose, agent: fin!.agent, action: null };

  const covs = useMemo(() => [...ep.pose, ...(fin ? [fin.pose] : [])].map((p) => coverage(p)), [ep, fin]);
  const speeds = useMemo(() => ep.action.map((a, j) => (j === 0 ? 0 : Math.hypot(a[0] - ep.action[j - 1][0], a[1] - ep.action[j - 1][1]))), [ep]);
  const st = DATA.pusht.stats[src];
  const pose = f.pose;
  const ang = (((pose[2] + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  const lead = f.action ? Math.hypot(f.action[0] - f.agent[0], f.action[1] - f.agent[1]) : null;
  const pauses = speeds.slice(1).filter((v) => v < 1).length / Math.max(1, T - 1);

  return (
    <Widget
      layout="side"
      onReset={() => {
        setSrc('human');
        setIdx(0);
        setOverlay(false);
        stepper.reset();
      }}
      hint={en ? 'Choose source and episode and press play (10 Hz, as recorded). The red cross is the action: the target position commanded to the pusher at that step. For scripted runs, the last frame is the state after the last action, which crosses the threshold; the dataset saves only observations before each action.' : 'Elige la fuente y el episodio y pulsa reproducir (10 Hz, como se grabó). La cruz roja es la acción: la posición objetivo que se ordena al empujador en ese paso. En las programadas, el último fotograma es el estado que deja la última acción, el que cruza el umbral; el conjunto solo guarda las observaciones previas a cada acción.'}
      controls={
        <>
          <Segmented<Source>
            label={en ? 'Source' : 'Fuente'}
            value={src}
            onChange={(v) => {
              setSrc(v);
              stepper.reset();
            }}
            options={[
              { value: 'human', label: en ? 'Human' : 'Humanas' },
              { value: 'scripted', label: en ? 'Scripted' : 'Programadas' },
            ]}
          />
          <Segmented<string>
            label={en ? 'Episode' : 'Episodio'}
            value={String(idx)}
            onChange={(v) => {
              setIdx(Number(v));
              stepper.reset();
            }}
            options={eps.map((_, i) => ({ value: String(i), label: String(i + 1) }))}
          />
          <Toggle label={en ? 'Overlay trajectories of all six episodes' : 'Superponer las trayectorias de los seis episodios'} checked={overlay} onChange={setOverlay} color={COLOR[src]} />
          <Camera f={f} src={src} en={en} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Step' : 'Paso'} value={f.action ? `${k} / ${T - 1}` : `final (${en ? 'after' : 'tras'} ${T - 1})`} />
          <Readout label={en ? 'Pusher (px)' : 'Empujador (px)'} value={`(${num(f.agent[0], 0)}, ${num(f.agent[1], 0)})`} />
          <Readout label="T: x, y (px), θ" value={`(${num(pose[0], 0)}, ${num(pose[1], 0)}, ${num(ang, 2)})`} />
          <Readout label={en ? 'Action (px)' : 'Acción (px)'} value={f.action ? `(${num(f.action[0], 0)}, ${num(f.action[1], 0)})` : (en ? 'none (end)' : 'ninguna (fin)')} color="var(--viz-8)" />
          <Readout label={en ? 'Action − pusher' : 'Acción − empujador'} value={lead === null ? (en ? 'not applicable' : 'no aplica') : `${num(lead, 1)} px`} />
          <Readout label={en ? 'Coverage' : 'Cobertura'} value={pct(covs[k], 1)} emphasis />
          <Readout label={en ? 'Still action (episode)' : 'Acción quieta (episodio)'} value={pct(pauses, 0)} />
          <Callout tone="info">
            <RichText
              text={en ? `**All ${NAME_EN[src]}** (${st.n} episodes): ${num(st.T_mean, 0)} ± ${num(st.T_sd, 0)} steps, pusher path ${num(st.path_mean, 0)} ± ${num(st.path_sd, 0)} px, still action on ${pct(st.pause_mean, 0)} of steps. ${FINAL_NOTE_EN[src]}` : `**Todas las ${NAME[src]}** (${st.n} episodios): ${num(st.T_mean, 0)} ± ${num(st.T_sd, 0)} pasos, recorrido del empujador ${num(st.path_mean, 0)} ± ${num(st.path_sd, 0)} px, acción quieta en el ${pct(st.pause_mean, 0)} de los pasos. ${FINAL_NOTE[src]}`}
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.5rem' }}>
        <div style={{ maxWidth: narrow ? '100%' : 440, width: '100%', margin: '0 auto' }}>
          <Arena ep={ep} k={k} f={f} overlay={overlay} src={src} all={eps} en={en} />
        </div>
        <Player stepper={stepper} label={(s) => `${num(Math.min(s, F - 1) / 10, 1)} s`} />
        <LineChart
          height={narrow ? 170 : 180}
          marker={k / 10}
          series={[
            { name: en ? 'coverage' : 'cobertura', points: covs.map((c, j) => [j / 10, c] as [number, number]), color: COLOR[src] },
            { name: en ? 'gym-pusht success threshold (0.95)' : 'umbral de éxito de gym-pusht (0.95)', points: [[0, 0.95], [Math.max(1, (F - 1) / 10), 0.95]], color: 'var(--ink-3)', dashed: true },
          ]}
          x={{ label: 't (s)', domain: [0, Math.max(1, (F - 1) / 10)] }}
          y={{ label: en ? 'coverage' : 'cobertura', domain: [0, 1] }}
          endDots={false}
        />
        <Legend
          items={[
            { label: en ? 'target' : 'meta', color: 'var(--viz-3)', kind: 'area' },
            { label: `T (${en ? NAME_EN[src] : NAME[src]})`, color: COLOR[src], kind: 'area' },
            { label: en ? 'pusher and trail' : 'empujador y su rastro', color: 'var(--ink-2)', kind: 'dot' },
            { label: en ? 'action (pusher target)' : 'acción (objetivo del empujador)', color: 'var(--viz-8)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}

function AlohaView({ en }: { en: boolean }) {
  const [joint, setJoint] = useState<Joint>('rg');
  const [show, setShow] = useState<{ human: boolean; scripted: boolean }>({ human: true, scripted: true });
  const narrow = useNarrow();
  const spec = JOINTS.find((j) => j.value === joint)!;
  const S = DATA.aloha.stats;
  const curves = (src: Source) => DATA.aloha[src].map((e) => e[joint].map((v, i) => [i * ALOHA_DT, v] as Vec2));
  const grasp = (src: Source): Vec2[] => [
    [S[src].grasp_min, 0],
    [S[src].grasp_max, 0],
  ];
  return (
    <Widget
      layout="side"
      onReset={() => {
        setJoint('rg');
        setShow({ human: true, scripted: true });
      }}
      hint={en ? 'Each curve is one joint command over a cube-transfer episode (8 s at 50 Hz). Compare the spread of human and scripted examples.' : 'Cada curva es la orden de una articulación a lo largo de un episodio de transferencia del cubo (8 s a 50 Hz). Compara el abanico de las humanas con las programadas.'}
      controls={
        <>
          <Select<Joint> label={en ? 'Action component' : 'Componente de la acción'} value={joint} options={JOINTS.map((j, i) => ({ value: j.value, label: en ? ['Right gripper', 'Left gripper', 'Right waist (rad)', 'Right elbow (rad)'][i] : j.label }))} onChange={setJoint} />
          <Toggle label={en ? 'Human (10 of 50)' : 'Humanas (10 de 50)'} checked={show.human} onChange={(v) => setShow((s) => ({ ...s, human: v }))} color={COLOR.human} />
          <Toggle label={en ? 'Scripted (10 of 50)' : 'Programadas (10 de 50)'} checked={show.scripted} onChange={(v) => setShow((s) => ({ ...s, scripted: v }))} color={COLOR.scripted} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Grasp, human' : 'Agarre, humanas'} value={`${num(S.human.grasp_mean, 2)} ± ${num(S.human.grasp_sd, 2)} s`} color={COLOR.human} />
          <Readout label={en ? 'Human range' : 'Rango humano'} value={`${num(S.human.grasp_min, 2)} ${en ? 'to' : 'a'} ${num(S.human.grasp_max, 2)} s`} color={COLOR.human} />
          <Readout label={en ? 'Grasp, scripted' : 'Agarre, programadas'} value={`${num(S.scripted.grasp_mean, 2)} ± ${num(Math.abs(S.scripted.grasp_sd), 2)} s`} color={COLOR.scripted} />
          <Readout label={en ? 'Steps with still action (human / scripted)' : 'Pasos con la acción quieta (hum. / prog.)'} value={`${pct(S.human.still, 1)} / ${pct(S.scripted.still, 1)}`} />
          <Callout tone="info">
            <RichText text={en ? 'The scripted expert is a deterministic function of initial state: its 50 episodes close the gripper at the same instant. Human grasp times span almost three seconds. This marginal variation can reflect different observations or actions; without conditioning on the observation, it does not establish multiple valid actions for the same state.' : 'El experto programado es una función determinista del estado inicial: sus 50 episodios cierran la pinza en el mismo instante. Los instantes de agarre humanos abarcan casi tres segundos. Esa variación marginal puede reflejar distintas observaciones o acciones; sin condicionar por la observación, no demuestra varias acciones válidas para un mismo estado.'} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <Plot x={[0, 8]} y={spec.domain} equal={false} height={narrow ? 240 : 300} grid="major" xLabel="t (s)" yLabel={spec.unit ? `${en ? 'command' : 'orden'} (${spec.unit})` : (en ? 'opening (0 closed, 1 open)' : 'apertura (0 cerrada, 1 abierta)')} margin={{ left: 46, bottom: 34, top: 10, right: 10 }} xStep={1} ariaLabel={en ? 'Joint commands from human and scripted episodes' : 'Órdenes articulares de los episodios humanos y programados'}>
          {show.human && curves('human').map((c, i) => <Curve key={`h${i}`} points={c} color={COLOR.human} width={1.6} opacity={0.6} />)}
          {show.scripted && curves('scripted').map((c, i) => <Curve key={`s${i}`} points={c} color={COLOR.scripted} width={1.6} opacity={0.7} dashed />)}
          {joint === 'rg' && show.human && <Segment from={[grasp('human')[0][0], spec.domain[0] + 0.03]} to={[grasp('human')[1][0], spec.domain[0] + 0.03]} color={COLOR.human} width={5} opacity={0.6} />}
        </Plot>
        <div style={{ marginTop: '0.35rem' }}>
          <Legend
            items={[
              { label: en ? 'human (leader-follower teleoperation in simulation)' : 'humanas (teleoperación líder-seguidor en simulación)', color: COLOR.human, kind: 'line' },
              { label: en ? 'scripted (waypoint expert)' : 'programadas (experto por puntos de paso)', color: COLOR.scripted, kind: 'dash' },
              ...(joint === 'rg' ? [{ label: en ? 'human grasp-time range' : 'rango de instantes de agarre humanos', color: COLOR.human, kind: 'area' as const }] : []),
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}

export default function DemoReplayViewer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [task, setTask] = useState<Task>('pusht');
  return (
    <div>
      <div style={{ marginBottom: '0.6rem' }}>
        <Segmented<Task>
          label={en ? 'Task' : 'Tarea'}
          value={task}
          onChange={setTask}
          options={[
            { value: 'pusht', label: en ? 'T pushing' : 'Empuje en T' },
            { value: 'aloha', label: en ? 'ALOHA: cube transfer' : 'ALOHA: transferir el cubo' },
          ]}
        />
      </div>
      {task === 'pusht' ? <PushTView en={en} /> : <AlohaView en={en} />}
    </div>
  );
}
