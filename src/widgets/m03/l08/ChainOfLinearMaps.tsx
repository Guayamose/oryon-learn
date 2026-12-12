import { useMemo, useState, type ReactNode } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Arrow,
  Curve,
  PointMark,
  Label,
  Slider,
  Toggle,
  Button,
  Readout,
  Callout,
  Tex,
  RichText,
  Legend,
  ROLE,
  matVec2,
  matMul2,
  clamp,
  useAnimationFrame,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { fMap, gMap, Jf, Jg, texMat2, tn } from './lib';

const X0: Vec2 = [0.6, 0.5];
const EPS0 = 0.35;
const PHI0 = 0.6;
const N = 96;
const TS = Array.from({ length: N + 1 }, (_, i) => (2 * Math.PI * i) / N);
const GRID = [-1.5, -1, -0.5, 0, 0.5, 1, 1.5];
const SAMPLES = Array.from({ length: 41 }, (_, i) => -1.6 + (3.2 * i) / 40);

const TAN = 'var(--viz-2)'; // vector tangente v y sus imágenes
const TRUE_C = ROLE.u; // imagen exacta del círculo
const LIN_C = ROLE.w; // elipse de la linealización
const BAD_C = 'var(--viz-8)';

const add = (a: Vec2, b: Vec2): Vec2 => [a[0] + b[0], a[1] + b[1]];
const r4 = (v: Vec2): Vec2 => [Math.round(v[0] * 1e4) / 1e4, Math.round(v[1] * 1e4) / 1e4];

/** caja cuadrada que contiene todos los puntos, con margen relativo */
function fitBox(pts: Vec2[], pad = 0.3): { x: [number, number]; y: [number, number] } {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p[0]);
    x1 = Math.max(x1, p[0]);
    y0 = Math.min(y0, p[1]);
    y1 = Math.max(y1, p[1]);
  }
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const h = Math.max(x1 - x0, y1 - y0, 1e-3) * (0.5 + pad);
  const q = (v: number) => Math.round(v * 1e4) / 1e4;
  return { x: [q(cx - h), q(cx + h)], y: [q(cy - h), q(cy + h)] };
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', fontWeight: 560, margin: '0 0 0.3rem 0.15rem' }}>
        <RichText text={title} />
      </div>
      {children}
    </div>
  );
}

/**
 * Interactivo 1 de m03-l08: la regla de la cadena como composición de aplicaciones lineales.
 * Un círculo de vectores tangentes de radio ε en x se transporta por J_f(x) hasta f(x) y después por J_g(f(x)).
 * En cada panel se ve la imagen exacta del círculo (azul) y la elipse que predice la linealización (magenta discontinua):
 * coinciden hasta O(ε²). Con la opción del error, J_g se evalúa en x en lugar de en f(x) y la elipse deja de encajar.
 */
export default function ChainOfLinearMaps({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [x, setX] = useState<Vec2>(X0);
  const [eps, setEps] = useState(EPS0);
  const [phi, setPhi] = useState(PHI0);
  const [playing, setPlaying] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [wrong, setWrong] = useState(false);
  const narrow = useNarrow();

  useAnimationFrame((_, dt) => setPhi((p) => (p + 0.9 * dt) % (2 * Math.PI)), playing);

  const y = fMap(x);
  const z = gMap(y);
  const A = Jf(x);
  const B = Jg(y);
  const Bbad = Jg(x);
  const J = matMul2(B, A);
  const Jbad = matMul2(Bbad, A);
  const v: Vec2 = [eps * Math.cos(phi), eps * Math.sin(phi)];

  const geo = useMemo(() => {
    const circ = TS.map((t) => [eps * Math.cos(t), eps * Math.sin(t)] as Vec2);
    const c1 = circ.map((d) => r4(add(x, d)));
    const t2 = circ.map((d) => r4(fMap(add(x, d))));
    const l2 = circ.map((d) => r4(add(y, matVec2(A, d))));
    const t3 = circ.map((d) => r4(gMap(fMap(add(x, d)))));
    const l3 = circ.map((d) => r4(add(z, matVec2(J, d))));
    const b3 = circ.map((d) => r4(add(z, matVec2(Jbad, d))));
    // desviación máxima entre la imagen exacta y la lineal, relativa a ε
    let dev = 0;
    let devBad = 0;
    for (let i = 0; i < circ.length; i++) {
      dev = Math.max(dev, Math.hypot(t3[i][0] - l3[i][0], t3[i][1] - l3[i][1]));
      devBad = Math.max(devBad, Math.hypot(t3[i][0] - b3[i][0], t3[i][1] - b3[i][1]));
    }
    return { c1, t2, l2, t3, l3, b3, dev: dev / eps, devBad: devBad / eps };
  }, [x, eps, y, z, A, J, Jbad]);

  // imágenes de la cuadrícula del dominio (contexto global, tenue)
  const grids = useMemo(() => {
    const lines: Vec2[][] = [];
    for (const c of GRID) {
      lines.push(SAMPLES.map((s) => [c, s] as Vec2));
      lines.push(SAMPLES.map((s) => [s, c] as Vec2));
    }
    return {
      g1: lines,
      g2: lines.map((l) => l.map((p) => r4(fMap(p)))),
      g3: lines.map((l) => l.map((p) => r4(gMap(fMap(p))))),
    };
  }, []);

  const box1 = zoom ? fitBox(geo.c1) : { x: [-1.7, 1.7] as [number, number], y: [-1.7, 1.7] as [number, number] };
  const box2 = zoom ? fitBox([...geo.t2, ...geo.l2]) : { x: [-2.3, 2.7] as [number, number], y: [-2.7, 2.3] as [number, number] };
  const box3 = zoom ? fitBox([...geo.t3, ...geo.l3, ...(wrong ? geo.b3 : [])]) : { x: [-1.15, 1.15] as [number, number], y: [-1.15, 1.15] as [number, number] };

  const ph = narrow ? 230 : 250;
  const gridLines = (ls: Vec2[][]) => ls.map((l, i) => <Curve key={i} points={l} color="var(--ink-3)" width={0.8} opacity={0.35} />);
  const lw = zoom ? 2.25 : 1.75;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Drag $\\vb{x}$, change $\\varepsilon$ and turn on the magnifier: as $\\varepsilon$ decreases, the exact image and ellipse become indistinguishable." : "Arrastra $\\vb{x}$, cambia $\\varepsilon$ y activa la lupa: al reducir $\\varepsilon$, la imagen exacta y la elipse se confunden."}
      onReset={() => {
        setX(X0);
        setEps(EPS0);
        setPhi(PHI0);
        setPlaying(false);
        setZoom(false);
        setWrong(false);
      }}
      controls={
        <>
          <Slider label={en ? "Perturbation circle radius $\\varepsilon$" : "Radio $\\varepsilon$ del círculo de perturbaciones"} value={eps} min={0.04} max={0.6} step={0.01} onChange={setEps} color={TRUE_C} />
          <Slider label={en ? "Direction of $\\vb{v}$ (angle)" : "Dirección de $\\vb{v}$ (ángulo)"} value={phi} min={0} max={6.28} step={0.01} onChange={(p) => { setPlaying(false); setPhi(p); }} color={TAN} format={(p) => `${Math.round((p * 180) / Math.PI)}°`} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setPlaying((p) => !p)} variant={playing ? 'primary' : 'default'}>
              {playing ? (en ? 'Pause rotation of v' : 'Pausar el giro de v') : (en ? 'Rotate v' : 'Girar v')}
            </Button>
          </div>
          <Toggle label={en ? "Magnifier (scale $\\propto \\varepsilon$)" : "Lupa (escala $\\propto \\varepsilon$)"} checked={zoom} onChange={setZoom} />
          <Toggle label={en ? "Common mistake: evaluate $\\mat{J}_g$ at $\\vb{x}$" : "Error típico: evaluar $\\mat{J}_g$ en $\\vb{x}$"} checked={wrong} onChange={setWrong} color={BAD_C} />
        </>
      }
      readouts={
        <>
          <div style={{ overflowX: 'auto', overflowY: 'hidden', padding: '0.1rem 0' }}>
            <Tex>{`\\underbrace{${texMat2(B)}}_{\\mat{J}_g(f(\\vb{x}))}\\,\\underbrace{${texMat2(A)}}_{\\mat{J}_f(\\vb{x})} = \\underbrace{${texMat2(J)}}_{\\mat{J}_{g\\circ f}(\\vb{x})}`}</Tex>
          </div>
          <Readout label={en ? "Maximum deviation in panel 3, divided by $\\varepsilon$" : "Desviación máxima en el panel 3, dividida por $\\varepsilon$"} value={tn(geo.dev, 3).replace('-', '−')} emphasis color={LIN_C} />
          {wrong && <Readout label={en ? "The same, with $\\mat{J}_g(\\vb{x})$" : "La misma, con $\\mat{J}_g(\\vb{x})$"} value={tn(geo.devBad, 3).replace('-', '−')} color={BAD_C} />}
          {wrong ? (
            <Callout tone="warn">
              <RichText text={en ? "Evaluating $\\mat{J}_g$ at $\\vb{x}$ can leave a nonzero scaled deviation as $\\varepsilon$ decreases. Compare the red ellipse: at points where the two Jacobians agree, the error can also vanish. $g$ acts on $f(\\vb{x})$." : "Evaluar $\\mat{J}_g$ en $\\vb{x}$ puede dejar una desviación escalada no nula al reducir $\\varepsilon$. Compara la elipse roja: si los dos jacobianos coinciden en un punto, el error también puede anularse. $g$ actúa sobre $f(\\vb{x})$."} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={en ? "Halve $\\varepsilon$: the deviation divided by $\\varepsilon$ also roughly halves. The error is $O(\\varepsilon^2)$." : "Reduce $\\varepsilon$ a la mitad: la desviación dividida por $\\varepsilon$ también se reduce a la mitad, más o menos. El error es $O(\\varepsilon^2)$."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ padding: '0 0.25rem 0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'exact image of the circle' : 'imagen exacta del círculo', color: TRUE_C, kind: 'line' },
            { label: en ? 'linear prediction (Jacobians)' : 'predicción lineal (jacobianos)', color: LIN_C, kind: 'dash' },
            { label: en ? '$\\vb{v}$ and its images' : '$\\vb{v}$ y sus imágenes', color: TAN, kind: 'arrow' },
            ...(wrong ? [{ label: en ? 'with $\\mat{J}_g$ at the wrong point' : 'con $\\mat{J}_g$ en el punto equivocado', color: BAD_C, kind: 'dash' as const }] : []),
          ]}
        />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))', gap: '0.75rem' }}>
        <Panel title={en ? "1. Input: $\\vb{x} + \\varepsilon\\,\\vb{u}$" : "1. Entrada: $\\vb{x} + \\varepsilon\\,\\vb{u}$"}>
          <Plot x={box1.x} y={box1.y} height={ph} ticks={false} ariaLabel={en ? "Perturbation circle around x" : "Círculo de perturbaciones alrededor de x"}>
            {gridLines(grids.g1)}
            <Curve points={geo.c1} color="none" closed fill="var(--viz-1)" opacity={0.13} />
            <Curve points={geo.c1} color={TRUE_C} width={lw} closed />
            <Arrow from={x} to={add(x, v)} color={TAN} width={2.25} headSize={8} label="\vb{v}" labelOffset={[8, -14]} />
            <Draggable
              value={x}
              onChange={(p) => setX([clamp(Math.round(p[0] * 100) / 100, -1.4, 1.4), clamp(Math.round(p[1] * 100) / 100, -1.4, 1.4)])}
              color="var(--ink-2)"
              r={6}
              label="\vb{x}"
              labelOffset={[-22, 16]}
              name={en ? "point x" : "punto x"}
            />
          </Plot>
        </Panel>
        <Panel title={en ? "2. After $f$: $\\mat{J}_f(\\vb{x})$" : "2. Tras $f$: $\\mat{J}_f(\\vb{x})$"}>
          <Plot x={box2.x} y={box2.y} height={ph} ticks={false} ariaLabel={en ? "Image of the circle under f and linearization ellipse" : "Imagen del círculo por f y elipse de la linealización"}>
            {gridLines(grids.g2)}
            <Curve points={geo.t2} color="none" closed fill="var(--viz-1)" opacity={0.13} />
            <Curve points={geo.t2} color={TRUE_C} width={lw} closed />
            <Curve points={geo.l2} color={LIN_C} width={lw} dashed closed />
            <Arrow from={y} to={add(y, matVec2(A, v))} color={TAN} width={2.25} headSize={8} />
            <PointMark at={y} r={4} color="var(--ink-2)" />
            <Label at={y} tex="f(\vb{x})" offset={[-26, 18]} />
          </Plot>
        </Panel>
        <Panel title={en ? "3. After $g$: $\\mat{J}_g(f(\\vb{x}))\\,\\mat{J}_f(\\vb{x})$" : "3. Tras $g$: $\\mat{J}_g(f(\\vb{x}))\\,\\mat{J}_f(\\vb{x})$"}>
          <Plot x={box3.x} y={box3.y} height={ph} ticks={false} ariaLabel={en ? "Image of the circle under g composed with f and ellipse of the Jacobian product" : "Imagen del círculo por g compuesta con f y elipse del producto de jacobianos"}>
            {gridLines(grids.g3)}
            <Curve points={geo.t3} color="none" closed fill="var(--viz-1)" opacity={0.13} />
            <Curve points={geo.t3} color={TRUE_C} width={lw} closed />
            <Curve points={geo.l3} color={LIN_C} width={lw} dashed closed />
            {wrong && <Curve points={geo.b3} color={BAD_C} width={lw} dashed closed />}
            <Arrow from={z} to={add(z, matVec2(J, v))} color={TAN} width={2.25} headSize={8} />
            <PointMark at={z} r={4} color="var(--ink-2)" />
            <Label at={z} tex="g(f(\vb{x}))" offset={zoom ? [-34, 18] : [0, Math.round(22 + 100 * eps)]} />
          </Plot>
        </Panel>
      </div>
    </Widget>
  );
}
