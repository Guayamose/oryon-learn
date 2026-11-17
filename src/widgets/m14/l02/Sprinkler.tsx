import { useState } from 'react';
import { Widget, Slider, Readout, BarChart } from '@/widgets/kit';

/** Calcula exactamente cómo dos causas independientes se relacionan al observar su efecto. */
export default function Sprinkler() {
  const [r, setR] = useState(.3), [s, setS] = useState(.4);
  const [q00, setQ00] = useState(.05), [q10, setQ10] = useState(.8), [q01, setQ01] = useState(.9), [q11, setQ11] = useState(.99);
  const pWet = (1-r)*(1-s)*q00 + r*(1-s)*q10 + (1-r)*s*q01 + r*s*q11;
  const wetS = s*((1-r)*q01+r*q11)/pWet;
  const wetSR = s*q11/((1-s)*q10+s*q11);
  return <Widget layout="bottom" hint="Cambia las probabilidades y compara las tres barras. Si el efecto no discrimina entre causas, el cambio puede desaparecer o invertirse." onReset={() => {setR(.3);setS(.4);setQ00(.05);setQ10(.8);setQ01(.9);setQ11(.99);}} controls={<>
    <Slider label="P(lluvia)" value={r} min={.05} max={.95} step={.05} onChange={setR}/><Slider label="P(aspersor)" value={s} min={.05} max={.95} step={.05} onChange={setS}/>
    <Slider label="P(mojado | sin lluvia, sin aspersor)" value={q00} min={.01} max={.99} step={.01} onChange={setQ00}/><Slider label="P(mojado | lluvia, sin aspersor)" value={q10} min={.01} max={.99} step={.01} onChange={setQ10}/>
    <Slider label="P(mojado | sin lluvia, aspersor)" value={q01} min={.01} max={.99} step={.01} onChange={setQ01}/><Slider label="P(mojado | lluvia y aspersor)" value={q11} min={.01} max={.99} step={.01} onChange={setQ11}/>
  </>} readouts={<><Readout label="P(mojado)" value={pWet.toFixed(3)}/><Readout label="P(aspersor | mojado, lluvia)" value={wetSR.toFixed(3)}/></>}>
    <BarChart data={[{label:'Antes',value:s},{label:'Mojado',value:wetS},{label:'Mojado y lluvia',value:wetSR}]} />
  </Widget>;
}
