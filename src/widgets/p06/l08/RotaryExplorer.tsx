import { useState } from 'react';
import { Arrow, Button, Legend, Plot, Readout, Slider, Widget, num, useNarrow } from '@/widgets/kit';

type Vector = [number, number];
const OMEGA = 0.5;

function rotate([x, y]: Vector, angle: number): Vector {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [c * x - s * y, s * x + c * y];
}

function dot(a: Vector, b: Vector): number {
  return a[0] * b[0] + a[1] * b[1];
}

/** Muestra la invariancia del producto RoPE ante un desplazamiento común de las posiciones. */
export default function RotaryExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [m, setM] = useState(2);
  const [n, setN] = useState(5);
  const [q1, setQ1] = useState(1.5);
  const [q2, setQ2] = useState(0.5);
  const [k1, setK1] = useState(1);
  const [k2, setK2] = useState(-1);
  const narrow = useNarrow();
  const q: Vector = [q1, q2], k: Vector = [k1, k2];
  const qm = rotate(q, m * OMEGA), kn = rotate(k, n * OMEGA);
  const relativeK = rotate(k, (n - m) * OMEGA);
  const product = dot(qm, kn), relativeProduct = dot(q, relativeK);

  return <Widget layout="bottom"
    hint={english ? 'Change m and n or shift both at once. With fixed q and k, compare the product with the relative plane.' : 'Cambia m y n o desplaza ambos a la vez. Con q y k fijos, compara el producto con el plano relativo.'}
    onReset={() => { setM(2); setN(5); setQ1(1.5); setQ2(0.5); setK1(1); setK2(-1); }}
    controls={<>
      <Slider label={english ? 'Query position m' : 'Posición de la consulta m'} min={0} max={20} step={1} value={m} onChange={setM} />
      <Slider label={english ? 'Key position n' : 'Posición de la clave n'} min={0} max={20} step={1} value={n} onChange={setN} />
      <Button disabled={m === 20 || n === 20} onClick={() => { setM(m + 1); setN(n + 1); }}>{english ? 'Add 1 to both positions' : 'Sumar 1 a ambas posiciones'}</Button>
      <Slider label={english ? 'Query q₁' : 'Consulta q₁'} min={-2} max={2} step={0.1} value={q1} onChange={setQ1} />
      <Slider label={english ? 'Query q₂' : 'Consulta q₂'} min={-2} max={2} step={0.1} value={q2} onChange={setQ2} />
      <Slider label={english ? 'Key k₁' : 'Clave k₁'} min={-2} max={2} step={0.1} value={k1} onChange={setK1} />
      <Slider label={english ? 'Key k₂' : 'Clave k₂'} min={-2} max={2} step={0.1} value={k2} onChange={setK2} />
    </>}
    readouts={<>
      <Readout label={english ? 'Displacement n − m' : 'Desplazamiento n − m'} value={String(n - m)} />
      <Readout label={english ? 'Product of rotated vectors' : 'Producto de vectores rotados'} value={num(product, 4)} />
      <Readout label={english ? 'Product in relative plane' : 'Producto en el plano relativo'} value={num(relativeProduct, 4)} />
    </>}
  >
    <div style={{ color: 'var(--ink)', minWidth: 0 }}>
      <p>{english ? 'A coordinate pair with fixed angular frequency ω = 0.5 radians per position. The arrows show two ways to compute the score before scaling.' : 'Una pareja de coordenadas con frecuencia angular fija ω = 0.5 radianes por posición. Las flechas muestran las mismas dos formas de calcular la puntuación antes de escalarla.'}</p>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '1rem' }}>
        <div style={{ minWidth: 0 }}>
          <strong>{english ? 'Rotations by position' : 'Rotaciones por posición'}</strong>
          <Plot x={[-3.1, 3.1]} y={[-3.1, 3.1]} height={280} ariaLabel={english ? 'Query and key rotated by their positions' : 'Consulta y clave rotadas según sus posiciones'}>
            <Arrow to={qm} color="var(--viz-1)" />
            <Arrow to={kn} color="var(--viz-2)" dashed />
          </Plot>
          <Legend items={[{ label: 'R(mω)q', color: 'var(--viz-1)', kind: 'line' }, { label: 'R(nω)k', color: 'var(--viz-2)', kind: 'dash' }]} />
        </div>
        <div style={{ minWidth: 0 }}>
          <strong>{english ? 'Displacement only' : 'Solo el desplazamiento'}</strong>
          <Plot x={[-3.1, 3.1]} y={[-3.1, 3.1]} height={280} ariaLabel={english ? 'Original query and key rotated by position difference' : 'Consulta original y clave rotada por la diferencia de posiciones'}>
            <Arrow to={q} color="var(--viz-1)" />
            <Arrow to={relativeK} color="var(--viz-2)" dashed />
          </Plot>
          <Legend items={[{ label: 'q', color: 'var(--viz-1)', kind: 'line' }, { label: 'R((n − m)ω)k', color: 'var(--viz-2)', kind: 'dash' }]} />
        </div>
      </div>
      <p>R(mω)q · R(nω)k = q · R((n − m)ω)k. {english ? 'Adding the same amount to m and n rotates the left arrows together and preserves their product. Changing q or k can change it.' : 'Al sumar una misma cantidad a m y n, las flechas de la izquierda giran juntas y su producto permanece igual. Cambiar q o k sí puede modificarlo.'}</p>
      <p style={{ color: 'var(--ink-2)', fontSize: '0.88rem' }}>{english ? 'Two-dimensional analytical model; complete RoPE sums contributions from pairs with different frequencies. It does not represent experimental data.' : 'Modelo analítico de dos dimensiones; RoPE completo suma las contribuciones de pares con distintas frecuencias. No representa datos experimentales.'}</p>
    </div>
  </Widget>;
}
