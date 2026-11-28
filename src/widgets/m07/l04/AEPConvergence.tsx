import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Button, Readout, Legend, Callout, RichText, useWidth, useNarrow, useAnimationFrame, rng } from '@/widgets/kit';
import { chain2, h2, log2, logSum2, markovRate, num, px, stationary, varentropy } from './lib';

/*
  Interactivo 2 de m07-l04: «La AEP en directo».
  Pregunta: ¿a qué converge −(1/n) log2 p(X₁…Xₙ) y qué cambia si la fuente tiene memoria o no es ergódica?
  Se dibujan 50 trayectorias Z_n = −(1/n) log2 p(X₁…Xₙ) (y se miden 300). Con fuente i.i.d. se estrechan hacia H dentro de
  la envolvente H ± 2√(V/n). Con una cadena de Markov convergen a la TASA de entropía, que no es la entropía marginal.
  Con una mezcla (se elige una moneda al principio y se usa siempre la misma) hay DOS límites: no es ergódica.
*/

const M = 300; // trayectorias medidas
const DRAW = 50; // trayectorias dibujadas
const NMAX = 600;

type Src = 'iid' | 'markov' | 'mix';

export default function AEPConvergence({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [src, setSrc] = useState<Src>('iid');
  const [p, setP] = useState(0.2);
  const [a, setA] = useState(0.1);
  const [b, setB] = useState(0.1);
  const [p1, setP1] = useState(0.1);
  const [p2, setP2] = useState(0.4);
  const [eps, setEps] = useState(0.1);
  const [nMax, setNMax] = useState(300);
  const [seed, setSeed] = useState(3);
  const [env, setEnv] = useState(true);
  const [shown, setShown] = useState(300);
  const [playing, setPlaying] = useState(false);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const unif = useMemo(() => {
    const r = rng(seed * 104729 + 7);
    return Array.from({ length: M }, () => Float64Array.from({ length: NMAX + 1 }, () => r.uniform()));
  }, [seed]);

  // referencias teóricas de la fuente elegida
  const ref = useMemo(() => {
    if (src === 'iid') {
      const H = h2(p);
      return { marginal: H, rate: H, centers: [H], V: varentropy(p), mu: [1 - p, p] };
    }
    if (src === 'markov') {
      const P = chain2(a, b);
      const mu = stationary(P);
      return { marginal: h2(mu[1]), rate: markovRate(P, mu), centers: [markovRate(P, mu)], V: NaN, mu };
    }
    const c = [h2(p1), h2(p2)];
    return { marginal: h2((p1 + p2) / 2), rate: (c[0] + c[1]) / 2, centers: c, V: NaN, mu: [0, 0] };
  }, [src, p, a, b, p1, p2]);

  const paths = useMemo(() => {
    return unif.map((u) => {
      const Z = new Float64Array(NMAX + 1);
      if (src === 'iid') {
        const c1 = -log2(p);
        const c0 = -log2(1 - p);
        let S = 0;
        for (let t = 1; t <= NMAX; t++) {
          S += u[t] < p ? c1 : c0;
          Z[t] = S / t;
        }
      } else if (src === 'markov') {
        const mu = ref.mu;
        let x = u[0] < mu[1] ? 1 : 0;
        let S = -log2(mu[x]);
        Z[1] = S;
        for (let t = 2; t <= NMAX; t++) {
          const p1x = x === 1 ? 1 - b : a; // P(siguiente = 1 | x)
          const nx = u[t] < p1x ? 1 : 0;
          S += -log2(nx === 1 ? p1x : 1 - p1x);
          x = nx;
          Z[t] = S / t;
        }
      } else {
        const pc = u[0] < 0.5 ? p1 : p2;
        let k = 0;
        for (let t = 1; t <= NMAX; t++) {
          if (u[t] < pc) k++;
          const l1 = k * log2(p1) + (t - k) * log2(1 - p1);
          const l2 = k * log2(p2) + (t - k) * log2(1 - p2);
          Z[t] = -(logSum2([l1, l2]) - 1) / t;
        }
      }
      return Z;
    });
  }, [unif, src, p, a, b, p1, p2, ref]);

  const nn = Math.max(2, Math.min(nMax, Math.round(shown)));

  // estadísticas en n = nn
  const stats = useMemo(() => {
    let inside = 0;
    let s = 0;
    let s2 = 0;
    for (const Z of paths) {
      const z = Z[nn];
      s += z;
      s2 += z * z;
      if (ref.centers.some((c) => Math.abs(z - c) <= eps)) inside++;
    }
    const mean = s / M;
    return { frac: inside / M, mean, sd: Math.sqrt(Math.max(0, s2 / M - mean * mean)) };
  }, [paths, nn, ref, eps]);

  // ---------- geometría ----------
  const H = narrow ? 270 : 400;
  const m = { l: 40, r: 14, t: 12, b: 34 };
  const yMax = 2;
  const X = (t: number) => px(m.l + ((t - 1) / (nMax - 1)) * (w - m.l - m.r));
  const Y = (v: number) => px(m.t + ((yMax - Math.min(yMax, Math.max(0, v))) / yMax) * (H - m.t - m.b));
  const xticks = (() => {
    const step = nMax <= 60 ? 10 : nMax <= 150 ? 25 : nMax <= 300 ? 50 : 100;
    const t: number[] = [];
    for (let v = step; v <= nMax; v += step) t.push(v);
    return [1, ...t];
  })();
  const pathD = (Z: Float64Array) => {
    let d = '';
    for (let t = 1; t <= nn; t++) d += `${t === 1 ? 'M' : 'L'}${X(t)},${Y(Z[t])}`;
    return d;
  };
  const envPath = (sign: 1 | -1, c: number) => {
    let d = '';
    for (let t = 1; t <= nn; t++) d += `${t === 1 ? 'M' : 'L'}${X(t)},${Y(c + sign * 2 * Math.sqrt(ref.V / t))}`;
    return d;
  };

  useAnimationFrame(
    (_t, dt) => {
      setShown((s) => {
        const next = s + dt * 90;
        if (next >= nMax) {
          setPlaying(false);
          return nMax;
        }
        return next;
      });
    },
    playing,
  );
  const play = () => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setShown(nMax);
      return;
    }
    setShown(2);
    setPlaying(true);
  };
  const reset = () => {
    setSrc('iid');
    setP(0.2);
    setA(0.1);
    setB(0.1);
    setP1(0.1);
    setP2(0.4);
    setEps(0.1);
    setNMax(300);
    setShown(300);
    setSeed(3);
    setEnv(true);
    setPlaying(false);
  };

  const cheb = src === 'iid' ? 1 - ref.V / (nn * eps * eps) : NaN;
  const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };
  const halo = { paintOrder: 'stroke' as const, stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' as const };

  const note = (() => {
    if (src === 'iid') {
      if (ref.V < 1e-9) return { tone: 'info' as const, text: en ? 'With $p = 1/2$ every sequence has exactly $n$ bits of surprise: variance is zero and there is nothing to concentrate. All are typical.' : 'Con $p = 1/2$ la sorpresa de cada secuencia es siempre exactamente $n$ bits: la varianza es cero y no hay nada que concentrar. Todas son típicas.' };
      return { tone: 'info' as const, text: en ? `Paths narrow as $\\sqrt{V/n}$ with $V = ${num(ref.V, 3)}$ (varentropy). Increase maximum $n$ and check that the fraction in the band approaches 1.` : `Las trayectorias se estrechan como $\\sqrt{V/n}$ con $V = ${num(ref.V, 3)}$ (la varentropía). Aumenta $n$ máximo y comprueba que la fracción dentro de la banda se acerca a 1.` };
    }
    if (src === 'markov') {
      if (Math.abs(ref.marginal - ref.rate) > 0.04)
        return { tone: 'warn' as const, text: en ? `Each symbol in isolation has entropy ${num(ref.marginal, 3)} bits, but paths converge to ${num(ref.rate, 3)}: the entropy rate. Ignoring memory overestimates the cost of describing the sequence.` : `Cada símbolo, mirado aislado, parece de entropía ${num(ref.marginal, 3)} bits, pero las trayectorias convergen a ${num(ref.rate, 3)}: la tasa de entropía. Ignorar la memoria sobreestima el coste de describir la secuencia.` };
      return { tone: 'info' as const, text: en ? 'With these parameters the chain has almost no memory and its rate matches marginal entropy. Lower $a$ or $b$ for more persistence.' : 'Con estos parámetros la cadena casi no tiene memoria y la tasa coincide con la entropía marginal. Baja $a$ o $b$ para que persista más.' };
    }
    return { tone: 'warn' as const, text: en ? `Each sequence converges to ${num(ref.centers[0], 3)} or ${num(ref.centers[1], 3)} depending on the initially chosen coin. There is no single limit: classical AEP fails without ergodicity.` : `Cada secuencia converge a ${num(ref.centers[0], 3)} o a ${num(ref.centers[1], 3)} según la moneda elegida al principio. Ningún límite único: la AEP clásica falla sin ergodicidad.` };
  })();

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? 'Change source and resample. For the Markov chain, what value do the 50 paths approach? What about the mixture?' : 'Cambia de fuente y vuelve a sortear. Con la cadena de Markov, ¿a qué valor convergen las 50 trayectorias? ¿Y con la mezcla?'}
      controls={
        <>
          <Segmented
            label={en ? 'Source' : 'Fuente'}
            value={src}
            onChange={(v) => {
              setSrc(v);
              setPlaying(false);
              setShown(nMax);
            }}
            options={[
              { value: 'iid', label: 'i.i.d.' },
              { value: 'markov', label: 'Markov' },
              { value: 'mix', label: en ? 'Mixture' : 'Mezcla' },
            ]}
          />
          {src === 'iid' && <Slider label="$p = \Pr(1)$" value={p} min={0.05} max={0.95} step={0.01} onChange={setP} color="var(--viz-1)" />}
          {src === 'markov' && (
            <>
              <Slider label="$a = \Pr(1 \mid 0)$" value={a} min={0.02} max={0.98} step={0.01} onChange={setA} color="var(--viz-1)" />
              <Slider label="$b = \Pr(0 \mid 1)$" value={b} min={0.02} max={0.98} step={0.01} onChange={setB} color="var(--viz-2)" />
            </>
          )}
          {src === 'mix' && (
            <>
              <Slider label={en ? 'Coin A: $p_1$' : 'Moneda A: $p_1$'} value={p1} min={0.05} max={0.95} step={0.01} onChange={setP1} color="var(--viz-1)" />
              <Slider label={en ? 'Coin B: $p_2$' : 'Moneda B: $p_2$'} value={p2} min={0.05} max={0.95} step={0.01} onChange={setP2} color="var(--viz-2)" />
            </>
          )}
          <Slider label={en ? 'Tolerance $\\varepsilon$ (bits)' : 'Tolerancia $\\varepsilon$ (bits)'} value={eps} min={0.02} max={0.4} step={0.01} onChange={setEps} color="var(--viz-3)" />
          <Slider
            label={en ? 'Maximum length $n$' : 'Longitud máxima $n$'}
            value={nMax}
            min={20}
            max={NMAX}
            step={10}
            onChange={(v) => {
              setNMax(v);
              setShown(v);
              setPlaying(false);
            }}
            format={(v) => String(Math.round(v))}
          />
          {src === 'iid' && <Toggle label={en ? 'Envelope $H \\pm 2\\sqrt{V/n}$' : 'Envolvente $H \\pm 2\\sqrt{V/n}$'} checked={env} onChange={setEnv} />}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={play} disabled={playing}>
              {en ? 'Play' : 'Reproducir'}
            </Button>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'New samples' : 'Nuevas muestras'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Marginal entropy $\\Ent(X_1)$' : 'Entropía marginal $\\Ent(X_1)$'} value={`${num(ref.marginal, 3)} bits`} />
          <Readout label={src === 'mix' ? (en ? 'Entropy rate (mean of both)' : 'Tasa de entropía (media de las dos)') : (en ? 'Entropy rate' : 'Tasa de entropía')} value={`${num(ref.rate, 3)} bits`} emphasis color="var(--ink)" />
          <Readout label={`${en ? 'Mean' : 'Media'} $Z_n$ ${en ? 'at' : 'en'} $n = ${nn}$`} value={`${num(stats.mean, 3)} bits`} />
          <Readout label={en ? 'Standard deviation of $Z_n$' : 'Desviación típica de $Z_n$'} value={`${num(stats.sd, 3)} bits`} />
          <Readout label={en ? 'Inside the band (300 sequences)' : 'Dentro de la banda (300 secuencias)'} value={`${num(100 * stats.frac, 0)} %`} emphasis color="var(--viz-3)" />
          {src === 'iid' && <Readout label={en ? 'Chebyshev bound $1 - V/(n\\varepsilon^2)$' : 'Cota de Chebyshev $1 - V/(n\\varepsilon^2)$'} value={cheb > 0 ? `${num(100 * cheb, 0)} %` : (en ? 'uninformative' : 'sin información')} />}
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
          <RichText text={en ? 'Surprise per symbol $Z_n = -\\frac{1}{n}\\log_2 p(X_1, \\dots, X_n)$ in 50 sequences, in bits' : 'Sorpresa por símbolo $Z_n = -\\frac{1}{n}\\log_2 p(X_1, \\dots, X_n)$ en 50 secuencias, en bits'} />
        </div>
        <svg width={w} height={H} role="img" aria-label={en ? 'Paths of minus one over n times the log sequence probability' : 'Trayectorias de menos un enésimo del logaritmo de la probabilidad de la secuencia'} style={{ display: 'block', maxWidth: '100%' }}>
          <defs>
            <clipPath id="aep-clip">
              <rect x={m.l} y={m.t} width={w - m.l - m.r} height={H - m.t - m.b} />
            </clipPath>
          </defs>
          {[0, 0.5, 1, 1.5, 2].map((v) => (
            <g key={v}>
              <line x1={m.l} x2={w - m.r} y1={Y(v)} y2={Y(v)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={m.l - 6} y={Y(v)} textAnchor="end" dominantBaseline="middle" style={txt}>
                {v}
              </text>
            </g>
          ))}
          {xticks.map((t) => (
            <text key={t} x={X(t)} y={H - m.b + 16} textAnchor="middle" style={txt}>
              {t}
            </text>
          ))}
          <text x={w - m.r} y={H - 4} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            {en ? 'length n' : 'longitud n'}
          </text>
          {/* bandas ε alrededor de cada límite */}
          {ref.centers.map((c, i) => (
            <rect key={i} x={m.l} y={Y(c + eps)} width={w - m.l - m.r} height={Math.max(0, px(Y(c - eps) - Y(c + eps)))} fill="var(--viz-3)" opacity={0.16} />
          ))}
          {/* entropía marginal (referencia de quien ignora la memoria) */}
          {src !== 'iid' && (
            <>
              <line x1={m.l} x2={w - m.r} y1={Y(ref.marginal)} y2={Y(ref.marginal)} stroke="var(--viz-8)" strokeWidth={1.75} strokeDasharray="7 5" />
              <text x={w - m.r - 4} y={Y(ref.marginal) - 6} textAnchor="end" style={{ ...txt, fill: 'var(--viz-8)', fontWeight: 600, ...halo }}>
                {src === 'markov' ? (en ? 'marginal entropy H(X₁)' : 'entropía marginal H(X₁)') : (en ? 'mixture marginal entropy' : 'entropía marginal de la mezcla')}
              </text>
            </>
          )}
          <g clipPath="url(#aep-clip)">
            {paths.slice(0, DRAW).map((Z, j) => (
              <path key={j} d={pathD(Z)} fill="none" stroke="var(--viz-1)" strokeWidth={1.2} opacity={0.4} strokeLinejoin="round" />
            ))}
            {src === 'iid' && env && ref.V > 1e-9 && (
              <>
                <path d={envPath(1, ref.rate)} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="5 4" />
                <path d={envPath(-1, ref.rate)} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="5 4" />
              </>
            )}
          </g>
          {ref.centers.map((c, i) => (
            <line key={i} x1={m.l} x2={w - m.r} y1={Y(c)} y2={Y(c)} stroke="var(--ink)" strokeWidth={2} />
          ))}
          {ref.centers.map((c, i) => (
            <text key={i} x={m.l + 6} y={Y(c) + (i === 0 && ref.centers.length === 2 && ref.centers[0] < ref.centers[1] ? 15 : -7)} style={{ ...txt, fill: 'var(--ink)', fontWeight: 600, ...halo }}>
              {src === 'iid' ? 'H' : src === 'markov' ? (en ? 'entropy rate' : 'tasa de entropía') : i === 0 ? 'h₂(p₁)' : 'h₂(p₂)'}
            </text>
          ))}
        </svg>
        <Legend
          items={[
            { label: en ? '50 sequences $Z_n$' : '50 secuencias $Z_n$', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'theoretical limit' : 'límite teórico', color: 'var(--ink)', kind: 'line' },
            { label: en ? 'band $\\pm\\varepsilon$' : 'banda $\\pm\\varepsilon$', color: 'var(--viz-3)', kind: 'area' },
            ...(src === 'iid' && env && ref.V > 1e-9 ? [{ label: en ? 'envelope $H \\pm 2\\sqrt{V/n}$' : 'envolvente $H \\pm 2\\sqrt{V/n}$', color: 'var(--ink-2)', kind: 'dash' as const }] : []),
            ...(src !== 'iid' ? [{ label: en ? 'marginal entropy' : 'entropía marginal', color: 'var(--viz-8)', kind: 'dash' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
