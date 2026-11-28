import { useState } from 'react';
import { Widget, Readout, num } from '@/widgets/kit';

function grams(tokens: string[], n: number): Map<string, number> {
  const counts = new Map<string, number>();
  for (let i = 0; i + n <= tokens.length; i++) {
    const key = JSON.stringify(tokens.slice(i, i + n));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}
function overlap(h: string[], r: string[], n: number): [number, number, number] {
  const hc = grams(h, n), rc = grams(r, n);
  let matches = 0;
  hc.forEach((v, k) => { matches += Math.min(v, rc.get(k) ?? 0); });
  return [matches, Math.max(0, h.length - n + 1), Math.max(0, r.length - n + 1)];
}

/** Calcula coincidencias recortadas de una sola pareja con reglas de tokenización explícitas. */
export default function BleuPlayground({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [hyp, setHyp] = useState('el gato está en la alfombra');
  const [ref, setRef] = useState('el gato está sobre la alfombra');
  const words = (s: string) => s.trim() ? s.trim().split(/\s+/) : [];
  const h = words(hyp), refs = ref.split('\n').map(words).filter(r => r.length > 0);
  const references = refs.length ? refs : [[]];
  const r = references.reduce((best, next) => Math.abs(next.length - h.length) < Math.abs(best.length - h.length) || (Math.abs(next.length - h.length) === Math.abs(best.length - h.length) && next.length < best.length) ? next : best);
  const counts = [1, 2, 3, 4].map(n => {
    const hc = grams(h, n), rcs = references.map(reference => grams(reference, n));
    let matches = 0;
    hc.forEach((v, k) => { matches += Math.min(v, Math.max(...rcs.map(rc => rc.get(k) ?? 0))); });
    return [matches, Math.max(0, h.length - n + 1), Math.max(0, r.length - n + 1)];
  });
  const p = counts.map(([m, total]) => total ? m / total : 0);
  const bp = h.length === 0 ? 0 : h.length >= r.length ? 1 : Math.exp(1 - r.length / h.length);
  const bleu = p.every(x => x > 0) ? bp * Math.exp(p.reduce((s, x) => s + Math.log(x), 0) / 4) : 0;
  const hc = Array.from(hyp.replace(/\s/g, ''));
  const chrf = Math.max(...references.map(reference => {
    const rc = Array.from(reference.join(''));
    const cc = [1, 2, 3, 4, 5, 6].map(n => overlap(hc, rc, n));
    const cp = cc.reduce((s, [m, total]) => s + (total ? m / total : 0), 0) / 6;
    const cr = cc.reduce((s, [m, , total]) => s + (total ? m / total : 0), 0) / 6;
    return cp + cr > 0 ? 5 * cp * cr / (4 * cp + cr) : 0;
  }));
  return <Widget locale={locale} layout="bottom" hint={tr("Edita las frases y observa qué cambia al repetir palabras o parafrasear.", "Edit the sentences and observe what changes when words are repeated or paraphrased.")}
    onReset={() => { setHyp('el gato está en la alfombra'); setRef('el gato está sobre la alfombra'); }}
    controls={<div style={{ display: 'grid', gap: '0.6rem' }}>
      <label>{tr("Hipótesis ", "Hypothesis ")}<input style={{ width: '100%', minWidth: 0 }} value={hyp} onChange={e => setHyp(e.target.value)} /></label>
      <label>{tr("Referencias, una por línea ", "References, one per line ")}<textarea style={{ width: '100%', minWidth: 0 }} value={ref} onChange={e => setRef(e.target.value)} /></label>
    </div>}
    readouts={<><Readout label={tr("Penalización por brevedad", "Brevity penalty")} value={num(bp, 3)} /><Readout label={tr("BLEU-4 sin suavizado", "BLEU-4 without smoothing")} value={num(100 * bleu, 2)} /><Readout label="chrF-6, β=2" value={num(100 * chrf, 2)} /></>}
  >
    <div style={{ padding: '0.8rem', display: 'grid', gap: '0.6rem' }}>
      {counts.map(([m, total], i) => <div key={i}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', color: 'var(--ink)' }}><span>{tr("Orden ", "Order ")}{i + 1}</span><span>{m} / {total} = {num(p[i], 3)}</span></div>
        <div style={{ background: 'var(--surface-3)', height: '12px', borderRadius: '4px' }}><div style={{ width: `${100 * p[i]}%`, background: 'var(--viz-1)', height: '100%', borderRadius: '4px' }} /></div>
      </div>)}
      <p style={{ color: 'var(--ink-2)' }}>{tr("Palabras separadas por espacios, con mayúsculas y puntuación intactas. BLEU recorta contra el máximo de cada n-grama en las referencias. chrF omite espacios, promedia seis órdenes y elige la mejor referencia. Es un cálculo didáctico, no una firma sacreBLEU.", "Words are separated by spaces, preserving case and punctuation. BLEU clips against each n-gram’s maximum across references. chrF omits spaces, averages six orders and selects the best reference. This is a teaching calculation, not a sacreBLEU signature.")}</p>
    </div>
  </Widget>;
}
