import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Segmented, Select, Button, Callout, Legend } from '@/widgets/kit';

/** Sitúa movimientos retóricos en tres resúmenes publicados, parafraseados. */
export default function AbstractAnatomy({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [paper, setPaper] = useState('resnet');
  const [step, setStep] = useState(0);
  const [choice, setChoice] = useState('contexto');
  const practice = [
    { text: tr("Los resultados varían entre ejecuciones de un mismo modelo."), key: 'contexto' },
    { text: tr("Sin embargo, una tabla de máximos no muestra esa variación."), key: 'hueco' },
    { text: tr("Construimos una comparación pareada por semilla."), key: 'enfoque' },
    { text: tr("En el ejemplo simulado, la diferencia media es 0.5 puntos."), key: 'resultado' },
    { text: tr("La comparación permite inspeccionar la incertidumbre de esa diferencia."), key: 'implicacion' },
  ];
  const papers: Record<string, {context: string; approach: string; result: string; gap: string; implication: string}> = {
    adam: {context: tr("Optimización estocástica por gradientes."), gap: tr("El resumen no formula explícitamente un hueco como frase separada."), approach: tr("Estimaciones adaptativas de momentos de orden bajo."), result: tr("Compara favorablemente métodos estocásticos, sin una cifra concreta en el resumen."), implication: tr("Presenta el método como adecuado para problemas grandes y gradientes ruidosos o dispersos.")},
    resnet: {context: tr("Las redes más profundas son difíciles de entrenar."), gap: tr("Necesidad de facilitar la optimización de mayor profundidad."), approach: tr("Aprendizaje de funciones residuales respecto a la entrada de cada capa."), result: tr("El resumen informa un error de 3.57% en ImageNet con un conjunto de redes."), implication: tr("El resumen conecta las representaciones profundas con tareas de reconocimiento visual.")},
    ticket: {context: tr("La poda reduce parámetros, pero entrenar desde el inicio las arquitecturas dispersas es difícil."), gap: tr("Falta entender qué subredes pueden entrenarse desde su inicialización."), approach: tr("Poda para identificar subredes e hipótesis sobre su inicialización."), result: tr("Informa subredes inferiores al 10-20% de varias arquitecturas en MNIST y CIFAR10."), implication: tr("La hipótesis atribuye importancia a determinadas inicializaciones, en el alcance de sus experimentos.")},
  };
  const p = papers[paper];
  const movements = [{label:tr("Contexto"),text:p.context,color:'var(--viz-1)'}, {label:tr("Hueco"),text:p.gap,color:'var(--viz-2)'}, {label:tr("Enfoque"),text:p.approach,color:'var(--viz-3)'}, {label:tr("Resultado"),text:p.result,color:'var(--viz-5)'}, {label:tr("Implicación"),text:p.implication,color:'var(--viz-7)'}];
  return <Widget locale={locale} layout="bottom" hint={tr("Compara artículos y etiqueta el resumen de práctica. Las etiquetas son una interpretación pedagógica, no una clasificación única.")} onReset={() => { setPaper('resnet'); setStep(0); setChoice('contexto'); }} controls={<><Segmented label={tr("Resumen")} value={paper} onChange={setPaper} options={[{value:'adam',label:'Adam'}, {value:'resnet',label:'ResNet'}, {value:'ticket',label:'Lottery Ticket'}]} /><Select label={tr("Movimiento de práctica")} value={choice} onChange={setChoice} options={[{value:'contexto',label:tr("Contexto")}, {value:'hueco',label:tr("Hueco")}, {value:'enfoque',label:tr("Enfoque")}, {value:'resultado',label:tr("Resultado")}, {value:'implicacion',label:tr("Implicación")}]} /><Button onClick={() => setStep((step+1)%practice.length)}>{""}{tr("Siguiente frase")}{""}</Button></>}>
    <Legend items={movements.map(m => ({label:m.label,color:m.color,kind:'line' as const}))} />
    {movements.map(m => <p key={m.label} style={{borderLeft:`3px solid ${m.color}`,paddingLeft:'0.6rem'}}><strong>{m.label}:</strong> {m.text}</p>)}<Callout tone="info">{""}{tr("Estos fragmentos son paráfrasis. Consulta el original para revisar el alcance y las cifras.")}{""}</Callout>
    <p><strong>{""}{tr("Práctica")}{" "}{step+1}/5:</strong> {practice[step].text}</p><Callout tone="info">{choice===practice[step].key ? tr("Coincide con esta anotación.") : tr("No coincide con esta anotación. Busca la función que cumple la frase en el argumento.")}</Callout>
  </Widget>;
}
