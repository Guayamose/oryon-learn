import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Toggle, Button } from '@/widgets/kit';

/** Pliega y reordena un borrador hipotético en sus frases temáticas. */
export default function ReverseOutline({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [collapsed, setCollapsed] = useState(false);
  const [order, setOrder] = useState([0, 2, 1, 3]);
  const [notes, setNotes] = useState(false);
  const paragraphs = [
    [tr("El problema es comparar métodos con pocas semillas."), tr("La variabilidad entre ejecuciones puede invertir el orden observado.")],
    [tr("Nuestra comparación usa diferencias pareadas y el código será público."), tr("Cada diferencia comparte las condiciones de evaluación entre métodos. La publicación del código es otra decisión.")],
    [tr("El intervalo limita las conclusiones posibles."), tr("Presentamos tamaños compatibles en vez de declarar igualdad por falta de rechazo.")],
    [tr("Pocas semillas hacen incierto el orden observado."), tr("Esta frase repite el problema del primer párrafo.")],
  ];
  const issues = [tr("Plantea el problema."), tr("Mezcla procedimiento y disponibilidad de código: separa las ideas."), tr("Interpretación: suele ir después del procedimiento."), tr("Repite el primer párrafo: fusiona o elimina.")];
  function move(i: number, delta: number) { const j = i + delta; if (j < 0 || j >= order.length) return; const next = [...order]; [next[i], next[j]] = [next[j], next[i]]; setOrder(next); }
  return <Widget locale={locale} layout="bottom" hint={tr("Pliega el borrador y cambia el orden. Activa las notas después de identificar saltos y repeticiones.")} onReset={() => { setCollapsed(false); setNotes(false); setOrder([0,2,1,3]); }} controls={<><Toggle label={tr("Solo frases temáticas")} checked={collapsed} onChange={setCollapsed} /><Toggle label={tr("Mostrar diagnóstico")} checked={notes} onChange={setNotes} /></>}>
    {order.map((id, i) => <div key={id} style={{padding: '0.5rem', borderBottom: '1px solid var(--line)'}}><p><strong>{paragraphs[id][0]}</strong>{!collapsed && <> {paragraphs[id][1]}</>}</p>{notes && <p>{issues[id]}</p>}<Button onClick={() => move(i,-1)} disabled={i===0}>{""}{tr("Subir")}{""}</Button> <Button onClick={() => move(i,1)} disabled={i===order.length-1}>{""}{tr("Bajar")}{""}</Button></div>)}
  </Widget>;
}
