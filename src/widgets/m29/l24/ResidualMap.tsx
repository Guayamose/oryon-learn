import { useState } from 'react';
import { Widget, Slider, Readout, Button, num, r2 } from '@/widgets/kit';

/** Contraejemplo analítico: un residuo nulo en colocación puede ser grande entre puntos. */
export default function ResidualMap() {
  const [n, setN] = useState(4);
  const [extra, setExtra] = useState(0.125);
  const [showExtra, setShowExtra] = useState(false);
  const nu = 0.02;
  const residual = (x: number, t: number) => (1 + nu * n * n * Math.PI * Math.PI * t) * Math.sin(n * Math.PI * x);
  const scale = 1 + nu * n * n * Math.PI * Math.PI;
  const cells = Array.from({ length: 20 }, (_, j) => Array.from({ length: 40 }, (_, i) => {
    const r = residual((i + 0.5) / 40, (j + 0.5) / 20);
    return <rect key={`${j}-${i}`} x={i * 10} y={(19 - j) * 10} width="10.1" height="10.1"
      fill={r >= 0 ? 'var(--viz-8)' : 'var(--viz-1)'} opacity={r2(Math.abs(r) / scale)} />;
  }));
  return (
    <Widget layout="bottom" hint="Cambia el número de nodos y añade un punto entre ellos. El campo es una fórmula exacta, no el resultado de un entrenamiento."
      onReset={() => { setN(4); setExtra(0.125); setShowExtra(false); }}
      controls={<><Slider label="Número de intervalos" value={n} min={2} max={8} step={1} onChange={setN} />
        <Slider label="Posición del punto adicional" value={extra} min={0} max={1} step={0.005} format={(x) => num(x, 3)} onChange={(x) => { setExtra(x); setShowExtra(true); }} />
        <Button onClick={() => setShowExtra(!showExtra)}>{showExtra ? 'Quitar punto' : 'Añadir punto'}</Button></>}
      readouts={<><Readout label="Residuo en nodos" value="0" /><Readout label="Residuo del punto adicional en t = 0.5" value={showExtra ? num(residual(extra, 0.5), 3) : 'sin punto'} /></>}>
      <svg viewBox="0 0 400 200" width="100%" role="img" aria-label="Mapa de residuo, espacio horizontal y tiempo vertical">
        <rect width="400" height="200" fill="var(--viz-surface)" />
        {cells}
        {Array.from({ length: n + 1 }, (_, k) => <circle key={k} cx={r2(400 * k / n)} cy={100} r="5" fill="var(--ink)" stroke="var(--viz-surface)" strokeWidth="2" />)}
        {showExtra && <circle cx={r2(400 * extra)} cy={100} r="6" fill="var(--viz-4)" stroke="var(--ink)" strokeWidth="2" />}
      </svg>
      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-2)', fontSize: '0.8rem' }}><span>x = 0</span><span>t: 0 abajo, 1 arriba</span><span>x = 1</span></div>
      <p style={{ color: 'var(--ink-2)', fontSize: '0.8rem' }}>Rojo: residuo positivo; azul: negativo. La intensidad se escala con el máximo teórico para cada n. Los puntos de colocación están en t = 0.5.</p>
    </Widget>
  );
}
