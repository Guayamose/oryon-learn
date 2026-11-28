import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Button, Readout, Slider, Widget, num, useThemeTokens } from '@/widgets/kit';
import trace from './expert-trace.json';

type Point = [number, number, number];

function FitCamera() {
  const { camera, size, invalidate } = useThree();
  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = size.width < 500 ? 58 : 40;
      camera.updateProjectionMatrix();
      invalidate();
    }
  }, [camera, size.width, invalidate]);
  return null;
}

function Segment({ a, b, color }: { a: Point; b: Point; color: string }) {
  const { center, length, rotation } = useMemo(() => {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const delta = end.clone().sub(start);
    return {
      center: start.add(end).multiplyScalar(0.5), length: delta.length(),
      rotation: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.length() ? delta.normalize() : new THREE.Vector3(0, 1, 0)),
    };
  }, [a, b]);
  if (length < 1e-4) return null;
  return <mesh position={center} quaternion={rotation}>
    <cylinderGeometry args={[0.025, 0.025, length, 12]} />
    <meshStandardMaterial color={color} roughness={0.55} />
  </mesh>;
}

export default function PandaEmpuje({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const theme = useThemeTokens();
  const last = trace.frames.length - 1, frame = trace.frames[step];
  useEffect(() => {
    if (!playing) return;
    if (step >= last) { setPlaying(false); return; }
    const timer = window.setTimeout(() => setStep(current => Math.min(last, current + 1)), 100);
    return () => window.clearTimeout(timer);
  }, [playing, step, last]);
  const points = frame.joints as Point[];
  return <Widget
    ariaLabel={en ? "Simulated Panda arm trajectory" : "Trayectoria simulada del brazo Panda"}
    hint={en ? "Drag to rotate the scene and move through the episode. The schematic arm follows the positions recorded in MuJoCo." : "Arrastra para girar la escena y recorre el episodio. El brazo es un esquema de las posiciones MuJoCo, no sus mallas."}
    onReset={() => { setPlaying(false); setStep(0); }}
    controls={<>
      <Slider label={en ? "Episode step" : "Paso del episodio"} min={0} max={last} step={1} value={step}
        onChange={value => { setPlaying(false); setStep(value); }} />
      <Button onClick={() => { if (step === last) setStep(0); setPlaying(!playing); }}>
        {playing ? (en ? "Pause" : "Pausar") : (en ? "Play" : "Reproducir")}
      </Button>
    </>}
    readouts={<>
      <Readout label={en ? "Puck-to-goal distance" : "Distancia disco-meta"} value={`${num(frame.distance, 4)} m`} />
      <Readout label={en ? "Success" : "Éxito"} value={frame.success ? (en ? "Yes" : "Sí") : 'No'} />
      <Readout label={en ? "Controller" : "Controlador"} value={en ? "Scripted" : "Programado"} />
    </>}
  >
    <div style={{ height: 380 }} role="img" aria-label={en ? "Articulated arm, puck, and goal in three dimensions" : "Brazo articulado, disco y meta en tres dimensiones"}>
    <Canvas frameloop="demand" dpr={[1, 1.5]} camera={{ position: [1.35, -1.7, 1.2], up: [0, 0, 1], fov: 40 }}
      gl={{ antialias: true, preserveDrawingBuffer: true }}>
      <ambientLight intensity={0.75} /><directionalLight position={[2, -3, 4]} intensity={1} />
      <FitCamera />
      <OrbitControls makeDefault enableDamping target={[0.35, 0, 0.2]} />
      <mesh position={[0.4, 0, -0.018]}><boxGeometry args={[1.2, 0.8, 0.025]} /><meshStandardMaterial color={theme.ink3} roughness={0.9} /></mesh>
      {points.slice(0, -1).map((point, i) => <Segment key={i} a={point} b={points[i + 1]} color={theme.viz[0]} />)}
      {points.map((point, i) => <mesh key={i} position={point}><sphereGeometry args={[i === points.length - 1 ? 0.025 : 0.034, 12, 12]} /><meshStandardMaterial color={i === points.length - 1 ? theme.viz[1] : theme.axis} /></mesh>)}
      <mesh position={frame.puck as Point} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.025, 0.025, 0.05, 24]} /><meshStandardMaterial color={theme.viz[1]} /></mesh>
      <mesh position={[frame.goal[0], frame.goal[1], 0.002]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.03, 0.03, 0.003, 24]} /><meshStandardMaterial color={theme.viz[2]} /></mesh>
    </Canvas>
    </div>
    <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem', padding: '0 0.75rem 0.5rem' }}>
      {en ? <>Blue marks the schematic arm, orange marks the puck and tip, and green marks the goal. MuJoCo recording with seed {trace.seed}.</> : <>Azul: brazo esquemático. Naranja: disco y punta. Verde: meta. Registro MuJoCo con semilla {trace.seed}.</>}
    </div>
  </Widget>;
}
