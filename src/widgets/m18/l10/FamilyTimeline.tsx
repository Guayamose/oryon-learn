import { useState } from 'react';
import { Widget, Slider, Readout } from '@/widgets/kit';

const events=[
 {year:'2017',name:'Transformer',text:'Pilas de encoder y decoder con atención cruzada y autoatención.',href:'https://arxiv.org/abs/1706.03762'},
 {year:'2018',name:'GPT',text:'Preentrenamiento generativo causal con un decoder.',href:'https://cdn.openai.com/research-covers/language-unsupervised/language_understanding_paper.pdf'},
 {year:'2018',name:'BERT',text:'Encoder bidireccional con preentrenamiento de tokens enmascarados.',href:'https://arxiv.org/abs/1810.04805'},
 {year:'2019',name:'T5',text:'Encoder-decoder y formato texto a texto para tareas diversas.',href:'https://arxiv.org/abs/1910.10683'},
 {year:'2019',name:'UniLM',text:'Máscaras unificadas para objetivos bidireccionales, causales y secuencia a secuencia.',href:'https://arxiv.org/abs/1905.03197'},
 {year:'2020',name:'GPT-3',text:'Decoder causal a gran escala evaluado en tareas con ejemplos en el contexto.',href:'https://arxiv.org/abs/2005.14165'},
 {year:'2023',name:'LLaMA',text:'Familia decoder causal con pesos publicados para investigación.',href:'https://arxiv.org/abs/2302.13971'},
];
/** Línea temporal navegable con fuentes de cada arquitectura. */
export default function FamilyTimeline(){const [i,setI]=useState(0);const e=events[i];return <Widget layout="bottom" hint="Avanza por los hitos y abre la fuente primaria." onReset={()=>setI(0)} controls={<Slider label="Hito" min={0} max={events.length-1} step={1} value={i} onChange={setI}/>} readouts={<><Readout label="Año" value={e.year}/><Readout label="Modelo" value={e.name}/></>}><div style={{padding:'1.5rem 0.5rem',minHeight:100}}><strong style={{fontSize:'1.25rem'}}>{e.year}: {e.name}</strong><p>{e.text}</p><a href={e.href} target="_blank" rel="noreferrer">Fuente primaria</a></div></Widget>}
