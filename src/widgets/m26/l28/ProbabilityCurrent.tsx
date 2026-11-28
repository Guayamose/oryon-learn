import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Readout, Legend, Plot, usePlot, num, r2 } from '@/widgets/kit';

const LIMIT = 3;
const OMEGA_MAX = 2;
const CELLS = 24;
const GRID = 0.5;
const J_AT_ONE = Math.exp(-0.5) / (2 * Math.PI);

/** Densidad gaussiana estacionaria y corriente exacta, no trayectorias. */
function CurrentField({ omega }: { omega: number }) {
  const { sx, sy } = usePlot();
  const cells = [];
  const cellWidth = 2 * LIMIT / CELLS;
  for (let i = 0; i < CELLS; i++) {
    for (let j = 0; j < CELLS; j++) {
      const x = -LIMIT + i * cellWidth, y = -LIMIT + j * cellWidth;
      const cx = x + cellWidth / 2, cy = y + cellWidth / 2;
      const opacity = 0.72 * Math.exp(-(cx * cx + cy * cy) / 2);
      cells.push(<rect key={`${i}-${j}`} x={r2(sx(x))} y={r2(sy(y + cellWidth))}
        width={r2(sx(x + cellWidth) - sx(x) + 0.1)} height={r2(sy(y) - sy(y + cellWidth) + 0.1)}
        fill="var(--viz-1)" fillOpacity={r2(opacity)} />);
    }
  }
  const arrows = [];
  for (let i = -5; i <= 5; i++) {
    for (let j = -5; j <= 5; j++) {
      const x = i * GRID, y = j * GRID;
      // Longitud proporcional a J, usando la misma escala para todo omega.
      const factor = 0.5 * omega * Math.exp(-(x * x + y * y) / 2 + 0.5) / OMEGA_MAX;
      const dx = -factor * y, dy = factor * x;
      const x1 = sx(x - dx / 2), y1 = sy(y - dy / 2);
      const x2 = sx(x + dx / 2), y2 = sy(y + dy / 2);
      const length = Math.hypot(x2 - x1, y2 - y1);
      if (length < 0.3) continue;
      const ux = (x2 - x1) / length, uy = (y2 - y1) / length;
      const head = Math.min(5, length * 0.42), spread = head * 0.55;
      const bx = x2 - head * ux, by = y2 - head * uy;
      arrows.push(<g key={`${i}-${j}`}>
        <line x1={r2(x1)} y1={r2(y1)} x2={r2(x2)} y2={r2(y2)} stroke="var(--viz-2)" strokeWidth={1.9} />
        <path d={`M${r2(x2)},${r2(y2)} L${r2(bx - spread * uy)},${r2(by + spread * ux)} L${r2(bx + spread * uy)},${r2(by - spread * ux)} Z`} fill="var(--viz-2)" />
      </g>);
    }
  }
  return <g aria-hidden="true">
    {cells}
    <rect x={r2(sx(-LIMIT))} y={r2(sy(LIMIT))} width={r2(sx(LIMIT) - sx(-LIMIT))} height={r2(sy(-LIMIT) - sy(LIMIT))} fill="none" stroke="var(--viz-axis)" />
    {arrows}
    <g fill="var(--ink-2)" fontSize="10">
      <text x={r2(sx(-LIMIT))} y={r2(sy(-LIMIT) + 13)} textAnchor="start">−3</text>
      <text x={r2(sx(0))} y={r2(sy(-LIMIT) + 13)} textAnchor="middle">0</text>
      <text x={r2(sx(LIMIT))} y={r2(sy(-LIMIT) + 13)} textAnchor="end">3</text>
      <text x={r2(sx(LIMIT) + 4)} y={r2(sy(0) + 3)}>x</text>
      <text x={r2(sx(0) + 5)} y={r2(sy(LIMIT) - 4)}>y</text>
    </g>
  </g>;
}

/** Una rotación conserva la densidad pero rompe el balance detallado. */
export default function ProbabilityCurrent({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [omega, setOmega] = useState(1);
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia el sentido y la intensidad de la rotación.")}
    onReset={() => setOmega(1)}
    controls={<Slider label={tr("Rotación ω")} value={omega} min={-OMEGA_MAX} max={OMEGA_MAX} step={0.1} onChange={setOmega} format={(x) => num(x, 1)} />}
    readouts={<><Readout label="J en (1, 0)" value={`(0, ${num(omega * J_AT_ONE, 4)})`} emphasis />
      <Readout label={tr("Máximo de |J|")} value={num(Math.abs(omega) * J_AT_ONE, 4)} />
      <Readout label={tr("Divergencia estacionaria")} value="0" />
      <Readout label={tr("Balance detallado")} value={omega === 0 ? 'Sí' : 'No'} /></>}>
    <p style={{ margin: '0 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El fondo muestra la misma densidad estacionaria en todos los casos. Las flechas representan corriente de probabilidad, no la deriva ni una trayectoria individual.")}{""}</p>
    <Legend items={[{ label: tr("Densidad estacionaria"), color: 'var(--viz-1)', kind: 'area' }, { label: tr("Corriente J"), color: 'var(--viz-2)', kind: 'line' }]} />
    <div style={{ maxWidth: 460, margin: '0 auto' }}>
      <Plot x={[-3.45, 3.45]} y={[-3.45, 3.45]} equal axes={false} grid={false} ticks={false} ariaLabel={tr("Densidad gaussiana estacionaria y flechas de corriente de probabilidad")}>
        <CurrentField omega={omega} />
      </Plot>
    </div>
    <p style={{ margin: '0.4rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Modelo en todo el plano: dX = (−X + ωRX)dt + √2 dB, con R(x,y)=(−y,x). La densidad π(x,y)=e")}{""}<sup>−(x²+y²)/2</sup>{""}{tr("/(2π) no depende de ω. En cada celda el color es proporcional a π en su centro; el recuadro solo muestra [−3,3]².")}{""}</p>
    <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("J=bπ−∇π=ωR(x,y)π. Las flechas tienen una escala común para todos los valores de ω y se omiten si son demasiado pequeñas para dibujarlas. Aunque ∇·J=0 para cualquier ω, solo ω=0 tiene J=0 y balance detallado. Cambiar el signo de ω invierte el sentido de circulación.")}{""}</p>
  </Widget>;
}
