import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Polygon,
  Draggable,
  HeatmapImage,
  Slider,
  Toggle,
  Select,
  Button,
  Readout,
  Legend,
  Callout,
  ControlGroup,
  RichText,
  usePlot,
  useAnimationFrame,
  useThemeTokens,
  rng,
  num,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { r2, diverging, divNum, curlNum, mixScore, rk4, shoelace, type F2 } from './lib';
import SafeField from './SafeField';

/*
  Interactivo 1 de m03-l12: partículas en un campo.
  Pregunta: ¿qué dicen la divergencia y el rotacional de lo que hace un campo con la materia que arrastra?
  El campo es F = g·∇log p + r·(−y, x) + s·(x, y): una mezcla de un gradiente (el score de una mezcla gaussiana),
  una rotación pura y una fuente. Las partículas siguen las líneas de flujo (RK4); el mapa de color es div F
  (rojo: expansión, azul: contracción) y las ruedas giran a la velocidad angular rot F / 2. La gota de magenta es
  una curva cerrada de partículas: su área (fórmula del cordón) crece a la tasa d ln A / dt ≈ div F.
*/

const LX = 3.4;
const LY = 2.6;
const N_PART = 150;
const RING_N = 56;
const RING_R = 0.3;

type PresetKey = 'score' | 'rot' | 'source' | 'sink' | 'spiral' | 'free';
const PRESETS: Record<PresetKey, { label: string; w: [number, number, number] }> = {
  score: { label: 'Score de una mezcla gaussiana (un gradiente)', w: [1, 0, 0] },
  rot: { label: 'Rotación pura (−y, x)', w: [0, 1, 0] },
  source: { label: 'Fuente (x, y)', w: [0, 0, 1] },
  sink: { label: 'Sumidero (−x, −y)', w: [0, 0, -1] },
  spiral: { label: 'Espiral: rotación y sumidero', w: [0, 1, -0.4] },
  free: { label: 'Combinación libre', w: [1, 0.5, 0] },
};

interface Part {
  p: Vec2;
  trail: Vec2[];
  age: number;
  life: number;
}
interface Sim {
  parts: Part[];
  ring: Vec2[];
  A0: number;
  t: number;
  hist: { t: number; lnA: number }[];
  rnd: ReturnType<typeof rng>;
}

function makeRing(c: Vec2): Vec2[] {
  return Array.from({ length: RING_N }, (_, i) => {
    const a = (2 * Math.PI * i) / RING_N;
    return [c[0] + RING_R * Math.cos(a), c[1] + RING_R * Math.sin(a)] as Vec2;
  });
}

function makeSim(drop: Vec2): Sim {
  const rnd = rng(7);
  const parts: Part[] = Array.from({ length: N_PART }, () => {
    const p: Vec2 = [(rnd.uniform() * 2 - 1) * LX, (rnd.uniform() * 2 - 1) * LY];
    return { p, trail: [p], age: rnd.uniform() * 4, life: 4 + rnd.uniform() * 5 };
  });
  const ring = makeRing(drop);
  const A0 = shoelace(ring);
  return { parts, ring, A0, t: 0, hist: [{ t: 0, lnA: 0 }], rnd };
}

interface Stats {
  ratio: number;
  rate: number;
  centerDiv: number;
}

/** Capa animada: partículas, gota y ruedas. Se dibuja dentro del <Plot> y tiene su propio reloj. */
function Layer({
  F,
  speed,
  running,
  sim,
  dropKey,
  drop,
  wheels,
  onStats,
}: {
  F: F2;
  speed: number;
  running: boolean;
  sim: Sim;
  dropKey: number;
  drop: Vec2;
  wheels: boolean;
  onStats: (s: Stats) => void;
}) {
  const { sx, sy } = usePlot();
  const [, setTick] = useState(0);
  const frame = useRef(0);

  const reseed = () => {
    sim.ring = makeRing(drop);
    sim.A0 = shoelace(sim.ring);
    sim.hist = [{ t: sim.t, lnA: 0 }];
  };
  useEffect(() => {
    reseed();
    emit();
    setTick((k) => k + 1);
  }, [dropKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const emit = () => {
    const ring = sim.ring;
    const A = shoelace(ring);
    const c: Vec2 = [ring.reduce((s, q) => s + q[0], 0) / ring.length, ring.reduce((s, q) => s + q[1], 0) / ring.length];
    const lnA = Math.log(Math.max(1e-12, Math.abs(A / sim.A0)));
    const old = sim.hist[0];
    const rate = sim.t - old.t > 1e-6 ? (lnA - old.lnA) / (sim.t - old.t) : divNum(F, c);
    onStats({ ratio: A / sim.A0, rate, centerDiv: divNum(F, c) });
  };

  useAnimationFrame((_, dt) => {
    const h = dt * speed;
    if (h <= 0) return;
    for (const q of sim.parts) {
      let p = rk4(F, q.p, h / 2);
      p = rk4(F, p, h / 2);
      q.age += h;
      if (!Number.isFinite(p[0]) || Math.abs(p[0]) > LX * 1.05 || Math.abs(p[1]) > LY * 1.05 || q.age > q.life) {
        p = [(sim.rnd.uniform() * 2 - 1) * LX, (sim.rnd.uniform() * 2 - 1) * LY];
        q.age = 0;
        q.trail = [p];
      } else {
        q.trail.push(p);
        if (q.trail.length > 9) q.trail.shift();
      }
      q.p = p;
    }
    sim.ring = sim.ring.map((p) => {
      const a = rk4(F, p, h / 2);
      return rk4(F, a, h / 2);
    });
    sim.t += h;
    const A = shoelace(sim.ring);
    const lnA = Math.log(Math.max(1e-12, Math.abs(A / sim.A0)));
    sim.hist.push({ t: sim.t, lnA });
    while (sim.hist.length > 2 && sim.t - sim.hist[1].t > 0.5) sim.hist.shift();
    const out = sim.ring.some((p) => Math.abs(p[0]) > LX * 1.3 || Math.abs(p[1]) > LY * 1.3) || Math.abs(A / sim.A0) > 400 || Math.abs(A / sim.A0) < 1e-3;
    if (out) reseed();
    frame.current++;
    if (frame.current % 5 === 0) emit();
    setTick((k) => k + 1);
  }, running);

  const wheelPts: Vec2[] = [];
  for (const x of [-2.4, -1.2, 0, 1.2, 2.4]) for (const y of [-1.5, 0, 1.5]) wheelPts.push([x, y]);

  return (
    <g>
      {wheels &&
        wheelPts.map((w, i) => {
          const c = curlNum(F, w);
          const ang = 0.5 * c * sim.t;
          const cx = r2(sx(w[0]));
          const cy = r2(sy(w[1]));
          const R = 11;
          const col = Math.abs(c) < 0.05 ? 'var(--ink-3)' : c > 0 ? 'var(--viz-7)' : 'var(--viz-3)';
          return (
            <g key={i}>
              <circle cx={cx} cy={cy} r={R} fill="var(--viz-surface)" fillOpacity={0.75} stroke={col} strokeWidth={1.6} />
              {[0, 1, 2].map((k) => {
                const a = ang + (k * Math.PI) / 3;
                return <line key={k} x1={r2(cx - (R - 2.5) * Math.cos(a))} y1={r2(cy + (R - 2.5) * Math.sin(a))} x2={r2(cx + (R - 2.5) * Math.cos(a))} y2={r2(cy - (R - 2.5) * Math.sin(a))} stroke={col} strokeWidth={1.4} strokeLinecap="round" />;
              })}
              <circle cx={r2(cx + (R - 2.5) * Math.cos(ang))} cy={r2(cy - (R - 2.5) * Math.sin(ang))} r={2.4} fill={col} />
            </g>
          );
        })}
      {sim.parts.map((q, i) => (
        <g key={i}>
          {q.trail.length > 1 && <Curve points={q.trail} color="var(--ink)" width={1.1} opacity={0.35} />}
          <circle cx={r2(sx(q.p[0]))} cy={r2(sy(q.p[1]))} r={2} fill="var(--ink)" opacity={0.75} />
        </g>
      ))}
      <Polygon points={sim.ring} fill={ROLE.w} fillOpacity={0.25} stroke={ROLE.w} width={2.2} />
    </g>
  );
}

export default function FieldParticles({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PresetKey>('score');
  const [g, setG] = useState(1);
  const [r, setR] = useState(0);
  const [s, setS] = useState(0);
  const [speed, setSpeed] = useState(0.7);
  const [running, setRunning] = useState(true);
  const [showDiv, setShowDiv] = useState(true);
  const [showWheels, setShowWheels] = useState(true);
  const [showArrows, setShowArrows] = useState(false);
  const [drop, setDrop] = useState<Vec2>([-0.25, 0.25]);
  const [dropKey, setDropKey] = useState(0);
  const [hover, setHover] = useState<Vec2>([1.2, 1.1]);
  const [stats, setStats] = useState<Stats>({ ratio: 1, rate: 0, centerDiv: 0 });
  const tk = useThemeTokens();
  const sim = useRef<Sim | null>(null);
  if (!sim.current) sim.current = makeSim([-0.25, 0.25]);

  const F = useMemo<F2>(
    () => (p) => {
      const sc = g !== 0 ? mixScore(p) : ([0, 0] as Vec2);
      return [g * sc[0] - r * p[1] + s * p[0], g * sc[1] + r * p[0] + s * p[1]];
    },
    [g, r, s],
  );
  const heat = useMemo(() => (v: number) => diverging(tk.divNeg, tk.surface, tk.divPos, 0.5 * Math.tanh(v / 2.2)), [tk.divNeg, tk.surface, tk.divPos]);
  const heatF = useMemo(() => (x: number, y: number) => divNum(F, [x, y]), [F]);

  const pick = (k: PresetKey) => {
    setPreset(k);
    setG(PRESETS[k].w[0]);
    setR(PRESETS[k].w[1]);
    setS(PRESETS[k].w[2]);
    setDropKey((n) => n + 1);
  };
  const free = (f: () => void) => () => {
    f();
    setPreset('free');
  };

  const fh = F(hover);
  const dh = divNum(F, hover);
  const ch = curlNum(F, hover);

  const zr = Math.abs(r) < 1e-9;
  const zg = Math.abs(g) < 1e-9;
  const zs = Math.abs(s) < 1e-9;
  const note = zr
    ? zg && zs
      ? (en ? 'Zero field.' : 'Campo nulo.')
      : zg
        ? en ? `Pure source: it is the gradient of $\\tfrac{s}{2}(x^2 + y^2)$, so $\\operatorname{rot}\\vb{F} = 0$ and the wheels do not turn. Divergence is $2s$ everywhere: the droplet ${s > 0 ? 'expands' : 'shrinks'} uniformly.` : `Fuente pura: es el gradiente de $\\tfrac{s}{2}(x^2 + y^2)$, así que $\\operatorname{rot}\\vb{F} = 0$ y las ruedas no giran. La divergencia vale $2s$ en todas partes: la gota ${s > 0 ? 'se infla' : 'se encoge'} de forma uniforme.`
        : zs
          ? (en ? 'Score only: $\\operatorname{rot}\\vb{F} = 0$ everywhere, since it is a gradient, and the wheels do not turn. Divergence is $g\\,\\Delta\\log p$ and changes sign: it compresses near modes and expands between them.' : 'Solo score: $\\operatorname{rot}\\vb{F} = 0$ en todas partes, porque es un gradiente, y las ruedas no giran. La divergencia es $g\\,\\Delta\\log p$ y cambia de signo: comprime cerca de los modos y expande entre ellos.')
          : (en ? 'Score plus source: both are gradients, so their sum is too. $\\operatorname{rot}\\vb{F} = 0$ and the wheels do not turn; the source adds $2s$ to divergence everywhere.' : 'Score más fuente: los dos son gradientes, así que la suma también lo es. $\\operatorname{rot}\\vb{F} = 0$ y las ruedas no giran; la fuente suma $2s$ a la divergencia en todas partes.')
    : zg && zs
      ? (en ? 'Pure rotation: $\\operatorname{rot}\\vb{F} = 2r$ is constant and $\\operatorname{div}\\vb{F} = 0$. The droplet rotates without changing area.' : 'Rotación pura: $\\operatorname{rot}\\vb{F} = 2r$ es constante y $\\operatorname{div}\\vb{F} = 0$. La gota gira sin cambiar de área.')
      : (en ? 'There is a rotation component: $\\operatorname{rot}\\vb{F} = 2r \\neq 0$ everywhere, so $\\vb{F}$ is not a gradient. Only the score and source contribute to divergence.' : 'Hay parte de rotación: $\\operatorname{rot}\\vb{F} = 2r \\neq 0$ en todas partes, así que $\\vb{F}$ no es un gradiente. La divergencia solo la aportan el score y la fuente.');

  return (
    <Widget
      locale={locale}
      onReset={() => {
        pick('score');
        setSpeed(0.7);
        setRunning(true);
        setShowDiv(true);
        setShowWheels(true);
        setShowArrows(false);
        setDrop([-0.25, 0.25]);
      }}
      hint={en ? "Choose a field or mix the three ingredients. Drag the magenta droplet to another point and release it: its area follows the divergence." : "Elige un campo o mezcla los tres ingredientes. Arrastra la gota magenta a otro punto y suéltala: su área sigue la divergencia."}
      controls={
        <>
          <Select label={en ? "Field" : "Campo"} value={preset} options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: en ? ({ score: 'Gaussian mixture score (a gradient)', rot: 'Pure rotation (−y, x)', source: 'Source (x, y)', sink: 'Sink (−x, −y)', spiral: 'Spiral: rotation and sink', free: 'Free combination' } as const)[k] : PRESETS[k].label }))} onChange={pick} />
          <ControlGroup title={en ? "Ingredients of F" : "Ingredientes de F"}>
            <Slider label="$g$ (score, $\grad\log p$)" value={g} min={-1.5} max={1.5} step={0.05} onChange={(v) => free(() => setG(v))()} format={(v) => num(v, 2)} color={ROLE.u} />
            <Slider label={en ? "$r$ (rotation, $(-y, x)$)" : "$r$ (rotación, $(-y, x)$)"} value={r} min={-1.5} max={1.5} step={0.05} onChange={(v) => free(() => setR(v))()} format={(v) => num(v, 2)} color={ROLE.w} />
            <Slider label={en ? "$s$ (source, $(x, y)$)" : "$s$ (fuente, $(x, y)$)"} value={s} min={-1.5} max={1.5} step={0.05} onChange={(v) => free(() => setS(v))()} format={(v) => num(v, 2)} color={ROLE.v} />
          </ControlGroup>
          <Slider label={en ? "Time speed" : "Velocidad del tiempo"} value={speed} min={0.1} max={2} step={0.05} onChange={setSpeed} format={(v) => `${num(v, 2)}×`} />
          <ControlGroup>
            <Toggle label={en ? "Divergence map" : "Mapa de divergencia"} checked={showDiv} onChange={setShowDiv} />
            <Toggle label={en ? "Wheels (curl)" : "Ruedas (rotacional)"} checked={showWheels} onChange={setShowWheels} />
            <Toggle label={en ? "Field arrows" : "Flechas del campo"} checked={showArrows} onChange={setShowArrows} />
          </ControlGroup>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setRunning((v) => !v)} variant="primary">
              {running ? (en ? 'Pause' : 'Pausa') : (en ? 'Resume' : 'Reanudar')}
            </Button>
            <Button onClick={() => setDropKey((n) => n + 1)}>{en ? 'Release droplet here' : 'Soltar la gota aquí'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={(en ? 'At cursor: $\\vb{F}$' : 'En el cursor: $\\vb{F}$')} value={`(${num(fh[0])}, ${num(fh[1])})`} />
          <Readout label={(en ? '$\\operatorname{div}\\vb{F}$ at cursor' : '$\\operatorname{div}\\vb{F}$ en el cursor')} value={num(dh)} color="var(--div-pos)" />
          <Readout label={(en ? '$\\operatorname{rot}\\vb{F}$ at cursor' : '$\\operatorname{rot}\\vb{F}$ en el cursor')} value={num(ch)} color={ch < 0 ? 'var(--viz-3)' : 'var(--viz-7)'} />
          <Readout label={(en ? 'Droplet area $A / A_0$' : 'Área de la gota $A / A_0$')} value={num(stats.ratio, 3)} emphasis />
          <Readout label={(en ? 'Measured $\\dd \\ln A / \\dd t$' : '$\\dd \\ln A / \\dd t$ medido')} value={num(stats.rate, 2)} />
          <Readout label={(en ? '$\\operatorname{div}\\vb{F}$ at droplet' : '$\\operatorname{div}\\vb{F}$ en la gota')} value={num(stats.centerDiv, 2)} />
          <Callout tone="info">
            <RichText text={note} />
          </Callout>
        </>
      }
    >
      <Plot x={[-LX, LX]} y={[-LY, LY]} ticks={false} grid={false} axes={false} ariaLabel={en ? "Particles carried by a vector field" : "Partículas arrastradas por un campo vectorial"} onHover={(p) => p && setHover([Math.max(-LX, Math.min(LX, p[0])), Math.max(-LY, Math.min(LY, p[1]))])}>
        {showDiv && <HeatmapImage f={heatF} color={heat} resolution={90} opacity={0.8} />}
        {showArrows && <SafeField f={F} step={0.8} scale={0.45} color="var(--ink-3)" />}
        <Layer F={F} speed={speed} running={running} sim={sim.current} dropKey={dropKey} drop={drop} wheels={showWheels} onStats={setStats} />
        <Draggable value={drop} onChange={(p) => setDrop([Math.max(-LX + 0.4, Math.min(LX - 0.4, p[0])), Math.max(-LY + 0.4, Math.min(LY - 0.4, p[1]))])} onDragEnd={() => setDropKey((n) => n + 1)} color={ROLE.w} r={5} name={en ? "Initial droplet position" : "Posición inicial de la gota"} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'red: $\\operatorname{div}\\vb{F} > 0$ (expansion)' : 'rojo: $\\operatorname{div}\\vb{F} > 0$ (expansión)', color: 'var(--div-pos)', kind: 'area' },
            { label: en ? 'blue: $\\operatorname{div}\\vb{F} < 0$ (contraction)' : 'azul: $\\operatorname{div}\\vb{F} < 0$ (contracción)', color: 'var(--div-neg)', kind: 'area' },
            { label: en ? 'wheel: rotates at $\\tfrac12\\operatorname{rot}\\vb{F}$ (counterclockwise if $\\operatorname{rot}\\vb{F} > 0$)' : 'rueda: gira a $\\tfrac12\\operatorname{rot}\\vb{F}$ (antihoraria si $\\operatorname{rot}\\vb{F} > 0$)', color: 'var(--viz-7)', kind: 'dot' },
            { label: en ? 'clockwise wheel ($\\operatorname{rot}\\vb{F} < 0$)' : 'rueda horaria ($\\operatorname{rot}\\vb{F} < 0$)', color: 'var(--viz-3)', kind: 'dot' },
            { label: en ? 'droplet: closed curve of particles' : 'gota: curva cerrada de partículas', color: ROLE.w, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
