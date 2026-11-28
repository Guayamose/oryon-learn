import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Parametric,
  Curve,
  PointMark,
  MatrixInput,
  Select,
  Slider,
  Readout,
  Callout,
  RichText,
  Legend,
  LineChart,
  ControlGroup,
  useNarrow,
  ROLE,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { mv, norm1, norm2, normInf, spectralRadius, weighted, Poly, ClientOnly, sci } from './lib';

/*
  Interactivo 3 de m03-l05: ¿contractiva en qué norma?
  Pregunta: x ↦ Ax + b converge para todo x₀ si y solo si ρ(A) < 1, pero ¿en qué norma es una contracción?
  El plano está centrado en el punto fijo x* = (I − A)⁻¹b, así que se dibujan los errores e_k = x_k − x* = Aᵏe₀.
  Se ven la bola unidad de ℓ2 (azul) y la de la norma ℓ∞ ponderada ‖x‖_w = max(|x₁|, w|x₂|) (verde) junto con sus
  imágenes por A. A es una contracción en una norma exactamente cuando la imagen de su bola cabe dentro de la bola,
  es decir, cuando la norma inducida es < 1. Con la matriz no normal, ρ(A) = 0.5 pero ‖A‖₂ ≈ 1.65: el error crece
  al principio en ℓ2 y luego converge; un peso w ≈ 4 da una norma en la que sí contrae desde el primer paso. Con γP
  (un operador de Bellman de dos estados) contrae en ℓ∞ y no en ℓ2.
*/

type Key = 'nonnormal' | 'bellman' | 'rot' | 'sym' | 'expand';
const PRESETS: Record<Key, { label: string; A: Mat2; w: number; e0: Vec2 }> = {
  nonnormal: { label: 'No normal: ρ = 0.5', A: [[0.5, 1.5], [0, 0.5]], w: 1, e0: [0.25, 1] },
  bellman: { label: 'Bellman: γP con γ = 0.9', A: [[0.09, 0.81], [0.09, 0.81]], w: 1, e0: [-0.3, 1] },
  rot: { label: 'Giro de 45° con escala 0.8', A: [[0.57, -0.57], [0.57, 0.57]], w: 1, e0: [1, 1] },
  sym: { label: 'Simétrica', A: [[0.5, 0.2], [0.2, 0.3]], w: 1, e0: [1, 0.6] },
  expand: { label: 'Espiral hacia fuera: ρ > 1', A: [[0.6, -0.9], [0.9, 0.6]], w: 1, e0: [0.6, 0.2] },
};

const K = 30;
const C2 = 'var(--viz-1)';
const CW = 'var(--viz-6)';
const CE = 'var(--viz-5)';

const CIRCLE: Vec2[] = Array.from({ length: 180 }, (_, i) => [Math.cos((i * Math.PI) / 90), Math.sin((i * Math.PI) / 90)] as Vec2);

const nW = (x: Vec2, w: number) => Math.max(Math.abs(x[0]), w * Math.abs(x[1]));
const n2 = (x: Vec2) => Math.hypot(x[0], x[1]);

export default function NormDependentContraction({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const labelsEn: Record<Key, string> = { nonnormal: 'Nonnormal: ρ = 0.5', bellman: 'Bellman: γP with γ = 0.9', rot: '45° rotation, scale 0.8', sym: 'Symmetric', expand: 'Outward spiral: ρ > 1' };
  const [key, setKey] = useState<Key>('nonnormal');
  const [A, setA] = useState<Mat2>(PRESETS.nonnormal.A);
  const [ws, setWs] = useState(0); // log2 del peso
  const [e0, setE0] = useState<Vec2>(PRESETS.nonnormal.e0);
  const narrow = useNarrow();
  const w = Math.round(2 ** ws * 100) / 100;

  const rho = spectralRadius(A);
  const a2 = norm2(A);
  const a1 = norm1(A);
  const aInf = normInf(A);
  const aW = normInf(weighted(A, w));

  const iters = useMemo(() => {
    const es: Vec2[] = [e0];
    for (let i = 0; i < K; i++) es.push(mv(A, es[es.length - 1]));
    return es;
  }, [A, e0]);

  const floor = 1e-8;
  const s2: [number, number][] = [];
  const sW: [number, number][] = [];
  const sR: [number, number][] = [];
  const base2 = n2(e0) || 1;
  const baseW = nW(e0, w) || 1;
  let peak = 1;
  let peakK = 0;
  for (let i = 0; i <= K; i++) {
    const r2 = n2(iters[i]) / base2;
    const rW = nW(iters[i], w) / baseW;
    if (r2 > peak) {
      peak = r2;
      peakK = i;
    }
    if (r2 >= floor && r2 < 1e4) s2.push([i, r2]);
    if (rW >= floor && rW < 1e4) sW.push([i, rW]);
    const rr = rho ** i;
    if (rr >= floor && rr < 1e4) sR.push([i, rr]);
  }

  // imágenes de las bolas unidad
  const box: Vec2[] = [[1, 1 / w], [-1, 1 / w], [-1, -1 / w], [1, -1 / w]];
  const boxImg = box.map((p) => mv(A, p));

  const status = (() => {
    if (rho >= 1) return { tone: 'warn' as const, text: en ? `$\\rho(\\mat{A}) = ${sci(rho)} \\ge 1$: no norm makes the iteration contractive and errors do not tend to zero.` : `$\\rho(\\mat{A}) = ${sci(rho)} \\ge 1$: ninguna norma hace contractiva la iteración y los errores no tienden a cero.` };
    if (a2 < 1 && aW < 1) return { tone: 'good' as const, text: en ? 'Both norms certify contraction: both images fit inside their balls.' : 'Las dos normas certifican la contracción: las dos imágenes caben dentro de sus bolas.' };
    if (aW < 1) return { tone: 'good' as const, text: en ? `It contracts in $\\|\\cdot\\|_w$ (factor ${sci(aW)}) although $\\|\\mat{A}\\|_2 = ${sci(a2)} \\ge 1$: the ellipse leaves the circle, but the parallelogram fits in the rectangle.` : `Contrae en $\\|\\cdot\\|_w$ (factor ${sci(aW)}) aunque $\\|\\mat{A}\\|_2 = ${sci(a2)} \\ge 1$: la elipse sale del círculo, pero el paralelogramo cabe en el rectángulo.` };
    if (a2 < 1) return { tone: 'good' as const, text: en ? `It contracts in $\\ell_2$ (factor ${sci(a2)}) but not in $\\|\\cdot\\|_w$, where induced norm is ${sci(aW)}.` : `Contrae en $\\ell_2$ (factor ${sci(a2)}) pero no en $\\|\\cdot\\|_w$, donde la norma inducida vale ${sci(aW)}.` };
    return { tone: 'info' as const, text: en ? `$\\rho(\\mat{A}) = ${sci(rho)} < 1$: it converges, but neither $\\ell_2$ nor this $\\|\\cdot\\|_w$ certifies it in one step. Move weight $w$: a norm in which it contracts exists.` : `$\\rho(\\mat{A}) = ${sci(rho)} < 1$: converge, pero ni $\\ell_2$ ni este $\\|\\cdot\\|_w$ lo certifican en un paso. Mueve el peso $w$: existe una norma en la que contrae.` };
  })();

  const R = 2.6;
  return (
    <Widget
      locale={locale}
      onReset={() => {
        setKey('nonnormal');
        setA(PRESETS.nonnormal.A);
        setWs(0);
        setE0(PRESETS.nonnormal.e0);
      }}
      hint={en ? 'Edit $\\mat{A}$ or choose an example, drag initial error $\\vb{e}_0$ and move weight $w$. It contracts in a norm if the image of its ball fits inside.' : 'Edita $\\mat{A}$ o elige un ejemplo, arrastra el error inicial $\\vb{e}_0$ y mueve el peso $w$. Contrae en una norma si la imagen de su bola cabe dentro.'}
      controls={
        <>
          <Select
            label={en ? 'Example' : 'Ejemplo'}
            value={key}
            options={(Object.keys(PRESETS) as Key[]).map((k) => ({ value: k, label: en ? labelsEn[k] : PRESETS[k].label }))}
            onChange={(k) => {
              setKey(k);
              setA(PRESETS[k].A);
              setE0(PRESETS[k].e0);
              setWs(Math.log2(PRESETS[k].w));
            }}
          />
          <ControlGroup title={en ? 'Entries of A' : 'Entradas de A'}>
            <ClientOnly minHeight={64}>
              <MatrixInput value={A} onChange={(m) => setA(m as Mat2)} step={0.05} name="A" columnColors={[ROLE.e1, ROLE.e2]} />
            </ClientOnly>
          </ControlGroup>
          <Slider label={en ? 'Weight $w$ in $\\|\\vb{x}\\|_w = \\max(|x_1|, w|x_2|)$' : 'Peso $w$ de $\\|\\vb{x}\\|_w = \\max(|x_1|, w|x_2|)$'} value={ws} min={-2} max={3.32} step={0.01} onChange={setWs} format={() => sci(w)} color={CW} />
        </>
      }
      readouts={
        <>
          <Readout label="$\rho(\mat{A})$" value={sci(rho)} emphasis />
          <Readout label="$\|\mat{A}\|_2$" value={sci(a2)} color={a2 < 1 ? undefined : 'var(--viz-8)'} />
          <Readout label="$\|\mat{A}\|_w = \|\mat{D}\mat{A}\mat{D}^{-1}\|_\infty$" value={sci(aW)} color={aW < 1 ? undefined : 'var(--viz-8)'} />
          <Readout label={en ? '$\\|\\mat{A}\\|_1$ and $\\|\\mat{A}\\|_\\infty$' : '$\\|\\mat{A}\\|_1$ y $\\|\\mat{A}\\|_\\infty$'} value={`${sci(a1)},  ${sci(aInf)}`} />
          <Readout label={en ? 'Maximum $\\|\\vb{e}_k\\|_2 / \\|\\vb{e}_0\\|_2$' : 'Máximo de $\\|\\vb{e}_k\\|_2 / \\|\\vb{e}_0\\|_2$'} value={`${sci(peak)} ${en ? 'at' : 'en'} k = ${peakK}`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-R, R]} y={[-R, R]} height={narrow ? 320 : 380} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? 'Unit balls, their images under A and iteration errors' : 'Bolas unidad, sus imágenes por A y los errores de la iteración'}>
            <Poly points={box} fill={CW} fillOpacity={0.08} stroke={CW} width={2} />
            <Poly points={boxImg} fill={CW} fillOpacity={0} stroke={CW} width={1.75} dashed />
            <Poly points={CIRCLE} fill={C2} fillOpacity={0.08} stroke={C2} width={2} />
            <Parametric f={(t) => mv(A, [Math.cos(t), Math.sin(t)])} color={C2} width={1.75} dashed />
            <Curve points={iters} color={CE} width={1.25} opacity={0.55} />
            {iters.slice(1).map((p, i) =>
              Math.abs(p[0]) < R && Math.abs(p[1]) < R ? <PointMark key={i} at={p} color={CE} r={Math.max(2, 4 - i * 0.12)} /> : null,
            )}
            <PointMark at={[0, 0]} color="var(--ink)" r={4} hollow />
            <Draggable value={e0} onChange={setE0} color={CE} r={7} label="\vb{e}_0" labelOffset={[10, -14]} name={en ? 'initial error e0' : 'error inicial e0'} snap={0.05} />
          </Plot>
          <div style={{ marginTop: '0.4rem' }}>
            <Legend
              items={[
                { label: en ? '$\\ell_2$ ball and its image under $\\mat{A}$' : 'bola de $\\ell_2$ y su imagen por $\\mat{A}$', color: C2, kind: 'line' },
                { label: en ? '$\\|\\cdot\\|_w$ ball and its image' : 'bola de $\\|\\cdot\\|_w$ y su imagen', color: CW, kind: 'line' },
                { label: en ? 'errors $\\vb{e}_k = \\mat{A}^k\\vb{e}_0$ (origin $= \\vb{x}^*$)' : 'errores $\\vb{e}_k = \\mat{A}^k\\vb{e}_0$ (origen $= \\vb{x}^*$)', color: CE, kind: 'dot' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 220 : 300}
            series={[
              { name: '$\\|\\vb{e}_k\\|_w / \\|\\vb{e}_0\\|_w$', points: sW, color: CW },
              { name: '$\\|\\vb{e}_k\\|_2 / \\|\\vb{e}_0\\|_2$', points: s2, color: C2 },
              { name: '$\\rho(\\mat{A})^k$', points: sR, color: 'var(--ink-2)', dashed: true },
            ]}
            x={{ label: en ? 'iteration k' : 'iteración k', domain: [0, K] }}
            y={{ label: en ? 'relative error' : 'error relativo', log: true, domain: [floor, 20] }}
          />
        </div>
      </div>
    </Widget>
  );
}
