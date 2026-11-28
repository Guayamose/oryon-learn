import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, fmtCount } from '@/widgets/kit';

const stages = [
  ['Punto de partida', 'GPT-2 y Llama usan pre-normalización en sus bloques: no hay cambio de orden residual.'],
  ['Normalización', 'LayerNorm con centrado y sesgo pasa a RMSNorm con escala.'],
  ['Posición', 'El embedding absoluto aprendido da paso a rotaciones RoPE en Q y K.'],
  ['Red por posición', 'La MLP GELU de dos matrices pasa a una puerta SiLU con tres matrices.'],
  ['Sesgos', 'Las proyecciones del bloque Llama de referencia no tienen sesgo.'],
  ['Cabezas KV', 'Algunas configuraciones posteriores agrupan cabezas KV; el número depende de la versión.'],
];

const changes = [
  '  x = x + attention(norm1(x))\n  x = x + ffn(norm2(x))',
  '- norm = LayerNorm(d, bias=True)\n+ norm = RMSNorm(d)',
  '- x = token + position[index]\n+ x = token\n+ q, k = rope(q, k, index)',
  '- h = gelu(fc(x)); y = proj(h)\n+ h = silu(gate(x)) * up(x)\n+ y = down(h)',
  '- q = Linear(d, d, bias=True)\n+ q = Linear(d, d, bias=False)',
  '- k, v: H cabezas\n+ k, v: G cabezas; G divide H',
];

/** Compara decisiones de bloque y el presupuesto FFN bajo un ancho explícito. */
export default function BlockChanges({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const stagesEn = [['Starting point', 'GPT-2 and Llama use pre-normalization in their blocks: there is no residual order change.'], ['Normalization', 'LayerNorm with centering and bias changes to RMSNorm with scale.'], ['Position', 'Learned absolute embeddings give way to RoPE rotations in Q and K.'], ['Position-wise network', 'The two-matrix GELU MLP changes to a SiLU gate with three matrices.'], ['Biases', 'Reference Llama block projections have no bias.'], ['KV heads', 'Some later configurations group KV heads; the number depends on the version.']];

  const [stage,setStage] = useState(0);
  const [d,setD] = useState(4096);
  const hidden = Math.ceil((8*d/3)/256)*256;
  const ordinary = 8*d*d, gated=3*d*hidden;
  return <Widget locale={locale} hint={tr("Recorre los cambios y compara el coste de las matrices FFN. El redondeo altera la igualdad exacta.", "Step through the changes and compare FFN matrix costs. Rounding changes exact equality.")} onReset={() => {setStage(0);setD(4096);}}
    controls={<><Slider label={tr("Cambio", "Change")} value={stage} min={0} max={5} step={1} onChange={setStage} /><Slider label={tr("Ancho d", "Width d")} value={d} min={512} max={4096} step={512} onChange={setD} /></>}
    readouts={<><Readout label={tr("Pesos FFN convencional", "Conventional FFN weights")} value={fmtCount(ordinary)} /><Readout label={tr("Pesos SwiGLU redondeada", "Rounded SwiGLU weights")} value={fmtCount(gated)} /><Readout label={tr("Ancho SwiGLU", "SwiGLU width")} value={String(hidden)} /></>}>
    <div style={{padding:'1rem',color:'var(--ink)',minWidth:0}}>
      <div style={{fontWeight:600,marginBottom:'0.6rem'}}>{en ? stagesEn[stage][0] : stages[stage][0]}</div>
      <p style={{margin:'0 0 1rem',color:'var(--ink-2)'}}>{en ? stagesEn[stage][1] : stages[stage][1]}</p>
      <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',background:'var(--surface-2)',padding:'0.75rem',fontSize:'0.82rem',color:'var(--ink)'}}><code>{en ? changes[stage].replaceAll('cabezas', 'heads').replace('divide H', 'divides H') : changes[stage]}</code></pre>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 220px),1fr))',gap:'0.75rem'}}>
        <div style={{background:'var(--surface-2)',padding:'0.75rem',minWidth:0}}><strong>GPT-2</strong><br />{tr("LayerNorm → atención → residual", "LayerNorm → attention → residual")}<br />LayerNorm → GELU → residual</div>
        <div style={{background:'var(--surface-2)',padding:'0.75rem',minWidth:0}}><strong>{tr("Resultado progresivo", "Progressive result")}</strong><br />{stage>=1?'RMSNorm':'LayerNorm'} {tr(" → atención ", " → attention ")}{stage>=2?tr("con RoPE", "with RoPE"):''} → residual<br />{stage>=1?'RMSNorm':'LayerNorm'} → {stage>=3?'SwiGLU':'GELU'} → residual</div>
      </div>
      <p style={{margin:'0.75rem 0 0',color:'var(--ink-2)',fontSize:'0.85em'}}>{tr("La cuenta de FFN omite sesgos y redondea el ancho gated al múltiplo de 256 superior; no cuenta atención ni embeddings.", "The FFN count omits biases and rounds gated width up to a multiple of 256; attention and embeddings are excluded.")}</p>
    </div>
  </Widget>;
}
