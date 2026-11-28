import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Polygon,
  PointMark,
  Arrow,
  Segment,
  Draggable,
  Label,
  Slider,
  Toggle,
  Readout,
  Callout,
  RichText,
  useNarrow,
  num,
  type Vec2,
} from '@/widgets/kit';
import { COL, TRI, ClipToPolygon, toXY, toBary, clampToTri, kl, halfSq, sci, type Vec3 } from './lib';

/*
  Interactivo 2 de m06-l12: bolas de Bregman en el símplex de tres componentes.
  Pregunta: ¿qué forma tiene la «bola» de la divergencia KL y por qué un paso con entropía nunca cae en el borde?
  El lector arrastra el centro y y compara las curvas de nivel de ½‖x − y‖² (círculos, cortados por las aristas)
  con las de KL(x ‖ y), que se aplastan contra la arista cercana y la tocan de forma tangente. Con un radio r y una
  dirección de descenso −g se resuelve el paso «minimizar ⟨g, x⟩ dentro de la bola»: el euclídeo cae exactamente en
  el borde en cuanto la bola lo cruza; el de KL es x ∝ y·exp(−g/λ), siempre con todas las coordenadas positivas.
*/

const LEVELS = [0.005, 0.02, 0.05, 0.1, 0.2, 0.4];
const Y0: Vec3 = [0.5, 0.42, 0.08];
const R0 = Math.log10(0.05);
const PHI0 = -80;
const MIN_C = 0.004;

/** g con ⟨g, x⟩ = ⟨u, P(x)⟩: la función lineal del plano escrita en coordenadas baricéntricas. */
const gFromU = (u: Vec2): Vec3 => TRI.map((v) => u[0] * v[0] + u[1] * v[1]) as Vec3;

/** Paso de KL: x ∝ y·exp(−g/λ) con λ tal que KL(x ‖ y) = r. Si la bola ya contiene el vértice límite, ese vértice. */
function klStep(y: Vec3, g: Vec3, r: number): { x: Vec3; limit: boolean } {
  const at = (logLam: number): Vec3 => {
    const lam = Math.exp(logLam);
    const gmin = Math.min(...g);
    const w = y.map((yi, i) => yi * Math.exp(-(g[i] - gmin) / lam));
    const s = w[0] + w[1] + w[2];
    return w.map((wi) => wi / s) as Vec3;
  };
  let lo = -9;
  let hi = 9;
  if (kl(at(lo), y) <= r) return { x: at(lo), limit: true };
  for (let it = 0; it < 80; it++) {
    const mid = (lo + hi) / 2;
    if (kl(at(mid), y) > r) lo = mid;
    else hi = mid;
  }
  return { x: at(hi), limit: false };
}

/** Paso euclídeo: minimiza ⟨u, p⟩ en el disco de radio ρ centrado en c, cortado por el triángulo. */
function euclidStep(c: Vec2, u: Vec2, rho: number): Vec2 {
  const cand: Vec2[] = [];
  const pc: Vec2 = [c[0] - rho * u[0], c[1] - rho * u[1]];
  const b = toBary(pc);
  if (Math.min(...b) >= -1e-12) cand.push(pc);
  for (let i = 0; i < 3; i++) {
    const a = TRI[i];
    const e = TRI[(i + 1) % 3];
    const d: Vec2 = [e[0] - a[0], e[1] - a[1]];
    // |a + t d − c|² = ρ²  →  t² |d|² + 2 t ⟨a − c, d⟩ + |a − c|² − ρ² = 0
    const ac: Vec2 = [a[0] - c[0], a[1] - c[1]];
    const A = d[0] * d[0] + d[1] * d[1];
    const B = 2 * (ac[0] * d[0] + ac[1] * d[1]);
    const C = ac[0] * ac[0] + ac[1] * ac[1] - rho * rho;
    const disc = B * B - 4 * A * C;
    if (disc < 0) continue;
    const t1 = Math.max(0, (-B - Math.sqrt(disc)) / (2 * A));
    const t2 = Math.min(1, (-B + Math.sqrt(disc)) / (2 * A));
    if (t1 > t2) continue;
    cand.push([a[0] + t1 * d[0], a[1] + t1 * d[1]], [a[0] + t2 * d[0], a[1] + t2 * d[1]]);
  }
  let best = c;
  let bv = Infinity;
  for (const p of cand) {
    const v = u[0] * p[0] + u[1] * p[1];
    if (v < bv) {
      bv = v;
      best = p;
    }
  }
  return best;
}

const triple = (x: ArrayLike<number>) => `(${num(x[0], 3)}, ${num(x[1], 3)}, ${num(x[2], 3)})`;
const clean = (b: Vec3): Vec3 => b.map((v) => (Math.abs(v) < 1e-9 ? 0 : Math.max(0, v))) as Vec3;
const VLAB: { tex: string; off: Vec2 }[] = [
  { tex: '\\vb{e}_1', off: [-26, 6] },
  { tex: '\\vb{e}_2', off: [8, 6] },
  { tex: '\\vb{e}_3', off: [-9, -30] },
];

export default function BregmanBalls({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [yb, setYb] = useState<Vec3>(Y0);
  const [logR, setLogR] = useState(R0);
  const [phi, setPhi] = useState(PHI0);
  const [showE, setShowE] = useState(true);
  const [showK, setShowK] = useState(true);
  const narrow = useNarrow();

  const r = Math.pow(10, logR);
  const yXY = toXY(yb);
  const d: Vec2 = [Math.cos((phi * Math.PI) / 180), Math.sin((phi * Math.PI) / 180)];
  const u: Vec2 = [-d[0], -d[1]];
  const g = gFromU(u);

  const fE = useMemo(() => (x: number, y: number) => halfSq(toBary([x, y]), yb), [yb]);
  const fK = useMemo(
    () => (x: number, y: number) => {
      const b = toBary([x, y]).map((v) => Math.max(v, 1e-12));
      return kl(b, yb);
    },
    [yb],
  );
  const negE = useMemo(() => (x: number, y: number) => -fE(x, y), [fE]);
  const negK = useMemo(() => (x: number, y: number) => -fK(x, y), [fK]);

  const xE = clean(toBary(euclidStep(yXY, u, Math.sqrt(r))));
  const ks = klStep(yb, g, r);
  const xK = ks.x;
  const touchR = Math.min(...yb.map((v) => -Math.log(1 - v)));
  const nearest = yb.indexOf(Math.min(...yb)) + 1;
  const eOnEdge = Math.min(...xE) === 0;

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (en) {
  if (ks.limit) {
    status = { tone: 'warn', text: 'The radius is so large that the KL ball contains a vertex: the constrained step reaches it. Mirror descent does not have this limiting case: it penalizes KL with a fixed weight instead of bounding it, and its step keeps all coordinates positive.' };
  } else if (eOnEdge) {
    status = { tone: 'info', text: `The Euclidean ball crosses an edge and the Euclidean step lands exactly on it, with one coordinate equal to $0$. The KL step has all coordinates positive: it is $\\vb{x} \\propto \\vb{y} \\odot e^{-\\vb{g}/\\lambda}$.` };
  } else {
    status = { tone: 'good', text: `At this radius neither ball touches the boundary. Move the center toward an edge or increase $r$: the KL ball only touches edge $x_${nearest} = 0$ when $r \\ge -\\log(1 - y_${nearest}) = ${num(touchR, 3)}$, and does so tangentially.` };
  }
  } else {
  if (ks.limit) {
    status = { tone: 'warn', text: 'El radio es tan grande que la bola KL contiene ya un vértice: el paso restringido llega a él. Mirror descent no tiene este caso límite: penaliza la KL con un peso fijo en vez de acotarla, y su paso siempre deja todas las coordenadas positivas.' };
  } else if (eOnEdge) {
    status = { tone: 'info', text: `La bola euclídea cruza una arista y el paso euclídeo se queda exactamente en ella, con una coordenada igual a $0$. El paso KL tiene todas las coordenadas positivas: es $\\vb{x} \\propto \\vb{y} \\odot e^{-\\vb{g}/\\lambda}$.` };
  } else {
    status = { tone: 'good', text: `Con este radio ninguna bola toca el borde. Acerca el centro a una arista o sube $r$: la bola KL solo toca la arista $x_${nearest} = 0$ cuando $r \\ge -\\log(1 - y_${nearest}) = ${num(touchR, 3)}$, y lo hace de forma tangente.` };
  }
  }

  const reset = () => {
    setYb(Y0);
    setLogR(R0);
    setPhi(PHI0);
    setShowE(true);
    setShowK(true);
  };

  const arrowLen = 0.16;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Drag the center $\\vb{y}$ toward an edge and change the step radius and direction." : "Arrastra el centro $\\vb{y}$ hacia una arista y cambia el radio y la dirección del paso."}
      controls={
        <>
          <Slider label={en ? "Radius $r$" : "Radio $r$"} value={logR} min={-2.5} max={-0.3} step={0.01} onChange={setLogR} format={(v) => num(Math.pow(10, v), 3)} />
          <Slider label={en ? "Direction of $-\\vb{g}$" : "Dirección de $-\\vb{g}$"} value={phi} min={-180} max={180} step={1} onChange={setPhi} format={(v) => `${num(v, 0)}°`} />
          <Toggle label={en ? "Contours of $\\tfrac12\\norm{\\vb{x} - \\vb{y}}_2^2$" : "Curvas de $\\tfrac12\\norm{\\vb{x} - \\vb{y}}_2^2$"} checked={showE} onChange={setShowE} color={COL.pgd} />
          <Toggle label={en ? "Contours of $\\KL(\\vb{x} \\,\\|\\, \\vb{y})$" : "Curvas de $\\KL(\\vb{x} \\,\\|\\, \\vb{y})$"} checked={showK} onChange={setShowK} color={COL.eg} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Euclidean step: smallest coordinate" : "Paso euclídeo: menor coordenada"} value={eOnEdge ? (en ? '0 (exact)' : '0 (exacto)') : num(Math.min(...xE), 3)} color={COL.pgd} emphasis />
          <Readout label={en ? "KL step: smallest coordinate" : "Paso KL: menor coordenada"} value={sci(Math.min(...xK))} color={COL.eg} emphasis />
          <Readout label={en ? "$\\KL(\\vb{x}_{\\mathrm{KL}} \\,\\|\\, \\vb{y})$ versus $\\KL(\\vb{y} \\,\\|\\, \\vb{x}_{\\mathrm{KL}})$" : "$\\KL(\\vb{x}_{\\mathrm{KL}} \\,\\|\\, \\vb{y})$ frente a $\\KL(\\vb{y} \\,\\|\\, \\vb{x}_{\\mathrm{KL}})$"} value={`${num(kl(xK, yb), 3)} ${en ? 'and' : 'y'} ${num(kl(yb, xK), 3)}`} color={COL.eg} />
          <Readout label={`${en ? 'KL radius touching edge' : 'Radio KL que toca la arista'} $x_${nearest} = 0$`} value={num(touchR, 3)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <Plot x={[-0.14, 1.14]} y={[-0.1, 0.96]} height={narrow ? 320 : 430} grid={false} ticks={false} axes={false} ariaLabel={en ? "Three-component simplex with Euclidean and KL balls" : "Símplex de tres componentes con bolas euclídeas y de KL"}>
        <Polygon points={TRI} fill={COL.set} fillOpacity={0.07} stroke="none" width={0} />
        <ClipToPolygon poly={TRI}>
          {showE && <Contours f={negE} levels={[-r]} color="none" fillRamp={() => 'color-mix(in srgb, var(--viz-1) 16%, transparent)'} resolution={140} />}
          {showK && <Contours f={negK} levels={[-r]} color="none" fillRamp={() => 'color-mix(in srgb, var(--viz-3) 24%, transparent)'} resolution={140} />}
          {showE && <Contours f={fE} levels={LEVELS} color={COL.pgd} width={1} resolution={140} />}
          {showK && <Contours f={fK} levels={LEVELS} color={COL.eg} width={1.2} resolution={140} />}
          {showE && <Contours f={fE} levels={[r]} color={COL.pgd} width={2.2} resolution={140} />}
          {showK && <Contours f={fK} levels={[r]} color={COL.eg} width={2.4} resolution={140} />}
        </ClipToPolygon>
        <Polygon points={TRI} fill="none" fillOpacity={0} stroke="var(--ink-2)" width={1.6} />
        {TRI.map((v, i) => (
          <Label key={i} at={v} tex={VLAB[i].tex} offset={VLAB[i].off} />
        ))}
        <Segment from={yXY} to={[yXY[0] + arrowLen * d[0], yXY[1] + arrowLen * d[1]]} color="var(--ink-3)" width={1.4} dashed />
        <Arrow from={yXY} to={toXY(xE)} color={COL.pgd} width={2.4} />
        <Arrow from={yXY} to={toXY(xK)} color={COL.eg} width={2.4} />
        <PointMark at={toXY(xE)} color={COL.pgd} r={4.5} />
        <PointMark at={toXY(xK)} color={COL.eg} r={4.5} />
        <Draggable
          value={yXY}
          onChange={(p) => setYb(toBary(clampToTri(p, MIN_C)))}
          constrain={(p) => clampToTri(p, MIN_C)}
          color="var(--ink)"
          r={6.5}
          label="\vb{y}"
          labelOffset={[-22, -14]}
          name={en ? "center y of the balls" : "centro y de las bolas"}
        />
      </Plot>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0.2rem 1.4rem', fontSize: 'var(--text-sm)', fontFamily: 'var(--font-mono)', color: 'var(--ink-2)', padding: '0.3rem 0.25rem 0' }}>
        <span>y = {triple(yb)}</span>
        <span style={{ color: COL.pgd }}>{en ? 'Euclidean' : 'euclídeo'} = {triple(xE)}</span>
        <span style={{ color: COL.eg }}>KL = {triple(xK)}</span>
      </div>
    </Widget>
  );
}
