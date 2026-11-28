import { useMemo, useState } from 'react';
import * as THREE from 'three';
import {
  Widget,
  Plot,
  FunctionGraph,
  Region,
  PointMark,
  Segment,
  Slider,
  Segmented,
  Button,
  Readout,
  Callout,
  Legend,
  RichText,
  useAnimationFrame,
  useNarrow,
  useThemeTokens,
  num,
  ROLE,
  type Vec3,
} from '@/widgets/kit';
import { Scene3D, Curve3D } from '@/widgets/kit/Scene3D';
import { integrate, PlotText } from './lib';

/*
  Interactivo 2 de m03-l11: rebanar un volumen (teorema de Fubini).
  Pregunta: ¿se puede calcular un volumen sumando áreas de secciones, y da igual en qué dirección se corte?
  Un plano que el lector desliza en x o en y corta el sólido bajo la superficie; el área de cada sección se
  acumula en la gráfica de la derecha, y el área bajo esa gráfica es el volumen. Con las superficies suaves los
  dos órdenes coinciden (también en el triángulo, si se recalculan los límites). Con (x² − y²)/(x² + y²)² en
  [0, 1]² cada orden da un número distinto, π/4 y −π/4, porque la integral de |f| es infinita.
*/

type SurfKey = 'smooth' | 'hill' | 'counter';
type Region2 = 'square' | 'triangle';
type Axis = 'x' | 'y';

interface Surf {
  label: string;
  g: (x: number, y: number) => number;
  /** escala vertical y recorte para dibujar */
  zs: number;
  clip: number;
}

const SURFS: Record<SurfKey, Surf> = {
  smooth: { label: 'Colina suave', g: (x, y) => 0.3 + 1.2 * Math.sin(Math.PI * x) * (0.35 + 0.65 * y * y), zs: 1.3, clip: 10 },
  hill: { label: 'Cima gaussiana', g: (x, y) => 0.05 + 1.5 * Math.exp(-7 * ((x - 0.35) ** 2 + (y - 0.6) ** 2)), zs: 1.4, clip: 10 },
  counter: {
    label: 'Contraejemplo',
    g: (x, y) => {
      const d = x * x + y * y;
      return d === 0 ? 0 : (x * x - y * y) / (d * d);
    },
    zs: 0.4,
    clip: 4.5,
  },
};

/** límites de la sección: el plano en x = c recorta y ∈ [lo, hi] */
function limits(region: Region2, axis: Axis, c: number): [number, number] {
  if (region === 'square') return [0, 1];
  return axis === 'x' ? [0, c] : [c, 1]; // triángulo y ≤ x
}

function sliceArea(surf: SurfKey, region: Region2, axis: Axis, c: number): number {
  if (surf === 'counter') return axis === 'x' ? 1 / (1 + c * c) : -1 / (1 + c * c); // exactas: ∫ f dy y ∫ f dx
  const [lo, hi] = limits(region, axis, c);
  if (hi - lo < 1e-12) return 0;
  const g = SURFS[surf].g;
  return integrate((t) => (axis === 'x' ? g(c, t) : g(t, c)), lo, hi, 20);
}

const W = 3; // el dominio [0, 1]² se dibuja en un cuadrado de lado 3
const toWorld = (u: number) => W * u - W / 2;

function SolidMesh({ surf, region }: { surf: SurfKey; region: Region2 }) {
  const tk = useThemeTokens();
  const geom = useMemo(() => {
    const N = 44;
    const { g, zs, clip } = SURFS[surf];
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const lo = new THREE.Color(tk.divNeg);
    const mid = new THREE.Color(tk.divMid);
    const hi = new THREE.Color(tk.divPos);
    const ramp = tk.seq.slice(1, 6).map((c) => new THREE.Color(c));
    const zmax = surf === 'counter' ? clip : 1.5;
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        const x = i / N;
        const y = j / N;
        const v = Math.max(-clip, Math.min(clip, g(x, y)));
        pos.push(toWorld(x), toWorld(y), zs * v);
        const c = new THREE.Color();
        if (surf === 'counter') {
          const u = v / zmax;
          if (u >= 0) c.copy(mid).lerp(hi, Math.min(1, u * 1.6));
          else c.copy(mid).lerp(lo, Math.min(1, -u * 1.6));
        } else {
          const u = Math.max(0, Math.min(1, v / zmax));
          const k = Math.min(ramp.length - 2, Math.floor(u * (ramp.length - 1)));
          c.copy(ramp[k]).lerp(ramp[k + 1], u * (ramp.length - 1) - k);
        }
        col.push(c.r, c.g, c.b);
      }
    const id = (i: number, j: number) => j * (N + 1) + i;
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        // diagonal (i, j) → (i+1, j+1): coincide con y = x en el triángulo y ≤ x
        if (region === 'square' || i >= j) idx.push(id(i, j), id(i + 1, j), id(i + 1, j + 1));
        if (region === 'square' || i > j) idx.push(id(i, j), id(i + 1, j + 1), id(i, j + 1));
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }, [surf, region, tk.divNeg, tk.divMid, tk.divPos, tk.seq.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <mesh geometry={geom}>
      <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.7} transparent opacity={0.92} />
    </mesh>
  );
}

function SliceSheet({ surf, region, axis, c, color }: { surf: SurfKey; region: Region2; axis: Axis; c: number; color: string }) {
  const { top, geom } = useMemo(() => {
    const { g, zs, clip } = SURFS[surf];
    const [lo, hi] = limits(region, axis, c);
    const M = 70;
    const top: Vec3[] = [];
    const pos: number[] = [];
    for (let k = 0; k <= M; k++) {
      const t = lo + ((hi - lo) * k) / M;
      const [x, y] = axis === 'x' ? [c, t] : [t, c];
      const z = zs * Math.max(-clip, Math.min(clip, g(x, y)));
      top.push([toWorld(x), toWorld(y), z]);
    }
    for (let k = 0; k < M; k++) {
      const a = top[k];
      const b = top[k + 1];
      pos.push(a[0], a[1], 0, b[0], b[1], 0, b[0], b[1], b[2], a[0], a[1], 0, b[0], b[1], b[2], a[0], a[1], a[2]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return { top, geom: geo };
  }, [surf, region, axis, c]);
  if (top.length < 2) return null;
  return (
    <group>
      <mesh geometry={geom}>
        <meshBasicMaterial color={color} transparent opacity={0.55} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <Curve3D points={top} color={color} width={3} />
    </group>
  );
}

export default function FubiniSlicing({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [surf, setSurf] = useState<SurfKey>('smooth');
  const [regionSel, setRegionSel] = useState<Region2>('square');
  const [axis, setAxis] = useState<Axis>('x');
  const [c, setC] = useState(0.4);
  const [sweeping, setSweeping] = useState(false);
  const narrow = useNarrow();
  const tk = useThemeTokens();
  const region: Region2 = surf === 'counter' ? 'square' : regionSel;

  useAnimationFrame((_t, dt) => {
    setC((v) => {
      const nv = v + dt * 0.2;
      if (nv >= 1) {
        setSweeping(false);
        return 1;
      }
      return nv;
    });
  }, sweeping);

  // sección en función de la posición, para los dos ejes, en una tabla de 101 puntos
  const tables = useMemo(() => {
    const mk = (ax: Axis) => Array.from({ length: 101 }, (_, i) => sliceArea(surf, region, ax, i / 100));
    return { x: mk('x'), y: mk('y') };
  }, [surf, region]);
  const totals = useMemo(
    () => ({
      x: integrate((t) => sliceArea(surf, region, 'x', t), 0, 1, 24),
      y: integrate((t) => sliceArea(surf, region, 'y', t), 0, 1, 24),
    }),
    [surf, region],
  );

  const table = tables[axis];
  const interp = (t: number) => {
    const p = Math.max(0, Math.min(1, t)) * 100;
    const i = Math.min(99, Math.floor(p));
    return table[i] + (table[i + 1] - table[i]) * (p - i);
  };
  const A = sliceArea(surf, region, axis, c);
  // acumulado con la sección exacta (no con la tabla interpolada), para que en c = 1 coincida con el total
  const acc = c > 0 ? integrate((t) => sliceArea(surf, region, axis, t), 0, c, 24) : 0;
  const lo = Math.min(0, ...table);
  const hi = Math.max(0, ...table);
  const pad = (hi - lo) * 0.14 + 1e-6;
  const agree = Math.abs(totals.x - totals.y) < 1e-6;

  const reset = () => {
    setSurf('smooth');
    setRegionSel('square');
    setAxis('x');
    setC(0.4);
    setSweeping(false);
  };

  const sheetColor = tk.viz[1];
  const footprint: Vec3[] =
    region === 'square'
      ? [[-1.5, -1.5, 0.01], [1.5, -1.5, 0.01], [1.5, 1.5, 0.01], [-1.5, 1.5, 0.01], [-1.5, -1.5, 0.01]]
      : [[-1.5, -1.5, 0.01], [1.5, -1.5, 0.01], [1.5, 1.5, 0.01], [-1.5, -1.5, 0.01]];

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Slide the plane (or press Sweep) and watch the accumulated area grow. Change axes and compare the totals; then try the counterexample." : "Desliza el plano (o pulsa Barrer) y mira cómo crece el área acumulada. Cambia de eje y compara los dos totales; después prueba el contraejemplo."}
      controls={
        <>
          <Segmented<SurfKey> label={en ? "Surface $z = f(x, y)$" : "Superficie $z = f(x, y)$"} value={surf} options={(Object.keys(SURFS) as SurfKey[]).map((k) => ({ value: k, label: en ? ({ smooth: 'Smooth hill', hill: 'Gaussian peak', counter: 'Counterexample' } as const)[k] : SURFS[k].label }))} onChange={(k) => { setSurf(k); setSweeping(false); }} />
          <Segmented<Region2> label={en ? "Integration region" : "Región de integración"} value={region} options={[{ value: 'square', label: en ? 'Square' : 'Cuadrado' }, { value: 'triangle', label: en ? 'Triangle $y \\le x$' : 'Triángulo $y \\le x$' }]} onChange={setRegionSel} />
          <Segmented<Axis> label={en ? "Slice with planes" : "Cortar con planos"} value={axis} options={[{ value: 'x', label: 'x = c' }, { value: 'y', label: 'y = c' }]} onChange={setAxis} />
          <Slider label={en ? "Plane position $c$" : "Posición del plano $c$"} value={c} min={0} max={1} step={0.005} onChange={(v) => { setC(v); setSweeping(false); }} color={sheetColor} />
          <Button variant="primary" onClick={() => { if (!sweeping && c >= 0.999) setC(0); setSweeping(!sweeping); }}>
            {sweeping ? (en ? 'Pause' : 'Pausar') : (en ? 'Sweep' : 'Barrer')}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={axis === 'x' ? (en ? 'Section area, $A(c)$' : 'Área de la sección, $A(c)$') : (en ? 'Section area, $B(c)$' : 'Área de la sección, $B(c)$')} value={num(A, 4)} color={sheetColor} emphasis />
          <Readout label={en ? "Volume accumulated up to $c$" : "Volumen acumulado hasta $c$"} value={num(acc, 4)} color={ROLE.e2} />
          <Readout label={en ? "Total slicing along $x$" : "Total cortando en $x$"} value={num(totals.x, 4)} />
          <Readout label={en ? "Total slicing along $y$" : "Total cortando en $y$"} value={num(totals.y, 4)} />
          <Callout tone={agree ? 'good' : 'warn'}>
            <RichText
              text={
                agree
                  ? (en ? 'Both orders give the same volume: $f$ is continuous on a compact set, so $\\iint\\abs{f}$ is finite and Fubini applies.' : 'Los dos órdenes dan el mismo volumen: $f$ es continua en un compacto, así que $\\iint\\abs{f}$ es finita y Fubini se aplica.')
                  : (en ? 'The two orders do NOT agree. Here $\\iint\\abs{f} = \\infty$: the integral is not absolutely convergent and Fubini does not apply. The positive and negative parts are $+\\infty$ and $-\\infty$.' : 'Los dos órdenes NO coinciden. Aquí $\\iint\\abs{f} = \\infty$: la integral no es absolutamente convergente y Fubini no se aplica. La parte positiva y la negativa valen $+\\infty$ y $-\\infty$.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: narrow ? '0.5rem' : '1rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Scene3D height={narrow ? 300 : 360} extent={2} camera={[4.3, -5.2, 3.4]} ariaLabel={en ? "Solid below the surface sliced by a plane" : "Sólido bajo la superficie cortado por un plano"}>
            <SolidMesh surf={surf} region={region} />
            <SliceSheet surf={surf} region={region} axis={axis} c={c} color={sheetColor} />
            <Curve3D points={footprint} color={tk.ink2} width={1.5} />
          </Scene3D>
          {surf === 'counter' && (
            <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.74rem', color: 'var(--ink-3)', margin: '0.2rem 0 0 0.25rem' }}>
              <RichText text={en ? "Height clipped to $\\pm 4.5$ for drawing only: $f$ is unbounded near the origin." : "Altura recortada a $\\pm 4.5$ solo para dibujar: $f$ no está acotada cerca del origen."} />
            </div>
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
            <RichText text={en ? `Section area as a function of $c$: the area under the curve is the volume` : `Área de la sección en función de $c$: el área bajo la curva es el volumen`} />
          </div>
          <Plot x={[0, 1]} y={[lo - pad, hi + pad]} equal={false} aspect={narrow ? 0.8 : 0.9} margin={{ left: 32 }} xStep={0.25} xLabel={axis === 'x' ? 'x = c' : 'y = c'} ariaLabel={en ? "Section area versus plane position" : "Área de la sección frente a la posición del plano"}>
            <Region f={interp} a={0} b={Math.max(c, 1e-6)} color={ROLE.e2} opacity={0.28} samples={120} />
            <FunctionGraph f={interp} domain={[0, 1]} color="var(--ink)" width={2} samples={101} />
            <Segment from={[c, 0]} to={[c, A]} color={sheetColor} width={2} />
            <PointMark at={[c, A]} color={sheetColor} r={5} />
            <PlotText at={[0.98, hi + pad * 0.55]} anchor="end">
              {axis === 'x' ? 'A(x)' : 'B(y)'}
            </PlotText>
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'cutting plane and section' : 'plano de corte y su sección', color: sheetColor, kind: 'area' },
            { label: en ? 'accumulated volume' : 'volumen acumulado', color: ROLE.e2, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
