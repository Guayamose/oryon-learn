import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, pct } from '@/widgets/kit';

type Rule = 'partial' | 'all';

/** Compara el acondicionamiento exacto con la renormalización local en un árbol de dos pasos. */
export default function MaskDistortion() {
  const [a, setA] = useState(0.9);
  const [b, setB] = useState(0.1);
  const [rule, setRule] = useState<Rule>('partial');
  // P(A)=P(B)=1/2. En cada rama, solo el símbolo «sí» pertenece a L
  // bajo la restricción parcial. Con «todo», también se admite «no».
  const zA = rule === 'partial' ? a : 1;
  const zB = rule === 'partial' ? b : 1;
  const conditional = zA / (zA + zB);
  const masked = 0.5;
  const rows = [
    { name: 'Condicionada exacta', value: conditional, color: 'var(--viz-1)' },
    { name: 'Máscara local', value: masked, color: 'var(--viz-2)' },
    { name: 'Rechazo, límite teórico', value: conditional, color: 'var(--viz-3)' },
  ];
  return <Widget layout="bottom" hint="Cambia la probabilidad de completar cada rama y compara la masa asignada a A entre las cadenas admitidas."
    onReset={() => { setA(0.9); setB(0.1); setRule('partial'); }}
    controls={<><Slider label="P(sí | A)" min={0.05} max={0.95} step={0.05} value={a} onChange={setA} />
      <Slider label="P(sí | B)" min={0.05} max={0.95} step={0.05} value={b} onChange={setB} />
      <Segmented label="Lenguaje permitido" value={rule} onChange={v => setRule(v as Rule)} options={[{ value: 'partial', label: 'Solo sí' }, { value: 'all', label: 'Sí o no' }]} /></>}
    readouts={<><Readout label="Probabilidad de aceptación" value={pct((zA + zB) / 2)} /><Readout label="Masa exacta en rama A" value={pct(conditional)} /><Readout label="Masa con máscara en A" value={pct(masked)} /></>}>
    <div style={{ padding: '1rem', color: 'var(--ink)' }}>
      <p>Primero se elige A o B con probabilidad 1/2 cada una; después se genera «sí» o «no». La barra representa la probabilidad de comenzar por A entre las salidas admitidas.</p>
      {rows.map(row => <div key={row.name} style={{ marginBottom: '.75rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '.5rem' }}><span>{row.name}</span><span>{pct(row.value)}</span></div>
        <div style={{ height: 16, background: 'var(--surface-3)', borderRadius: 4 }}><div style={{ width: `${100 * row.value}%`, height: '100%', background: row.color, borderRadius: 4 }} /></div>
      </div>)}
      <p>El rechazo muestrea la distribución original hasta que la cadena pertenece al lenguaje; su barra muestra el límite exacto, no una simulación medida.</p>
    </div>
  </Widget>;
}
