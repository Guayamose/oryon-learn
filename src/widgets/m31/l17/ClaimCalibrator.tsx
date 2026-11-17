import { useState } from 'react';
import { Segmented, Widget, Callout } from '@/widgets/kit';

/** Permite contrastar la amplitud de una frase con un diseño de ejemplo. */
export default function ClaimCalibrator() {
  const [claim, setClaim] = useState('ajustada');
  const [scenario, setScenario] = useState('incierto');
  const examples: Record<string, {description: string; bounded: string; excess: string; weak: string}> = {
    incierto: {description:'Comparación pareada en una tarea y una arquitectura, con intervalo compatible con mejora y deterioro pequeños.', bounded:'En esta tarea y arquitectura, el intervalo es compatible con mejoras y deterioros pequeños.', excess:'El método mejora todas las tareas.', weak:'No sabemos nada.'},
    positivo: {description:'Una tarea, una arquitectura y un intervalo de diferencia completamente positivo.', bounded:'En esta tarea y arquitectura, el intervalo favorece el método, bajo el modelo utilizado.', excess:'El método mejora cualquier arquitectura.', weak:'No existe ninguna evidencia de mejora.'},
    equivalencia: {description:'Margen de equivalencia fijado antes del estudio e intervalo entero dentro del margen para una tarea.', bounded:'En esta tarea, la diferencia es compatible con el margen de equivalencia predefinido.', excess:'Los métodos son idénticos en todas las tareas.', weak:'No se puede acotar la diferencia.'},
    teorema: {description:'Una demostración matemática válida bajo hipótesis explícitas.', bounded:'Bajo las hipótesis del teorema, se cumple la conclusión.', excess:'La conclusión vale incluso si se incumplen las hipótesis.', weak:'Los experimentos solo sugieren la conclusión.'},
  };
  const item = examples[scenario];
  return <Widget layout="bottom" hint="Elige la frase cuya población y fuerza se corresponden con el estudio." onReset={() => {setClaim('ajustada'); setScenario('incierto');}} controls={<><Segmented label="Evidencia" value={scenario} onChange={setScenario} options={[{value:'incierto',label:'Intervalo mixto'}, {value:'positivo',label:'Positivo'}, {value:'equivalencia',label:'Equivalencia'}, {value:'teorema',label:'Teorema'}]} /><Segmented label="Frase" value={claim} onChange={setClaim} options={[{value:'excesiva',label:'Universal'}, {value:'ajustada',label:'Acotada'}, {value:'debil',label:'Sin conclusión'}]} /></>}>
    <p>Ejemplo hipotético: {item.description}</p>
    <Callout tone="info">«{claim === 'excesiva' ? item.excess : claim === 'ajustada' ? item.bounded : item.weak}» {claim === 'excesiva' ? 'Rebasa el alcance indicado.' : claim === 'ajustada' ? 'Describe el resultado en su alcance.' : 'Descarta información que el diseño sí aporta.'}</Callout>
  </Widget>;
}
