import { useId, useMemo, useState } from 'react';
import { Readout, Segmented, Widget, num, r2 } from '@/widgets/kit';
import { analyze, DEFAULT_TEXT, TRAIN, type Unit } from './SurprisalModel';

const visible = (token:string) => token === ' ' ? '␠' : token === '\n' ? '↵' : token === '\t' ? '⇥' : token;

export default function AutoregressiveSurprisal({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [text,setText] = useState(DEFAULT_TEXT), [unit,setUnit] = useState<Unit>('word');
  const id = useId();
  const result = useMemo(()=>analyze(text,unit),[text,unit]);
  const maxBits = Math.max(1,...result.events.map(event=>event.bits));
  const reset = ()=>{setText(DEFAULT_TEXT);setUnit('word');};
  return <Widget locale={locale} layout="bottom" ariaLabel={tr("Sorpresa autoregresiva con bigramas", "Autoregressive bigram surprisal")} onReset={reset}
    hint={tr("Edita el texto y cambia la unidad; cada barra muestra una probabilidad condicional calculada desde el mismo fragmento.", "Edit the text and change the unit; each bar shows a conditional probability calculated from the same excerpt.")}
    controls={<>
      <label htmlFor={id} style={{display:'grid',gap:4,fontSize:'var(--text-sm)'}}>{tr("Texto para puntuar ", "Text to score ")}<textarea id={id} value={text} maxLength={160} onChange={event=>setText(event.target.value)}
          style={{width:'100%',boxSizing:'border-box',minHeight:64,padding:8,border:'1px solid var(--line)',borderRadius:5,background:'var(--surface)',color:'var(--ink)',font:'inherit',resize:'vertical'}}/>
      </label>
      <Segmented<Unit> label={tr("Unidad del bigrama", "Bigram unit")} value={unit} onChange={setUnit} options={[{value:'word',label:tr("Palabras y signos", "Words and punctuation")},{value:'character',label:tr("Puntos de código", "Code points")}]}/>
    </>}
    readouts={<>
      <Readout label={tr("Eventos puntuados, incluido EOS", "Scored events, including EOS")} value={String(result.events.length)}/>
      <Readout label={tr("Tokens desconocidos", "Unknown tokens")} value={String(result.unknownCount)}/>
      <Readout label={tr("Bits totales", "Total bits")} value={num(result.totalBits,3)} emphasis/>
      <Readout label={tr("Bits por evento", "Bits per event")} value={num(result.bitsPerToken,3)}/>
      <Readout label={tr("Bits por punto de código normalizado", "Bits per normalized code point")} value={result.bpc===null?tr("No comparable", "Not comparable"):num(result.bpc,3)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Se construye un bigrama independiente para cada unidad a partir del fragmento de entrenamiento de la celda de esta lección: ", "A separate bigram model for each unit is built from the training excerpt in this lesson’s cell: ")}<q>{TRAIN}</q>{tr(". El corpus es demasiado pequeño para evaluar un modelo de lenguaje. La celda aporta el texto y la normalización; el bigrama y su suavizado se definen aquí.", ". The corpus is too small to evaluate a language model. The cell supplies the text and normalization; the bigram and its smoothing are defined here.")}</p>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Cada barra representa −log₂ p(token | anterior). Para una pareja, p = (recuento de la pareja + 1) / (recuento del contexto + ", "Each bar represents −log₂ p(token | previous). For a pair, p = (pair count + 1) / (context count + ")}{result.vocabularySize}{tr("); el denominador incluye los tokens conocidos, UNK y EOS, pero no BOS ni PAD. El suavizado suma uno a cada salida posible. Primero se usa BOS y al final se puntúa EOS.", "); the denominator includes known tokens, UNK and EOS, but not BOS or PAD. Smoothing adds one to each possible output. BOS is used first and EOS is scored at the end.")}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Desplázate por la tabla para ver todos los eventos, incluido EOS.", "Scroll through the table to see all events, including EOS.")}</p>
    <div tabIndex={0} role="region" aria-label={tr("Eventos de sorpresa, tabla desplazable", "Surprisal events, scrollable table")} style={{maxHeight:420,overflow:'auto',margin:'8px 0 16px',border:'1px solid var(--line)'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-sm)',tableLayout:'fixed'}}>
      <thead><tr><th scope="col" style={{textAlign:'left',width:'30%'}}>{tr("Token observado", "Observed token")}</th><th scope="col" style={{textAlign:'left',width:'30%'}}>{tr("Contexto → modelo", "Context → model")}</th><th scope="col" style={{textAlign:'left',width:'40%'}}>{tr("Sorpresa y probabilidad", "Surprisal and probability")}</th></tr></thead>
      <tbody>{result.events.map((event,index)=><tr key={index} style={{borderTop:'1px solid var(--line)'}}>
        <th scope="row" style={{textAlign:'left',padding:'6px 4px',overflowWrap:'anywhere'}}>{visible(event.original)}{event.unknown?' · OOV':''}</th>
        <td style={{padding:'6px 4px',overflowWrap:'anywhere'}}>{visible(event.previous)} → {visible(event.token)}</td>
        <td style={{padding:'6px 4px'}}><span>{num(event.bits,3)} bits · ({event.count}+1)/({event.contextCount}+{result.vocabularySize})</span>
          <span aria-hidden="true" style={{display:'block',height:7,background:'var(--surface-2)'}}><span style={{display:'block',height:'100%',width:`${r2(100*event.bits/maxBits)}%`,background:event.unknown?'var(--viz-3)':'var(--viz-1)'}}/></span></td>
      </tr>)}</tbody>
    </table></div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("La entrada se normaliza a NFC y minúsculas, igual que en la celda. El modo de palabras conserva letras, números Unicode no decimales y apóstrofos internos, separa signos y descarta espacios, dígitos decimales y guion bajo. El modo de caracteres conserva cada punto de código del texto normalizado. ␠ indica un espacio y ↵ un salto de línea.", "Input is NFC normalized and lowercased, as in the cell. Word mode retains letters, non-decimal Unicode numbers and internal apostrophes, separates punctuation and discards spaces, decimal digits and underscores. Character mode retains each code point in the normalized text. ␠ indicates a space and ↵ a line break.")}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Los tokens no vistos comparten UNK y el siguiente contexto también es UNK: su identidad original se ha perdido. Por eso no se atribuyen bits del texto exacto cuando hay OOV. Las palabras y signos también descartan información, por lo que su total no es comparable sin codificar lo omitido. En caracteres se muestran bits por punto de código solo si no hay OOV y el texto no está vacío; el coste incluye EOS y corresponde al texto normalizado, no necesariamente al original.", "Unseen tokens share UNK and the next context is also UNK: their original identity is lost. Therefore bits cannot be attributed to the exact text when OOV occurs. Words and punctuation also discard information, so their total is not comparable without encoding what was omitted. For characters, bits per code point are shown only when there are no OOVs and the text is not empty; cost includes EOS and corresponds to normalized text, not necessarily the original.")}</p>
  </Widget>;
}
