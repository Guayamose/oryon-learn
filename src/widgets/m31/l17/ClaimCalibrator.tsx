import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Segmented, Widget, Callout } from '@/widgets/kit';

/** Permite contrastar la amplitud de una frase con un diseño de ejemplo. */
export default function ClaimCalibrator({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [claim, setClaim] = useState('ajustada');
  const [scenario, setScenario] = useState('incierto');
  const examples: Record<string, {description: string; bounded: string; excess: string; weak: string}> = {
    incierto: {description:tr("Comparación pareada en una tarea y una arquitectura, con intervalo compatible con mejora y deterioro pequeños."), bounded:tr("En esta tarea y arquitectura, el intervalo es compatible con mejoras y deterioros pequeños."), excess:tr("El método mejora todas las tareas."), weak:tr("No sabemos nada.")},
    positivo: {description:tr("Una tarea, una arquitectura y un intervalo de diferencia completamente positivo."), bounded:tr("En esta tarea y arquitectura, el intervalo favorece el método, bajo el modelo utilizado."), excess:tr("El método mejora cualquier arquitectura."), weak:tr("No existe ninguna evidencia de mejora.")},
    equivalencia: {description:tr("Margen de equivalencia fijado antes del estudio e intervalo entero dentro del margen para una tarea."), bounded:tr("En esta tarea, la diferencia es compatible con el margen de equivalencia predefinido."), excess:tr("Los métodos son idénticos en todas las tareas."), weak:tr("No se puede acotar la diferencia.")},
    teorema: {description:tr("Una demostración matemática válida bajo hipótesis explícitas."), bounded:tr("Bajo las hipótesis del teorema, se cumple la conclusión."), excess:tr("La conclusión vale incluso si se incumplen las hipótesis."), weak:tr("Los experimentos solo sugieren la conclusión.")},
  };
  const item = examples[scenario];
  return <Widget locale={locale} layout="bottom" hint={tr("Elige la frase cuya población y fuerza se corresponden con el estudio.")} onReset={() => {setClaim('ajustada'); setScenario('incierto');}} controls={<><Segmented label={tr("Evidencia")} value={scenario} onChange={setScenario} options={[{value:'incierto',label:tr("Intervalo mixto")}, {value:'positivo',label:tr("Positivo")}, {value:'equivalencia',label:tr("Equivalencia")}, {value:'teorema',label:tr("Teorema")}]} /><Segmented label={tr("Frase")} value={claim} onChange={setClaim} options={[{value:'excesiva',label:'Universal'}, {value:'ajustada',label:tr("Acotada")}, {value:'debil',label:tr("Sin conclusión")}]} /></>}>
    <p>{""}{tr("Ejemplo hipotético:")}{" "}{item.description}</p>
    <Callout tone="info">«{claim === 'excesiva' ? item.excess : claim === 'ajustada' ? item.bounded : item.weak}» {claim === 'excesiva' ? tr("Rebasa el alcance indicado.") : claim === 'ajustada' ? tr("Describe el resultado en su alcance.") : tr("Descarta información que el diseño sí aporta.")}</Callout>
  </Widget>;
}
