import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Readout} from '@/widgets/kit';

const entries:Record<string,{title:string,text:string}>={
  'encoder-1':{title:'Encoder 1: dos sentidos',text:'La primera capa recorre la frase en ambos sentidos con 1 024 unidades por recorrido. Al concatenarlas produce 2 048 componentes por posición para la capa siguiente.'},
  'encoder':{title:'Encoder superior',text:'Siete capas superiores son unidireccionales, con 1 024 unidades cada una. Las residuales comienzan en la tercera y requieren formas compatibles; partirlas por profundidad permite solapar trabajo entre GPUs.'},
  'attention':{title:'Atención',text:'La salida de la capa inferior del decoder consulta la capa superior del encoder; el contexto llega a las capas superiores del decoder. La red de puntuación publicada tiene una capa oculta de 1 024 unidades.'},
  'decoder':{title:'Decoder recurrente',text:'Ocho capas LSTM de 1 024 unidades. La salida y el contexto permiten calcular la distribución de la siguiente unidad de traducción.'},
  'parallel':{title:'Distribución',text:'La red se parte por profundidad entre GPUs, de modo que capas consecutivas puedan solaparse. La softmax puede repartirse también; varias réplicas procesan lotes distintos y comparten parámetros. El número exacto de dispositivos depende del despliegue.'},
};
export default function GnmtExplorer({ locale = 'es' }: { locale?: Locale }) {
 const en = locale === 'en';
 const displayEntries: typeof entries = en ? {
  'encoder-1': {title: 'Encoder 1: two directions', text: 'The first layer scans the sentence both ways with 1 024 units in each direction. Concatenation produces 2 048 components per position for the next layer.'},
  encoder: {title: 'Upper encoder', text: 'Seven upper layers are unidirectional with 1 024 units each. Residual connections begin at layer three and require compatible shapes. Partitioning by depth lets GPUs overlap work.'},
  attention: {title: 'Attention', text: 'The decoder bottom layer queries the top encoder layer; context reaches the upper decoder layers. The published scoring network has a 1 024-unit hidden layer.'},
  decoder: {title: 'Recurrent decoder', text: 'Eight LSTM layers of 1 024 units. The output and context determine the distribution of the next translation unit.'},
  parallel: {title: 'Distribution', text: 'The network is partitioned across GPUs by depth so consecutive layers can overlap. The softmax can also be partitioned. Data replicas process different batches and share parameters. The number of devices depends on deployment.'},
 } : entries;
 const [key,setKey]=useState('encoder-1');const style=(active:boolean)=>({padding:'.6rem',border:'1px solid var(--border)',background:active?'var(--viz-1)':'var(--surface-2)',color:active?'var(--surface)':'var(--ink)',borderRadius:5});return <Widget locale={locale} layout="bottom" hint={en ? "A diagram of the published architecture, rather than a measurement from this machine." : "Esquema de la arquitectura publicada, no una medición de este equipo."} onReset={()=>setKey('encoder-1')} readouts={<Readout label={en ? "Block" : "Bloque"} value={displayEntries[key].title}/> }>
  <div style={{padding:'1rem',display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(230px,1fr))',gap:'1rem'}}><div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'.5rem'}}><strong>Encoder</strong><strong>Decoder</strong>{Array.from({length:8},(_,i)=>{const n=8-i,selected=n===1?key==='encoder-1':key==='encoder';return <div key={n} style={{display:'contents'}}><button aria-pressed={selected} onClick={()=>setKey(n===1?'encoder-1':'encoder')} style={style(selected)}>E{n} {n===1?'↔':'↑'}{n>2?' +':''}</button><button aria-pressed={key==='decoder'} onClick={()=>setKey('decoder')} style={style(key==='decoder')}>D{n} {n>2?'+':''}</button></div>})}<button aria-pressed={key==='attention'} onClick={()=>setKey('attention')} style={{...style(key==='attention'),gridColumn:'span 2'}}>{en ? 'Attention' : 'Atención'} E8 ↔ D1</button><button aria-pressed={key==='parallel'} onClick={()=>setKey('parallel')} style={{...style(key==='parallel'),gridColumn:'span 2'}}>{en ? 'Parallelism across GPUs' : 'Paralelismo entre GPUs'}</button></div><div><h4>{displayEntries[key].title}</h4><p>{displayEntries[key].text}</p><p>{en ? 'In the diagram, + marks schematic residual connections in the stack. Consult the paper for exact connections and dimensions.' : 'En el dibujo, + indica conexiones residuales esquemáticas en la pila; consulta el artículo para las conexiones y dimensiones exactas.'}</p></div></div>
 </Widget>;
}
