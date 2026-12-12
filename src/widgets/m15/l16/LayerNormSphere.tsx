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
export default function LayerNormSphere({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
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
    hint={en ? 'Change factor and shift, adjust ε, and deform the circle with γ and β. Drag the scene to rotate.' : 'Cambia el factor y el desplazamiento, ajusta ε y deforma el círculo con γ y β. Arrastra la escena para girarla.'}
    onReset={() => { setFactor(1); setShift(0.5); setEpsilon('0.2'); setGamma(DEFAULT_GAMMA); setBeta(DEFAULT_BETA); }}
    controls={<>
      <Slider label={en ? 'Vector factor c' : 'Factor del vector c'} min={-2} max={2} step={0.1} value={factor} onChange={setFactor} format={v => num(v, 1)} />
      <Slider label={en ? 'Common shift b' : 'Desplazamiento común b'} min={-1} max={1} step={0.1} value={shift} onChange={setShift} format={v => num(v, 1)} />
      <Select label={en ? 'Stabilizer ε' : 'Estabilizador ε'} value={epsilon} onChange={setEpsilon} options={[
        { value: '0', label: '0' }, { value: '0.00001', label: en ? '0.00001' : '0,00001' },
        { value: '0.01', label: en ? '0.01' : '0,01' }, { value: '0.2', label: en ? '0.2' : '0,2' }, { value: '1', label: '1' },
      ]} />
      {([0, 1, 2] as const).map(i => <Slider key={'g' + i} label={(en ? 'Scale γ' : 'Escala γ') + (i + 1)} min={-1.5} max={1.5} step={0.1} value={gamma[i]} onChange={v => setGamma(g => update(g, i, v))} format={v => num(v, 1)} />)}
      {([0, 1, 2] as const).map(i => <Slider key={'b' + i} label={(en ? 'Shift β' : 'Desplazamiento β') + (i + 1)} min={-0.5} max={0.5} step={0.1} value={beta[i]} onChange={v => setBeta(b => update(b, i, v))} format={v => num(v, 1)} />)}
    </>}
    readouts={<>
      <Readout label={en ? 'Input x' : 'Entrada x'} value={vector(x)} />
      <Readout label={en ? 'Mean of x' : 'Media de x'} value={display(mean)} />
      <Readout label={en ? 'Variance of x' : 'Varianza de x'} value={display(variance)} />
      <Readout label={en ? 'Centered projection' : 'Proyección centrada'} value={vector(centered)} />
      <Readout label={en ? 'Radius of x̂' : 'Radio de x̂'} value={radius === null ? (en ? 'Undefined' : 'Indefinido') : display(radius)} emphasis />
      <Readout label={en ? 'Normalized vector x̂' : 'Vector normalizado x̂'} value={normalized ? vector(normalized) : (en ? 'Undefined' : 'Indefinido')} />
      <Readout label={en ? 'Output γ⊙x̂ + β' : 'Salida γ⊙x̂ + β'} value={output ? vector(output) : (en ? 'Undefined' : 'Indefinida')} />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      <p style={{ margin: '0 0 0.6rem' }}>{en ? 'One example has three features: x = c·(1, 0.3, −0.8) + b·(1, 1, 1). Centering projects it onto the plane orthogonal to (1, 1, 1); it is then divided by √(v + ε) and the per-feature affine transform is applied.' : 'Un ejemplo tiene tres características: x = c·(1; 0,3; −0,8) + b·(1; 1; 1). Centrar equivale a proyectarlo sobre el plano ortogonal a (1; 1; 1); después se divide entre √(v + ε) y se aplica una transformación afín a cada característica.'}</p>
      <Legend items={[
        { label: en ? 'Input x' : 'Entrada x', color: 'var(--viz-1)', kind: 'line' },
        { label: en ? 'Centered projection' : 'Proyección centrada', color: 'var(--viz-2)', kind: 'line' },
        { label: en ? 'Normalized x̂' : 'Normalizada x̂', color: 'var(--viz-3)', kind: 'line' },
        { label: en ? 'Affine output y' : 'Salida afín y', color: 'var(--viz-4)', kind: 'line' },
        { label: en ? 'Affine image of circle' : 'Imagen afín del círculo', color: 'var(--viz-5)', kind: 'line' },
      ]} />
      <Scene3D height={320} camera={[3.9, 2.6, 4.55]} extent={1} grid={false} ariaLabel={en ? 'Input, projection, normalization and affine output vectors with circle and its elliptical image' : 'Vectores de entrada, proyección, normalización y salida afín, con círculo y su imagen elíptica'}>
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
      <p style={{ fontSize: 'var(--text-xs)', margin: '0.3rem 0 0.6rem' }}>{en ? 'The gray circle lies in the centered plane and has the current input radius. The colored curve is the circle’s image under γ⊙x̂ + β; it can degenerate to a segment or point. Vectors start at the origin and can overlap. To fit the scene, all objects share a scale that can change with controls. Compare numeric readouts for sizes across states.' : 'El círculo gris está en el plano centrado y corresponde al radio de la entrada actual. La curva de color es la imagen del círculo al aplicar γ⊙x̂ + β; puede degenerar en un segmento o un punto. Los vectores parten del origen y pueden solaparse. Para encajar la escena, todos los objetos comparten una escala que puede cambiar con los controles. Compara las lecturas numéricas para valorar tamaños entre estados.'}</p>
      <p style={{ fontSize: 'var(--text-xs)', margin: '0.3rem 0 0.6rem' }}>{en ? `The centered circle has center (0, 0, 0) and radius ${radius === null ? 'undefined' : display(radius)}. Its affine image has center β = ${vector(beta)}; the named vector readouts identify all arrows even when they overlap.` : `El círculo centrado tiene centro (0, 0, 0) y radio ${radius === null ? 'indefinido' : display(radius)}. Su imagen afín tiene centro β = ${vector(beta)}; las lecturas nombradas identifican todas las flechas incluso cuando se solapan.`}</p>
      <p style={{ fontSize: 'var(--text-sm)', margin: '0.5rem 0' }}>{en ? 'The exact radius is √(3v/(v + ε)), with v = ‖x − mean(x)‖²/3. It equals √3 only for v > 0 and ε = 0. With positive ε it decreases as the factor shrinks; if c = 0 and ε > 0, input is constant, x̂ = 0 and output is β.' : 'El radio exacto es √(3v/(v + ε)), con v = ‖x − media(x)‖²/3. Solo vale √3 para v > 0 y ε = 0. Con ε positivo disminuye al reducir el factor; si c = 0 y ε > 0, la entrada es constante, x̂ = 0 y la salida es β.'}</p>
      <p style={{ fontSize: 'var(--text-sm)', margin: '0.5rem 0 0' }}>{en ? 'The common shift cancels exactly. With ε = 0 and nonzero c, changing its magnitude does not change normalization, but a negative factor reverses direction. With positive ε, changing magnitude also changes radius. If ε = 0 and c = 0, variance is zero and LayerNorm is undefined.' : 'El desplazamiento común se cancela exactamente. Con ε = 0 y c distinto de cero, cambiar su magnitud no cambia la normalización, pero un factor negativo invierte su dirección. Con ε positivo, cambiar la magnitud también cambia el radio. Si ε = 0 y c = 0, la varianza es cero y LayerNorm no está definido.'}</p>
      {!defined && <p role="status" style={{ color: 'var(--ink)', margin: '0.7rem 0 0', fontWeight: 600 }}>{en ? 'Variance and ε are zero: no normalized output exists. Change the factor or select positive ε.' : 'Varianza y ε son cero: no existe salida normalizada. Cambia el factor o selecciona ε positivo.'}</p>}
    </div>
  </Widget>;
}
