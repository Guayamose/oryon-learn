import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Curve, Draggable, Legend, Plot, Readout, Segmented, Slider, Widget, num, r2, usePlot, type Vec2 } from '@/widgets/kit';

type Candidate = 'equal' | 'weighted' | 'custom';
const SIDE = 41;
const LIMIT = 5;
const CELL = 2 * LIMIT / SIDE;

/** D=AᵀQA−Q con A=[[a,b],[0,c]] y Q=diag(1,q). */
function driftMatrix(a: number, b: number, c: number, q: number) {
  return { d11: a * a - 1, d12: a * b, d22: b * b + q * (c * c - 1) };
}

function largestEigenvalue(a: number, b: number, c: number): number {
  return (a + c) / 2 + Math.hypot((a - c) / 2, b);
}

/** Mide la contracción de AᵀQA respecto de Q, no la norma euclídea de A. */
function contraction(a: number, b: number, c: number, q: number): number {
  return largestEigenvalue(a * a, a * b / Math.sqrt(q), b * b / q + c * c);
}

function drift(x: number, y: number, a: number, b: number, c: number, q: number): number {
  const { d11, d12, d22 } = driftMatrix(a, b, c, q);
  return d11 * x * x + 2 * d12 * x * y + d22 * y * y + 1 + q;
}

function DriftMap({ a, b, c, q }: { a: number; b: number; c: number; q: number }) {
  const { sx, sy } = usePlot();
  const cells = Array.from({ length: SIDE * SIDE }, (_, i) => {
    const x = -LIMIT + (i % SIDE + 0.5) * CELL;
    const y = -LIMIT + (Math.floor(i / SIDE) + 0.5) * CELL;
    return { x, y, value: drift(x, y, a, b, c, q) };
  });
  const maxAbs = Math.max(1e-9, ...cells.map((cell) => Math.abs(cell.value)));
  return <g aria-hidden="true" style={{ pointerEvents: 'none' }}>{cells.map(({ x, y, value }, i) =>
    <rect key={i} x={r2(sx(x - CELL / 2))} y={r2(sy(y + CELL / 2))}
      width={r2(sx(x + CELL / 2) - sx(x - CELL / 2) + 0.2)}
      height={r2(sy(y - CELL / 2) - sy(y + CELL / 2) + 0.2)}
      fill={value < 0 ? 'var(--viz-1)' : 'var(--viz-2)'} fillOpacity={r2(0.14 + 0.78 * Math.sqrt(Math.abs(value) / maxAbs))} />
  )}</g>;
}

function MapLabels() {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10" style={{ pointerEvents: 'none' }}>
    {[-4, -2, 0, 2, 4].map((v) => <text key={`x${v}`} x={r2(sx(v))} y={r2(sy(-5.6))} textAnchor="middle">{v}</text>)}
    {[-4, -2, 0, 2, 4].map((v) => <text key={`y${v}`} x={r2(sx(-5.2))} y={r2(sy(v) + 3)} textAnchor="end">{v}</text>)}
  </g>;
}

/** El análisis espectral de D demuestra o descarta esta candidata fuera de cualquier compacto. */
export default function DriftFunctionLandscape({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [a, setA] = useState(0.65);
  const [b, setB] = useState(0.9);
  const [c, setC] = useState(0.7);
  const [q, setQ] = useState(1);
  const [candidate, setCandidate] = useState<Candidate>('equal');
  const [point, setPoint] = useState<Vec2>([3, 2]);
  const rho = Math.max(Math.abs(a), Math.abs(c));
  const d = driftMatrix(a, b, c, q);
  const largestD = largestEigenvalue(d.d11, d.d12, d.d22);
  const mu = contraction(a, b, c, q);
  const certifies = mu < 1 - 1e-9;
  const chainStable = rho < 1 - 1e-9;
  const lambda = (1 + mu) / 2;
  const intercept = 2 + q - mu;
  const radiusSquared = certifies ? intercept / (lambda - mu) - 1 : null;
  const boundaryVisible = radiusSquared !== null && radiusSquared <= LIMIT * LIMIT * (1 + q);
  const ellipse: Vec2[] = boundaryVisible ? Array.from({ length: 121 }, (_, i) => {
    const angle = 2 * Math.PI * i / 120;
    return [Math.sqrt(radiusSquared!) * Math.cos(angle), Math.sqrt(radiusSquared! / q) * Math.sin(angle)];
  }) : [];
  const choose = (value: Candidate) => {
    setCandidate(value);
    if (value === 'equal') setQ(1);
    if (value === 'weighted') setQ(4);
  };
  return <Widget locale={locale} layout="bottom" onReset={() => { setA(0.65); setB(0.9); setC(0.7); setQ(1); setCandidate('equal'); setPoint([3, 2]); }}
    hint={tr("Cambia la ponderación de V y compara la estabilidad de A con lo que demuestra la candidata elegida.")}
    controls={<>
      <Segmented label={tr("Candidata cuadrática")} value={candidate} onChange={choose} options={[
        { value: 'equal', label: tr("Igual") }, { value: 'weighted', label: tr("Ponderada") }, { value: 'custom', label: tr("Ajustable") },
      ]} />
      <Slider label={tr("Peso q de x₂²")} value={q} min={0.25} max={10} step={0.05} onChange={(value) => { setQ(value); setCandidate('custom'); }} />
      <Slider label={tr("Coeficiente a")} value={a} min={-1.2} max={1.2} step={0.05} onChange={setA} />
      <Slider label={tr("Acoplamiento b")} value={b} min={-1.5} max={1.5} step={0.05} onChange={setB} />
      <Slider label={tr("Coeficiente c")} value={c} min={-1.2} max={1.2} step={0.05} onChange={setC} />
    </>}
    readouts={<>
      <Readout label={tr("Radio espectral de A")} value={num(rho, 3)} />
      <Readout label={tr("Cadena lineal")} value={chainStable ? tr("Estable") : tr("No estable")} />
      <Readout label={tr("Autovalor máximo de D")} value={num(largestD, 3)} />
      <Readout label={tr("Esta V certifica deriva exterior")} value={certifies ? tr("Sí") : 'No'} />
      <Readout label={tr("PV−V en el punto")} value={num(drift(point[0], point[1], a, b, c, q), 3)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("La cadena es Xₜ₊₁=AXₜ+εₜ₊₁ con A=[[a,b],[0,c]] y εₜ iid N(0,I₂). La candidata es V(x)=1+x₁²+qx₂², con q>0. Para cada punto, el color procede del cálculo exacto PV(x)−V(x)=xᵀDx+1+q, donde D=AᵀQA−Q y Q=diag(1,q); no hay simulación Monte Carlo.")}{"\n    "}</p>
    <Plot x={[-6, 6]} y={[-6, 6]} equal height={340} axes={false} grid={false} margin={{ left: 8, right: 8, top: 8, bottom: 8 }} ariaLabel={tr("Mapa de deriva de la función cuadrática para la cadena gaussiana")}>
      <DriftMap a={a} b={b} c={c} q={q} />
      <MapLabels />
      {boundaryVisible && <Curve points={ellipse} color="var(--ink)" width={2} dashed />}
      <Draggable value={point} onChange={([x, y]) => setPoint([Math.max(-LIMIT, Math.min(LIMIT, x)), Math.max(-LIMIT, Math.min(LIMIT, y))])} color="var(--viz-3)" name={tr("Estado seleccionado")} />
    </Plot>
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("x₁ horizontal; x₂ vertical. Arrastra el punto o usa las flechas del teclado.")}{""}</div>
    <Legend items={[
      { label: tr("Deriva negativa"), color: 'var(--viz-1)', kind: 'area' },
      { label: tr("Deriva no negativa"), color: 'var(--viz-2)', kind: 'area' },
      { label: tr("Estado seleccionado"), color: 'var(--viz-3)', kind: 'dot' },
      ...(boundaryVisible ? [{ label: tr("Frontera del conjunto C"), color: 'var(--ink)', kind: 'dash' as const }] : []),
    ]} />
    {certifies ? <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.7rem 0.4rem' }}>
      {"\n      "}{tr("El cálculo global da μ=")}{""}{num(mu, 3)}{""}{tr("<1 para AᵀQA≤μQ. Con λ=(1+μ)/2=")}{""}{num(lambda, 3)}, b₀=2+q−μ={num(intercept, 3)} y C={'{'}x: x₁²+qx₂²≤{num(radiusSquared!, 2)}{'}'}{""}{tr(", se obtiene PV≤λV fuera de C y PV≤λV+b₀ dentro de C.")}{" "}{boundaryVisible ? tr("La línea discontinua marca la parte visible de la frontera de C.") : tr("Este conjunto C contiene la ventana mostrada; su frontera queda fuera del mapa.")}
    </p> : <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.7rem 0.4rem' }}>
      {"\n      "}{tr("No se certifica que D sea definida negativa: esta V no demuestra deriva estrictamente negativa en todas las direcciones exteriores. Eso no demuestra que la cadena sea inestable: una matriz estable puede necesitar otra ponderación o una forma cuadrática con términos cruzados.")}{"\n    "}</p>}
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("El radio espectral de esta A triangular es max(|a|,|c|), independientemente de b. La negatividad en una rejilla finita no prueba una condición global: aquí se usa el cálculo matricial completo. En el caso certificado, C es compacto y pequeño porque el núcleo gaussiano tiene densidad continua estrictamente positiva; junto con irreducibilidad y aperiodicidad, la condición de deriva permite concluir ergodicidad geométrica. La presencia de puntos con deriva positiva cerca del origen no contradice la condición exterior.")}{"\n    "}</p>
  </Widget>;
}
