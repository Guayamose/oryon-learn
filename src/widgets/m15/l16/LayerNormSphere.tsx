import { useState } from 'react';
import { Arrow3D, Curve3D, Points3D, Scene3D } from '@/widgets/kit/Scene3D';
import { Legend, Readout, Select, Slider, Widget, num, useThemeTokens, type Vec3 } from '@/widgets/kit';

const BASE: Vec3 = [1, 0.3, -0.8];
const E1: Vec3 = [1 / Math.SQRT2, -1 / Math.SQRT2, 0];
const E2: Vec3 = [1 / Math.sqrt(6), 1 / Math.sqrt(6), -2 / Math.sqrt(6)];
const DEFAULT_GAMMA: Vec3 = [1.3, 0.7, 1];
const DEFAULT_BETA: Vec3 = [0.4, -0.2, 0.3];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const hadamard = (a: Vec3, b: Vec3): Vec3 => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const length = (a: Vec3) => Math.hypot(...a);
const display = (x: number) => x !== 0 && Math.abs(x) < 0.0001 ? x.toExponential(2) : num(x, 3);
const vector = (v: Vec3) => `(${v.map(display).join(', ')})`;

export function layerNormGeometry(factor: number, shift: number, eps: number, gamma: Vec3, beta: Vec3) {
  const x = add(scale(BASE, factor), [shift, shift, shift]);
  const baseMean = (BASE[0] + BASE[1] + BASE[2]) / 3;
  const mean = factor * baseMean + shift;
  // Esta forma mantiene la proyección exactamente nula cuando c = 0.
  const centered = scale(add(BASE, [-baseMean, -baseMean, -baseMean]), factor);
  const variance = (centered[0] ** 2 + centered[1] ** 2 + centered[2] ** 2) / 3;
  const defined = variance + eps > 0;
  const normalized = defined ? scale(centered, 1 / Math.sqrt(variance + eps)) : null;
  const output = normalized ? add(hadamard(gamma, normalized), beta) : null;
  const radius = normalized ? length(normalized) : null;
  const circle = radius === null ? [] : Array.from({ length: 97 }, (_, i) => {
    const angle = i * 2 * Math.PI / 96;
    return add(scale(E1, radius * Math.cos(angle)), scale(E2, radius * Math.sin(angle)));
  });
  const ellipse = circle.map(p => add(hadamard(gamma, p), beta));
  return { x, mean, centered, variance, defined, normalized, output, radius, circle, ellipse };
}

/** Proyección por características y círculo afín de LayerNorm en tres dimensiones. */
export default function LayerNormSphere() {
  const [factor, setFactor] = useState(1);
  const [shift, setShift] = useState(0.5);
  const [epsilon, setEpsilon] = useState('0.2');
  const [gamma, setGamma] = useState<Vec3>(DEFAULT_GAMMA);
  const [beta, setBeta] = useState<Vec3>(DEFAULT_BETA);
  const colors = useThemeTokens();
  const eps = Number(epsilon);
  const { x, mean, centered, variance, defined, normalized, output, radius, circle, ellipse } = layerNormGeometry(factor, shift, eps, gamma, beta);
  // Encaja toda la geometría, incluidos los extremos de la elipse, con una
  // escala común para que las relaciones entre vectores no cambien.
  const maxExtent = Math.max(1, length(x), length(centered), radius ?? 0,
    output ? length(output) : 0, ...ellipse.map(length));
  const sceneScale = Math.min(1, 1.8 / maxExtent);
  const update = (previous: Vec3, index: number, value: number): Vec3 => {
    const next: Vec3 = [...previous]; next[index] = value; return next;
  };

  return <Widget layout="bottom"
    hint="Cambia el factor y el desplazamiento, ajusta ε y deforma el círculo con γ y β. Arrastra la escena para girarla."
    onReset={() => { setFactor(1); setShift(0.5); setEpsilon('0.2'); setGamma(DEFAULT_GAMMA); setBeta(DEFAULT_BETA); }}
    controls={<>
      <Slider label="Factor del vector c" min={-2} max={2} step={0.1} value={factor} onChange={setFactor} format={v => num(v, 1)} />
      <Slider label="Desplazamiento común b" min={-1} max={1} step={0.1} value={shift} onChange={setShift} format={v => num(v, 1)} />
      <Select label="Estabilizador ε" value={epsilon} onChange={setEpsilon} options={[
        { value: '0', label: '0' }, { value: '0.00001', label: '0,00001' },
        { value: '0.01', label: '0,01' }, { value: '0.2', label: '0,2' }, { value: '1', label: '1' },
      ]} />
      {([0, 1, 2] as const).map(i => <Slider key={'g' + i} label={'Escala γ' + (i + 1)} min={-1.5} max={1.5} step={0.1} value={gamma[i]} onChange={v => setGamma(g => update(g, i, v))} format={v => num(v, 1)} />)}
      {([0, 1, 2] as const).map(i => <Slider key={'b' + i} label={'Desplazamiento β' + (i + 1)} min={-0.5} max={0.5} step={0.1} value={beta[i]} onChange={v => setBeta(b => update(b, i, v))} format={v => num(v, 1)} />)}
    </>}
    readouts={<>
      <Readout label="Entrada x" value={vector(x)} />
      <Readout label="Media de x" value={display(mean)} />
      <Readout label="Varianza de x" value={display(variance)} />
      <Readout label="Radio de x̂" value={radius === null ? 'Indefinido' : display(radius)} emphasis />
      <Readout label="Vector normalizado x̂" value={normalized ? vector(normalized) : 'Indefinido'} />
      <Readout label="Salida γ⊙x̂ + β" value={output ? vector(output) : 'Indefinida'} />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      <p style={{ margin: '0 0 0.6rem' }}>Un ejemplo tiene tres características: x = c·(1, 0,3, −0,8) + b·(1, 1, 1). Centrar equivale a proyectarlo sobre el plano ortogonal a (1, 1, 1); después se divide entre √(v + ε) y se aplica el afín por característica.</p>
      <Legend items={[
        { label: 'Entrada x', color: 'var(--viz-1)', kind: 'line' },
        { label: 'Proyección centrada', color: 'var(--viz-2)', kind: 'line' },
        { label: 'Normalizada x̂', color: 'var(--viz-3)', kind: 'line' },
        { label: 'Salida afín y', color: 'var(--viz-4)', kind: 'line' },
        { label: 'Imagen afín del círculo', color: 'var(--viz-5)', kind: 'line' },
      ]} />
      <Scene3D height={320} camera={[3.9, 2.6, 4.55]} extent={1} grid={false} ariaLabel="Vectores de entrada, proyección, normalización y salida afín, con círculo y su imagen elíptica">
        <group scale={sceneScale}>
          <Arrow3D to={x} color={colors.viz[0]} width={0.035} />
          <Arrow3D to={centered} color={colors.viz[1]} width={0.035} />
          {radius !== null && radius > 0 && <Curve3D points={circle} color={colors.ink3} width={1.5} />}
          {radius !== null && radius > 0 && <Curve3D points={ellipse} color={colors.viz[4]} width={3} />}
          {normalized && <Arrow3D to={normalized} color={colors.viz[2]} width={0.035} />}
          {output && <Arrow3D to={output} color={colors.viz[3]} width={0.035} />}
          {normalized && <Points3D points={[normalized]} color={colors.viz[2]} size={0.07} />}
          {output && <Points3D points={[output]} color={colors.viz[3]} size={0.07} />}
        </group>
      </Scene3D>
      <p style={{ fontSize: 'var(--text-xs)', margin: '0.3rem 0 0.6rem' }}>El círculo gris está en el plano centrado y corresponde al radio de la entrada actual. La curva de color es la imagen del círculo al aplicar γ⊙x̂ + β; puede degenerar en un segmento o un punto. Los vectores parten del origen y pueden solaparse. Para encajar la escena, todos los objetos comparten una escala que puede cambiar con los controles. Compara las lecturas numéricas para valorar tamaños entre estados.</p>
      <p style={{ fontSize: 'var(--text-sm)', margin: '0.5rem 0' }}>El radio exacto es √(3v/(v + ε)), con v = ‖x − media(x)‖²/3. Solo vale √3 para v &gt; 0 y ε = 0. Con ε positivo disminuye al reducir el factor; si c = 0 y ε &gt; 0, la entrada es constante, x̂ = 0 y la salida es β.</p>
      <p style={{ fontSize: 'var(--text-sm)', margin: '0.5rem 0 0' }}>El desplazamiento común se cancela exactamente. Con ε = 0 y c distinto de cero, cambiar su magnitud no cambia la normalización, pero un factor negativo invierte su dirección. Con ε positivo, cambiar la magnitud también cambia el radio. Si ε = 0 y c = 0, la varianza es cero y LayerNorm no está definido.</p>
      {!defined && <p role="status" style={{ color: 'var(--ink)', margin: '0.7rem 0 0', fontWeight: 600 }}>Varianza y ε son cero: no existe salida normalizada. Cambia el factor o selecciona ε positivo.</p>}
    </div>
  </Widget>;
}
