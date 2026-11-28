import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Readout } from '@/widgets/kit';
const cases=[
 {candidate:'Kingma y Ba, Adam: A Method for Stochastic Optimization (2014, arXiv 1412.6980)',truth:'Kingma y Ba, Adam: A Method for Stochastic Optimization; preprint 2014, arXiv 1412.6980.',finding:'Metadatos coinciden con la instantánea.'},
 {candidate:'Loshchilov y Hutter, Decoupled Weight Decay Regularization (2019, arXiv 1412.6980)',truth:'Loshchilov y Hutter: arXiv 1711.05101, publicado en ICLR 2019.',finding:'Identificador mezclado con el de Adam.'},
 {candidate:'Power et al., Grokking: Generalization Beyond Overfitting (2017, arXiv 2201.02177)',truth:'Power et al.: preprint 2022, arXiv 2201.02177.',finding:'Año incorrecto en esta referencia.'}
];
export default function CitationVerifier({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
const [index,setIndex]=useState(0),[show,setShow]=useState(false);return <Widget locale={locale} layout="bottom" hint={tr("Instantánea mínima de tres registros comprobados; no es un verificador general ni demuestra que el artículo sostenga una afirmación.")} onReset={()=>{setIndex(0);setShow(false);}} readouts={<Readout label={tr("Ejemplos alterados")} value="2 / 3"/>}>
 <label>{""}{tr("Referencia")}{" "}<select value={index} onChange={e=>{setIndex(Number(e.target.value));setShow(false);}}>{cases.map((_,i)=><option key={i} value={i}>{""}{tr("Referencia")}{" "}{i+1}</option>)}</select></label>
 <p><strong>{""}{tr("Candidata:")}{""}</strong> {tr(cases[index].candidate)}</p><button type="button" onClick={()=>setShow(!show)}>{show?tr("Ocultar contraste"):tr("Contrastar con instantánea")}</button>
 {show&&<p><strong>{""}{tr("Resultado:")}{""}</strong> {tr(cases[index].finding)} <strong>{""}{tr("Registro:")}{""}</strong> {tr(cases[index].truth)}</p>}
 <p>{""}{tr("Dos ejemplos se alteraron deliberadamente. Esta proporción no estima la frecuencia de errores de ningún modelo; aun con metadatos correctos, lee la fuente para comprobar lo que afirma.")}{""}</p>
 </Widget>;}
