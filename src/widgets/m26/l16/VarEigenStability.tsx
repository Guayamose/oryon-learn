import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Curve, Draggable, Legend, MatrixInput, Plot, PointMark, Readout, Slider, VectorField, Widget, num, type Vec2 } from '@/widgets/kit';

type Matrix = [[number, number], [number, number]];
type Complex = { re: number; im: number };
const initial: Matrix = [[0.8, -0.4], [0.4, 0.8]];

function eigenvalues([[a, b], [c, d]]: Matrix): [Complex, Complex] {
  const halfTrace = (a + d) / 2;
  const discriminant = ((a - d) / 2) ** 2 + b * c;
  if (discriminant >= 0) {
    const root = Math.sqrt(discriminant);
    return [{ re: halfTrace + root, im: 0 }, { re: halfTrace - root, im: 0 }];
  }
  const root = Math.sqrt(-discriminant);
  return [{ re: halfTrace, im: root }, { re: halfTrace, im: -root }];
}

function multiply([[a, b], [c, d]]: Matrix, [x, y]: Vec2): Vec2 {
  return [a * x + b * y, c * x + d * y];
}

function complexLabel(value: Complex): string {
  if (Math.abs(value.im) < 1e-10) return num(value.re, 3);
  return `${num(value.re, 3)} ${value.im < 0 ? '−' : '+'} ${num(Math.abs(value.im), 3)}i`;
}

/** Relaciona el espectro de un VAR(1) con las iteraciones de su parte determinista. */
export default function VarEigenStability({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [matrix, setMatrix] = useState<Matrix>(initial);
  const [start, setStart] = useState<Vec2>([2, 0]);
  const [steps, setSteps] = useState(20);
  const eig = eigenvalues(matrix);
  const rho = Math.max(...eig.map(({ re, im }) => Math.hypot(re, im)));
  const spectrumRange = Math.max(1.4, Math.ceil((rho + 0.2) * 10) / 10);
  const circle: Vec2[] = Array.from({ length: 121 }, (_, i) => [Math.cos(2 * Math.PI * i / 120), Math.sin(2 * Math.PI * i / 120)]);
  const path: Vec2[] = [start];
  for (let i = 0; i < steps; i++) {
    const next = multiply(matrix, path[path.length - 1]);
    path.push(next);
    if (Math.max(Math.abs(next[0]), Math.abs(next[1])) > 30) break;
  }
  const extent = Math.max(3, ...path.flatMap(([x, y]) => [Math.abs(x), Math.abs(y)])) * 1.15;
  const actualSteps = path.length - 1;
  const field = (point: Vec2): Vec2 => {
    const next = multiply(matrix, point);
    return [next[0] - point[0], next[1] - point[1]];
  };
  return <Widget locale={locale} layout="bottom" onReset={() => { setMatrix(initial); setStart([2, 0]); setSteps(20); }}
    hint={tr("Edita A y arrastra el estado inicial; observa el círculo unidad y la evolución sin innovaciones.")}
    controls={<>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
        <MatrixInput value={matrix} onChange={(value) => setMatrix(value as Matrix)} min={-2} max={2} step={0.05} digits={2} name={tr("Matriz A")} />
        <div style={{ flex: '1 1 13rem', minWidth: 0 }}><Slider label={tr("Número de pasos")} value={steps} min={1} max={40} step={1} onChange={setSteps} /></div>
      </div>
    </>}
    readouts={<>
      <Readout label={tr("Autovalor 1")} value={complexLabel(eig[0])} />
      <Readout label={tr("Autovalor 2")} value={complexLabel(eig[1])} />
      <Readout label={tr("Radio espectral")} value={num(rho, 3)} />
      <Readout label={tr("Estabilidad estricta")} value={rho < 1 - 1e-10 ? tr("Sí") : rho > 1 + 1e-10 ? 'No' : tr("Frontera")} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La matriz define Xₜ₊₁ = AXₜ + εₜ₊₁. Aquí se dibuja la dinámica determinista con ε=0 y sin constante: cada punto es una iteración discreta. El campo muestra el desplazamiento AX−X, no una ecuación diferencial.")}{""}</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 18rem), 1fr))', gap: '1rem' }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Autovalores en el plano complejo")}{""}</div>
        <Plot x={[-spectrumRange, spectrumRange]} y={[-spectrumRange, spectrumRange]} equal height={290} xLabel={tr("Parte real")} yLabel={tr("Parte imaginaria")} ariaLabel={tr("Autovalores respecto al círculo unidad")}>
          <Curve points={circle} color="var(--ink-2)" width={1.6} dashed />
          {eig.map((z, i) => <PointMark key={i} at={[z.re, z.im]} color={i === 0 ? 'var(--viz-1)' : 'var(--viz-2)'} r={5} />)}
        </Plot>
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Trayectoria y desplazamiento AX−X")}{""}</div>
        <Plot x={[-extent, extent]} y={[-extent, extent]} equal height={290} xLabel="x₁" yLabel="x₂" ariaLabel={tr("Trayectoria determinista en el espacio de estados")}>
          <VectorField f={field} step={extent / 3} scale={0.3} normalize color="var(--ink-3)" />
          <Curve points={path} color="var(--viz-3)" width={2} />
          {path.slice(1).map((point, i) => <PointMark key={i} at={point} color="var(--viz-3)" r={2.5} />)}
          <Draggable value={start} onChange={([x, y]) => setStart([Math.max(-10, Math.min(10, x)), Math.max(-10, Math.min(10, y))])} color="var(--viz-1)" name={tr("Estado inicial")} />
        </Plot>
      </div>
    </div>
    <Legend items={[{ label: tr("Círculo unidad"), color: 'var(--ink-2)', kind: 'line' }, { label: tr("Autovalor 1 e inicio"), color: 'var(--viz-1)', kind: 'dot' }, { label: tr("Autovalor 2"), color: 'var(--viz-2)', kind: 'dot' }, { label: tr("Iteraciones"), color: 'var(--viz-3)', kind: 'line' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Se muestran")}{" "}{actualSteps} {en ? 'of' : 'de'} {steps} {" "}{tr("pasos")}{""}{actualSteps < steps ? tr("; la trayectoria se detiene al superar 30 en alguna coordenada para conservar la escala") : ''}{""}{tr(". Las flechas indican dirección, no magnitud. Arrastra el inicio o usa las flechas del teclado.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Si ρ(A)<1, Aⁿ tiende a cero y existe una solución causal débilmente estacionaria para innovaciones que forman un ruido blanco de segundo momento finito. Con ρ(A)>1 algunas condiciones iniciales crecen, aunque otras pueden pertenecer a un subespacio estable. En ρ(A)=1 la condición estricta falla: la dinámica puede permanecer acotada u oscilar, o crecer si hay bloques de Jordan.")}{""}</p>
  </Widget>;
}
