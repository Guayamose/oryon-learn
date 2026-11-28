import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linePath, linearTicks, rng, f2, grid } from './lib';

/*
  Interactivo 1 de m05-l07: compresión sin pérdida para θ.
  Pregunta: ¿qué parte de una secuencia de lanzamientos importa para estimar p?
  El lector edita dos secuencias A y B (clic en cada lanzamiento) y ve sus verosimilitudes relativas L(p)/máx L.
  Con lanzamientos independientes (κ = 0), dos secuencias con el mismo número de caras dan exactamente la misma curva,
  y la diferencia ℓ_A(p) − ℓ_B(p) es idénticamente 0. Con dependencia de Markov (κ > 0), las curvas se separan aunque
  el número de caras coincida: el suficiente depende del modelo (ahora son los recuentos de transiciones).
  Modelo: X₁ ~ Bern(p), P(X_{i+1} = 1 | X_i = x) = (1 − κ)p + κx (marginal p en cada paso).
*/

const N = 20;
const A0 = [1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const B0 = [1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1];
const B_DIFF = [1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1];
const PG = grid(0.004, 0.996, 249);
const COL_A = 'var(--viz-1)';
const COL_B = 'var(--viz-2)';

function logLik(x: number[], p: number, kappa: number): number {
  let l = x[0] ? Math.log(p) : Math.log(1 - p);
  for (let i = 1; i < x.length; i++) {
    const q = (1 - kappa) * p + kappa * x[i - 1];
    l += x[i] ? Math.log(q) : Math.log(1 - q);
  }
  return l;
}

function transitions(x: number[]) {
  const c = [0, 0, 0, 0]; // n00, n01, n10, n11
  for (let i = 1; i < x.length; i++) c[2 * x[i - 1] + x[i]]++;
  return c;
}

function shuffled(x: number[], seed: number) {
  const g = rng(seed);
  const y = [...x];
  for (let i = y.length - 1; i > 0; i--) {
    const j = Math.floor(g.uniform() * (i + 1));
    [y[i], y[j]] = [y[j], y[i]];
  }
  return y;
}

function SeqRow({ label, color, seq, onToggle, en }: { label: string; color: string; seq: number[]; onToggle: (i: number) => void; en: boolean }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1.4rem minmax(0, 1fr)', alignItems: 'center', gap: '0.35rem', margin: '0.2rem 0' }}>
      <span style={{ font: '700 0.85rem var(--font-sans)', color }}>{label}</span>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${N}, minmax(0, 1fr))`, gap: '3px', minWidth: 0 }}>
        {seq.map((v, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onToggle(i)}
            aria-label={en ? `Toss ${i + 1} of ${label}: ${v ? 'heads' : 'tails'}. Press to change it.` : `Lanzamiento ${i + 1} de ${label}: ${v ? 'cara' : 'cruz'}. Pulsa para cambiarlo.`}
            style={{
              minWidth: 0,
              aspectRatio: '1 / 1',
              maxHeight: '1.35rem',
              borderRadius: '50%',
              border: `2px solid ${color}`,
              background: v ? color : 'transparent',
              padding: 0,
              cursor: 'pointer',
            }}
          />
        ))}
      </div>
    </div>
  );
}

export default function SufficientCompression({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [A, setA] = useState<number[]>(A0);
  const [B, setB] = useState<number[]>(B0);
  const [kappa, setKappa] = useState(0);
  const [seed, setSeed] = useState(3);
  const [preset, setPreset] = useState<'same' | 'diff' | 'free'>('same');
  const [ref1, w1] = useWidth<HTMLDivElement>(560, 260);

  const curves = useMemo(() => {
    const la = PG.map((p) => logLik(A, p, kappa));
    const lb = PG.map((p) => logLik(B, p, kappa));
    const ma = Math.max(...la);
    const mb = Math.max(...lb);
    const ra = la.map((v) => Math.exp(v - ma));
    const rb = lb.map((v) => Math.exp(v - mb));
    const pa = PG[la.indexOf(ma)];
    const pb = PG[lb.indexOf(mb)];
    const diff = la.map((v, i) => v - lb[i]);
    // variación de ℓ_A − ℓ_B en p ∈ [0.05, 0.95]: 0 si las verosimilitudes son proporcionales
    let lo = Infinity;
    let hi = -Infinity;
    PG.forEach((p, i) => {
      if (p >= 0.05 && p <= 0.95) {
        lo = Math.min(lo, diff[i]);
        hi = Math.max(hi, diff[i]);
      }
    });
    return { ra, rb, pa, pb, diff, spread: hi - lo };
  }, [A, B, kappa]);

  const hA = A.reduce((s, v) => s + v, 0);
  const hB = B.reduce((s, v) => s + v, 0);
  const tA = transitions(A);
  const tB = transitions(B);
  const prop = curves.spread < 1e-9;

  const toggle = (which: 'A' | 'B') => (i: number) => {
    setPreset('free');
    const set = which === 'A' ? setA : setB;
    set((s) => s.map((v, j) => (j === i ? 1 - v : v)));
  };

  const applyPreset = (k: 'same' | 'diff' | 'free') => {
    setPreset(k);
    if (k === 'same') {
      setA(A0);
      setB(B0);
    } else if (k === 'diff') {
      setA(A0);
      setB(B_DIFF);
    }
  };

  const reset = () => {
    applyPreset('same');
    setKappa(0);
    setSeed(3);
  };

  /* ---------- panel de verosimilitud relativa ---------- */
  const H1 = narrow ? 220 : 250;
  const m1 = { l: 40, r: 12, t: 14, b: 34 };
  const sx = scaleOf(0, 1, m1.l, w1 - m1.r);
  const sy = scaleOf(0, 1.08, H1 - m1.b, m1.t);

  /* ---------- panel de la diferencia ---------- */
  const H2 = narrow ? 120 : 130;
  const m2 = { l: 40, r: 12, t: 10, b: 30 };
  const inner = curves.diff.filter((_, i) => PG[i] >= 0.05 && PG[i] <= 0.95);
  const dAbs = Math.max(1.5, ...inner.map((v) => Math.abs(v))) * 1.15;
  const sy2 = scaleOf(-dAbs, dAbs, H2 - m2.b, m2.t);

  const status = (() => {
    if (hA === hB && prop)
      return { tone: 'good' as const, text: en ? `Same number of heads (${hA}) and constant $\\ell_A - \\ell_B$: the sequences contain exactly the same information about $p$.` : `Mismo número de caras (${hA}) y $\\ell_A - \\ell_B$ constante: para $p$, las dos secuencias contienen exactamente la misma información.` };
    if (hA === hB && !prop)
      return { tone: 'warn' as const, text: en ? 'Same number of heads, but under dependence ($\\kappa > 0$) transitions matter too: the head count is no longer sufficient.' : `Mismo número de caras, pero con dependencia ($\\kappa > 0$) importan también las transiciones: el número de caras ya no es suficiente.` };
    if (prop) return { tone: 'info' as const, text: en ? 'Proportional likelihoods: same sufficient statistic.' : 'Verosimilitudes proporcionales: mismo estadístico suficiente.' };
    return { tone: 'info' as const, text: en ? `Different head counts (${hA} versus ${hB}): different curves even without dependence.` : `Distinto número de caras (${hA} frente a ${hB}): curvas distintas incluso sin dependencia.` };
  })();

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? 'Press circles to change tosses (filled = heads). Compare the curves, then increase dependence $\\kappa$.' : 'Pulsa los círculos para cambiar lanzamientos (relleno = cara). Compara las dos curvas y después sube la dependencia $\\kappa$.'}
      controls={
        <>
          <Segmented
            label={en ? 'Sequence pair' : 'Pareja de secuencias'}
            value={preset}
            options={[
              { value: 'same', label: en ? 'Same heads' : 'Mismas caras' },
              { value: 'diff', label: en ? 'Different' : 'Distintas' },
              { value: 'free', label: en ? 'Free' : 'Libre' },
            ]}
            onChange={applyPreset}
          />
          <Slider label={en ? 'Dependence between tosses $\\kappa$' : 'Dependencia entre lanzamientos $\\kappa$'} value={kappa} min={0} max={0.85} step={0.01} onChange={setKappa} format={(v) => v.toFixed(2)} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button
              variant="primary"
              onClick={() => {
                setPreset('free');
                setB(shuffled(A, seed));
                setSeed((s) => s + 1);
              }}
            >
              {en ? 'B = shuffled A' : 'B = A barajada'}
            </Button>
            <Button
              onClick={() => {
                setPreset('free');
                const g = rng(seed * 31 + 7);
                setA(Array.from({ length: N }, () => (g.uniform() < 0.4 ? 1 : 0)));
                setSeed((s) => s + 1);
              }}
            >
              {en ? 'New A' : 'Nueva A'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Heads A | B' : 'Caras A | B'} value={`${hA} | ${hB}`} />
          <Readout label={en ? 'Alternations A | B' : 'Alternancias A | B'} value={`${tA[1] + tA[2]} | ${tB[1] + tB[2]}`} />
          <Readout label="$\hat p$ A | B" value={`${f2(curves.pa, 3)} | ${f2(curves.pb, 3)}`} />
          <Readout label={en ? 'Variation of $\\ell_A - \\ell_B$' : 'Variación de $\\ell_A - \\ell_B$'} value={prop ? '0' : f2(curves.spread, 3)} emphasis />
          <Readout label={en ? 'Model sufficient statistic' : 'Suficiente del modelo'} value={kappa === 0 ? (en ? 'heads' : 'caras') : (en ? 'x₁ and transitions' : 'x₁ y transiciones')} />
          {kappa > 0 && <Readout label={en ? '$(n_{00}, n_{01}, n_{10}, n_{11})$ for A' : '$(n_{00}, n_{01}, n_{10}, n_{11})$ de A'} value={tA.join('  ')} color={COL_A} />}
          {kappa > 0 && <Readout label={en ? '$(n_{00}, n_{01}, n_{10}, n_{11})$ for B' : '$(n_{00}, n_{01}, n_{10}, n_{11})$ de B'} value={tB.join('  ')} color={COL_B} />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <SeqRow en={en} label="A" color={COL_A} seq={A} onToggle={toggle('A')} />
        <SeqRow en={en} label="B" color={COL_B} seq={B} onToggle={toggle('B')} />
        <div style={{ ...panelTitle, marginTop: '0.55rem' }}>
          <RichText text={en ? 'Relative likelihood $L(p)/\\max_p L(p)$ of each sequence' : 'Verosimilitud relativa $L(p)/\\max_p L(p)$ de cada secuencia'} />
        </div>
        <div ref={ref1} style={{ minWidth: 0 }}>
          <Frame width={w1} height={H1} m={m1} sx={sx} sy={sy} xTicks={linearTicks(0, 1, 5)} yTicks={linearTicks(0, 1, 4)} xLabel="p" ariaLabel={en ? 'Relative likelihood of sequences A and B versus p' : 'Verosimilitud relativa de las secuencias A y B en función de p'}>
            <path d={linePath(PG, curves.ra, sx, sy)} fill="none" stroke={COL_A} strokeWidth={4} opacity={0.85} />
            <path d={linePath(PG, curves.rb, sx, sy)} fill="none" stroke={COL_B} strokeWidth={2} strokeDasharray={prop ? '7 5' : undefined} />
            <line x1={sx(curves.pa)} x2={sx(curves.pa)} y1={sy(0)} y2={sy(1)} stroke={COL_A} strokeDasharray="2 3" />
            <line x1={sx(curves.pb)} x2={sx(curves.pb)} y1={sy(0)} y2={sy(1)} stroke={COL_B} strokeDasharray="2 3" />
            <SvgText x={Math.min(sx(curves.pa) + 5, w1 - m1.r - 40)} y={sy(1.04)} color={COL_A} size={10.5}>
              {en ? 'MLE' : 'EMV'}
            </SvgText>
          </Frame>
        </div>
        <div style={{ ...panelTitle, marginTop: '0.4rem' }}>
          <RichText text={en ? 'Log-likelihood difference $\\ell_A(p) - \\ell_B(p)$: flat if and only if curves above agree' : 'Diferencia de log-verosimilitudes $\\ell_A(p) - \\ell_B(p)$: plana si y solo si las curvas de arriba coinciden'} />
        </div>
        <Frame width={w1} height={H2} m={m2} sx={sx} sy={sy2} xTicks={linearTicks(0, 1, 5)} yTicks={linearTicks(-dAbs, dAbs, 3)} xLabel="p" ariaLabel={en ? 'Difference between log likelihoods of A and B' : 'Diferencia entre las log-verosimilitudes de A y B'}>
          <line x1={sx(0)} x2={sx(1)} y1={sy2(0)} y2={sy2(0)} stroke="var(--viz-axis)" />
          <path d={linePath(PG, curves.diff, sx, sy2)} fill="none" stroke="var(--viz-5)" strokeWidth={2.4} />
        </Frame>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: en ? 'sequence A' : 'secuencia A', color: COL_A, kind: 'line' },
              { label: en ? 'sequence B' : 'secuencia B', color: COL_B, kind: 'line' },
              { label: '$\\ell_A - \\ell_B$', color: 'var(--viz-5)', kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
