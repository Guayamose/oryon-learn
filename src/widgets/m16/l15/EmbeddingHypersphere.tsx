import { useState, type PointerEvent } from 'react';
import { Readout, Select, Slider, Widget, num, r2 } from '@/widgets/kit';

type Vec = [number, number, number];
type Mode = 'softmax' | 'triplets' | 'arcface';
type State = { points: Vec[]; centers: Vec[]; step: number };
const palette = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)'];
const classOf = (i: number) => Math.floor(i / 4);
const unit = (v: Vec): Vec => { const n = Math.hypot(...v) || 1; return [v[0] / n, v[1] / n, v[2] / n]; };
const dot = (a: Vec, b: Vec) => Math.max(-1, Math.min(1, a[0]*b[0] + a[1]*b[1] + a[2]*b[2]));
const distance2 = (a: Vec, b: Vec) => 2 - 2*dot(a, b);
const spherical = (longitude: number, latitude: number): Vec => [Math.cos(latitude)*Math.cos(longitude), Math.sin(latitude), Math.cos(latitude)*Math.sin(longitude)];

export function initialState(): State {
  const centers = [-1.1, 0.1, 1.25].map((a, i) => spherical(a, (i-1)*0.14));
  const offsets: [number, number][] = [[-0.48, 0.28], [-0.18, -0.26], [0.25, 0.22], [0.48, -0.2]];
  const points = centers.flatMap((_, c) => offsets.map(([da, db]) => spherical([-1.1, 0.1, 1.25][c]+da, (c-1)*0.14+db)));
  return { points, centers, step: 0 };
}

function meanCenters(points: Vec[]): Vec[] {
  return [0, 1, 2].map((c) => unit(points.slice(c*4, c*4+4).reduce<Vec>((a, v) => [a[0]+v[0], a[1]+v[1], a[2]+v[2]], [0, 0, 0])));
}

export function objective(points: Vec[], centers: Vec[], mode: Mode, margin: number): number {
  const z = points.map(unit), w = centers.map(unit);
  if (mode === 'triplets') {
    let loss = 0;
    for (let i = 0; i < z.length; i++) {
      const pos = z.map((v, j) => j !== i && classOf(j) === classOf(i) ? distance2(z[i], v) : -Infinity);
      const neg = z.map((v, j) => classOf(j) !== classOf(i) ? distance2(z[i], v) : Infinity);
      loss += Math.max(0, Math.max(...pos) - Math.min(...neg) + margin);
    }
    return loss / z.length;
  }
  let loss = 0;
  for (let i = 0; i < z.length; i++) {
    const label = classOf(i);
    const logits = w.map((v, c) => {
      const cosine = Math.max(-1 + 1e-7, Math.min(1 - 1e-7, dot(z[i], v)));
      return 8 * (mode === 'arcface' && c === label
        ? cosine*Math.cos(margin) - Math.sqrt(1-cosine*cosine)*Math.sin(margin) : cosine);
    });
    const m = Math.max(...logits);
    loss += m + Math.log(logits.reduce((sum, x) => sum + Math.exp(x-m), 0)) - logits[label];
  }
  return loss / z.length;
}

export function update(state: State, mode: Mode, margin: number): State {
  // Diferencias centrales y descenso proyectado sobre la esfera unidad.
  const eps = 1e-4, lr = 0.15;
  const points = state.points.map((x) => [...x] as Vec);
  const centers = state.centers.map((x) => [...x] as Vec);
  const vectors = mode === 'triplets' ? [points] : [points, centers];
  const gradients: Vec[][] = vectors.map((group) => group.map(() => [0, 0, 0]));
  for (let group = 0; group < vectors.length; group++) for (let i = 0; i < vectors[group].length; i++) for (let d = 0; d < 3; d++) {
    vectors[group][i][d] += eps;
    const plus = objective(points, centers, mode, margin);
    vectors[group][i][d] -= 2*eps;
    const minus = objective(points, centers, mode, margin);
    vectors[group][i][d] += eps;
    gradients[group][i][d] = (plus-minus)/(2*eps);
  }
  const nextPoints = points.map((v, i) => unit(v.map((x, d) => x-lr*gradients[0][i][d]) as Vec));
  const nextCenters = mode === 'triplets' ? meanCenters(nextPoints)
    : centers.map((v, i) => unit(v.map((x, d) => x-lr*gradients[1][i][d]) as Vec));
  return { points: nextPoints, centers: nextCenters, step: state.step+1 };
}

const angle = (a: Vec, b: Vec) => Math.acos(dot(unit(a), unit(b)))*180/Math.PI;
function project(v: Vec, yaw: number, pitch: number): [number, number, number] {
  const x = v[0]*Math.cos(yaw)-v[2]*Math.sin(yaw);
  const depth = v[0]*Math.sin(yaw)+v[2]*Math.cos(yaw);
  return [x, v[1]*Math.cos(pitch)-depth*Math.sin(pitch), v[1]*Math.sin(pitch)+depth*Math.cos(pitch)];
}

export default function HyperspherePrototype({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [mode, setMode] = useState<Mode>('softmax');
  const [margin, setMargin] = useState(0.3);
  const [state, setState] = useState<State>(initialState);
  const [yaw, setYaw] = useState(0.35), [pitch, setPitch] = useState(-0.2);
  const [drag, setDrag] = useState<{x: number; y: number} | null>(null);
  const centers = mode === 'triplets' ? meanCenters(state.points) : state.centers;
  const minAngle = Math.min(angle(centers[0], centers[1]), angle(centers[0], centers[2]), angle(centers[1], centers[2]));
  const loss = objective(state.points, centers, mode, margin);
  const objects = [...state.points.map((v, i) => ({ v, c: classOf(i), center: false, key: `p${i}` })),
    ...centers.map((v, c) => ({v, c, center: true, key: `c${c}`}))]
    .map((item) => ({ ...item, projected: project(item.v, yaw, pitch) })).sort((a, b) => a.projected[2]-b.projected[2]);
  const reset = () => { setMode('softmax'); setMargin(0.3); setState(initialState()); setYaw(0.35); setPitch(-0.2); };
  const move = (event: PointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    setYaw((v) => v+(event.clientX-drag.x)*0.01);
    setPitch((v) => Math.max(-1.5, Math.min(1.5, v+(event.clientY-drag.y)*0.01)));
    setDrag({x: event.clientX, y: event.clientY});
  };
  return <Widget layout="bottom" ariaLabel={en?"Embeddings on a hypersphere":"Embeddings en una hiperesfera"}
    hint={en?"Drag the sphere or use arrow keys; advance optimization and compare from the same starting point.":"Arrastra la esfera o usa las flechas; avanza la optimización y compara desde el mismo inicio."} onReset={reset}
    controls={<>
      <Select<Mode> label={en?"Objective":"Objetivo"} value={mode} onChange={(v) => {setMode(v); setState(initialState());}}
        options={[{value:'softmax',label:(en?"Normalized softmax":"Softmax normalizada")}, {value:'triplets',label:(en?"Hard triplets":"Tripletes difíciles")}, {value:'arcface',label:'ArcFace'}]}/>
      {mode !== 'softmax' && <Slider label={mode === 'triplets' ? (en?"Margin in squared distance":"Margen en distancia al cuadrado") : (en?"Angular margin in radians (ArcFace)":"Margen angular en radianes (ArcFace)")} value={margin} min={0} max={0.6} step={0.05} onChange={(value) => {setMargin(value); setState(initialState());}}/>}
      <button type="button" onClick={() => setState((s) => update(s, mode, margin))}
        style={{background:'var(--surface)',color:'var(--ink)',border:'1px solid var(--line)',padding:'0.55rem',cursor:'pointer'}}>{en?"One descent step":"Un paso de descenso"}</button>
    </>}
    readouts={<><Readout label={en?"Step":"Paso"} value={String(state.step)}/><Readout label={en?"Loss":"Pérdida"} value={num(loss, 4)} emphasis/><Readout label={en?"Minimum angle between centers":"Ángulo mínimo entre centros"} value={`${num(minAngle, 1)}°`}/></>}>
    <svg viewBox="0 0 400 330" role="img" tabIndex={0} aria-label={en?"Rotatable sphere with twelve embeddings and three centers":"Esfera girable con doce embeddings y tres centros"}
      onPointerDown={(e) => {e.currentTarget.setPointerCapture(e.pointerId); setDrag({x:e.clientX,y:e.clientY});}}
      onPointerMove={move} onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}
      onKeyDown={(e) => {if (e.key === 'ArrowLeft') setYaw((x) => x-0.1); else if (e.key === 'ArrowRight') setYaw((x) => x+0.1); else if (e.key === 'ArrowUp') setPitch((x) => Math.max(-1.5,x-0.1)); else if (e.key === 'ArrowDown') setPitch((x) => Math.min(1.5,x+0.1)); else return; e.preventDefault();}}
      style={{display:'block',width:'100%',maxWidth:520,height:'auto',touchAction:'none',cursor:'grab'}}>
      <circle cx="200" cy="165" r="130" fill="var(--surface)" stroke="var(--line)" strokeWidth="2"/>
      <ellipse cx="200" cy="165" rx="130" ry={r2(Math.max(2, 130*Math.abs(Math.sin(pitch))))} fill="none" stroke="var(--line)" strokeDasharray="4 5"/>
      {objects.map(({projected:[x,y,z],c,center,key}) => <g key={key} opacity={z < 0 ? 0.5 : 1}>
        <circle cx={r2(200+130*x)} cy={r2(165-130*y)} r={center ? 9 : 5} fill={center ? 'var(--surface)' : palette[c]} stroke={palette[c]} strokeWidth={center ? 3 : 1}/>
      </g>)}
    </svg>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? <>The points are directly optimized unit vectors, not images or a CNN. Hollow circles are normalized class weights in softmax and ArcFace; for triplets they are normalized means. Central differences, a fixed step and renormalization after each update are used. A classical gradient may not exist at ties or corners of the loss. Mining uses the farthest positive and nearest negative in the batch; changing mode or margin resets the trajectory.</> : <>Los puntos son vectores unitarios optimizados directamente, no imágenes ni una CNN. Los círculos huecos son pesos de clase normalizados en softmax y ArcFace; en tripletes son medias normalizadas. Se usan diferencias centrales, paso fijo y renormalización tras cada actualización. En empates o esquinas de la pérdida puede no existir un gradiente clásico. La minería usa el positivo más lejano y el negativo más próximo del lote; cambiar modo o margen reinicia la trayectoria.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? <>ArcFace uses the target logit cos(θ+m), scale 8 and the specified margin; no monotonic extension is applied here when θ+m exceeds π. Results depend on initialization and do not prove that one loss always separates classes better.</> : <>ArcFace usa el logit objetivo cos(θ+m), escala 8 y el margen indicado; aquí no se aplica extensión monótona para θ+m mayor que π. Los resultados dependen del inicio y no prueban que una pérdida siempre separe mejor las clases.</>}</p>
  </Widget>;
}
