import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend, Button } from '@/widgets/kit';
import { useNarrow, useWidth, r2, sn, pct, panelTitle, corpusStats, tokenize, expit, TXT } from './lib';

/*
  Interactivo 3 de m11-l11: Naive Bayes sobre texto.
  Pregunta: ¿cómo decide Naive Bayes que un mensaje es spam y qué papel juega el suavizado?
  El lector escribe un mensaje (o elige uno), mueve el parámetro de suavizado α y alterna entre el modelo multinomial
  (recuentos) y el de Bernoulli (presencia y ausencia de cada palabra del vocabulario).
  Descubre: la decisión es una suma de log-odds por palabra; las palabras raras son las que más dependen de α; con
  α = 0 una sola palabra que no aparece en una clase vale −∞ o +∞, y si el mensaje tiene una palabra de cada tipo la
  suma es ∞ − ∞, indefinida. En el modelo de Bernoulli, además, cuentan todas las palabras ausentes.
  Datos: el corpus de 30 mensajes de spam y 30 normales embebido en la lección (lib.ts, idéntico al de las celdas), con
  la misma tokenización. Las palabras que no están en el vocabulario se ignoran, como en scikit-learn.
*/

const STATS = corpusStats();
const V = STATS.vocab.length;
const VOCAB = new Set(STATS.vocab);
const SPAM_COL = 'var(--viz-8)';
const HAM_COL = 'var(--viz-3)';

const EXAMPLES = ['Gana un viaje gratis, llama mañana', '¿Comemos mañana en casa?', 'Oferta: compra hoy tu entrada para el concierto'];

type Model = 'multi' | 'bern';
type Row = { word: string; mult: number; c: number; ns: number; nh: number; ts: number; th: number };

/** log θ con θ = 0 → −∞. */
const lg = (x: number) => (x > 0 ? Math.log(x) : -Infinity);

function analyse(text: string, alpha: number, model: Model) {
  const toks = tokenize(text);
  const known = toks.filter((t) => VOCAB.has(t));
  const unknown = [...new Set(toks.filter((t) => !VOCAB.has(t)))];
  const mult = new Map<string, number>();
  for (const t of known) mult.set(t, (mult.get(t) ?? 0) + 1);
  const rows: Row[] = [];
  let absent = 0;
  if (model === 'multi') {
    for (const [word, m] of mult) {
      const ns = STATS.count[0].get(word) ?? 0;
      const nh = STATS.count[1].get(word) ?? 0;
      const ts = (ns + alpha) / (STATS.tokens[0] + alpha * V);
      const th = (nh + alpha) / (STATS.tokens[1] + alpha * V);
      const one = lg(ts) - lg(th);
      rows.push({ word, mult: m, c: m * one, ns, nh, ts, th });
    }
  } else {
    for (const word of mult.keys()) {
      const ns = STATS.docs[0].get(word) ?? 0;
      const nh = STATS.docs[1].get(word) ?? 0;
      const ts = (ns + alpha) / (STATS.nDocs[0] + 2 * alpha);
      const th = (nh + alpha) / (STATS.nDocs[1] + 2 * alpha);
      rows.push({ word, mult: 1, c: lg(ts) - lg(th), ns, nh, ts, th });
    }
    for (const word of STATS.vocab) {
      if (mult.has(word)) continue;
      const ts = ((STATS.docs[0].get(word) ?? 0) + alpha) / (STATS.nDocs[0] + 2 * alpha);
      const th = ((STATS.docs[1].get(word) ?? 0) + alpha) / (STATS.nDocs[1] + 2 * alpha);
      absent += lg(1 - ts) - lg(1 - th);
    }
  }
  const prior = Math.log(STATS.nDocs[0] / STATS.nDocs[1]);
  let total = prior + absent;
  for (const r of rows) total += r.c;
  return { rows, unknown, absent, prior, total, nKnown: known.length };
}

export default function NbTextExplainer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [text, setText] = useState(EXAMPLES[0]);
  const [alpha, setAlpha] = useState(1);
  const [model, setModel] = useState<Model>('multi');

  const A = useMemo(() => analyse(text, alpha, model), [text, alpha, model]);
  const bars = [...A.rows];
  const hasAbsent = model === 'bern';

  const W = Math.max(260, w);
  const rowH = 26;
  const nRows = bars.length + (hasAbsent ? 1 : 0) + 1;
  const labelW = narrow ? 92 : 128;
  const valW = narrow ? 50 : 62;
  const H = r2(26 + nRows * rowH);
  const x0 = labelW;
  const x1 = W - valW;
  const mid = r2((x0 + x1) / 2);
  const finite = [...bars.map((b) => b.c), ...(hasAbsent ? [A.absent] : []), A.total].filter((v) => Number.isFinite(v)).map(Math.abs);
  const scale = Math.max(1, ...finite);
  const half = (x1 - x0) / 2 - 4;
  const bx = (v: number) => (Number.isFinite(v) ? r2(mid + (v / scale) * half) : v > 0 ? x1 - 4 : x0 + 4);

  const fmtV = (v: number) => (Number.isNaN(v) ? '∞ − ∞' : Number.isFinite(v) ? sn(v, 2) : v > 0 ? '+∞' : '−∞');
  const pSpam = Number.isNaN(A.total) ? NaN : Number.isFinite(A.total) ? expit(A.total) : A.total > 0 ? 1 : 0;

  const infPos = bars.some((b) => b.c === Infinity);
  const infNeg = bars.some((b) => b.c === -Infinity);
  const rare = bars.filter((b) => b.ns + b.nh <= 2);
  const msg = (() => {
    if (A.nKnown === 0) return en ? 'No message word is in the vocabulary: only the prior determines the result.' : 'Ninguna palabra del mensaje está en el vocabulario: solo decide el prior.';
    if (alpha === 0 && infPos && infNeg)
      return en ? 'With $\\alpha = 0$, some words never occurred in spam ($-\\infty$) and others never occurred in normal messages ($+\\infty$): the sum is $\\infty - \\infty$ and the classifier cannot decide.' : 'Con $\\alpha = 0$ hay palabras que nunca salieron en el spam ($-\\infty$) y otras que nunca salieron en los mensajes normales ($+\\infty$): la suma es $\\infty - \\infty$ y el clasificador no puede decidir.';
    if (alpha === 0 && (infPos || infNeg))
      return en ? `With $\\alpha = 0$, a single word unseen in one class makes its probability zero: the rest of the message no longer matters and $P(\\text{spam} \\mid x) = ${infPos ? 1 : 0}$.` : `Con $\\alpha = 0$ una sola palabra no vista en una clase anula su probabilidad: el resto del mensaje deja de importar y $P(\\text{spam} \\mid x) = ${infPos ? 1 : 0}$.`;
    if (rare.length)
      return en ? `Rare words (${rare.slice(0, 3).map((b) => `“${b.word}”`).join(', ')}) are most sensitive to $\\alpha$: their bars change greatly, while frequent ones hardly change.` : `Las palabras raras (${rare
        .slice(0, 3)
        .map((b) => `«${b.word}»`)
        .join(', ')}) son las más sensibles a $\\alpha$: su barra cambia mucho al moverlo, las frecuentes casi nada.`;
    return en ? 'Each bar is a word’s log-odds evidence: the decision is their sum plus the prior.' : 'Cada barra es la evidencia de una palabra, en log-odds: la decisión es su suma más el prior.';
  })();

  const reset = () => {
    setText(EXAMPLES[0]);
    setAlpha(1);
    setModel('multi');
  };

  const rowY = (i: number) => 22 + i * rowH;

  return (
    <Widget
      onReset={reset}
      hint={en ? "Set $\\alpha$ to 0, then delete “mañana” from the message. Write your own or try the Spanish-language examples." : "Lleva $\\alpha$ a 0 y después borra «mañana» del mensaje. Escribe los tuyos o prueba los ejemplos."}
      controls={
        <>
          <Slider label={en ? "Smoothing $\\alpha$" : "Suavizado $\\alpha$"} value={alpha} min={0} max={3} step={0.05} onChange={setAlpha} format={(v) => v.toFixed(2)} />
          <Segmented
            label={en ? "Event model" : "Modelo de eventos"}
            value={model}
            onChange={setModel}
            options={[
              { value: 'multi', label: 'Multinomial' },
              { value: 'bern', label: 'Bernoulli' },
            ]}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {EXAMPLES.map((e, i) => (
              <Button key={i} onClick={() => setText(e)}>{`${en ? 'Example' : 'Ejemplo'} ${i + 1}`}</Button>
            ))}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "prior log-odds" : "log-odds a priori"} value={sn(A.prior, 2)} />
          {hasAbsent && <Readout label={en ? `${V - A.rows.length} absent words` : `${V - A.rows.length} palabras ausentes`} value={fmtV(A.absent)} />}
          <Readout label={en ? "total log-odds" : "log-odds total"} value={fmtV(A.total)} />
          <Readout label={en ? "P(spam | message)" : "P(spam | mensaje)"} value={Number.isNaN(pSpam) ? (en ? 'undefined' : 'indefinida') : pct(pSpam, 1)} color={SPAM_COL} emphasis />
          <Callout tone={alpha === 0 && (infPos || infNeg) ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <label htmlFor="nb-msg" style={panelTitle}>
        {en ? `Message (lowercase tokenization; words outside the ${V}-word vocabulary are ignored)` : `Mensaje (se tokeniza en minúsculas; las palabras fuera del vocabulario de ${V} se ignoran)`}
      </label>
      <div style={{ border: '1px solid var(--line-strong)', borderRadius: 'var(--r-sm)', background: 'var(--surface-sunken)', minWidth: 0, marginBottom: 8 }}>
        <textarea
          id="nb-msg"
          value={text}
          rows={narrow ? 2 : 1}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
          style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'var(--font-sans)', fontSize: '0.95rem', lineHeight: 1.45, color: 'var(--ink)', background: 'transparent', border: 'none', outline: 'none', padding: '0.45rem 0.6rem', resize: 'none' }}
        />
      </div>
      <div style={panelTitle}>
        <RichText
          text={
            model === 'multi'
              ? (en ? 'Contribution of each word, $m_w \\log(\\hat\\theta_{\\text{spam},w}/\\hat\\theta_{\\text{no},w})$, with $\\hat\\theta_{c,w} = (N_{c,w} + \\alpha)/(N_c + \\alpha V)$' : 'Contribución de cada palabra, $m_w \\log(\\hat\\theta_{\\text{spam},w}/\\hat\\theta_{\\text{no},w})$, con $\\hat\\theta_{c,w} = (N_{c,w} + \\alpha)/(N_c + \\alpha V)$')
              : (en ? 'Contribution of each present word, $\\log(\\hat\\theta_{\\text{spam},w}/\\hat\\theta_{\\text{no},w})$, with $\\hat\\theta_{c,w} = (D_{c,w} + \\alpha)/(n_c + 2\\alpha)$, and of all absent words' : 'Contribución de cada palabra presente, $\\log(\\hat\\theta_{\\text{spam},w}/\\hat\\theta_{\\text{no},w})$, con $\\hat\\theta_{c,w} = (D_{c,w} + \\alpha)/(n_c + 2\\alpha)$, y de todas las ausentes')
          }
        />
      </div>
      <div ref={ref} style={{ minWidth: 0, width: '100%' }}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={en ? "Log-odds contribution of each word in the message" : "Contribución en log-odds de cada palabra del mensaje"} style={{ display: 'block', maxWidth: '100%' }}>
          <text x={x0 + 4} y={12} style={{ ...TXT, fill: HAM_COL, fontWeight: 600 }}>
            ← no spam
          </text>
          <text x={x1 - 4} y={12} textAnchor="end" style={{ ...TXT, fill: SPAM_COL, fontWeight: 600 }}>
            spam →
          </text>
          <line x1={mid} x2={mid} y1={16} y2={H - 2} stroke="var(--viz-axis)" strokeWidth={1.2} />
          {bars.map((b, i) => {
            const y = rowY(i);
            const xb = bx(b.c);
            const col = b.c > 0 ? SPAM_COL : HAM_COL;
            const inf = !Number.isFinite(b.c);
            const sub = `${b.ns} · ${b.nh}`;
            return (
              <g key={b.word}>
                <title>{`${b.word}: ${model === 'multi' ? (en ? 'counts' : 'recuentos') : (en ? 'documents' : 'documentos')} spam ${b.ns}, no spam ${b.nh}; θ̂ spam ${b.ts.toExponential(2)}, θ̂ no spam ${b.th.toExponential(2)}`}</title>
                <text x={x0 - 6} y={y + 12} textAnchor="end" style={{ ...TXT, fontSize: 12, fill: 'var(--ink)' }}>
                  {b.mult > 1 ? `${b.word} ×${b.mult}` : b.word}
                </text>
                <text x={x0 - 6} y={y + 22} textAnchor="end" style={{ ...TXT, fontSize: 9, fill: 'var(--ink-3)' }}>
                  {sub}
                </text>
                <rect x={Math.min(mid, xb)} y={y + 2} width={Math.max(1, Math.abs(xb - mid))} height={rowH - 8} fill={col} fillOpacity={inf ? 0.35 : 0.8} rx={2} />
                {inf && <path d={b.c > 0 ? `M${x1 - 10},${y + 3}L${x1 - 2},${y + 11}L${x1 - 10},${y + 19}` : `M${x0 + 10},${y + 3}L${x0 + 2},${y + 11}L${x0 + 10},${y + 19}`} fill="none" stroke={col} strokeWidth={2} />}
                <text x={x1 + 6} y={y + 15} style={{ ...TXT, fontSize: 11.5, fill: col, fontWeight: 600 }}>
                  {fmtV(b.c)}
                </text>
              </g>
            );
          })}
          {hasAbsent && (
            <g>
              <text x={x0 - 6} y={rowY(bars.length) + 15} textAnchor="end" style={{ ...TXT, fontSize: 12, fill: 'var(--ink-2)', fontStyle: 'italic' }}>
                {en ? 'absent' : 'ausentes'}
              </text>
              {Number.isFinite(A.absent) && (
                <rect x={Math.min(mid, bx(A.absent))} y={rowY(bars.length) + 2} width={Math.max(1, Math.abs(bx(A.absent) - mid))} height={rowH - 8} fill={A.absent > 0 ? SPAM_COL : HAM_COL} fillOpacity={0.45} rx={2} />
              )}
              <text x={x1 + 6} y={rowY(bars.length) + 15} style={{ ...TXT, fontSize: 11.5, fill: 'var(--ink-2)', fontWeight: 600 }}>
                {fmtV(A.absent)}
              </text>
            </g>
          )}
          {(() => {
            const y = rowY(nRows - 1);
            const fin = Number.isFinite(A.total);
            return (
              <g>
                <line x1={x0} x2={x1} y1={y} y2={y} stroke="var(--viz-grid)" strokeWidth={1} />
                <text x={x0 - 6} y={y + 15} textAnchor="end" style={{ ...TXT, fontSize: 12, fill: 'var(--ink)', fontWeight: 700 }}>
                  total
                </text>
                {fin && <rect x={Math.min(mid, bx(A.total))} y={y + 3} width={Math.max(1, Math.abs(bx(A.total) - mid))} height={rowH - 8} fill="none" stroke={A.total > 0 ? SPAM_COL : HAM_COL} strokeWidth={2} rx={2} />}
                <text x={x1 + 6} y={y + 16} style={{ ...TXT, fontSize: 11.5, fill: 'var(--ink)', fontWeight: 700 }}>
                  {fmtV(A.total)}
                </text>
              </g>
            );
          })()}
        </svg>
      </div>
      <Legend
        items={[
          { label: en ? "evidence for spam" : "evidencia a favor de spam", color: SPAM_COL, kind: 'area' },
          { label: en ? "evidence for non-spam" : "evidencia a favor de no spam", color: HAM_COL, kind: 'area' },
        ]}
      />
      {A.unknown.length > 0 && (
        <div style={{ ...panelTitle, fontWeight: 400, marginTop: 4 }}>
          {en ? 'Ignored (outside vocabulary):' : 'Ignoradas (fuera del vocabulario):'} {A.unknown.slice(0, 12).join(', ')}
          {A.unknown.length > 12 ? '…' : ''}
        </div>
      )}
      <div style={{ ...panelTitle, fontWeight: 400 }}>
        {en ? `Below each word: ${model === 'multi' ? 'token counts' : 'documents'} in spam · non-spam (${model === 'multi' ? `${STATS.tokens[0]} and ${STATS.tokens[1]} tokens` : `${STATS.nDocs[0]} and ${STATS.nDocs[1]} messages`}; vocabulary of ${V} words).` : `Debajo de cada palabra, sus ${model === 'multi' ? 'recuentos de tokens' : 'documentos'} en spam · no spam (${model === 'multi' ? `${STATS.tokens[0]} y ${STATS.tokens[1]} tokens` : `${STATS.nDocs[0]} y ${STATS.nDocs[1]} mensajes`}; vocabulario de ${V} palabras).`}
      </div>
    </Widget>
  );
}
