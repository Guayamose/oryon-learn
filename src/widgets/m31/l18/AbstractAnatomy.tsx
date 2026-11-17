import { useState } from 'react';
import { Widget, Segmented, Select, Button, Callout, Legend } from '@/widgets/kit';

/** Sitúa movimientos retóricos en tres resúmenes publicados, parafraseados. */
export default function AbstractAnatomy() {
  const [paper, setPaper] = useState('resnet');
  const [step, setStep] = useState(0);
  const [choice, setChoice] = useState('contexto');
  const practice = [
    { text: 'Los resultados varían entre ejecuciones de un mismo modelo.', key: 'contexto' },
    { text: 'Sin embargo, una tabla de máximos no muestra esa variación.', key: 'hueco' },
    { text: 'Construimos una comparación pareada por semilla.', key: 'enfoque' },
    { text: 'En el ejemplo simulado, la diferencia media es 0.5 puntos.', key: 'resultado' },
    { text: 'La comparación permite inspeccionar la incertidumbre de esa diferencia.', key: 'implicacion' },
  ];
  const papers: Record<string, {context: string; approach: string; result: string; gap: string; implication: string}> = {
    adam: {context: 'Optimización estocástica por gradientes.', gap: 'El resumen no formula explícitamente un hueco como frase separada.', approach: 'Estimaciones adaptativas de momentos de orden bajo.', result: 'Compara favorablemente métodos estocásticos, sin una cifra concreta en el resumen.', implication: 'Presenta el método como adecuado para problemas grandes y gradientes ruidosos o dispersos.'},
    resnet: {context: 'Las redes más profundas son difíciles de entrenar.', gap: 'Necesidad de facilitar la optimización de mayor profundidad.', approach: 'Aprendizaje de funciones residuales respecto a la entrada de cada capa.', result: 'El resumen informa un error de 3.57% en ImageNet con un conjunto de redes.', implication: 'El resumen conecta las representaciones profundas con tareas de reconocimiento visual.'},
    ticket: {context: 'La poda reduce parámetros, pero entrenar desde el inicio las arquitecturas dispersas es difícil.', gap: 'Falta entender qué subredes pueden entrenarse desde su inicialización.', approach: 'Poda para identificar subredes e hipótesis sobre su inicialización.', result: 'Informa subredes inferiores al 10-20% de varias arquitecturas en MNIST y CIFAR10.', implication: 'La hipótesis atribuye importancia a determinadas inicializaciones, en el alcance de sus experimentos.'},
  };
  const p = papers[paper];
  const movements = [{label:'Contexto',text:p.context,color:'var(--viz-1)'}, {label:'Hueco',text:p.gap,color:'var(--viz-2)'}, {label:'Enfoque',text:p.approach,color:'var(--viz-3)'}, {label:'Resultado',text:p.result,color:'var(--viz-5)'}, {label:'Implicación',text:p.implication,color:'var(--viz-7)'}];
  return <Widget layout="bottom" hint="Compara artículos y etiqueta el resumen de práctica. Las etiquetas son una interpretación pedagógica, no una clasificación única." onReset={() => { setPaper('resnet'); setStep(0); setChoice('contexto'); }} controls={<><Segmented label="Resumen" value={paper} onChange={setPaper} options={[{value:'adam',label:'Adam'}, {value:'resnet',label:'ResNet'}, {value:'ticket',label:'Lottery Ticket'}]} /><Select label="Movimiento de práctica" value={choice} onChange={setChoice} options={[{value:'contexto',label:'Contexto'}, {value:'hueco',label:'Hueco'}, {value:'enfoque',label:'Enfoque'}, {value:'resultado',label:'Resultado'}, {value:'implicacion',label:'Implicación'}]} /><Button onClick={() => setStep((step+1)%practice.length)}>Siguiente frase</Button></>}>
    <Legend items={movements.map(m => ({label:m.label,color:m.color,kind:'line' as const}))} />
    {movements.map(m => <p key={m.label} style={{borderLeft:`3px solid ${m.color}`,paddingLeft:'0.6rem'}}><strong>{m.label}:</strong> {m.text}</p>)}<Callout tone="info">Estos fragmentos son paráfrasis. Consulta el original para revisar el alcance y las cifras.</Callout>
    <p><strong>Práctica {step+1}/5:</strong> {practice[step].text}</p><Callout tone="info">{choice===practice[step].key ? 'Coincide con esta anotación.' : 'No coincide con esta anotación. Busca la función que cumple la frase en el argumento.'}</Callout>
  </Widget>;
}
