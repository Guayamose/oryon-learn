import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget } from '@/widgets/kit';

const INITIAL = 'é e\u0301 中 👨‍👩‍👧‍👦';
const hex = (n: number, width: number) => n.toString(16).toUpperCase().padStart(width, '0');
type SegmenterConstructor = new (locale?: string, options?: {granularity:'grapheme'}) => {
  segment(input: string): Iterable<{segment:string}>;
};
const Segmenter = (Intl as unknown as {Segmenter?: SegmenterConstructor}).Segmenter;

export default function Utf8ByteInspector({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [text, setText] = useState(INITIAL);
  const analysis = useMemo(() => {
    const encoder = new TextEncoder();
    const points = Array.from(text, character => {
      const codepoint = character.codePointAt(0)!;
      const loneSurrogate = codepoint >= 0xD800 && codepoint <= 0xDFFF;
      return {character, codepoint, loneSurrogate, bytes: Array.from(encoder.encode(character))};
    });
    const segments = Segmenter ? Array.from(new Segmenter(undefined, {granularity:'grapheme'}).segment(text), x=>x.segment) : null;
    return {points, segments, byteCount: points.reduce((sum, p) => sum + p.bytes.length, 0)};
  }, [text]);
  return <Widget locale={locale} layout="bottom" hint={tr("Prueba una tilde combinante, un ideograma o una familia con ZWJ.")} onReset={() => setText(INITIAL)}
    readouts={<><div>{""}{tr("Puntos de código")}{""}<br/><strong>{analysis.points.length}</strong></div><div>Bytes UTF-8<br/><strong>{analysis.byteCount}</strong></div><div>{""}{tr("Grafemas extendidos")}{""}<br/><strong>{analysis.segments?.length ?? tr("No disponible")}</strong></div></>}>
    <label htmlFor="utf8-inspector-input" style={{display:'block',fontWeight:600,marginBottom:'.4rem'}}>{""}{tr("Texto para inspeccionar")}{""}</label>
    <textarea id="utf8-inspector-input" value={text} onChange={e=>setText(e.target.value)} maxLength={512} rows={3}
      style={{width:'100%',boxSizing:'border-box',resize:'vertical',padding:'.6rem',background:'var(--surface)',color:'var(--ink)',border:'1px solid var(--line)',borderRadius:6,font:'inherit'}} />
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',margin:'.35rem 0 .8rem'}}>{""}{tr("Hasta 512 unidades UTF-16. El texto se conserva tal cual, sin normalizar.")}{""}</p>
    {analysis.points.some(p=>p.loneSurrogate) && <p role="alert" style={{border:'1px solid var(--line)',padding:'.6rem',fontSize:'var(--text-sm)',color:'var(--ink)'}}>{""}{tr("Hay un sustituto UTF-16 aislado. No es un escalar Unicode: TextEncoder lo reemplaza por U+FFFD antes de producir los bytes EF BF BD.")}{""}</p>}
    <div style={{display:'flex',flexWrap:'wrap',gap:'.5rem',marginBottom:'.8rem'}}>
      {analysis.points.map((p, i) => <div key={i} style={{border:'1px solid var(--line)',borderRadius:6,padding:'.5rem',minWidth:110,flex:'1 1 110px'}}>
        <div style={{fontWeight:600,overflowWrap:'anywhere'}}>{p.loneSurrogate ? tr("Sustituto aislado") : p.character === ' ' ? tr("Espacio") : p.character === '\n' ? tr("Salto de línea") : p.character}</div>
        <div style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>U+{hex(p.codepoint,4)}{p.codepoint === 0x200D ? ' · ZWJ' : ''}</div>
        <div style={{display:'flex',flexWrap:'wrap',gap:'.25rem',marginTop:'.35rem'}}>{p.bytes.map((byte,j)=><span key={j} style={{fontFamily:'monospace',fontSize:'var(--text-xs)',background:j===0?'var(--accent-soft)':'var(--surface-3)',border:'1px solid var(--line)',borderRadius:4,padding:'.2rem'}} title={j===0?tr("Primer byte"):tr("Byte de continuación")}>{hex(byte,2)}<br/>{byte.toString(2).padStart(8,'0')}</span>)}</div>
      </div>)}
      {analysis.points.length===0 && <span style={{color:'var(--ink-2)'}}>{""}{tr("La cadena está vacía.")}{""}</span>}
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0'}}>{""}{tr("El fondo azul marca el primer byte de cada escalar; el gris, sus continuaciones")}{" "}<code>10xxxxxx</code>{""}{tr(". ASCII ocupa un solo byte. El color identifica la posición, no una probabilidad.")}{""}</p>
    <div style={{borderTop:'1px solid var(--line)',paddingTop:'.6rem',fontSize:'var(--text-sm)'}}><strong>{""}{tr("Grafemas extendidos")}{""}</strong>{analysis.segments ? <div style={{display:'flex',gap:'.3rem',flexWrap:'wrap',marginTop:'.4rem'}}>{analysis.segments.map((part,i)=><span key={i} style={{border:'1px solid var(--line)',borderRadius:4,padding:'.2rem .4rem',whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{part===' '?'␠':part==='\n'?'↵':part}</span>)}</div> : <p>{""}{tr("Este navegador no ofrece Intl.Segmenter: no se estima el número de grafemas.")}{""}</p>}</div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>{""}{tr("Los grafemas siguen la segmentación extendida del navegador y pueden depender de su versión Unicode; son unidades de edición aproximadas, no necesariamente un glifo.")}{""}</p>
  </Widget>;
}
