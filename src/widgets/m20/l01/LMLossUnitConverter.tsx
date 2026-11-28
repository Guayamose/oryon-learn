import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Select, Slider, Widget, num } from '@/widgets/kit';
import counts from './tokenizer-counts.json';

type Tokenizer = 'Caracteres Unicode' | 'GPT-2' | 'cl100k' | 'o200k';
const choices = counts.rows.map(row => ({ value: row.name as Tokenizer, label: row.name }));
const evaluate = (loss: number, tokenizer: Tokenizer) => {
  const tokens = counts.rows.find(row => row.name === tokenizer)!.tokens;
  return { tokens, bytesPerToken: counts.bytes / tokens, perplexity: Math.exp(loss),
    bitsPerToken: loss / Math.LN2, bitsPerByte: loss * tokens / (counts.bytes * Math.LN2) };
};

export default function LMLossUnitConverter({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [a, setA] = useState(1.6), [b, setB] = useState(1.2);
  const [ta, setTa] = useState<Tokenizer>('o200k'), [tb, setTb] = useState<Tokenizer>('GPT-2');
  const values = [{ name: 'A', loss: a, tokenizer: ta, ...evaluate(a, ta) },
    { name: 'B', loss: b, tokenizer: tb, ...evaluate(b, tb) }];
  const winnerPpl = a === b ? tr("empate") : a < b ? 'A' : 'B';
  const winnerBpb = values[0].bitsPerByte === values[1].bitsPerByte ? tr("empate") : values[0].bitsPerByte < values[1].bitsPerByte ? 'A' : 'B';
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia pérdidas y tokenizadores; compara las dos ordenaciones.")} onReset={() => { setA(1.6); setB(1.2); setTa('o200k'); setTb('GPT-2'); }}
    controls={<>
      <Select label={tr("Tokenizador A")} value={ta} options={choices.map(choice => ({ ...choice, label: tr(choice.label) }))} onChange={setTa}/>
      <Slider label={tr("Pérdida A (nats/token)")} value={a} min={0} max={5} step={0.05} onChange={setA}/>
      <Select label={tr("Tokenizador B")} value={tb} options={choices.map(choice => ({ ...choice, label: tr(choice.label) }))} onChange={setTb}/>
      <Slider label={tr("Pérdida B (nats/token)")} value={b} min={0} max={5} step={0.05} onChange={setB}/>
    </>}
    readouts={<><div>{""}{tr("Menor perplejidad")}{""}<br/><strong>{winnerPpl}</strong></div><div>{""}{tr("Menor bits/byte")}{""}<br/><strong>{winnerBpb}</strong></div></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)',margin:'0 0 .7rem'}}>{""}{tr("Las pérdidas son hipotéticas y ajustables. Las razones bytes/token sí están medidas sobre el mismo texto, incluido el salto de línea final.")}{""}</p>
    <blockquote style={{margin:'0 0 .8rem',padding:'.5rem .7rem',borderLeft:'3px solid var(--line)',color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{counts.text.trimEnd()}<br/><small>{""}{tr("Más un salto de línea final:")}{" "}{counts.bytes} {" "}{tr("bytes UTF-8.")}{""}</small></blockquote>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:'.7rem'}}>
      {values.map(v => <div key={v.name} style={{border:'1px solid var(--line)',borderRadius:8,padding:'.7rem',minWidth:0}}>
        <strong>{""}{tr("Modelo hipotético")}{" "}{v.name}: {tr(v.tokenizer)}</strong>
        <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.5rem 0'}}>{v.tokens} {" "}{tr("tokens,")}{" "}{num(v.bytesPerToken, 3)} bytes/token</p>
        <div>{""}{tr("Perplejidad:")}{" "}<strong>{num(v.perplexity,3)}</strong></div>
        <div>Bits/token: <strong>{num(v.bitsPerToken,3)}</strong></div>
        <div>Bits/byte: <strong>{num(v.bitsPerByte,3)}</strong></div>
        <div aria-hidden="true" style={{height:8,background:'var(--surface-3)',borderRadius:4,marginTop:'.6rem'}}><div style={{height:'100%',width:`${Math.min(100, v.bitsPerByte / 8 * 100)}%`,background:'var(--accent)',borderRadius:4}}/></div>
      </div>)}
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.7rem 0 0'}}>{""}{tr("bits/byte = nats/token × tokens/bytes ÷ ln 2. El ejemplo por caracteres cuenta puntos de código Unicode, no grafemas. GPT-2, cl100k y o200k se midieron con")}{" "}<a href={counts.source}>tiktoken {counts.tiktoken_version}</a>{""}{tr("; sus razones dependen del texto. Las barras se saturan a 8 bits/byte.")}{""}</p>
  </Widget>;
}
