import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Button, Segmented, Callout } from '@/widgets/kit';

/** El lector reordena fragmentos y comprueba el enlace tema-enfoque. */
export default function ReaderFlow({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [order, setOrder] = useState([1, 0]);
  const [dragged, setDragged] = useState<number | null>(null);
  const [example, setExample] = useState('intervalo');
  const cases: Record<string, {previous: string; fragments: string[]}> = {
    intervalo: {previous:tr("La evaluación estima un intervalo para la diferencia."), fragments:[tr("Ese intervalo"), tr("delimita los efectos compatibles.")]},
    emparejado: {previous:tr("La evaluación compara cada par de ejecuciones bajo condiciones comunes."), fragments:[tr("Ese emparejamiento"), tr("permite estudiar las diferencias entre pares.")]},
  };
  const current = cases[example];
  const fragments = current.fragments;
  function swap() { setOrder(([a, b]) => [b, a]); }
  return <Widget locale={locale} layout="bottom" hint={tr("Arrastra un fragmento sobre otro o usa Intercambiar. Busca que el tema ya conocido abra la frase.")} onReset={() => {setOrder([1,0]); setExample('intervalo');}} controls={<><Segmented label={tr("Párrafo")} value={example} onChange={value => {setExample(value); setOrder([1,0]);}} options={[{value:'intervalo',label:tr("Intervalo")}, {value:'emparejado',label:tr("Pares")}]} /><Button onClick={swap}>{""}{tr("Intercambiar fragmentos")}{""}</Button></>}>
    <p>{current.previous}</p>
    <div style={{display:'flex', flexWrap:'wrap', gap:'0.5rem'}}>{order.map((id, position) => <button key={id} type="button" draggable onDragStart={() => setDragged(position)} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (dragged !== null && dragged !== position) swap(); setDragged(null); }} onDragEnd={() => setDragged(null)} style={{padding:'0.6rem', background:'var(--surface-2)', color:'var(--ink)', border:'1px solid var(--line)', borderRadius:'var(--r-sm)', cursor:'grab'}}>{fragments[id]}</button>)}</div>
    <Callout tone="info">{order[0]===0 ? tr("El tema conocido abre la frase y la información nueva llega al final.") : tr("El primer fragmento no recupera el tema anterior y la secuencia no forma aún una frase completa.")}</Callout>
  </Widget>;
}
