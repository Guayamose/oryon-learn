import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Button, Legend, Readout, Segmented, Select, Slider, Widget, num, useThemeTokens } from '@/widgets/kit';
import data from './policy-traces.json';

type Point = [number, number, number];
type Mode = 'fijo' | 'randomizado';
type Condition = 'nominal' | 'mass-low' | 'mass-high' | 'friction-low' | 'friction-high' | 'sensor';
type Seed = '20000' | '20001' | '20002';
function FitCamera() {
  const { camera, size, invalidate } = useThree();
  useEffect(() => { if (camera instanceof THREE.PerspectiveCamera) {
    camera.fov = size.width < 500 ? 58 : 40; camera.updateProjectionMatrix(); invalidate();
  } }, [camera, size.width, invalidate]);
  return null;
}
function Segment({ a, b, color }: { a: Point; b: Point; color: string }) {
  const { center, length, rotation } = useMemo(() => {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), delta = end.clone().sub(start);
    return { center: start.add(end).multiplyScalar(0.5), length: delta.length(),
      rotation: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.length() ? delta.normalize() : new THREE.Vector3(0, 1, 0)) };
  }, [a, b]);
  if (length < 1e-4) return null;
  return <mesh position={center} quaternion={rotation}><cylinderGeometry args={[0.025, 0.025, length, 12]} />
    <meshStandardMaterial color={color} roughness={0.55} /></mesh>;
}
export default function PandaPolicies() {
  const [mode, setMode] = useState<Mode>('fijo');
  const [condition, setCondition] = useState<Condition>('nominal');
  const [seed, setSeed] = useState<Seed>('20000');
  const [step, setStep] = useState(0), [playing, setPlaying] = useState(false);
  const theme = useThemeTokens();
  const episode = data.find(row => row.mode === mode && row.condition === condition && row.seed === Number(seed));
  if (!episode) throw new Error('Falta una trayectoria evaluada');
  const last = episode.frames.length - 1, frame = episode.frames[Math.min(step, last)];
  useEffect(() => {
    if (!playing) return;
    if (step >= last) { setPlaying(false); return; }
    const timer = window.setTimeout(() => setStep(current => Math.min(last, current + 1)), 100);
    return () => window.clearTimeout(timer);
  }, [playing, step, last]);
  const distance = Math.hypot(frame.puck[0] - frame.goal[0], frame.puck[1] - frame.goal[1]);
  const points = frame.joints as Point[];
  const resetPosition = () => { setStep(0); setPlaying(false); };
  return <Widget hint="Compara episodios realmente evaluados; cambia la física, la posición inicial o la política. El brazo es esquemático."
    onReset={() => { setMode('fijo'); setCondition('nominal'); setSeed('20000'); resetPosition(); }}
    controls={<>
      <Segmented label="Entrenamiento" value={mode} onChange={value => { setMode(value); resetPosition(); }} options={[
        { value: 'fijo', label: 'Nominal' }, { value: 'randomizado', label: 'Aleatorizado' },
      ]} />
      <Select label="Condición física" value={condition} onChange={value => { setCondition(value); resetPosition(); }} options={[
        { value: 'nominal', label: 'Nominal' }, { value: 'mass-low', label: 'Masa ×0.25' },
        { value: 'mass-high', label: 'Masa ×2' }, { value: 'friction-low', label: 'Fricción ×0.25' },
        { value: 'friction-high', label: 'Fricción ×2' }, { value: 'sensor', label: 'Ruido' },
      ]} />
      <Segmented label="Posición inicial" value={seed} onChange={value => { setSeed(value); resetPosition(); }} options={[
        { value: '20000', label: '1' }, { value: '20001', label: '2' }, { value: '20002', label: '3' },
      ]} />
      <Slider label="Paso del episodio" min={0} max={last} step={1} value={Math.min(step, last)} onChange={value => { setPlaying(false); setStep(value); }} />
      <Button onClick={() => { if (step >= last) setStep(0); setPlaying(!playing); }}>{playing ? 'Pausar' : 'Reproducir'}</Button>
    </>}
    readouts={<>
      <Readout label="Distancia disco-meta" value={`${num(distance, 4)} m`} />
      <Readout label="Éxito al final" value={episode.success ? 'Sí' : 'No'} />
      <Readout label="Duración total" value={`${episode.steps} pasos`} />
      <Readout label="Paso del checkpoint" value={num(episode.checkpoint_step, 0)} />
    </>}>
    <div style={{ height: 380 }} role="img" aria-label="Trayectoria medida del brazo, disco y meta en tres dimensiones">
      <Canvas frameloop="demand" dpr={[1, 1.5]} camera={{ position: [1.35, -1.7, 1.2], up: [0, 0, 1], fov: 40 }} gl={{ antialias: true, preserveDrawingBuffer: true }}>
        <ambientLight intensity={0.75} /><directionalLight position={[2, -3, 4]} intensity={1} /><FitCamera />
        <OrbitControls makeDefault enableDamping target={[0.35, 0, 0.2]} />
        <mesh position={[0.4, 0, -0.018]}><boxGeometry args={[1.2, 0.8, 0.025]} /><meshStandardMaterial color={theme.ink3} /></mesh>
        {points.slice(0, -1).map((point, i) => <Segment key={i} a={point} b={points[i + 1]} color={theme.viz[0]} />)}
        {points.map((point, i) => <mesh key={i} position={point}><sphereGeometry args={[i === points.length - 1 ? 0.025 : 0.034, 12, 12]} /><meshStandardMaterial color={i === points.length - 1 ? theme.viz[1] : theme.axis} /></mesh>)}
        <mesh position={frame.puck as Point} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.025, 0.025, 0.05, 24]} /><meshStandardMaterial color={theme.viz[1]} /></mesh>
        <mesh position={[frame.goal[0], frame.goal[1], 0.002]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.03, 0.03, 0.003, 24]} /><meshStandardMaterial color={theme.viz[2]} /></mesh>
      </Canvas>
    </div>
    <Legend items={[
      { label: 'Brazo', color: 'var(--viz-1)', kind: 'line' },
      { label: 'Punta y disco', color: 'var(--viz-2)', kind: 'dot' },
      { label: 'Meta', color: 'var(--viz-3)', kind: 'dot' },
    ]} />
    <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem', padding: '0 0.75rem 0.5rem' }}>Las tasas de éxito se calculan con todos los episodios, no solo estas tres trayectorias.</div>
  </Widget>;
}
