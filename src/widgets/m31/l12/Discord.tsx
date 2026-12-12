import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Readout } from '@/widgets/kit';

/** McNemar usa únicamente los dos tipos de desacuerdo. */
export default function Discord({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [b,setB]=useState(30),[c,setC]=useState(15),[both,setBoth]=useState(200),[neither,setNeither]=useState(100);
  const m=b+c; const statistic=m ? Math.max(0,Math.abs(b-c)-1)**2/m : null;
  let tail=0; for(let k=0;k<=Math.min(b,c);k++){let prob=Math.pow(.5,m);for(let j=1;j<=k;j++)prob*= (m-j+1)/j;tail+=prob;}
  const p=Math.min(1,2*tail);
  return <Widget locale={locale} layout="bottom" controls={<><Slider label={tr("A acierta, B falla")} value={b} min={0} max={100} step={1} onChange={setB}/><Slider label={tr("B acierta, A falla")} value={c} min={0} max={100} step={1} onChange={setC}/><Slider label={tr("Ambos aciertan")} value={both} min={0} max={500} step={10} onChange={setBoth}/><Slider label={tr("Ambos fallan")} value={neither} min={0} max={500} step={10} onChange={setNeither}/></>} readouts={<><Readout label={tr("Desacuerdos")} value={String(m)}/><Readout label={tr("McNemar corregido")} value={statistic === null ? (en ? 'undefined' : 'indefinido') : statistic.toFixed(3)}/><Readout label={tr("p exacto bilateral")} value={p.toFixed(4)}/></>} onReset={()=>{setB(30);setC(15);setBoth(200);setNeither(100)}} hint={tr("Cambia las celdas: los acuerdos modifican las precisiones, no el contraste exacto.")}>
  <table style={{width:'100%',textAlign:'center',borderCollapse:'collapse'}}><thead><tr><th></th><th>{""}{tr("B acierta")}{""}</th><th>{""}{tr("B falla")}{""}</th></tr></thead><tbody><tr><th>{""}{tr("A acierta")}{""}</th><td>{both}</td><td>{b}</td></tr><tr><th>{""}{tr("A falla")}{""}</th><td>{c}</td><td>{neither}</td></tr></tbody></table>
  <p>{""}{tr("Las celdas fuera de la diagonal deciden la prueba bajo la nula condicional de probabilidades iguales de ambos desacuerdos.")}{""}</p></Widget>;
}
