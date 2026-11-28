import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Arrow, Curve, Legend, MatrixInput, Player, Plot, Segmented, Widget, num, useStepper, type Mat2, type Vec2 } from '@/widgets/kit';

type Seed = 'diagonal' | 'e1' | 'e2';
type View = 'original' | 'exacta' | 'estimada';
type State = { v: Vec2; u: Vec2 | null; estimate: number };
const INITIAL: Mat2 = [[2, 1], [0.5, 1.5]];
const multiply = (m: Mat2, v: Vec2): Vec2 => [m[0][0] * v[0] + m[0][1] * v[1], m[1][0] * v[0] + m[1][1] * v[1]];
const transposeMultiply = (m: Mat2, v: Vec2): Vec2 => [m[0][0] * v[0] + m[1][0] * v[1], m[0][1] * v[0] + m[1][1] * v[1]];
const unit = (v: Vec2): Vec2 | null => { const n = Math.hypot(...v); return n === 0 ? null : [v[0] / n, v[1] / n]; };

function exactNorm(m: Mat2): number {
  const [a, b] = m[0];
  const [c, d] = m[1];
  const x = a * a + c * c, y = b * b + d * d, z = a * b + c * d;
  return Math.sqrt((x + y + Math.hypot(x - y, 2 * z)) / 2);
}

function trajectory(m: Mat2, seed: Seed): State[] {
  let v: Vec2 = seed === 'e1' ? [1, 0] : seed === 'e2' ? [0, 1] : [Math.SQRT1_2, Math.SQRT1_2];
  return Array.from({ length: 26 }, () => {
    const wv = multiply(m, v);
    const estimate = Math.hypot(...wv);
    const u = unit(wv);
    const state = { v, u, estimate };
    if (u) v = unit(transposeMultiply(m, u)) ?? v;
    return state;
  });
}

/** Itera WᵀW con dos normalizaciones y compara la cota estimada con la norma exacta. */
export default function SpectralIteration({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [matrix, setMatrix] = useState<Mat2>(INITIAL);
  const [seed, setSeed] = useState<Seed>('diagonal');
  const [view, setView] = useState<View>('original');
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const player = useStepper(26, { interval: 350 });
  const states = useMemo(() => trajectory(matrix, seed), [matrix, seed]);
  const current = states[player.step];
  const sigma = exactNorm(matrix);
  const divisor = view === 'original' ? 1 : view === 'exacta' ? sigma : current.estimate;
  const possible = divisor > 0;
  const shown: Mat2 = possible ? [[matrix[0][0] / divisor, matrix[0][1] / divisor], [matrix[1][0] / divisor, matrix[1][1] / divisor]] : [[0, 0], [0, 0]];
  const ellipse: Vec2[] = Array.from({ length: 181 }, (_, i) => multiply(shown, [Math.cos(2 * Math.PI * i / 180), Math.sin(2 * Math.PI * i / 180)]));
  const circle: Vec2[] = Array.from({ length: 181 }, (_, i) => [Math.cos(2 * Math.PI * i / 180), Math.sin(2 * Math.PI * i / 180)]);
  const output = multiply(shown, current.v);
  const extent = Math.max(1.2, possible ? sigma / divisor * 1.2 : 1.2);
  const restart = () => { player.setPlaying(false); player.setStep(0); };

  return <Widget locale={locale} layout="bottom" hint={en ? "Edit W, choose the initial vector, and replay the iterations. Compare normalizing by the exact norm with normalizing by its estimate." : "Edita W, cambia el vector inicial y reproduce las iteraciones. Compara dividir por la norma exacta con dividir por la estimación."} onReset={() => { setMatrix(INITIAL); setSeed('diagonal'); setView('original'); restart(); }}
    controls={<>
      <div><span style={{ display: 'block', color: 'var(--ink-2)', fontSize: 'var(--text-sm)', marginBottom: '0.4rem' }}>{en ? "Matrix W" : "Matriz W"}</span><MatrixInput value={matrix} onChange={m => { setMatrix(m as Mat2); restart(); }} min={-5} max={5} name="W" /></div>
      <Segmented label={en ? "Initial vector v" : "Vector inicial v"} value={seed} onChange={s => { setSeed(s); restart(); }} options={[{ value: 'diagonal', label: 'Diagonal' }, { value: 'e1', label: 'e₁' }, { value: 'e2', label: 'e₂' }]} />
      <Segmented label={en ? "Displayed matrix" : "Matriz mostrada"} value={view} onChange={setView} options={[{ value: 'original', label: 'W' }, { value: 'exacta', label: (en ? "W / exact σ" : "W / σ exacta") }, { value: 'estimada', label: (en ? "W / estimated σ" : "W / σ estimada") }]} />
    </>}
    readouts={<>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Estimate ‖Wv‖" : "Estimación ‖Wv‖"}</span><br /><strong>{num(current.estimate, 5)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Exact spectral norm" : "Norma espectral exacta"}</span><br /><strong>{num(sigma, 5)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Norm of the displayed matrix" : "Norma de la matriz mostrada"}</span><br /><strong>{possible ? num(sigma / divisor, 5) : (en ? "Undefined" : "No definida")}</strong></div>
    </>}
  >
    <div style={{ minWidth: 0 }}>
      {mounted ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: '0.6rem' }}>
        <div style={{ minWidth: 0 }}><p style={{ margin: 0, color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? "Input: unit circle and v" : "Entrada: círculo unidad y v"}</p>
          <Plot x={[-1.3, 1.3]} y={[-1.3, 1.3]} height={250} equal ariaLabel={en ? "Unit circle and vector v" : "Círculo unidad y vector v"}><Curve points={circle} color="var(--viz-1)" width={2} /><Arrow to={current.v} color="var(--viz-2)" width={2.5} /></Plot>
        </div>
        <div style={{ minWidth: 0 }}><p style={{ margin: 0, color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? "Output: ellipse and displayed matrix applied to v" : "Salida: elipse y matriz mostrada por v"}</p>
          {possible ? <Plot x={[-extent, extent]} y={[-extent, extent]} height={250} equal ariaLabel={en ? "Image of the unit circle and transformed vector" : "Elipse imagen del círculo unidad y vector transformado"}><Curve points={ellipse} color="var(--viz-1)" width={2} /><Arrow to={output} color="var(--viz-2)" width={2.5} /></Plot> : <div style={{ height: 250, display: 'grid', placeItems: 'center', color: 'var(--ink-2)' }}>{en ? "Undefined normalization" : "Normalización no definida"}</div>}
        </div>
      </div> : <div style={{ minHeight: 280 }} />}
      <Legend items={[{ label: (en ? "Circle and its image" : "Círculo y su imagen"), color: 'var(--viz-1)', kind: 'line' }, { label: (en ? "v and its image" : "v y su imagen"), color: 'var(--viz-2)', kind: 'line' }]} />
      <div style={{ marginTop: '0.6rem' }}><Player locale={locale} stepper={player} label={k => `${en ? 'Iteration' : 'Iteración'} ${k} / 25`} /></div>
      {!current.u && <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? "When Wv = 0, u cannot be normalized and iteration stops. Change the initial vector or the matrix." : "Wv = 0: no se puede normalizar u ni continuar desde este vector. Cambia el vector inicial o la matriz."}</p>}
      {!possible && <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? "Division by zero leaves the normalized matrix undefined." : "No se puede dividir por cero. La matriz normalizada no está definida."}</p>}
      <p style={{ margin: '0.5rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
        {en ? "Each step computes u = Wv/‖Wv‖ followed by v = Wᵀu/‖Wᵀu‖. The estimate is ‖Wv‖ for unit v. The output arrow points along u if Wv ≠ 0. Convergence to the major axis requires an initial component in its subspace and a spectral gap. An orthogonal direction may stay on the minor axis, and a tie at the largest singular value allows multiple major axes. Dividing by an underestimate can leave the norm above 1. Exact normalization of the zero matrix is undefined." : "Cada paso calcula u = Wv/‖Wv‖ y después v = Wᵀu/‖Wᵀu‖; la estimación mostrada es ‖Wv‖ con v unitario. La flecha de salida tiene dirección u cuando Wv ≠ 0. La convergencia al eje mayor requiere una componente inicial en ese subespacio y una brecha espectral: una dirección ortogonal puede quedarse en el eje menor, y si los mayores valores singulares coinciden no hay eje mayor único. Dividir por una estimación inferior a la norma real no garantiza norma ≤ 1. La matriz cero tampoco admite normalización exacta."}
      </p>
    </div>
  </Widget>;
}
