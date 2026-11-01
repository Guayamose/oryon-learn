import { useMemo, useState } from 'react';
import { Player, Segmented, Widget, num, rng, useStepper } from '@/widgets/kit';
import { MASK, N, statistics, type Sentence } from './small-language';
import { Text8Ordering } from './Text8Trace';

type Example='cat'|'dogs';
type Rounds='1'|'2'|'4';
const examples:Record<Example,Sentence>={cat:['El','gato','duerme','tranquilo'],dogs:['Los','perros','juegan','alegres']};
function order(){const a=[0,1,2,3],random=rng(2620);for(let i=a.length-1;i>0;i--){const j=random.int(0,i);[a[i],a[j]]=[a[j],a[i]];}return a;}
const permutation=order();
function Tokens({tokens,visible}:{tokens:Sentence;visible:Set<number>}){return <div style={{display:'flex',gap:'.4rem',flexWrap:'wrap'}}>{tokens.map((word,i)=><span key={i} style={{border:`1px solid ${visible.has(i)?'var(--viz-1)':'var(--line)'}`,background:'var(--surface-2)',borderRadius:'.4rem',padding:'.4rem .5rem',fontWeight:600}}>{visible.has(i)?word:MASK}</span>)}</div>;}
export default function ARVsMaskedOrdering(){
 const [example,setExample]=useState<Example>('cat'),[rounds,setRounds]=useState<Rounds>('2'),[revision,setRevision]=useState(0),player=useStepper(5,{interval:850});
 const text=examples[example],stats=useMemo(()=>statistics(text),[text]),step=player.step,k=Math.min(step,Number(rounds)),maskedCount=Math.floor(k*N/Number(rounds));
 const autoregressive=new Set(Array.from({length:Math.min(step,N)},(_,i)=>i)),masked=new Set(permutation.slice(0,maskedCount));
 return <Widget layout="bottom" hint="Reproduce los dos órdenes y cambia el tamaño de los grupos; compara sus cifras con las hipótesis indicadas." onReset={()=>{setExample('cat');setRounds('2');player.reset();setRevision(v=>v+1);}} controls={<>
  <Segmented label="Frase de evaluación" value={example} onChange={v=>{player.reset();setExample(v);}} options={[{value:'cat',label:'Gato singular'},{value:'dogs',label:'Perros plural'}]}/>
  <Segmented label="Pasadas enmascaradas" value={rounds} onChange={v=>{player.reset();setRounds(v);}} options={(['1','2','4'] as Rounds[]).map(value=>({value,label:value}))}/>
 </>} readouts={<>
  <div><span style={{color:'var(--ink-2)'}}>Pasadas AR / enmascarado</span><br/><strong>{Math.min(step,N)} / {k}</strong></div>
  <div><span style={{color:'var(--ink-2)'}}>Perplejidad AR exacta</span><br/><strong>{num(stats.arPpl,3)}</strong></div>
  <div><span style={{color:'var(--ink-2)'}}>Perplejidad secuencial enmascarada</span><br/><strong>≤ {num(stats.maskBoundPpl,3)}</strong></div>
 </>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .6rem'}}>Se revela la misma frase conocida para comparar órdenes, con los tokens correctos como contexto. Es una visualización con teacher forcing, no una frase generada por ambos modelos.</p>
  <div style={{display:'grid',gap:'.7rem'}}><div style={{border:'1px solid var(--line)',borderRadius:'.5rem',padding:'.7rem'}}><strong>Autorregresivo: izquierda a derecha</strong><div style={{marginTop:'.5rem'}}><Tokens tokens={text} visible={autoregressive}/></div></div>
  <div style={{border:'1px solid var(--line)',borderRadius:'.5rem',padding:'.7rem'}}><strong>Enmascarado: orden permutado</strong><div style={{marginTop:'.5rem'}}><Tokens tokens={text} visible={masked}/></div></div></div>
  <div style={{margin:'.8rem 0'}}><Player stepper={player} label={i=>`Instante ${i} de 4`}/></div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0 0'}}>NLL AR exacta: {num(stats.ar,4)} nats por frase. Para el modelo de orden aleatorio con un token por pasada, NLL exacta de la mezcla: {num(stats.maskedNll,4)}; promedio de NLL de sus 24 órdenes: {num(stats.bound,4)}. Por Jensen, la última es una cota superior de la NLL de esa mezcla. Su perplejidad exacta es {num(stats.maskExactPpl,3)} y la cota mostrada arriba es {num(stats.maskBoundPpl,3)}.</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>Experimento explícito de cuatro tokens, no modelos entrenados: el AR usa la distribución conjunta de la gramática de la figura anterior. El enmascarado mezcla cada posterior exacto con una distribución uniforme: las fracciones uniformes por posición son 0,60, 0,10, 0,35 y 0,05. Los 24 órdenes son equiprobables y se enumeran todos, sin Monte Carlo. La perplejidad es exp(NLL/4). Las probabilidades de ambos modelos son distintas y no se interpretan como una comparación entre arquitecturas reales.</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>El contador de pasadas es conceptual: una red hipotética emite todas las marginales de las posiciones ocultas en una llamada. La cota de arriba corresponde al sampler secuencial de orden aleatorio, no al sampler que revela grupos en paralelo; este último cambia la distribución y puede romper dependencias. Un estimador Monte Carlo de una cota no es por sí mismo una cota determinista en cada ejecución. La conexión entre difusión enmascarada y órdenes aleatorios se estudia en <a href="https://proceedings.iclr.cc/paper_files/paper/2025/file/9e3b203e72c4e058de26d02a92a81844-Paper-Conference.pdf">RADD</a>.</p>
  <Text8Ordering key={revision}/>
 </Widget>;
}
