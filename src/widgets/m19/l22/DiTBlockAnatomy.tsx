import { useState } from 'react';
import { Segmented, Widget, fmtCount } from '@/widgets/kit';

const sizes = ['2','4','8'] as const;
type Size = typeof sizes[number];
const stages = [
  {name:'Parches y posiciones', text:'Cada región p × p × 4 se aplana, se proyecta a 384 canales y recibe una posición.'},
  {name:'Tiempo y clase', text:'Los embeddings de tiempo y clase se suman. Una proyección por bloque produce seis vectores de dimensión 384.'},
  {name:'Atención y compuerta', text:'LayerNorm se modula con desplazamiento y escala. La atención entre tokens se multiplica por la primera compuerta y se suma a la entrada.'},
  {name:'MLP y compuerta', text:'Una segunda normalización modulada alimenta la MLP. Su salida pasa por la segunda compuerta y se suma de nuevo.'},
];

export default function DiTBlockAnatomy() {
  const [size,setSize] = useState<Size>('2');
  const [stage,setStage] = useState('0');
  const p = Number(size), side = 32/p, n = side*side, d = 384;
  const attentionMac = 2*n*n*d, linearMac = 4*n*d*d, mlpMac = 8*n*d*d;
  return <Widget layout="bottom" hint="Cambia el parche y recorre la ruta de los tokens y la condición." onReset={()=>{setSize('2');setStage('0')}}
    controls={<><Segmented label="Parche p" value={size} options={sizes.map(v=>({value:v,label:v}))} onChange={setSize}/>
      <Segmented label="Etapa" value={stage} options={stages.map((_,i)=>({value:String(i),label:String(i+1)}))} onChange={setStage}/></>}
    readouts={<><div><span style={{color:'var(--ink-2)'}}>Tokens</span><br/><strong>{fmtCount(n)}</strong></div>
      <div><span style={{color:'var(--ink-2)'}}>Entradas QK por cabeza</span><br/><strong>{fmtCount(n*n)}</strong></div>
      <div><span style={{color:'var(--ink-2)'}}>QK y AV, MAC</span><br/><strong>{fmtCount(attentionMac)}</strong></div></>}>
    <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:'1rem'}}>
      <svg viewBox="0 0 208 208" width="208" height="208" role="img" aria-label={`Latente dividido en ${n} parches de ${p} por ${p}`} style={{maxWidth:'100%',height:'auto'}}>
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
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.7rem 0 0'}}>Ejemplo explícito: latente 32 × 32 × 4, una capa de ancho d=384 y MLP de ancho 4d. QK y AV cuestan 2N²d multiplicaciones acumuladas; las cuatro proyecciones de atención cuestan 4Nd² ({fmtCount(linearMac)} MAC) y la MLP 8Nd² ({fmtCount(mlpMac)} MAC). Se omiten normalización, activación, softmax y sesgos. El número de entradas QK se da por cabeza, mientras que el coste suma todas las cabezas. Una MAC cuenta una multiplicación y su acumulación; otra convención puede contar dos FLOP.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>En adaLN-Zero las dos compuertas comienzan en cero: el bloque residual completo es la identidad. El gradiente de cada compuerta depende de la rama y de la pérdida; no tiene por qué ser distinto de cero para cualquier entrada. La arquitectura procede de Peebles y Xie, <em>Scalable Diffusion Models with Transformers</em>, secciones 3.2 y A.</p>
  </Widget>;
}
