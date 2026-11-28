import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Select, Toggle, Button, Readout, Callout, RichText, Legend, useWidth, useNarrow, useAnimationFrame, rng } from '@/widgets/kit';
import { klBits, log2, num, px, signed } from './lib';

/*
  Interactivo 3 de m07-l02: «Acumular evidencia: ¿p o q?».
  Pregunta: ¿a qué velocidad se acumula la evidencia a favor de la hipótesis verdadera, y depende de cuál sea?
  Se muestrean 30 secuencias de una Bernoulli (de p o de q) y se acumula S_n = Σ log2 p(x_i)/q(x_i). Las trayectorias
  crecen con pendiente media D(p‖q) si los datos son de p y decrecen con pendiente −D(q‖p) si son de q. Se marcan el
  primer cruce de un umbral ±A (test secuencial de Wald) y se compara el n medio medido con A/D. Al intercambiar los
  papeles de p y q cambia la velocidad: anticipa el lema de Stein.
*/

const M = 30;
const NMAX = 240;

type Source = 'p' | 'q';
type PresetKey = 'a' | 'b' | 'c' | 'd';
const PRESETS: Record<PresetKey, { label: string; a: number; b: number }> = {
  a: { label: 'p = Bern(0.5) y q = Bern(0.9)', a: 0.5, b: 0.9 },
  b: { label: 'p = Bern(0.5) y q = Bern(0.95)', a: 0.5, b: 0.95 },
  c: { label: 'p = Bern(0.4) y q = Bern(0.6), simétrica', a: 0.4, b: 0.6 },
  d: { label: 'p = Bern(0.3) y q = Bern(0.5)', a: 0.3, b: 0.5 },
};

const bern = (a: number) => [1 - a, a];

function niceCeil(v: number): number {
  const step = v <= 10 ? 2 : v <= 40 ? 5 : v <= 100 ? 10 : 20;
  return Math.ceil(v / step) * step;
}
function niceTicks(lo: number, hi: number): number[] {
  const span = hi - lo;
  const step = span <= 12 ? 2 : span <= 30 ? 5 : span <= 70 ? 10 : span <= 160 ? 20 : 50;
  const t: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) t.push(Math.round(v));
  return t;
}

const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

export default function EvidenceAccumulation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [a, setA] = useState(0.5);
  const [b, setB] = useState(0.9);
  const [source, setSource] = useState<Source>('p');
  const [seed, setSeed] = useState(7);
  const [n, setN] = useState(40);
  const [A, setThr] = useState(6);
  const [band, setBand] = useState(true);
  const [shown, setShown] = useState(40);
  const [playing, setPlaying] = useState(false);
  const [preset, setPreset] = useState<PresetKey>('a');
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const unif = useMemo(() => {
    const r = rng(seed * 7919 + 13);
    return Array.from({ length: M }, () => Array.from({ length: NMAX }, () => r.uniform()));
  }, [seed]);

  const dpq = klBits(bern(a), bern(b));
  const dqp = klBits(bern(b), bern(a));
  const lr1 = log2(a / b); // evidencia que aporta un 1
  const lr0 = log2((1 - a) / (1 - b)); // evidencia que aporta un 0
  const ps = source === 'p' ? a : b; // probabilidad de 1 bajo la fuente real
  const mu = ps * lr1 + (1 - ps) * lr0; // pendiente teórica: D(p‖q) o −D(q‖p)
  const sigma = Math.sqrt(Math.max(0, ps * (1 - ps)) * (lr1 - lr0) ** 2);
  const Dsrc = source === 'p' ? dpq : dqp;

  const paths = useMemo(
    () =>
      unif.map((row) => {
        const s = new Float64Array(NMAX + 1);
        for (let t = 0; t < NMAX; t++) s[t + 1] = s[t] + (row[t] < ps ? lr1 : lr0);
        return s;
      }),
    [unif, ps, lr1, lr0],
  );

  const nn = Math.max(1, Math.min(n, Math.floor(shown)));

  // estadísticas hasta nn
  const stats = useMemo(() => {
    const cross: { t: number; sign: 1 | -1 }[] = [];
    let sumEnd = 0;
    for (const s of paths) {
      sumEnd += s[nn];
      for (let t = 1; t <= nn; t++) {
        if (Math.abs(s[t]) >= A) {
          cross.push({ t, sign: s[t] > 0 ? 1 : -1 });
          break;
        }
      }
    }
    const meanEnd = sumEnd / M;
    const meanT = cross.length ? cross.reduce((x, c) => x + c.t, 0) / cross.length : NaN;
    const good = cross.filter((c) => c.sign === (source === 'p' ? 1 : -1)).length;
    return { cross, meanEnd, meanT, good };
  }, [paths, nn, A, source]);

  // ---------- geometría ----------
  const H = narrow ? 270 : 420;
  const m = { l: 40, r: 14, t: 12, b: 34 };
  let lo = -A * 1.25;
  let hi = A * 1.25;
  for (const s of paths) {
    for (let t = 0; t <= n; t += 1) {
      if (s[t] > hi) hi = s[t];
      if (s[t] < lo) lo = s[t];
    }
  }
  hi = niceCeil(hi * 1.04);
  lo = -niceCeil(-lo * 1.04);
  const X = (t: number) => px(m.l + (t / n) * (w - m.l - m.r));
  const Y = (v: number) => px(m.t + ((hi - v) / (hi - lo)) * (H - m.t - m.b));
  const xticks = (() => {
    const step = n <= 40 ? 10 : n <= 100 ? 20 : n <= 160 ? 40 : 50;
    const t: number[] = [];
    for (let v = 0; v <= n; v += step) t.push(v);
    return t;
  })();
  const pathD = (s: Float64Array) => {
    let d = `M${X(0)},${Y(0)}`;
    for (let t = 1; t <= nn; t++) d += `L${X(t)},${Y(s[t])}`;
    return d;
  };
  const meanD = (() => {
    let d = `M${X(0)},${Y(0)}`;
    for (let t = 1; t <= nn; t++) {
      let s = 0;
      for (const p of paths) s += p[t];
      d += `L${X(t)},${Y(s / M)}`;
    }
    return d;
  })();
  const colSrc = source === 'p' ? 'var(--viz-1)' : 'var(--viz-2)';
  const bandPts = (() => {
    if (!band) return '';
    const up: string[] = [];
    const dn: string[] = [];
    for (let t = 0; t <= nn; t++) {
      up.push(`${X(t)},${Y(mu * t + 2 * sigma * Math.sqrt(t))}`);
      dn.unshift(`${X(t)},${Y(mu * t - 2 * sigma * Math.sqrt(t))}`);
    }
    return [...up, ...dn].join(' ');
  })();

  useAnimationFrame(
    (_t, dt) => {
      setShown((s) => {
        const next = s + dt * 45;
        if (next >= n) {
          setPlaying(false);
          return n;
        }
        return next;
      });
    },
    playing,
  );

  const play = () => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setShown(n);
      return;
    }
    setShown(1);
    setPlaying(true);
  };

  const reset = () => {
    setA(0.5);
    setB(0.9);
    setSource('p');
    setSeed(7);
    setN(40);
    setShown(40);
    setThr(6);
    setBand(true);
    setPlaying(false);
    setPreset('a');
  };

  const predicted = Dsrc > 1e-9 ? A / Dsrc : Infinity;
  const nDecided = stats.cross.length;
  const wrong = nDecided - stats.good;
  const slopeMeas = stats.meanEnd / nn;

  const note = (() => {
    if (dpq < 0.005 && dqp < 0.005) return { tone: 'warn' as const, text: en ? '$p$ and $q$ almost match: divergence is nearly 0 and evidence barely grows. A huge sample would be needed to distinguish them.' : '$p$ y $q$ casi coinciden: la divergencia es casi 0 y la evidencia apenas crece. Haría falta una muestra enorme para distinguirlas.' };
    if (Math.abs(dpq - dqp) / Math.max(dpq, dqp) > 0.2)
      return {
        tone: 'info' as const,
        text: en ? `Data come from $${source}$: evidence grows at ${num(Math.abs(mu), 3)} bits per sample. From $${source === 'p' ? 'q' : 'p'}$ it would grow at ${num(source === 'p' ? dqp : dpq, 3)}: the rate depends on which hypothesis is true.` : `Los datos son de $${source}$: la evidencia crece a ${num(Math.abs(mu), 3)} bits por muestra. Si fueran de $${source === 'p' ? 'q' : 'p'}$, a ${num(source === 'p' ? dqp : dpq, 3)}: la velocidad depende de qué hipótesis sea la verdadera.`,
      };
    return { tone: 'info' as const, text: en ? `With these parameters $\\KL(p\\,\\|\\,q)$ and $\\KL(q\\,\\|\\,p)$ are almost equal (Bernoulli symmetry around 1/2). Change $q$ to 0.95 and see them separate.` : `Con estos parámetros $\\KL(p\\,\\|\\,q)$ y $\\KL(q\\,\\|\\,p)$ son casi iguales (simetría de la Bernoulli alrededor de 1/2). Cambia $q$ a 0.95 y mira cómo se separan.` };
  })();

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? 'Change $p$ and $q$, choose the data source and press Play. Swap their roles and compare the slopes.' : 'Cambia $p$ y $q$, elige de cuál vienen los datos y pulsa «Reproducir». Intercambia los papeles y compara la pendiente.'}
      controls={
        <>
          <Select
            label={en ? 'Example' : 'Ejemplo'}
            value={preset}
            options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: en ? PRESETS[k].label.replace(' y ', ' and ').replace('simétrica', 'symmetric') : PRESETS[k].label }))}
            onChange={(k) => {
              setPreset(k);
              setA(PRESETS[k].a);
              setB(PRESETS[k].b);
            }}
          />
          <Slider label="$p(1)$" value={a} min={0.05} max={0.95} step={0.01} onChange={setA} color="var(--viz-1)" />
          <Slider label="$q(1)$" value={b} min={0.05} max={0.95} step={0.01} onChange={setB} color="var(--viz-2)" />
          <Segmented
            label={en ? 'Data come from' : 'Los datos vienen de'}
            value={source}
            onChange={setSource}
            options={[
              { value: 'p', label: '$p$' },
              { value: 'q', label: '$q$' },
            ]}
          />
          <Slider label={en ? 'Samples $n$' : 'Muestras $n$'} value={n} min={10} max={NMAX} step={1} onChange={(v) => { setN(v); setShown(v); setPlaying(false); }} format={(v) => String(Math.round(v))} />
          <Slider label={en ? 'Threshold $A$ (bits)' : 'Umbral $A$ (bits)'} value={A} min={2} max={16} step={1} onChange={setThr} format={(v) => String(Math.round(v))} />
          <Toggle label={en ? 'Band $\\mu n \\pm 2\\sigma\\sqrt{n}$' : 'Banda $\\mu n \\pm 2\\sigma\\sqrt{n}$'} checked={band} onChange={setBand} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={play} disabled={playing}>
              {en ? 'Play' : 'Reproducir'}
            </Button>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'New samples' : 'Nuevas muestras'}</Button>
            <Button
              onClick={() => {
                setA(b);
                setB(a);
              }}
            >
              {en ? 'Swap p and q' : 'Intercambiar p y q'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\KL(p\,\|\,q)$" value={`${num(dpq, 3)} bits`} />
          <Readout label="$\KL(q\,\|\,p)$" value={`${num(dqp, 3)} bits`} />
          <Readout label={source === 'p' ? (en ? 'Theoretical slope $\\KL(p\\,\\|\\,q)$' : 'Pendiente teórica $\\KL(p\\,\\|\\,q)$') : (en ? 'Theoretical slope $-\\KL(q\\,\\|\\,p)$' : 'Pendiente teórica $-\\KL(q\\,\\|\\,p)$')} value={signed(mu, 3)} emphasis />
          <Readout label={`${en ? 'Measured slope' : 'Pendiente medida'} $\\bar S_n/n$ (n = ${nn})`} value={signed(slopeMeas, 3)} />
          <Readout label={en ? 'Decided (cross $\\pm A$)' : 'Decididas (cruzan $\\pm A$)'} value={en ? `${nDecided} of ${M}${wrong ? `, ${wrong} wrong` : ''}` : `${nDecided} de ${M}${wrong ? `, ${wrong} mal` : ''}`} />
          <Readout label={en ? 'Mean $n$ to decide' : '$n$ medio hasta decidir'} value={`${Number.isNaN(stats.meanT) ? (en ? 'n/a' : 'n/d') : num(stats.meanT, 1)} (A/D ≈ ${Number.isFinite(predicted) ? num(predicted, 1) : '∞'})`} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
          <RichText text={en ? 'Accumulated evidence $S_n = \\sum_{i \\le n} \\log_2 \\frac{p(x_i)}{q(x_i)}$ over 30 sequences, in bits' : 'Evidencia acumulada $S_n = \\sum_{i \\le n} \\log_2 \\frac{p(x_i)}{q(x_i)}$ en 30 secuencias, en bits'} />
        </div>
        <svg width={w} height={H} role="img" aria-label={en ? 'Accumulated evidence paths for p versus q' : 'Trayectorias de la evidencia acumulada a favor de p frente a q'} style={{ display: 'block', maxWidth: '100%' }}>
          {niceTicks(lo, hi).map((v) => (
            <g key={v}>
              <line x1={m.l} x2={w - m.r} y1={Y(v)} y2={Y(v)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={m.l - 6} y={Y(v)} textAnchor="end" dominantBaseline="middle" style={txt}>
                {num(v, 0)}
              </text>
            </g>
          ))}
          {xticks.map((t) => (
            <text key={t} x={X(t)} y={H - m.b + 16} textAnchor="middle" style={txt}>
              {t}
            </text>
          ))}
          <text x={w - m.r} y={H - 4} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            {en ? 'samples n' : 'muestras n'}
          </text>
          {band && <polygon points={bandPts} fill={colSrc} opacity={0.1} />}
          {/* umbrales */}
          {[A, -A].map((v) => (
            <g key={v}>
              <line x1={m.l} x2={w - m.r} y1={Y(v)} y2={Y(v)} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="6 4" />
              <text
                x={w - m.r - 4}
                y={Y(v) - 7}
                textAnchor="end"
                style={{ ...txt, fill: 'var(--ink-2)', fontWeight: 600, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' }}
              >
                {v > 0 ? `${en ? 'decide' : 'decidir'} p (+${A})` : `${en ? 'decide' : 'decidir'} q (−${A})`}
              </text>
            </g>
          ))}
          <line x1={m.l} x2={w - m.r} y1={Y(0)} y2={Y(0)} stroke="var(--viz-axis)" strokeWidth={1.5} />
          {paths.map((s, j) => (
            <path key={j} d={pathD(s)} fill="none" stroke={colSrc} strokeWidth={1.2} opacity={0.42} strokeLinejoin="round" />
          ))}
          {/* pendiente teórica */}
          <line x1={X(0)} y1={Y(0)} x2={X(nn)} y2={Y(mu * nn)} stroke="var(--ink)" strokeWidth={2} strokeDasharray="7 5" />
          <path d={meanD} fill="none" stroke="var(--ink)" strokeWidth={2.75} strokeLinejoin="round" opacity={0.9} />
          {/* primeros cruces */}
          {stats.cross.map((c, i) => {
            const ok = c.sign === (source === 'p' ? 1 : -1);
            return (
              <circle key={i} cx={X(c.t)} cy={Y(c.sign * A)} r={4} fill={ok ? 'var(--viz-surface)' : 'var(--viz-8)'} stroke={ok ? colSrc : 'var(--viz-8)'} strokeWidth={2} />
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? '30 sequences' : '30 secuencias', color: colSrc, kind: 'line' },
            { label: en ? 'mean of 30' : 'media de las 30', color: 'var(--ink)', kind: 'line' },
            { label: en ? 'theoretical slope' : 'pendiente teórica', color: 'var(--ink)', kind: 'dash' },
            { label: en ? 'first threshold crossing' : 'primer cruce del umbral', color: colSrc, kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
