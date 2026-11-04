import { useId, useMemo, useState } from 'react';
import { Readout, Segmented, Widget, num, r2 } from '@/widgets/kit';
import { analyze, DEFAULT_TEXT, TRAIN, type Unit } from './SurprisalModel';

const visible = (token:string) => token === ' ' ? '␠' : token === '\n' ? '↵' : token === '\t' ? '⇥' : token;

export default function AutoregressiveSurprisal() {
  const [text,setText] = useState(DEFAULT_TEXT), [unit,setUnit] = useState<Unit>('word');
  const id = useId();
  const result = useMemo(()=>analyze(text,unit),[text,unit]);
  const maxBits = Math.max(1,...result.events.map(event=>event.bits));
  const reset = ()=>{setText(DEFAULT_TEXT);setUnit('word');};
  return <Widget layout="bottom" ariaLabel="Sorpresa autoregresiva con bigramas" onReset={reset}
    hint="Edita el texto y cambia la unidad; cada barra muestra una probabilidad condicional calculada desde el mismo fragmento."
    controls={<>
      <label htmlFor={id} style={{display:'grid',gap:4,fontSize:'var(--text-sm)'}}>Texto para puntuar
        <textarea id={id} value={text} maxLength={160} onChange={event=>setText(event.target.value)}
          style={{width:'100%',boxSizing:'border-box',minHeight:64,padding:8,border:'1px solid var(--line)',borderRadius:5,background:'var(--surface)',color:'var(--ink)',font:'inherit',resize:'vertical'}}/>
      </label>
      <Segmented<Unit> label="Unidad del bigrama" value={unit} onChange={setUnit} options={[{value:'word',label:'Palabras y signos'},{value:'character',label:'Puntos de código'}]}/>
    </>}
    readouts={<>
      <Readout label="Eventos puntuados, incluido EOS" value={String(result.events.length)}/>
      <Readout label="Tokens desconocidos" value={String(result.unknownCount)}/>
      <Readout label="Bits totales" value={num(result.totalBits,3)} emphasis/>
      <Readout label="Bits por evento" value={num(result.bitsPerToken,3)}/>
      <Readout label="Bits por punto de código normalizado" value={result.bpc===null?'No comparable':num(result.bpc,3)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Se construye un bigrama independiente para cada unidad a partir del fragmento de entrenamiento de la celda de esta lección: <q>{TRAIN}</q>. El corpus es demasiado pequeño para evaluar un modelo de lenguaje. La celda aporta el texto y la normalización; el bigrama y su suavizado se definen aquí.</p>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Cada barra representa −log₂ p(token | anterior). Para una pareja, p = (recuento de la pareja + 1) / (recuento del contexto + {result.vocabularySize}); el denominador incluye los tokens conocidos, UNK y EOS, pero no BOS ni PAD. El suavizado suma uno a cada salida posible. Primero se usa BOS y al final se puntúa EOS.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Desplázate por la tabla para ver todos los eventos, incluido EOS.</p>
    <div tabIndex={0} role="region" aria-label="Eventos de sorpresa, tabla desplazable" style={{maxHeight:420,overflow:'auto',margin:'8px 0 16px',border:'1px solid var(--line)'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-sm)',tableLayout:'fixed'}}>
      <thead><tr><th scope="col" style={{textAlign:'left',width:'30%'}}>Token observado</th><th scope="col" style={{textAlign:'left',width:'30%'}}>Contexto → modelo</th><th scope="col" style={{textAlign:'left',width:'40%'}}>Sorpresa y probabilidad</th></tr></thead>
      <tbody>{result.events.map((event,index)=><tr key={index} style={{borderTop:'1px solid var(--line)'}}>
        <th scope="row" style={{textAlign:'left',padding:'6px 4px',overflowWrap:'anywhere'}}>{visible(event.original)}{event.unknown?' · OOV':''}</th>
        <td style={{padding:'6px 4px',overflowWrap:'anywhere'}}>{visible(event.previous)} → {visible(event.token)}</td>
        <td style={{padding:'6px 4px'}}><span>{num(event.bits,3)} bits · ({event.count}+1)/({event.contextCount}+{result.vocabularySize})</span>
          <span aria-hidden="true" style={{display:'block',height:7,background:'var(--surface-2)'}}><span style={{display:'block',height:'100%',width:`${r2(100*event.bits/maxBits)}%`,background:event.unknown?'var(--viz-3)':'var(--viz-1)'}}/></span></td>
      </tr>)}</tbody>
    </table></div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>La entrada se normaliza a NFC y minúsculas, igual que en la celda. El modo de palabras conserva letras, números Unicode no decimales y apóstrofos internos, separa signos y descarta espacios, dígitos decimales y guion bajo. El modo de caracteres conserva cada punto de código del texto normalizado. ␠ indica un espacio y ↵ un salto de línea.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Los tokens no vistos comparten UNK y el siguiente contexto también es UNK: su identidad original se ha perdido. Por eso no se atribuyen bits del texto exacto cuando hay OOV. Las palabras y signos también descartan información, por lo que su total no es comparable sin codificar lo omitido. En caracteres se muestran bits por punto de código solo si no hay OOV y el texto no está vacío; el coste incluye EOS y corresponde al texto normalizado, no necesariamente al original.</p>
  </Widget>;
}
