import { useState } from 'react';
import { Legend, Readout, Toggle, Widget, num, pct, r2 } from '@/widgets/kit';
import { corporateActions, visibleCorporatePrice } from './CorporateActionsModel';

const model = corporateActions();
const textStyle = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', lineHeight: 1.5 };

export default function AdjustedPrices() {
  const [adjusted, setAdjusted] = useState(false);
  const last = model.points[model.points.length - 1];
  const visiblePrice = (point: typeof last) => visibleCorporatePrice(point, adjusted);
  const momentumSplit = visiblePrice(model.points[126]) / visiblePrice(model.points[106]) - 1;
  const x = (day: number) => 42 + day * 292 / 252;
  const y = (value: number) => 174 - value * 150 / 120;
  const pricePoints = model.points.map(p => `${r2(x(p.day))},${r2(y(visiblePrice(p)))}`).join(' ');
  const wealthPoints = model.points.map(p => `${r2(x(p.day))},${r2(y(p.wealth))}`).join(' ');

  return <Widget layout="bottom" onReset={() => setAdjusted(false)}
    hint="Activa el ajuste del split y observa qué diferencia sigue existiendo respecto de reinvertir los dividendos."
    controls={<div style={{ gridColumn: '1 / -1' }}>
      <Toggle label="Ajustar el precio por el split y expresar en base 100" checked={adjusted} onChange={setAdjusted} />
    </div>}
    readouts={<>
      <Readout label={adjusted ? 'Precio ajustado final, base 100' : 'Precio bruto final por acción'} value={num(visiblePrice(last), 2)} />
      <Readout label="Riqueza final con reinversión" value={num(last.wealth, 2)} />
      <Readout label="Acciones al final" value={num(last.shares, 4)} />
      <Readout label="Momentum de 20 periodos en el split" value={pct(momentumSplit, 2)} />
    </>}>
    <p style={textStyle}>Partimos de una acción a 100 unidades monetarias. Antes de cada evento, el precio crece un 0,04 % por periodo. En los periodos 63, 126, 189 y 252 se paga un dividendo: 0,50 por acción antes del split y 0,25 después. En el periodo 126 se paga el dividendo y después cada acción se convierte en dos; el precio se divide entre dos. Reinvertimos el efectivo al precio posterior a los eventos, sin impuestos ni costes.</p>
    <Legend items={[
      { label: adjusted ? 'Precio ajustado solo por split, base 100' : 'Precio bruto por acción', color: 'var(--viz-1)', kind: 'line' },
      { label: 'Riqueza con dividendos reinvertidos', color: 'var(--viz-2)', kind: 'line' },
      { label: 'Evento de dividendo', color: 'var(--viz-text)', kind: 'dash' },
    ]} />
    <svg viewBox="0 0 365 211" width="100%" role="img"
      aria-label={`Precio ${adjusted ? 'ajustado por split' : 'bruto'} y riqueza total con reinversión durante 252 periodos. El split ocurre en el periodo 126 y hay cuatro dividendos.`}>
      {[0, 30, 60, 90, 120].map(value => <g key={value}>
        <line x1="42" x2="334" y1={r2(y(value))} y2={r2(y(value))} stroke="var(--viz-grid)" />
        <text x="36" y={r2(y(value) + 3)} textAnchor="end" fill="var(--viz-text)" fontSize="12">{value}</text>
      </g>)}
      {[63, 126, 189, 252].map(day => <g key={day}>
        <line x1={r2(x(day))} x2={r2(x(day))} y1="24" y2="174" stroke="var(--viz-text)" strokeDasharray="3 4" opacity="0.55" />
        <text x={r2(x(day) - (day === 252 ? 3 : -3))} y="35" textAnchor={day === 252 ? 'end' : 'start'} fill="var(--viz-text)" fontSize="12">D</text>
      </g>)}
      {[0, 63, 126, 189, 252].map(day => <text key={day} x={r2(x(day))} y="189" textAnchor="middle" fill="var(--viz-text)" fontSize="12">{day}</text>)}
      <polyline points={pricePoints} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" />
      <polyline points={wealthPoints} fill="none" stroke="var(--viz-2)" strokeWidth="2.5" />
      <text x={r2(x(126) + 3)} y="59" fill="var(--viz-text)" fontSize="12">split 2:1</text>
      <text x="334" y="205" textAnchor="end" fill="var(--viz-text)" fontSize="12">Periodo</text>
    </svg>
    <p style={textStyle}>D indica pago de dividendo. En la fecha del split, el precio bruto se divide por dos y se duplica el número de acciones antes de reinvertir el dividendo: el split por sí solo no destruye riqueza. El precio ajustado divide los precios anteriores al split por dos y después reescala toda la serie para que comience en 100.</p>
    <p style={textStyle}>El momentum de 20 periodos compara el precio visible en el periodo 126 con el del 106: el split sin ajustar parece una caída aunque no destruya riqueza. El ajuste mostrado elimina ese salto mecánico, pero no incorpora los dividendos: por eso no equivale a la riqueza total. La otra curva suma el valor de todas las acciones, incluidas las compradas con cada dividendo. El ejemplo es un modelo determinista, no una serie de mercado observada.</p>
  </Widget>;
}
