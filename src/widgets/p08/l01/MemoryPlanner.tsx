import { useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, num } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

type Mode = 'full' | 'lora' | 'qlora';
type Size = 'small' | 'medium' | 'large';
const GIB = 1024 ** 3;
const MODELS = {
  small: {d:896, kv:128, ff:4864, layers:24, vocab:151936},
  medium: {d:1536, kv:256, ff:8960, layers:28, vocab:151936},
  large: {d:2048, kv:256, ff:11008, layers:36, vocab:151936},
};

export default function MemoryPlanner({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [size, setSize] = useState<Size>('small');
  const [mode, setMode] = useState<Mode>('lora');
  const [rank, setRank] = useState(16);
  const [tokens, setTokens] = useState(1024);
  const [batch, setBatch] = useState(1);
  const [checkpoint, setCheckpoint] = useState(false);
  const {d, kv, ff, layers, vocab} = MODELS[size];
  // Embedding ligado, siete proyecciones, sesgos Q/K/V y RMSNorm.
  const n = vocab*d + layers*(2*d*d + 2*d*kv + 3*d*ff + 3*d + 2*kv) + d;
  const trainable = layers * rank * (2*(2*d) + 2*(d+kv) + 3*(d+ff));
  // NF4 ideal más escalas de doble cuantización del análisis QLoRA.
  const quantBytes = 0.5 + (8/64 + 32/(64*256))/8;
  const frozen = mode === 'full' ? 0 : n * (mode === 'lora' ? 2 : quantBytes);
  const active = mode === 'full' ? n * 16 : trainable * 12;
  // Retener una sola activación bf16 por bloque, o solo una con recomputación.
  const activations = 2 * batch * tokens * d * (checkpoint ? 1 : layers);
  const total = frozen + active + activations;
  const parts = [{name:english ? 'Frozen base' : 'Base congelada', value:frozen, color:'var(--viz-1)'},
    {name:english ? 'Trainable weights and optimizer' : 'Entrenables y optimizador', value:active, color:'var(--viz-5)'},
    {name:english ? 'One activation per block' : 'Una activación por bloque', value:activations, color:'var(--viz-3)'}];
  return <Widget locale={locale} hint={english ? 'Change sequence length and compare persistent allocations with a model of one activation per block. This is not the full peak.' : 'Cambia la secuencia y compara las reservas persistentes con un modelo de una activación por bloque. No es el pico completo.'}
    onReset={() => {setSize('small');setMode('lora');setRank(16);setTokens(1024);setBatch(1);setCheckpoint(false);}}
    controls={<>
      <Segmented label={english ? 'Method' : 'Modalidad'} value={mode} onChange={setMode} options={[
        {value:'full',label:english ? 'Full' : 'Completo'}, {value:'lora',label:'LoRA'}, {value:'qlora',label:'QLoRA'}
      ]} />
      <Segmented label={english ? 'Qwen2.5 architecture' : 'Arquitectura Qwen2.5'} value={size} onChange={setSize} options={[
        {value:'small',label:'0.5B'}, {value:'medium',label:'1.5B'}, {value:'large',label:'3B'}
      ]} />
      <Slider label={english ? 'Adapter rank' : 'Rango del adaptador'} value={rank} min={4} max={64} step={4} onChange={setRank} format={v => String(v)} />
      <Slider label={english ? 'Sequence length' : 'Longitud de secuencia'} value={tokens} min={256} max={4096} step={256} onChange={setTokens} format={v => String(v)} />
      <Slider label={english ? 'Microbatch' : 'Microlote'} value={batch} min={1} max={4} step={1} onChange={setBatch} format={v => String(v)} />
      <Toggle label={english ? 'Recompute activations' : 'Recomputar activaciones'} checked={checkpoint} onChange={setCheckpoint} />
    </>}
    readouts={<>
      <Readout label={english ? 'Model subtotal (GiB)' : 'Subtotal del modelo (GiB)'} value={num(total/GIB,2)} emphasis />
      <Readout label={english ? 'Reference capacity (GiB)' : 'Capacidad de referencia (GiB)'} value="8" />
      <Readout label={english ? 'Compared with 8 GiB' : 'Frente a 8 GiB'} value={total <= 8*GIB ? (english ? 'Below' : 'Por debajo') : (english ? 'Above' : 'Por encima')} />
      <Readout label={english ? 'Adapters (millions)' : 'Adaptadores (millones)'} value={mode === 'full' ? (english ? 'Not applicable' : 'No aplica') : num(trainable/1e6,2)} />
    </>}>
    <div aria-label={english ? 'Estimated memory breakdown' : 'Desglose de memoria estimada'} style={{display:'grid',gap:'var(--space-3)',padding:'var(--space-3)'}}>
      {parts.map(part => <div key={part.name}>
        <div style={{display:'flex',justifyContent:'space-between',gap:'var(--space-2)',fontSize:'var(--text-sm)'}}>
          <span>{part.name}</span><span>{num(part.value/GIB,2)} GiB</span>
        </div>
        <div style={{height:'12px',background:'var(--surface-2)',marginTop:'var(--space-1)'}}>
          <div style={{height:'100%',width:Math.min(100,100*part.value/Math.max(total,8*GIB))+'%',background:part.color}} />
        </div>
      </div>)}
    </div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',margin:'var(--space-2)'}}>{english ? 'Ideal subtotal: NF4 and scales from the cited analysis; one bf16 activation per block, or one total with recomputation. It excludes some allocations and does not guarantee the configuration fits.' : 'Subtotal ideal: NF4 y escalas según el análisis citado; una activación bf16 por bloque, o una sola con recomputación. No incluye todas las reservas y no garantiza que quepa.'}</p>
  </Widget>;
}
