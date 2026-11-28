import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Readout} from '@/widgets/kit';
const entries=[
 {name:'Tasa de poda',choice:'20 % oculta; 10 % salida',evidence:'En el apéndice G.4, las tasas 0,1 y 0,2 conservan mayor precisión y velocidad que tasas de 0,4 o superiores en su experimento LeNet.',url:'https://arxiv.org/html/1803.03635#Sx7.SS4'},
 {name:'Granularidad',choice:'Por capa; salida mitad',evidence:'El artículo compara poda iterativa con poda de una sola vez: en sus pruebas, la iterativa encuentra billetes más pequeños.',url:'https://arxiv.org/abs/1803.03635'},
 {name:'Reinicio de pesos',choice:'Inicialización original',evidence:'Con aproximadamente el 21 % de pesos, los autores informaron una precisión 0,5 puntos mayor y un mínimo de validación 2,51 veces más rápido que con reinicialización aleatoria; son resultados publicados, no la ejecución local.',url:'https://arxiv.org/html/1803.03635'},
 {name:'Medición propia',choice:'0,98412 / 0,98028',evidence:'En nuestra campaña CPU, las precisiones medias de cinco semillas al final fueron 0,98412 para el billete y 0,98028 para la misma máscara reinicializada. El artículo usó otra selección de checkpoint y una partición de validación.',url:'https://arxiv.org/html/1803.03635'},
 {name:'Checkpoint',choice:'Último paso: 50 000',evidence:'El artículo determina retrospectivamente la parada con pérdida de validación; el laboratorio mide el final y declara esa diferencia.',url:'https://arxiv.org/html/1803.03635#Sx7'}
];
export default function Unknowns({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
const [index,setIndex]=useState(0);const e=entries[index];return <Widget locale={locale} layout="bottom" controls={<label>{""}{tr("Decisión")}{""}{' '}<select value={index} onChange={ev=>setIndex(Number(ev.target.value))}>{entries.map((x,i)=><option key={x.name} value={i}>{tr(x.name)}</option>)}</select></label>} readouts={<Readout label={e.name==='Medición propia'?tr("Billete / control"):tr("Elección registrada")} value={tr(e.choice)}/>} onReset={()=>setIndex(0)} hint={tr("La opción de medición propia identifica la campaña local; las demás describen decisiones y resultados publicados.")}><p>{tr(e.evidence)}</p><p><a href={e.url}>{""}{tr("Consultar la fuente primaria")}{""}</a>{""}{tr(". La sensibilidad fuera de esa arquitectura o conjunto requiere otra medición.")}{""}</p></Widget>}
