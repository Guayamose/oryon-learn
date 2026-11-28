import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Segmented, Widget, fmtCount } from '@/widgets/kit';

const sizes = ['2','4','8'] as const;
type Size = typeof sizes[number];
const stagesFor = (en: boolean) => [
  {name:(en ? "Patches and positions" : 'Parches y posiciones'), text:(en ? "Each p × p × 4 block is flattened, projected to 384 channels, and assigned a position." : 'Cada región p × p × 4 se aplana, se proyecta a 384 canales y recibe una posición.')},
  {name:(en ? "Time and class" : 'Tiempo y clase'), text:(en ? "Time and class embeddings are added together. One projection per block produces six 384-dimensional vectors." : 'Los embeddings de tiempo y clase se suman. Una proyección por bloque produce seis vectores de dimensión 384.')},
  {name:(en ? "Attention and gate" : 'Atención y compuerta'), text:(en ? "Scale and shift modulate LayerNorm. The first gate multiplies the token attention output before it is added to the input." : 'LayerNorm se modula con desplazamiento y escala. La atención entre tokens se multiplica por la primera compuerta y se suma a la entrada.')},
  {name:(en ? "MLP and gate" : 'MLP y compuerta'), text:(en ? "A second modulated normalization feeds the MLP. Its gated output is added back to the residual stream." : 'Una segunda normalización modulada alimenta la MLP. Su salida pasa por la segunda compuerta y se suma de nuevo.')},
];

export default function DiTBlockAnatomy({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [size,setSize] = useState<Size>('2');
  const [stage,setStage] = useState('0');
  const p = Number(size), side = 32/p, n = side*side, d = 384;
  const attentionMac = 2*n*n*d, linearMac = 4*n*d*d, mlpMac = 8*n*d*d;
  const stages = stagesFor(en);
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the patch size and follow the tokens and conditioning through the block." : "Cambia el parche y recorre la ruta de los tokens y la condición."} onReset={()=>{setSize('2');setStage('0')}}
    controls={<><Segmented label={en ? "Patch size p" : "Parche p"} value={size} options={sizes.map(v=>({value:v,label:v}))} onChange={setSize}/>
      <Segmented label={en ? "Stage" : "Etapa"} value={stage} options={stages.map((_,i)=>({value:String(i),label:String(i+1)}))} onChange={setStage}/></>}
    readouts={<><div><span style={{color:'var(--ink-2)'}}>Tokens</span><br/><strong>{fmtCount(n)}</strong></div>
      <div><span style={{color:'var(--ink-2)'}}>{en ? "QK entries per head" : "Entradas QK por cabeza"}</span><br/><strong>{fmtCount(n*n)}</strong></div>
      <div><span style={{color:'var(--ink-2)'}}>{en ? "QK and AV MACs" : "QK y AV, MAC"}</span><br/><strong>{fmtCount(attentionMac)}</strong></div></>}>
    <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:'1rem'}}>
      <svg viewBox="0 0 208 208" width="208" height="208" role="img" aria-label={(en ? `Latent split into ${n} patches of ${p} by ${p}` : `Latente dividido en ${n} parches de ${p} por ${p}`)} style={{maxWidth:'100%',height:'auto'}}>
        {Array.from({length:n},(_,i)=>{
          const x=i%side,y=Math.floor(i/side),s=192/side;
          return <rect key={i} x={8+x*s} y={8+y*s} width={s} height={s} fill={(x+y)%2?'var(--viz-1)':'var(--viz-3)'} fillOpacity=".3" stroke="var(--surface)" strokeWidth="1"/>;
        })}
      </svg>
      <div style={{flex:'1 1 230px',minWidth:0}}>
        {stages.map((item,i)=><div key={item.name} style={{padding:'.48rem .6rem',margin:'.3rem 0',border:'1px solid var(--line)',borderRadius:6,background:i===Number(stage)?'var(--surface-2)':'transparent'}}>
          <strong>{i+1}. {item.name}</strong>{i===Number(stage)&&<div style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',marginTop:'.3rem'}}>{item.text}</div>}
        </div>)}
      </div>
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.7rem 0 0'}}>{en ? <>The example uses a 32 × 32 × 4 latent, a layer of width d=384, and an MLP of width 4d. QK and AV take 2N²d multiply–accumulates. The four attention projections take 4Nd² ({fmtCount(linearMac)} MACs), and the MLP takes 8Nd² ({fmtCount(mlpMac)} MACs). These counts exclude normalization, activations, softmax and biases. QK entries are reported per head, and compute totals sum over heads. A MAC counts a multiplication and accumulation together. Another convention counts this as two FLOPs.</> : <>Ejemplo explícito: latente 32 × 32 × 4, una capa de ancho d=384 y MLP de ancho 4d. QK y AV cuestan 2N²d multiplicaciones acumuladas; las cuatro proyecciones de atención cuestan 4Nd² ({fmtCount(linearMac)} MAC) y la MLP 8Nd² ({fmtCount(mlpMac)} MAC). Se omiten normalización, activación, softmax y sesgos. El número de entradas QK se da por cabeza, mientras que el coste suma todas las cabezas. Una MAC cuenta una multiplicación y su acumulación; otra convención puede contar dos FLOP.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{en ? <>In adaLN-Zero, both gates start at zero, so the full residual block is the identity. Each gate’s gradient depends on its branch and the loss. It can vanish for some inputs. The architecture comes from Peebles and Xie, <em>Scalable Diffusion Models with Transformers</em>, Sections 3.2 and A.</> : <>En adaLN-Zero las dos compuertas comienzan en cero: el bloque residual completo es la identidad. El gradiente de cada compuerta depende de la rama y de la pérdida; no tiene por qué ser distinto de cero para cualquier entrada. La arquitectura procede de Peebles y Xie, <em>Scalable Diffusion Models with Transformers</em>, secciones 3.2 y A.</>}</p>
  </Widget>;
}
