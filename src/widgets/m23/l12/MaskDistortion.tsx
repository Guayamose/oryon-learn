import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, pct } from '@/widgets/kit';

type Rule = 'partial' | 'all';

/** Compara el acondicionamiento exacto con la renormalización local en un árbol de dos pasos. */
export default function MaskDistortion({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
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
    { name: (en ? 'Exact conditional' : 'Condicionada exacta'), value: conditional, color: 'var(--viz-1)' },
    { name: (en ? 'Local masking' : 'Máscara local'), value: masked, color: 'var(--viz-2)' },
    { name: (en ? 'Rejection, theoretical limit' : 'Rechazo, límite teórico'), value: conditional, color: 'var(--viz-3)' },
  ];
  return <Widget locale={locale} layout="bottom" hint={en ? "Change each branch completion probability and compare mass assigned to A among allowed sequences." : "Cambia la probabilidad de completar cada rama y compara la masa asignada a A entre las cadenas admitidas."}
    onReset={() => { setA(0.9); setB(0.1); setRule('partial'); }}
    controls={<><Slider label={en ? "P(yes | A)" : "P(sí | A)"} min={0.05} max={0.95} step={0.05} value={a} onChange={setA} />
      <Slider label={en ? "P(yes | B)" : "P(sí | B)"} min={0.05} max={0.95} step={0.05} value={b} onChange={setB} />
      <Segmented label={en ? "Allowed language" : "Lenguaje permitido"} value={rule} onChange={v => setRule(v as Rule)} options={[{ value: 'partial', label: (en ? 'Only yes' : 'Solo sí') }, { value: 'all', label: (en ? 'Yes or no' : 'Sí o no') }]} /></>}
    readouts={<><Readout label={en ? "Acceptance probability" : "Probabilidad de aceptación"} value={pct((zA + zB) / 2)} /><Readout label={en ? "Exact mass in branch A" : "Masa exacta en rama A"} value={pct(conditional)} /><Readout label={en ? "Masked mass in A" : "Masa con máscara en A"} value={pct(masked)} /></>}>
    <div style={{ padding: '1rem', color: 'var(--ink)' }}>
      <p>{en ? "First choose A or B with probability 1/2 each; then generate ‘yes’ or ‘no’. The bar shows the probability of starting with A among allowed outputs." : "Primero se elige A o B con probabilidad 1/2 cada una; después se genera «sí» o «no». La barra representa la probabilidad de comenzar por A entre las salidas admitidas."}</p>
      {rows.map(row => <div key={row.name} style={{ marginBottom: '.75rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '.5rem' }}><span>{row.name}</span><span>{pct(row.value)}</span></div>
        <div style={{ height: 16, background: 'var(--surface-3)', borderRadius: 4 }}><div style={{ width: `${100 * row.value}%`, height: '100%', background: row.color, borderRadius: 4 }} /></div>
      </div>)}
      <p>{en ? "Rejection samples the original distribution until the sequence belongs to the language; its bar shows the exact limit, not a measured simulation." : "El rechazo muestrea la distribución original hasta que la cadena pertenece al lenguaje; su barra muestra el límite exacto, no una simulación medida."}</p>
    </div>
  </Widget>;
}
