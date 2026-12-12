import type { Locale } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { Widget, Select, Segmented, Slider, Readout, Button, num, r2 } from '@/widgets/kit';
import recorded from './traces.json';
import manifest from './render_manifest.json';
import hopperZero from './Hopper-v5-zero.jpg?url';
import hopperRandom from './Hopper-v5-random.jpg?url';
import cheetahZero from './HalfCheetah-v5-zero.jpg?url';
import cheetahRandom from './HalfCheetah-v5-random.jpg?url';
import walkerZero from './Walker2d-v5-zero.jpg?url';
import walkerRandom from './Walker2d-v5-random.jpg?url';
import antZero from './Ant-v5-zero.jpg?url';
import antRandom from './Ant-v5-random.jpg?url';

type Environment = 'Hopper-v5' | 'HalfCheetah-v5' | 'Walker2d-v5' | 'Ant-v5';
type Policy = 'zero' | 'random';
type Frame = { step: number; reward: number; qpos: number[]; reward_parts: Record<string, number>; terminated: boolean; truncated: boolean };
type Joint = { name: string; type: number; qpos_address: number };
type Trace = { seed: number; joints: Joint[]; frames: Frame[] };
type Data = Record<Environment, Record<Policy, Trace>>;
const DATA = recorded as Data;
const ENVIRONMENTS: Environment[] = ['Hopper-v5', 'HalfCheetah-v5', 'Walker2d-v5', 'Ant-v5'];
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-7)'];
const DASHES = [undefined, '8 3', '2 3', '8 3 2 3', '12 3 2 3 2 3'];
const IMAGES: Record<Environment, Record<Policy, string>> = {
  'Hopper-v5': { zero: hopperZero, random: hopperRandom },
  'HalfCheetah-v5': { zero: cheetahZero, random: cheetahRandom },
  'Walker2d-v5': { zero: walkerZero, random: walkerRandom },
  'Ant-v5': { zero: antZero, random: antRandom },
};

const PART_NAMES: Record<string, string> = { reward_forward: 'avance', reward_ctrl: 'control', reward_survive: 'salud', reward_contact: 'contacto' };
const EN_PART_NAMES: Record<string, string> = { reward_forward: 'forward', reward_ctrl: 'control', reward_survive: 'healthy', reward_contact: 'contact' };
const partName = (key: string, locale: Locale) => (locale === 'en' ? EN_PART_NAMES : PART_NAMES)[key] || key;

/** Todas las coordenadas provienen de la grabación; no se interpola el estado. */
function TracePlot({ frames, series, selected, title, locale }: {
  frames: Frame[];
  series: { name: string; color: string; values: number[] }[];
  selected: number;
  title: string;
  locale: Locale;
}) {
  const values = series.flatMap(s => s.values);
  const rawMin = Math.min(...values), rawMax = Math.max(...values);
  const padding = Math.max((rawMax - rawMin) * 0.08, 0.01);
  const low = rawMin - padding, high = rawMax + padding;
  const left = 58, right = 424, top = 16, bottom = 150;
  const x = (i: number) => r2(left + (right - left) * i / Math.max(1, frames.length - 1));
  const y = (v: number) => r2(bottom - (bottom - top) * (v - low) / (high - low));
  return <div style={{ minWidth: 0 }}>
    <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0.7rem 0 0.2rem' }}>{title}</div>
    <svg viewBox="0 0 440 180" role="img" aria-label={title} style={{ width: '100%', display: 'block' }}>
      {[low, (low + high) / 2, high].map(v => <g key={v}>
        <line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke="var(--viz-grid)" />
        <text x={left - 6} y={y(v) + 4} textAnchor="end" fill="var(--ink-2)" fontSize="11">{num(v, 2)}</text>
      </g>)}
      <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--viz-axis)" />
      {series.map((s, index) => <path key={s.name} d={s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join(' ')} fill="none" stroke={s.color} strokeWidth="1.8" strokeDasharray={DASHES[index]} />)}
      <line x1={x(selected)} x2={x(selected)} y1={top} y2={bottom} stroke="var(--ink-2)" strokeDasharray="4 3" />
      {series.map(s => <circle key={s.name} cx={x(selected)} cy={y(s.values[selected])} r="3.5" fill={s.color} stroke="var(--surface)" strokeWidth="1" />)}
      <text x={left} y="169" fill="var(--ink-2)" fontSize="11">{locale === 'en' ? 'step 1' : 'paso 1'}</text>
      <text x={right} y="169" textAnchor="end" fill="var(--ink-2)" fontSize="11">{locale === 'en' ? 'end:' : 'fin:'} {frames.length}</text>
    </svg>
  </div>;
}

export default function EnvExplorer({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [env, setEnv] = useState<Environment>('Hopper-v5');
  const [policy, setPolicy] = useState<Policy>('zero');
  const [step, setStep] = useState(1);
  const [jointIndex, setJointIndex] = useState('0');
  const [playing, setPlaying] = useState(false);
  const [imagesReady, setImagesReady] = useState(false);
  useEffect(() => { setImagesReady(true); }, []);
  const trace = DATA[env][policy];
  const frames = trace.frames;
  const current = frames[Math.min(step, frames.length) - 1];
  // mjJNT_HINGE = 3; su coordenada qpos es un ángulo en radianes.
  const joints = trace.joints.filter(j => j.type === 3);
  const joint = joints[Number(jointIndex)] || joints[0];
  const parts = Object.keys(current.reward_parts);
  const rewardSeries = [
    { name: 'total', color: COLORS[0], values: frames.map(f => f.reward) },
    ...parts.map((part, i) => ({ name: partName(part, locale), color: COLORS[(i + 1) % COLORS.length], values: frames.map(f => f.reward_parts[part]) })),
  ];
  const last = frames[frames.length - 1];
  const ending = last.terminated && last.truncated ? (en ? "termination and truncation" : "terminación y truncamiento") : last.terminated ? (en ? "termination" : "terminación") : last.truncated ? (en ? "truncation" : "truncamiento") : (en ? "no end signal" : "sin señal de fin");
  const capturedSteps = manifest[env][policy].steps;
  const imageIndex = capturedSteps.reduce((best, value, i) => Math.abs(value - current.step) < Math.abs(capturedSteps[best] - current.step) ? i : best, 0);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setStep(previous => {
        const next = capturedSteps.find(s => s > previous);
        if (next === undefined) { setPlaying(false); return previous; }
        return next;
      });
    }, 200);
    return () => window.clearInterval(timer);
  }, [playing, env, policy]);
  const reset = () => { setEnv('Hopper-v5'); setPolicy('zero'); setStep(1); setJointIndex('0'); setPlaying(false); };
  return <Widget layout="bottom" onReset={reset}
    hint={en ? "Change the environment and policy, select a joint, and step through the episode. The vertical line marks the same step in both plots." : "Cambia entorno y política, selecciona una articulación y recorre el episodio. El trazo vertical marca el mismo paso en ambas gráficas."}
    controls={<>
      <Select label={en ? "Environment" : "Entorno"} value={env} options={ENVIRONMENTS.map(value => ({ value, label: value }))} onChange={value => { setPlaying(false); setEnv(value); setStep(1); setJointIndex('0'); }} />
      <Segmented label={en ? "Policy" : "Política"} value={policy} onChange={value => { setPlaying(false); setPolicy(value); setStep(1); setJointIndex('0'); }} options={[{ value: 'zero', label: (en ? "Zero" : "Nula") }, { value: 'random', label: (en ? "Random" : "Aleatoria") }]} />
      <Select label={en ? "Hinge joint" : "Articulación de bisagra"} value={jointIndex} options={joints.map((j, i) => ({ value: String(i), label: j.name || (en ? `joint ${i + 1}` : `articulación ${i + 1}`) }))} onChange={setJointIndex} />
      <Slider label={en ? "Recorded step" : "Paso registrado"} value={Math.min(step, frames.length)} min={1} max={frames.length} step={1} onChange={value => { setPlaying(false); setStep(value); }} format={v => String(v)} />
      <Button onClick={() => { if (!playing && step >= last.step) setStep(1); setPlaying(!playing); }}>{playing ? (en ? "Pause" : "Pausar") : (en ? "Play frames" : "Reproducir fotogramas")}</Button>
    </>}
    readouts={<>
      <Readout label={en ? "Environment seed" : "Semilla del entorno"} value={String(trace.seed)} />
      <Readout label={en ? "Step reward" : "Recompensa del paso"} value={num(current.reward, 3)} color={COLORS[0]} emphasis />
      {parts.map((part, i) => <Readout key={part} label={partName(part, locale)} value={num(current.reward_parts[part], 3)} color={COLORS[(i + 1) % COLORS.length]} />)}
      <Readout label={(en ? `${joint.name} angle` : `Ángulo ${joint.name}`)} value={`${num(current.qpos[joint.qpos_address], 3)} rad`} />
      <Readout label={en ? "Episode end" : "Fin del episodio"} value={(en ? `${ending}, step ${last.step}` : `${ending}, paso ${last.step}`)} />
    </>}>
    <div role="img" aria-label={(en ? `${env} frame under the ${policy === 'zero' ? 'zero' : 'random'} policy, step ${capturedSteps[imageIndex]}` : `Fotograma de ${env} con política ${policy === 'zero' ? 'nula' : 'aleatoria'}, paso ${capturedSteps[imageIndex]}`)} style={{ width: '100%', maxWidth: 400, aspectRatio: '4 / 3', margin: '0 auto', backgroundImage: imagesReady ? `url(${IMAGES[env][policy]})` : undefined, backgroundSize: '600% 500%', backgroundPosition: `${(imageIndex % 6) * 20}% ${Math.floor(imageIndex / 6) * 25}%`, backgroundRepeat: 'no-repeat' }} />
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: '0.78rem', marginTop: '0.3rem' }}>{en ? <>MuJoCo frame from step {capturedSteps[imageIndex]}. The plots show step {current.step}. Playback uses sampled frames.</> : <>Fotograma MuJoCo del paso {capturedSteps[imageIndex]}; las gráficas muestran el paso {current.step}. Reproducción muestreada, no a tiempo real.</>}</div>
    <TracePlot locale={locale} title={(en ? `${joint.name} angle (rad)` : `Ángulo de ${joint.name} (rad)`)} frames={frames} selected={current.step - 1} series={[{ name: joint.name, color: COLORS[0], values: frames.map(f => f.qpos[joint.qpos_address]) }]} />
    <TracePlot locale={locale} title={en ? "Step reward and recorded components" : "Recompensa instantánea y componentes registrados"} frames={frames} selected={current.step - 1} series={rewardSeries} />
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1rem', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
      {rewardSeries.map((s, index) => <span key={s.name} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
        <svg width="40" height="12" aria-hidden="true"><line x1="0" x2="40" y1="6" y2="6" stroke={s.color} strokeWidth="2" strokeDasharray={DASHES[index]} /></svg>{s.name}
      </span>)}
    </div>
  </Widget>;
}
