import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, RichText } from '@/widgets/kit';
import { DOCS, STOP } from './corpus';
import { mul, muStep, nndsvda, nmfLoss, row, tfidf, fx, panelTitle, useNarrow } from './lib';

/*
  Interactivo 5 de m12-l14: temas con NMF.
  Corpus de juguete (corpus.ts) → TF-IDF como el TfidfVectorizer de sklearn por defecto (palabras en al menos 2 frases)
  → NMF con inicialización NNDSVDa y 400 actualizaciones multiplicativas (Frobenius o KL generalizada), todo en el navegador.
  Filas de H = temas (pesos de las palabras); filas de W = mezcla de temas de cada frase (normalizada para mostrarla).
*/

const { vocab: VOCAB, X } = tfidf(
  DOCS.map((d) => d.text),
  STOP,
);
const TOPIC_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-7)', 'var(--viz-8)'];
const TAG: Record<string, string> = { astronomía: 'astr', cocina: 'coc', fútbol: 'fút', finanzas: 'fin' };
const short = (t: string, n = 6) => t.split(' ').slice(0, n).join(' ') + '…';
let NORMX = 0;
for (const v of X.a) NORMX += v * v;
NORMX = Math.sqrt(NORMX);

const cache = new Map<string, { W: number[][]; H: number[][]; rel: number; obj: number }>();
function fit(k: number, loss: 'fro' | 'kl') {
  const key = `${k}${loss}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const { W, H } = nndsvda(X, k);
  for (let t = 0; t < 400; t++) muStep(X, W, H, loss);
  const Y = mul(W, H);
  let e = 0;
  for (let i = 0; i < X.a.length; i++) e += (X.a[i] - Y.a[i]) ** 2;
  const out = {
    W: Array.from({ length: W.r }, (_, i) => row(W, i)),
    H: Array.from({ length: k }, (_, j) => row(H, j)),
    rel: Math.sqrt(e) / NORMX,
    obj: nmfLoss(X, W, H, loss),
  };
  cache.set(key, out);
  return out;
}

export default function NmfTopics({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const tag = en ? { ...TAG, cocina: 'cook', fútbol: 'soc' } : TAG;
  const topicNames: Record<string, string> = { astronomía: 'astronomy', cocina: 'cooking', fútbol: 'soccer', finanzas: 'finance' };
  const [k, setK] = useState(4);
  const [loss, setLoss] = useState<'fro' | 'kl'>('fro');
  const [sel, setSel] = useState(18);
  const narrow = useNarrow();
  const F = useMemo(() => fit(k, loss), [k, loss]);

  const topics = F.H.map((h) => {
    const top = h.map((v, p) => ({ w: VOCAB[p], v })).sort((a, b) => b.v - a.v).slice(0, 6);
    const mx = top[0].v || 1;
    return top.map((t) => ({ ...t, f: t.v / mx }));
  });
  const mix = F.W.map((w) => {
    const s = w.reduce((a, b) => a + b, 0) || 1;
    return w.map((v) => v / s);
  });
  const selMix = mix[sel];

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setK(4);
        setLoss('fro');
        setSel(18);
      }}
      hint={en ? "At k = 4, all four topics appear. Click a sentence from the Spanish corpus to view its mixture. Try the last four, which combine two topics. Then lower k to 2 and raise it to 6." : "Con k = 4 aparecen los cuatro temas. Pulsa una frase para ver su mezcla; prueba las cuatro últimas, que mezclan dos temas. Después baja a k = 2 y sube a k = 6."}
      controls={
        <>
          <Slider label={en ? "Number of topics $k$" : "Número de temas $k$"} value={k} min={2} max={6} step={1} onChange={setK} format={(v) => String(v)} color="var(--viz-1)" />
          <Segmented label={en ? "Loss" : "Pérdida"} value={loss} options={[{ value: 'fro', label: 'Frobenius' }, { value: 'kl', label: (en ? "Generalized KL" : 'KL generalizada') }]} onChange={setLoss} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Relative error $\\lVert\\mathbf{X}-\\mathbf{W}\\mathbf{H}\\rVert_F / \\lVert\\mathbf{X}\\rVert_F$" : "Error relativo $\\lVert\\mathbf{X}-\\mathbf{W}\\mathbf{H}\\rVert_F / \\lVert\\mathbf{X}\\rVert_F$"} value={fx(F.rel, 3)} emphasis />
          <Readout label={(en ? `TF-IDF matrix` : `Matriz TF-IDF`)} value={(en ? `${X.r} sentences × ${X.c} words` : `${X.r} frases × ${X.c} palabras`)} />
          <Readout label={en ? "Selected mixture" : "Mezcla elegida"} value={selMix.map((v, j) => `T${j + 1} ${Math.round(v * 100)} %`).join(' · ')} />
        </>
      }
    >
      <div style={{ ...panelTitle }}>
        <RichText text={en ? "Topics: the six most weighted Spanish words in each row of $\\mathbf{H}$ (bars relative to the first)" : "Temas: las 6 palabras de más peso en cada fila de $\\mathbf{H}$ (barras relativas a la primera)"} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${narrow ? 2 : k <= 4 ? k : 3}, minmax(0, 1fr))`, gap: '0.5rem' }}>
        {topics.map((tp, j) => (
          <div key={j} style={{ minWidth: 0, border: '1px solid var(--viz-grid)', borderTop: `3px solid ${TOPIC_COLORS[j]}`, borderRadius: 6, padding: '0.35rem 0.5rem' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: TOPIC_COLORS[j], marginBottom: '0.2rem' }}>Tema {j + 1}</div>
            {tp.map((t) => (
              <div key={t.w} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 5.6rem) minmax(0, 1fr)', alignItems: 'center', gap: '0.3rem', fontSize: '0.74rem', lineHeight: 1.5 }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--ink)' }}>{t.w}</span>
                <span style={{ display: 'block', height: 8, borderRadius: 3, width: `${Math.round(t.f * 100)}%`, background: TOPIC_COLORS[j], opacity: 0.8 }} />
              </div>
            ))}
          </div>
        ))}
      </div>

      <div style={{ ...panelTitle, marginTop: '0.8rem' }}>
        <RichText text={en ? "Topic mixture for each sentence (rows of $\\mathbf{W}$ normalized to sum to 1). The left column shows the original topic used to write each sentence (astronomy, cooking, soccer, or finance), hidden from NMF." : "Mezcla de temas de cada frase (filas de $\\mathbf{W}$ normalizadas a suma 1). A la izquierda, el tema con el que se escribió cada frase (astr, coc, fút, fin), que NMF no ve."} />
      </div>
      <div role="table" aria-label={en ? "Topic mixture by sentence" : "Mezcla de temas por frase"} style={{ display: 'grid', gap: '2px' }}>
        {DOCS.map((d, i) => {
          const isSel = i === sel;
          return (
            <button
              key={i}
              type="button"
              onClick={() => setSel(i)}
              aria-pressed={isSel}
              style={{
                display: 'grid',
                gridTemplateColumns: narrow ? 'minmax(0, 1fr) minmax(0, 7rem)' : 'minmax(0, 1fr) minmax(0, 14rem)',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.12rem 0.35rem',
                border: 'none',
                borderRadius: 4,
                background: isSel ? 'color-mix(in srgb, var(--viz-5) 14%, transparent)' : 'transparent',
                cursor: 'pointer',
                textAlign: 'left',
                font: 'inherit',
                color: 'var(--ink)',
              }}
            >
              <span style={{ fontSize: '0.74rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                <span style={{ display: 'inline-block', minWidth: narrow ? '3.6rem' : '4.4rem', fontSize: '0.66rem', color: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' }}>
                  {d.theme.split(' + ').map((th) => tag[th]).join('+')}
                </span>
                <span lang="es">{i >= 18 ? <strong>{short(d.text, narrow ? 4 : 7)}</strong> : short(d.text, narrow ? 4 : 7)}</span>
              </span>
              <span style={{ display: 'flex', height: 12, borderRadius: 3, overflow: 'hidden', background: 'var(--viz-grid)' }} aria-label={mix[i].map((v, j) => (en ? `topic ${j + 1}: ${Math.round(v * 100)} %` : `tema ${j + 1}: ${Math.round(v * 100)} %`)).join(', ')}>
                {mix[i].map((v, j) => (
                  <span key={j} style={{ width: `${(v * 100).toFixed(2)}%`, background: TOPIC_COLORS[j] }} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <div style={{ ...panelTitle, fontWeight: 400, marginTop: '0.5rem' }}>
        {en ? (
          <>Selected sentence: <span lang="es">“{DOCS[sel].text}”</span> (original topic: {DOCS[sel].theme.split(' + ').map((part) => topicNames[part]).join(' + ')}).</>
        ) : (
          <RichText text={`Frase elegida: «${DOCS[sel].text}» (escrita como ${DOCS[sel].theme}).`} />
        )}
      </div>
    </Widget>
  );
}
