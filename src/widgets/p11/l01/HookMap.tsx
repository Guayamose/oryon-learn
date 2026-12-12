import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Select, Slider, Callout, RichText, fmtBytes } from '@/widgets/kit';

/*
  Interactivo 1 de p11-l01: mapa de puntos de enganche.
  Pregunta: ¿dónde se puede leer o sustituir una activación, qué forma tiene y cuánto cuesta guardarla?
  Diagrama de un bloque pre-LN con los 18 puntos por bloque y los 4 globales que expone el HookedGPT del laboratorio
  (los mismos nombres que TransformerLens). Al elegir uno se ven su forma simbólica y concreta, si vive en el espacio
  residual (y por tanto puede sumarse a él) y su memoria; las lecturas muestran el coste de cachearlo todo.
*/

type Kind = 'stream' | 'write' | 'internal';
interface HP { name: string; x: number; y: number; shape: (c: Cfg) => number[]; sym: string; kind: Kind; perLayer: boolean; what: string; side?: 'l' | 'r' | 'b' }
interface Cfg { L: number; H: number; d: number; B: number; T: number }

const d3 = (c: Cfg) => [c.B, c.T, c.d];
const POINTS: HP[] = [
  { name: 'hook_embed', x: 120, y: 46, shape: d3, sym: 'B × T × d', kind: 'write', perLayer: false, what: 'Fila de la tabla de embeddings de cada token. Es la primera escritura del residual.', side: 'r' },
  { name: 'hook_pos_embed', x: 230, y: 46, shape: d3, sym: 'B × T × d', kind: 'write', perLayer: false, what: 'Embedding de posición, repetido en cada elemento del lote. Se suma al de token.', side: 'r' },
  { name: 'hook_resid_pre', x: 40, y: 122, shape: d3, sym: 'B × T × d', kind: 'stream', perLayer: true, what: 'Estado del residual al entrar al bloque: la suma de todo lo escrito antes.', side: 'r' },
  { name: 'ln1.hook_scale', x: 92, y: 158, shape: (c) => [c.B, c.T, 1], sym: 'B × T × 1', kind: 'internal', perLayer: true, what: 'Escala $s = \\sqrt{\\operatorname{var} + \\eps}$ de cada posición. Depende de todo el residual: es lo que hace no lineal a LayerNorm.', side: 'b' },
  { name: 'ln1.hook_normalized', x: 142, y: 158, shape: d3, sym: 'B × T × d', kind: 'internal', perLayer: true, what: 'Salida completa de LayerNorm (con $\\gamma$ y $\\beta$), entrada de la atención. Vive en $\\R^d$, pero no se escribe en el residual.', side: 'b' },
  { name: 'attn.hook_q', x: 205, y: 172, shape: (c) => [c.B, c.T, c.H, c.d / c.H], sym: 'B × T × H × d_h', kind: 'internal', perLayer: true, what: 'Consultas de todas las cabezas, antes de multiplicar por las claves.', side: 'r' },
  { name: 'attn.hook_k', x: 205, y: 196, shape: (c) => [c.B, c.T, c.H, c.d / c.H], sym: 'B × T × H × d_h', kind: 'internal', perLayer: true, what: 'Claves de todas las cabezas.', side: 'r' },
  { name: 'attn.hook_v', x: 205, y: 220, shape: (c) => [c.B, c.T, c.H, c.d / c.H], sym: 'B × T × H × d_h', kind: 'internal', perLayer: true, what: 'Valores: lo que cada posición ofrece para ser copiado.', side: 'r' },
  { name: 'attn.hook_attn_scores', x: 205, y: 244, shape: (c) => [c.B, c.H, c.T, c.T], sym: 'B × H × T × T', kind: 'internal', perLayer: true, what: 'Productos consulta-clave escalados por $1/\\sqrt{d_h}$, con $-\\infty$ en las posiciones futuras.', side: 'r' },
  { name: 'attn.hook_pattern', x: 205, y: 268, shape: (c) => [c.B, c.H, c.T, c.T], sym: 'B × H × T × T', kind: 'internal', perLayer: true, what: 'Softmax por filas de las puntuaciones: dónde lee cada consulta. Crece con T².', side: 'r' },
  { name: 'attn.hook_z', x: 205, y: 292, shape: (c) => [c.B, c.T, c.H, c.d / c.H], sym: 'B × T × H × d_h', kind: 'internal', perLayer: true, what: 'Mezcla de valores ponderada por el patrón, antes de $\\mat{W}_O$. Vive en $\\R^{d_h}$: no se puede sumar al residual.', side: 'r' },
  { name: 'attn.hook_result', x: 205, y: 316, shape: (c) => [c.B, c.T, c.H, c.d], sym: 'B × T × H × d', kind: 'write', perLayer: true, what: 'Escritura de cada cabeza: su $\\vb{z}$ por su bloque de columnas de $\\mat{W}_O$. Es la pieza de la atribución por cabeza.', side: 'r' },
  { name: 'hook_attn_out', x: 112, y: 344, shape: d3, sym: 'B × T × d', kind: 'write', perLayer: true, what: 'Suma de las cabezas más $\\vb{b}_O$: lo que la atención añade al residual. No la sumes junto a los hook_result de la capa: contarías las cabezas dos veces.', side: 'b' },
  { name: 'hook_resid_mid', x: 40, y: 372, shape: d3, sym: 'B × T × d', kind: 'stream', perLayer: true, what: 'Residual tras la atención y antes de la MLP.', side: 'r' },
  { name: 'ln2.hook_scale', x: 92, y: 404, shape: (c) => [c.B, c.T, 1], sym: 'B × T × 1', kind: 'internal', perLayer: true, what: 'Escala de la segunda LayerNorm del bloque.', side: 'b' },
  { name: 'ln2.hook_normalized', x: 142, y: 404, shape: d3, sym: 'B × T × d', kind: 'internal', perLayer: true, what: 'Entrada normalizada de la MLP.', side: 'b' },
  { name: 'mlp.hook_pre', x: 205, y: 404, shape: (c) => [c.B, c.T, 4 * c.d], sym: 'B × T × 4d', kind: 'internal', perLayer: true, what: 'Preactivaciones de las 4d neuronas, antes de GELU.', side: 'r' },
  { name: 'mlp.hook_post', x: 205, y: 428, shape: (c) => [c.B, c.T, 4 * c.d], sym: 'B × T × 4d', kind: 'internal', perLayer: true, what: 'Activaciones tras GELU: las «neuronas» que se estudian en interpretabilidad.', side: 'r' },
  { name: 'hook_mlp_out', x: 112, y: 456, shape: d3, sym: 'B × T × d', kind: 'write', perLayer: true, what: 'Lo que la MLP escribe en el residual (incluye su sesgo de salida).', side: 'b' },
  { name: 'hook_resid_post', x: 40, y: 486, shape: d3, sym: 'B × T × d', kind: 'stream', perLayer: true, what: 'Residual al salir del bloque; es el hook_resid_pre del siguiente.', side: 'r' },
  { name: 'ln_final.hook_scale', x: 92, y: 548, shape: (c) => [c.B, c.T, 1], sym: 'B × T × 1', kind: 'internal', perLayer: false, what: 'La escala que la atribución directa congela: una por posición, calculada con el residual final completo.', side: 'b' },
  { name: 'ln_final.hook_normalized', x: 142, y: 548, shape: d3, sym: 'B × T × d', kind: 'internal', perLayer: false, what: 'Residual final normalizado; multiplicado por W_U da los logits.', side: 'b' },
];

const COLOR: Record<Kind, string> = { stream: 'var(--ink)', write: 'var(--viz-5)', internal: 'var(--viz-1)' };
const CONFIGS: Record<string, { label: string; L: number; H: number; d: number }> = {
  full: { label: 'GPT de p06 / GPT-2 small', L: 12, H: 12, d: 768 },
  smoke: { label: 'Piloto de p06-l06', L: 4, H: 4, d: 256 },
};
const TS = ['16', '64', '256', '1024'];
/** Lo que necesita la atribución directa: las escrituras sin hook_attn_out (que es la suma de las cabezas) y la escala final. */
const DLA = ['hook_embed', 'hook_pos_embed', 'attn.hook_result', 'hook_mlp_out', 'ln_final.hook_scale'];
const bytesOf = (p: HP, c: Cfg) => 4 * p.shape(c).reduce((a, b) => a * b, 1) * (p.perLayer ? c.L : 1);

/** Lectura apilada (etiqueta encima, valor debajo) para valores largos que no caben en una fila. */
function Stat({ label, value, mono, strong, color }: { label: string; value: string; mono?: boolean; strong?: boolean; color?: string }) {
  return (
    <div style={{ minWidth: 0, margin: '0.15rem 0 0.35rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, font: '400 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
        {color && <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 2, background: color, flex: 'none' }} />}
        {label}
      </div>
      <div style={{ font: `${strong ? 700 : 500} ${mono ? '0.82rem var(--font-mono)' : '0.88rem var(--font-sans)'}`, color: 'var(--ink)', overflowWrap: 'anywhere' }}>{value}</div>
    </div>
  );
}

export default function HookMap({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const englishDescriptions: Record<string,string> = {"hook_embed": "Row of the embedding table for each token. The first residual write.", "hook_pos_embed": "Position embedding, repeated in each batch element. Added to the token embedding.", "hook_resid_pre": "Residual state entering the block: the sum of all earlier writes.", "ln1.hook_scale": "Scale $s = \\sqrt{\\operatorname{var} + \\eps}$ for each position. It depends on the entire residual, making LayerNorm nonlinear.", "ln1.hook_normalized": "Full LayerNorm output (with $\\gamma$ and $\\beta$), input to attention. It lives in $\\R^d$ but is not written to the residual.", "attn.hook_q": "Queries of all heads before multiplication by keys.", "attn.hook_k": "Keys of all heads.", "attn.hook_v": "Values: what each position offers to be copied.", "attn.hook_attn_scores": "Query–key products scaled by $1/\\sqrt{d_h}$, with $-\\infty$ at future positions.", "attn.hook_pattern": "Row-wise softmax of scores: where each query reads. It grows with T².", "attn.hook_z": "Pattern-weighted mixture of values before $\\mat{W}_O$. It lives in $\\R^{d_h}$ and cannot be added to the residual.", "attn.hook_result": "Each head's write: its $\\vb{z}$ times its column block of $\\mat{W}_O$. This is the per-head attribution piece.", "hook_attn_out": "Sum of heads plus $\\vb{b}_O$: what attention adds to the residual. Do not add it alongside the layer's hook_result values: that double counts heads.", "hook_resid_mid": "Residual after attention and before the MLP.", "ln2.hook_scale": "Scale of the block’s second LayerNorm.", "ln2.hook_normalized": "Normalized MLP input.", "mlp.hook_pre": "Preactivations of the 4d neurons, before GELU.", "mlp.hook_post": "Activations after GELU: the neurons studied in interpretability.", "hook_mlp_out": "What the MLP writes to the residual (includes its output bias).", "hook_resid_post": "Residual on block exit; it is the next block’s hook_resid_pre.", "ln_final.hook_scale": "The scale frozen by direct attribution: one per position, computed from the full final residual.", "ln_final.hook_normalized": "Normalized final residual; multiplying by W_U gives logits."};
  const [sel, setSel] = useState('attn.hook_result');
  const [cfgKey, setCfgKey] = useState('full');
  const [T, setT] = useState('1024');
  const [B, setB] = useState(1);
  const base = CONFIGS[cfgKey];
  const c: Cfg = { ...base, B, T: Number(T) };
  const p = POINTS.find((q) => q.name === sel) ?? POINTS[0];
  const total = POINTS.reduce((s, q) => s + bytesOf(q, c), 0);
  const quad = POINTS.filter((q) => q.sym.includes('T × T')).reduce((s, q) => s + bytesOf(q, c), 0);
  const dla = POINTS.filter((q) => DLA.includes(q.name)).reduce((s, q) => s + bytesOf(q, c), 0);
  const count = POINTS.reduce((s, q) => s + (q.perLayer ? c.L : 1), 0);
  const full = (q: HP) => (q.perLayer ? `blocks.ℓ.${q.name}` : q.name);
  const ring = (q: HP) => q.name === sel;

  return (
    <Widget locale={localeOverride}
      onReset={() => { setSel('attn.hook_result'); setCfgKey('full'); setT('1024'); setB(1); }}
      hint={en?'Select a point in the diagram. Change length T and batch B to see what grows linearly and what grows with T².':'Pulsa un punto del diagrama. Cambia la longitud T y el lote B para ver qué crece linealmente y qué crece con T².'}
      controls={<>
        <Select label={en?'Model':'Modelo'} value={cfgKey} onChange={setCfgKey} options={Object.entries(CONFIGS).map(([k, v]) => ({ value: k, label: en&&k==='smoke'?'p06-l06 pilot':v.label }))} />
        <Select label={en?'Length T':'Longitud T'} value={T} onChange={setT} options={TS.map((t) => ({ value: t, label: `${t} tokens` }))} />
        <Slider label={en?'Batch B':'Lote B'} min={1} max={8} step={1} value={B} onChange={setB} format={(v) => String(v)} />
      </>}
      readouts={<>
        <Stat label={en?'Name':'Nombre'} value={full(p)} mono strong />
        <Stat label={en?'Shape':'Forma'} value={`${p.sym}`} mono />
        <Stat label={en?'With these values':'Con estos valores'} value={p.shape(c).join(' × ')} mono />
        <Stat label={p.perLayer ? (en?`Float32 memory, ${c.L} layers`:`Memoria en float32, ${c.L} capas`) : (en?'Float32 memory':'Memoria en float32')} value={fmtBytes(bytesOf(p, c))} color={COLOR[p.kind]} />
        <Stat label={en?'Added to residual?':'¿Se suma al residual?'} value={p.kind === 'write' ? (en?'yes: a write':'sí: es una escritura') : p.kind === 'stream' ? (en?'the residual itself':'es el propio residual') : 'no'} />
        <Callout tone="info"><RichText text={en ? englishDescriptions[p.name] : p.what} /></Callout>
        <Stat label={`${en?'Full cache':'Caché completa'} (${count} ${en?'tensors':'tensores'})`} value={fmtBytes(total)} />
        <Stat label={en?'Of that, scores and patterns':'De ella, puntuaciones y patrones'} value={`${fmtBytes(quad)} (${Math.round((100 * quad) / total)} %)`} />
        <Stat label={en?'Used by attribution (embed, pos_embed, result, mlp_out and final scale)':'Lo que usa la atribución (embed, pos_embed, result, mlp_out y escala final)'} value={fmtBytes(dla)} />
      </>}
    >
      <svg viewBox="0 0 360 600" width="100%" role="img" aria-label={en?'Transformer block diagram with hook points':'Diagrama de un bloque transformer con sus puntos de enganche'} style={{ display: 'block', maxWidth: 520, margin: '0 auto' }}>
        <defs>
          <marker id="hm-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--ink-3)" />
          </marker>
        </defs>
        {/* entrada */}
        <text x={40} y={22} textAnchor="middle" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink)' }}>tokens</text>
        <path d="M120,46 L120,74 L48,74" fill="none" stroke="var(--ink-3)" strokeWidth={1.3} markerEnd="url(#hm-arrow)" />
        <path d="M230,46 L230,74 L120,74" fill="none" stroke="var(--ink-3)" strokeWidth={1.3} />
        {/* flujo residual */}
        <line x1={40} y1={30} x2={40} y2={578} stroke="var(--ink-2)" strokeWidth={5} strokeLinecap="round" opacity={0.25} />
        <text transform="translate(16,300) rotate(-90)" textAnchor="middle" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>{en?'residual stream':'flujo residual'}</text>
        <circle cx={40} cy={74} r={8} fill="var(--surface)" stroke="var(--ink-2)" strokeWidth={1.3} />
        <text x={40} y={78} textAnchor="middle" style={{ font: '600 12px var(--font-sans)', fill: 'var(--ink)' }}>+</text>
        {/* bloque */}
        <rect x={24} y={100} width={326} height={404} rx={10} fill="none" stroke="var(--line-strong)" strokeDasharray="5 4" />
        <text x={340} y={116} textAnchor="end" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>{en?'block':'bloque'} ℓ (× {c.L})</text>
        {/* rama de atención */}
        <path d="M40,158 L180,158" fill="none" stroke="var(--ink-3)" strokeWidth={1.3} markerEnd="url(#hm-arrow)" />
        <rect x={182} y={140} width={158} height={190} rx={8} fill="var(--viz-1)" fillOpacity={0.06} stroke="var(--viz-1)" strokeOpacity={0.5} />
        <text x={334} y={154} textAnchor="end" style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink-2)' }}>{en?'attention':'atención'} ({c.H} {en?'heads':'cabezas'})</text>
        <path d="M205,172 L205,316" stroke="var(--ink-3)" strokeWidth={1.1} />
        <path d="M205,316 L205,344 L50,344" fill="none" stroke="var(--ink-3)" strokeWidth={1.3} markerEnd="url(#hm-arrow)" />
        <circle cx={40} cy={344} r={8} fill="var(--surface)" stroke="var(--ink-2)" strokeWidth={1.3} />
        <text x={40} y={348} textAnchor="middle" style={{ font: '600 12px var(--font-sans)', fill: 'var(--ink)' }}>+</text>
        {/* rama MLP */}
        <path d="M40,404 L180,404" fill="none" stroke="var(--ink-3)" strokeWidth={1.3} markerEnd="url(#hm-arrow)" />
        <rect x={182} y={388} width={158} height={56} rx={8} fill="var(--viz-2)" fillOpacity={0.06} stroke="var(--viz-2)" strokeOpacity={0.5} />
        <text x={334} y={440} textAnchor="end" style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink-2)' }}>MLP (4d)</text>
        <path d="M205,404 L205,428" stroke="var(--ink-3)" strokeWidth={1.1} />
        <path d="M205,428 L205,456 L50,456" fill="none" stroke="var(--ink-3)" strokeWidth={1.3} markerEnd="url(#hm-arrow)" />
        <circle cx={40} cy={456} r={8} fill="var(--surface)" stroke="var(--ink-2)" strokeWidth={1.3} />
        <text x={40} y={460} textAnchor="middle" style={{ font: '600 12px var(--font-sans)', fill: 'var(--ink)' }}>+</text>
        {/* salida */}
        <path d="M40,548 L250,548" fill="none" stroke="var(--ink-3)" strokeWidth={1.3} markerEnd="url(#hm-arrow)" />
        <text x={256} y={544} style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink)' }}>W_U → logits</text>
        <text x={256} y={558} style={{ font: '400 10px var(--font-sans)', fill: 'var(--ink-2)' }}>{en?'(final LayerNorm)':'(LayerNorm final)'}</text>
        {POINTS.map((q) => (
          <g key={q.name} role="button" tabIndex={0} aria-label={q.name} aria-pressed={ring(q)} onClick={() => setSel(q.name)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(q.name); } }} style={{ cursor: 'pointer' }}>
            <circle cx={q.x} cy={q.y} r={13} fill="transparent" />
            {ring(q) && <circle cx={q.x} cy={q.y} r={9.5} fill="none" stroke="var(--accent)" strokeWidth={2.5} />}
            {q.kind === 'write'
              ? <rect x={q.x - 5} y={q.y - 5} width={10} height={10} fill={COLOR.write} stroke={COLOR.write} strokeWidth={2} />
              : <circle cx={q.x} cy={q.y} r={q.kind === 'stream' ? 6 : 5} fill={q.kind === 'stream' ? 'var(--surface)' : COLOR[q.kind]} stroke={COLOR[q.kind]} strokeWidth={2} />}
            <text x={q.side === 'b' ? q.x : q.x + 11} y={q.side === 'b' ? q.y + 17 : q.y + 3.5} textAnchor={q.side === 'b' ? 'middle' : 'start'}
              style={{ font: `${ring(q) ? 700 : 500} 9.5px var(--font-mono)`, fill: ring(q) ? 'var(--ink)' : 'var(--viz-text)' }}>
              {q.name.replace(/^(attn|mlp|ln1|ln2|ln_final)\./, '').replace('hook_', '')}
            </text>
          </g>
        ))}
      </svg>
      <div style={{ marginTop: '0.4rem' }}>
        <p style={{ color: 'var(--ink)', fontSize: 'var(--text-xs)' }}>
          {en ? '○ residual state · ■ write added to the residual · ● internal activation' : '○ estado del residual · ■ escritura que se suma al residual · ● activación interna'}
        </p>
      </div>
    </Widget>
  );
}
