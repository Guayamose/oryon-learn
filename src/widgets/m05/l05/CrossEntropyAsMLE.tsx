import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Legend, RichText } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linePath, bandPath, linearTicks, rng, f2, softmax, crossEntropy, entropy, xlogy } from './lib';

/*
  Interactivo 4 de m05-l05: entropía cruzada es log-verosimilitud.
  Pregunta: ¿por qué minimizar la entropía cruzada de un clasificador o de un modelo de lenguaje es máxima verosimilitud?
  Un corpus de N = 20 tokens y un modelo categórico q = softmax(z) sobre 5 símbolos. La pérdida media por token
  (1/N) Σ_t −ln q(x_t), la suma por símbolos Σ_v p̂_v(−ln q_v) y H(p̂) + KL(p̂‖q) son el mismo número; el orden del corpus
  no importa; el mínimo está en q = p̂ (las frecuencias empíricas), y exp(pérdida) es la perplejidad.
*/

const VOCAB = ['el', 'gato', 'come', 'pez', '.'];
const COUNTS = [7, 5, 4, 2, 2];
const N = COUNTS.reduce((a, b) => a + b, 0);
const COLORS = ['var(--viz-1)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-4)'];
const Z0 = [0, 0.9, -0.5, 0.6, -0.9];
const PHAT = COUNTS.map((c) => c / N);
const BASE_CORPUS = [0, 1, 2, 0, 3, 4, 0, 1, 2, 0, 1, 2, 0, 1, 4, 0, 1, 3, 0, 2];

const shuffled = (seed: number) => {
  const a = BASE_CORPUS.slice();
  const g = rng(seed * 9973 + 3);
  for (let i = a.length - 1; i > 0; i--) {
    const k = Math.floor(g.uniform() * (i + 1));
    [a[i], a[k]] = [a[k], a[i]];
  }
  return a;
};

export default function CrossEntropyAsMLE({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [z, setZ] = useState<number[]>(Z0);
  const [seed, setSeed] = useState(0);
  const [jv, setJv] = useState('1');
  const [refT, wT] = useWidth<HTMLDivElement>(700, 260);
  const [refA, wA] = useWidth<HTMLDivElement>(380, 250);
  const [refB, wB] = useWidth<HTMLDivElement>(380, 250);

  const corpus = useMemo(() => (seed === 0 ? BASE_CORPUS : shuffled(seed)), [seed]);
  const q = useMemo(() => softmax(z), [z]);
  const ce = crossEntropy(PHAT, q);
  const ceTokens = corpus.reduce((a, t) => a - Math.log(q[t]), 0) / N;
  const H = entropy(PHAT);
  const kl = ce - H;
  const ppl = Math.exp(ce);
  const j = Number(jv);

  /* ---------- tira del corpus ---------- */
  const hT = 128;
  const chipW = Math.max(10, (wT - 8) / N);
  const barBase = hT - 6;
  const barTop = 34;
  const nMax = 5;
  const syT = scaleOf(0, nMax, barBase, barTop);

  /* ---------- barras ---------- */
  const hP = narrow ? 240 : 262;
  const mP = { l: 40, r: 10, t: 14, b: 36 };
  const sxA = scaleOf(0, VOCAB.length, mP.l, wA - mP.r);
  const syA = scaleOf(0, 0.6, hP - mP.b, mP.t);
  const bw = Math.max(8, (sxA(1) - sxA(0)) * 0.36);

  /* ---------- corte de la entropía cruzada al variar q_j ---------- */
  const rest = 1 - q[j];
  const tGrid = useMemo(() => Array.from({ length: 197 }, (_, i) => 0.01 + (i * 0.98) / 196), []);
  const slice = useMemo(() => {
    let others = 0;
    for (let i = 0; i < VOCAB.length; i++) if (i !== j) others -= xlogy(PHAT[i], q[i] / rest);
    return tGrid.map((t) => -xlogy(PHAT[j], t) - xlogy(1 - PHAT[j], 1 - t) + others);
  }, [tGrid, q, j, rest]);
  const sliceMin = -xlogy(PHAT[j], PHAT[j]) - xlogy(1 - PHAT[j], 1 - PHAT[j]) + (() => {
    let o = 0;
    for (let i = 0; i < VOCAB.length; i++) if (i !== j) o -= xlogy(PHAT[i], q[i] / rest);
    return o;
  })();
  const yHi = Math.min(H + 2.6, Math.max(...slice.filter((v) => v < H + 2.6)) + 0.1);
  const yLo = H - 0.12;
  const sxB = scaleOf(0, 1, mP.l, wB - mP.r);
  const syB = scaleOf(yLo, yHi, hP - mP.b, mP.t);

  const setZi = (i: number, v: number) => setZ((a) => a.map((x, k) => (k === i ? v : x)));
  const toEmpirical = () => {
    const lg = PHAT.map((p) => Math.log(p));
    const m = lg.reduce((a, b) => a + b, 0) / lg.length;
    setZ(lg.map((v) => Math.round((v - m) * 100) / 100));
  };
  const reset = () => {
    setZ(Z0);
    setSeed(0);
    setJv('1');
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Move logits $z_v$ (the model is $q = \\softmax(z)$). Mean loss per token falls to $H(\\hat p)$ when $q$ matches corpus frequencies. Shuffle the corpus: loss does not change.' : 'Mueve los logits $z_v$ (el modelo es $q = \\softmax(z)$). La pérdida media por token baja hasta $H(\\hat p)$ cuando $q$ coincide con las frecuencias del corpus. Baraja el corpus: la pérdida no cambia.'}
      controls={
        <>
          {VOCAB.map((v, i) => (
            <Slider key={v} label={en ? `Logit of “${v}”` : `Logit de «${v}»`} value={z[i]} min={-3} max={3} step={0.05} onChange={(x) => setZi(i, x)} color={COLORS[i]} format={(x) => f2(x, 2)} />
          ))}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button onClick={toEmpirical} variant="primary">
              q = p̂ ({en ? 'frequencies' : 'frecuencias'})
            </Button>
            <Button onClick={() => setZ([0, 0, 0, 0, 0])}>{en ? 'uniform q' : 'q uniforme'}</Button>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Shuffle corpus' : 'Barajar el corpus'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Mean loss per token $\\frac1N\\sum_t -\\ln q(x_t)$' : 'Pérdida media por token $\\frac1N\\sum_t -\\ln q(x_t)$'} value={f2(ceTokens, 4)} emphasis color="var(--viz-1)" />
          <Readout label={en ? 'By symbol $\\sum_v \\hat p_v(-\\ln q_v)$' : 'Por símbolos $\\sum_v \\hat p_v(-\\ln q_v)$'} value={f2(ce, 4)} emphasis color="var(--viz-1)" />
          <Readout label="$H(\hat p) + \KL(\hat p\,\|\,q)$" value={`${f2(H, 4)} + ${f2(kl, 4)}`} />
          <Readout label={en ? 'Perplexity $e^{\\text{loss}}$' : 'Perplejidad $e^{\\text{pérdida}}$'} value={f2(ppl, 3)} />
          <Readout label={en ? 'Corpus log likelihood $\\ell = -N\\cdot$loss' : 'Log-verosimilitud del corpus $\\ell = -N\\cdot$pérdida'} value={f2(-N * ce, 2)} />
          <Readout label={en ? 'References: uniform $\\ln 5$ | minimum $H(\\hat p)$' : 'Referencias: uniforme $\\ln 5$ | mínimo $H(\\hat p)$'} value={`${f2(Math.log(5), 4)} | ${f2(H, 4)}`} />
        </>
      }
    >
      <div style={{ minWidth: 0, marginBottom: '0.5rem' }}>
        <div style={panelTitle}>
          <RichText text={en ? `Corpus: ${N} tokens. Each bar is $-\\ln q(x_t)$, the model’s surprise at that token; the dashed line is the mean loss` : `El corpus: ${N} tokens. Cada barra es $-\\ln q(x_t)$, la sorpresa del modelo ante ese token; la línea discontinua es su media, la pérdida`} />
        </div>
        <div ref={refT} style={{ minWidth: 0 }}>
          <svg viewBox={`0 0 ${wT} ${hT}`} width={wT} height={hT} role="img" aria-label={en ? 'Token corpus and model surprise for each' : 'Corpus de tokens y sorpresa del modelo en cada uno'} style={{ display: 'block', maxWidth: '100%' }}>
            {corpus.map((t, i) => {
              const x = Math.round((4 + i * chipW) * 100) / 100;
              const s = -Math.log(q[t]);
              const top = syT(Math.min(nMax, s));
              return (
                <g key={i}>
                  <rect x={x + 1} y={4} width={Math.max(4, chipW - 3)} height={22} rx={4} fill={COLORS[t]} fillOpacity={0.9} />
                  {chipW >= 30 && (
                    <text x={Math.round((x + chipW / 2) * 100) / 100} y={19} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fontWeight: 600, fill: 'var(--viz-surface)' }}>
                      {VOCAB[t]}
                    </text>
                  )}
                  <rect x={x + 1} y={top} width={Math.max(4, chipW - 3)} height={Math.max(0, barBase - top)} fill={COLORS[t]} fillOpacity={0.4} />
                </g>
              );
            })}
            <line x1={4} x2={wT - 4} y1={syT(Math.min(nMax, ceTokens))} y2={syT(Math.min(nMax, ceTokens))} stroke="var(--ink)" strokeWidth={1.8} strokeDasharray="6 4" />
            <SvgText x={wT - 6} y={syT(Math.min(nMax, ceTokens)) - 7} anchor="end" color="var(--ink)" size={10.5}>
              {`${en ? 'mean loss' : 'pérdida media'} ${f2(ceTokens, 3)}`}
            </SvgText>
            <line x1={4} x2={wT - 4} y1={barBase} y2={barBase} stroke="var(--viz-axis)" />
          </svg>
        </div>
      </div>
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Corpus frequencies $\\hat p$ (hollow) and model $q$ (filled); above, contribution $-\\hat p_v \\ln q_v$' : 'Frecuencias del corpus $\\hat p$ (vacías) y modelo $q$ (llenas); encima, la contribución $-\\hat p_v \\ln q_v$'} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hP} m={mP} sx={sxA} sy={syA} xTicks={VOCAB.map((v, i) => ({ v: i + 0.5, label: v }))} yTicks={linearTicks(0, 0.6, 3)} ariaLabel={en ? 'Empirical frequencies and model probabilities by symbol' : 'Frecuencias empíricas y probabilidades del modelo por símbolo'}>
              {VOCAB.map((v, i) => {
                const cx = sxA(i + 0.5);
                return (
                  <g key={v}>
                    <rect x={Math.round((cx - bw - 1) * 100) / 100} y={syA(PHAT[i])} width={bw} height={Math.max(0, syA(0) - syA(PHAT[i]))} fill="none" stroke={COLORS[i]} strokeWidth={2} />
                    <rect x={Math.round((cx + 1) * 100) / 100} y={syA(Math.min(0.6, q[i]))} width={bw} height={Math.max(0, syA(0) - syA(Math.min(0.6, q[i])))} fill={COLORS[i]} fillOpacity={0.8} />
                    <text x={cx} y={mP.t + 12} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fontWeight: 600, fill: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>
                      {f2(-xlogy(PHAT[i], q[i]), 3)}
                    </text>
                  </g>
                );
              })}
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Loss varying only $q_{\\text{${VOCAB[j]}}}$ (the rest rescaled): minimum at $\\hat p$` : `Pérdida al variar solo $q_{\\text{${VOCAB[j]}}}$ (el resto se reescala): el mínimo está en $\\hat p$`} />
          </div>
          <div style={{ margin: '0 0 0.3rem 0.25rem' }}>
            <Segmented
              value={jv}
              onChange={setJv}
              options={VOCAB.map((v, i) => ({ value: String(i), label: v }))}
            />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hP} m={mP} sx={sxB} sy={syB} xTicks={linearTicks(0, 1, 5)} yTicks={linearTicks(yLo, yHi, 4)} xLabel={en ? `q probability of “${VOCAB[j]}”` : `probabilidad q de «${VOCAB[j]}»`} ariaLabel={en ? 'Cross-entropy as one symbol probability varies' : 'Entropía cruzada al variar la probabilidad de un símbolo'}>
              <path d={bandPath(tGrid, tGrid.map(() => H), slice.map((v) => Math.max(H, v)), sxB, syB)} fill="var(--viz-2)" fillOpacity={0.2} />
              <line x1={mP.l} x2={wB - mP.r} y1={syB(H)} y2={syB(H)} stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="6 4" />
              <SvgText x={wB - mP.r - 4} y={syB(H) - 5} anchor="end" color="var(--ink-2)" size={10.5}>
                H(p̂)
              </SvgText>
              <path d={linePath(tGrid, slice, sxB, syB)} fill="none" stroke="var(--viz-1)" strokeWidth={2.6} />
              <line x1={sxB(PHAT[j])} x2={sxB(PHAT[j])} y1={mP.t} y2={hP - mP.b} stroke="var(--viz-2)" strokeWidth={1.4} strokeDasharray="3 3" />
              <circle cx={sxB(PHAT[j])} cy={syB(sliceMin)} r={5} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
              <circle cx={sxB(Math.min(0.99, Math.max(0.01, q[j])))} cy={syB(Math.min(yHi, ce))} r={5.6} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.6} />
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'current loss' : 'pérdida actual', color: 'var(--viz-1)', kind: 'dot' },
            { label: en ? 'slice minimum at $q = \\hat p$' : 'mínimo del corte en $q = \\hat p$', color: 'var(--viz-2)', kind: 'dot' },
            { label: en ? 'excess over $H(\\hat p)$' : 'exceso sobre $H(\\hat p)$', color: 'var(--viz-2)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
