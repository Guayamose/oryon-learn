import { useState } from 'react';
import { Widget, Toggle, Button } from '@/widgets/kit';

/** Pliega y reordena un borrador hipotético en sus frases temáticas. */
export default function ReverseOutline() {
  const [collapsed, setCollapsed] = useState(false);
  const [order, setOrder] = useState([0, 2, 1, 3]);
  const [notes, setNotes] = useState(false);
  const paragraphs = [
    ['El problema es comparar métodos con pocas semillas.', 'La variabilidad entre ejecuciones puede invertir el orden observado.'],
    ['Nuestra comparación usa diferencias pareadas y el código será público.', 'Cada diferencia comparte las condiciones de evaluación entre métodos. La publicación del código es otra decisión.'],
    ['El intervalo limita las conclusiones posibles.', 'Presentamos tamaños compatibles en vez de declarar igualdad por falta de rechazo.'],
    ['Pocas semillas hacen incierto el orden observado.', 'Esta frase repite el problema del primer párrafo.'],
  ];
  const issues = ['Plantea el problema.', 'Mezcla procedimiento y disponibilidad de código: separa las ideas.', 'Interpretación: suele ir después del procedimiento.', 'Repite el primer párrafo: fusiona o elimina.'];
  function move(i: number, delta: number) { const j = i + delta; if (j < 0 || j >= order.length) return; const next = [...order]; [next[i], next[j]] = [next[j], next[i]]; setOrder(next); }
  return <Widget layout="bottom" hint="Pliega el borrador y cambia el orden. Activa las notas después de identificar saltos y repeticiones." onReset={() => { setCollapsed(false); setNotes(false); setOrder([0,2,1,3]); }} controls={<><Toggle label="Solo frases temáticas" checked={collapsed} onChange={setCollapsed} /><Toggle label="Mostrar diagnóstico" checked={notes} onChange={setNotes} /></>}>
    {order.map((id, i) => <div key={id} style={{padding: '0.5rem', borderBottom: '1px solid var(--line)'}}><p><strong>{paragraphs[id][0]}</strong>{!collapsed && <> {paragraphs[id][1]}</>}</p>{notes && <p>{issues[id]}</p>}<Button onClick={() => move(i,-1)} disabled={i===0}>Subir</Button> <Button onClick={() => move(i,1)} disabled={i===order.length-1}>Bajar</Button></div>)}
  </Widget>;
}
