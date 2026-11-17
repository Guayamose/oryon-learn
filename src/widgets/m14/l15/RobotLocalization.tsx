import { useState, type KeyboardEvent } from 'react';
import { Widget, Plot, PointMark, Slider, Button, Readout, Legend, rng, num, type Vec2 } from '@/widgets/kit';

type Particle = { x: number; y: number; w: number };
type World = { robot: Vec2; particles: Particle[]; step: number; seed: number };
const BEACONS: Vec2[] = [[-4, -4], [4, -4], [0, 4]];
const clamp = (x: number) => Math.max(-4.8, Math.min(4.8, x));

function initial(n: number): World {
  const random = rng(1234);
  return { robot: [1, 1], particles: Array.from({ length: n }, () => ({ x: 9 * random.uniform() - 4.5, y: 9 * random.uniform() - 4.5, w: 1 / n })), step: 0, seed: 1235 };
}

/** Cada paso aplica odometría ruidosa, medidas de distancia y remuestreo sistemático. */
function advance(world: World, delta: Vec2, teleport: boolean, injection: number): World {
  const random = rng(world.seed);
  const robot: Vec2 = teleport ? [-world.robot[0], -world.robot[1]] : [clamp(world.robot[0] + delta[0]), clamp(world.robot[1] + delta[1])];
  const obs = BEACONS.map(([x, y]) => Math.hypot(robot[0] - x, robot[1] - y) + 0.35 * random.normal());
  const proposed = world.particles.map(p => ({ x: clamp(p.x + delta[0] + 0.2 * random.normal()), y: clamp(p.y + delta[1] + 0.2 * random.normal()), w: p.w }));
  const logw = proposed.map(p => Math.log(p.w) - BEACONS.reduce((s, [x, y], j) => s + ((obs[j] - Math.hypot(p.x - x, p.y - y)) / 0.35) ** 2 / 2, 0));
  const max = Math.max(...logw);
  const w = logw.map(v => Math.exp(v - max));
  const total = w.reduce((a, b) => a + b, 0);
  const n = w.length;
  const cdf: number[] = [];
  w.reduce((s, v, i) => { cdf[i] = s + v / total; return cdf[i]; }, 0);
  let j = 0;
  const offset = random.uniform() / n;
  const particles = Array.from({ length: n }, (_, k) => {
    while (j < n - 1 && offset + k / n > cdf[j]) j++;
    const p = proposed[j];
    return random.uniform() < injection ? { x: 9 * random.uniform() - 4.5, y: 9 * random.uniform() - 4.5, w: 1 / n } : { ...p, w: 1 / n };
  });
  return { robot, particles, step: world.step + 1, seed: world.seed + 1 };
}

/** Localización 2D por distancias a balizas, con secuestro e inyección global. */
export default function RobotLocalization() {
  const [n, setN] = useState(200);
  const [injection, setInjection] = useState(0);
  const [world, setWorld] = useState(() => initial(200));
  const move = (delta: Vec2, teleport = false) => setWorld(w => advance(w, delta, teleport, injection));
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const actions: Record<string, Vec2> = { ArrowUp: [0, 0.5], ArrowDown: [0, -0.5], ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0] };
    if (actions[e.key]) { e.preventDefault(); move(actions[e.key]); }
  };
  const mean = world.particles.reduce((s, p) => [s[0] + p.x / n, s[1] + p.y / n], [0, 0]);
  return (
    <Widget hint="Enfoca el mapa y usa las flechas, o los botones. Secuestra el robot y prueba la inyección." onReset={() => { setN(200); setInjection(0); setWorld(initial(200)); }}
      controls={<><Slider label="Número de partículas" min={50} max={500} step={50} value={n} onChange={v => { setN(v); setWorld(initial(v)); }} />
        <Slider label="Fracción de inyección global" min={0} max={0.3} step={0.05} value={injection} onChange={setInjection} />
        <Button onClick={() => move([0, 0.5])}>Arriba</Button><Button onClick={() => move([-0.5, 0])}>Izquierda</Button><Button onClick={() => move([0.5, 0])}>Derecha</Button><Button onClick={() => move([0, -0.5])}>Abajo</Button>
        <Button onClick={() => move([0, 0], true)}>Secuestrar robot</Button></>}
      readouts={<><Readout label="Pasos de medida" value={String(world.step)} /><Readout label="Distancia de media a verdad" value={num(Math.hypot(mean[0] - world.robot[0], mean[1] - world.robot[1]), 2)} /></>}>
      <Legend items={[{ label: 'Partículas', color: 'var(--viz-1)', kind: 'dot' }, { label: 'Robot (verdad)', color: 'var(--viz-5)', kind: 'dot' }, { label: 'Balizas', color: 'var(--ink-2)', kind: 'dot' }]} />
      <div tabIndex={0} onKeyDown={key} aria-label="Mapa del robot. Usa las flechas para moverlo.">
        <Plot x={[-5, 5]} y={[-5, 5]} ariaLabel="Posición del robot, balizas y partículas">
          {world.particles.map((p, i) => <PointMark key={i} at={[p.x, p.y]} color="var(--viz-1)" r={3} />)}
          {BEACONS.map((p, i) => <PointMark key={i} at={p} color="var(--ink-2)" r={6} />)}
          <PointMark at={world.robot} color="var(--viz-5)" r={7} />
        </Plot>
      </div>
    </Widget>
  );
}
