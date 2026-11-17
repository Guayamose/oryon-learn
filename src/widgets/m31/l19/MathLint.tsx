import { useState } from 'react';
import { Widget, Tex } from '@/widgets/kit';

/** Señala patrones tipográficos limitados y renderiza una expresión. */
export default function MathLint() {
  const [input, setInput] = useState(String.raw`log x + <x,y>`);
  const notes = [
    /(^|[^\\a-z])log\b/.test(input) && String.raw`Usa \log para el operador logaritmo.`,
    /<[^>]+>/.test(input) && String.raw`Usa \langle x,y\rangle para un producto interior.`,
    /\\int[^]*\bd[a-z]/.test(input) && String.raw`Para un diferencial separado usa \,\mathrm{d}x.`,
    /\([^)]*\\frac/.test(input) && String.raw`Considera \left( y \right) si los delimitadores deben crecer.`,
    /\\mathbf\{[xyz]\}/.test(input) && String.raw`En esta convención de ejemplo, usa \vb{x} para vectores; revisa la tabla del paper.`,
  ].filter(Boolean);
  return <Widget layout="bottom" hint="Edita una expresión. Los avisos detectan patrones concretos: una lista vacía no demuestra consistencia matemática." onReset={() => setInput(String.raw`log x + <x,y>`)} controls={<label>Expresión LaTeX<textarea value={input} onChange={e=>setInput(e.target.value)} rows={3} style={{display:'block',width:'100%',minWidth:0,background:'var(--surface)',color:'var(--ink)',border:'1px solid var(--line)',padding:'0.5rem'}} /></label>}>
    <div style={{overflowX:'auto',padding:'0.75rem'}}><Tex>{input || ' '}</Tex></div>
    <ul>{notes.length ? notes.map((n,i)=><li key={i}><code>{n}</code></li>) : <li>Sin patrones conocidos. Comprueba la notación y el significado.</li>}</ul>
  </Widget>;
}
