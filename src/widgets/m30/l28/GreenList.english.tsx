import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, LineChart, rng, num } from '@/widgets/kit';
import { isGreen, normalTail, zScore } from './lib';
import data from './wm-data.json';

type Seq = { gamma: number; delta: number; ids: number[]; s: string[]; altIds: number[]; altS: string[]; nll: number; G: number; z: number };
const SEQS = data.seqs as unknown as Record<string, Seq>;
const GAMMAS = [0.1, 0.25, 0.5, 0.75];
const DELTAS = [0, 1, 2, 4];
const THRESH = 4;
const EPS_GRID = [0, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1];
const U = (() => {
  const r = rng(3);
  return Array.from({ length: 8 * 120 }, () => r.uniform());
})();

const keyOf = (g: number, d: number) => (d === 0 ? 'plain' : `g${g}_d${d}`);

/** z y verdes de la secuencia con los tokens de `edited` sustituidos por los del reescritor. */
function evaluate(seq: Seq, gamma: number, n: number, edited: (i: number) => boolean) {
  const t = seq.ids.slice(0, n).map((id, i) => (edited(i) ? seq.altIds[i] : id));
  const status: boolean[] = [false];
  let green = 0;
  for (let i = 1; i < n; i++) {
    const g = isGreen(t[i - 1], t[i], gamma);
    status.push(g);
    if (g) green++;
  }
  const T = n - 1;
  return { tokens: t, status, green, T, z: zScore(green, T, gamma) };
}

/**
 * Texto de Pythia-70m generado con la marca de lista verde (clave y hash de la celda del laboratorio) y reescrito
 * en parte por Pythia-14m sin marca. El detector recalcula los colores y el z con el texto que ves.
 */
export default function GreenList() {
  const [gi, setGi] = useState(1);
  const [di, setDi] = useState(2);
  const [len, setLen] = useState(100);
  const [eps, setEps] = useState(0);
  const [manual, setManual] = useState<Set<number>>(new Set());
  const gamma = GAMMAS[gi];
  const delta = DELTAS[di];
  const seq = SEQS[keyOf(gamma, delta)];
  const n = len + 1;

  const edit = (i: number) => manual.has(i) || U[(i * 7 + 3) % U.length] < eps;
  const view = useMemo(() => evaluate(seq, gamma, n, edit), [seq, gamma, n, eps, manual]); // eslint-disable-line react-hooks/exhaustive-deps
  const p = normalTail(view.z);

  // z medio frente a la fracción reescrita, para los tres valores de delta y el gamma elegido
  const curves = useMemo(() => {
    return [1, 2, 4].map((d) => {
      const s = SEQS[keyOf(gamma, d)];
      const pts = EPS_GRID.map((e) => {
        let acc = 0;
        const reps = 8;
        for (let r = 0; r < reps; r++) acc += evaluate(s, gamma, n, (i) => U[(r * 120 + i) % U.length] < e).z;
        return [e, acc / reps] as [number, number];
      });
      return { d, pts };
    });
  }, [gamma, n]);
  const cross = (pts: [number, number][]) => pts.find((q) => q[1] < THRESH)?.[0];
  const mine = curves.find((c) => c.d === delta);
  const erase = mine ? cross(mine.pts) : undefined;
  // posiciones sorteadas o pulsadas cuyo token cambia de verdad (a veces el reescritor elige el mismo token)
  const edits = view.tokens.filter((t, i) => t !== seq.ids[i]).length;
  const toggle = (i: number) => {
    const s = new Set(manual);
    if (s.has(i)) s.delete(i);
    else s.add(i);
    setManual(s);
  };
  const reset = () => {
    setGi(1);
    setDi(2);
    setLen(100);
    setEps(0);
    setManual(new Set());
  };

  return (
    <Widget locale="en"
      layout="bottom"
      hint="Click on a token to replace it with the one that another model would have put without the watermark, or increase the fraction rewritten. Notice that changing a token can also change the color of the next one, because the green list depends on the previous token."
      onReset={reset}
      controls={
        <>
          <Segmented label="γ (green fraction)" value={String(gi)} onChange={(v) => setGi(Number(v))} options={GAMMAS.map((g, i) => ({ value: String(i), label: String(g) }))} />
          <Segmented label="δ (logit bias)" value={String(di)} onChange={(v) => setDi(Number(v))} options={DELTAS.map((d, i) => ({ value: String(i), label: d === 0 ? "0 (without a watermark)" : String(d) }))} />
          <Slider label="Tokens evaluated T" min={20} max={119} step={1} value={len} onChange={setLen} format={(v) => String(Math.round(v))} />
          <Slider label="Fraction of positions rewritten" min={0} max={1} step={0.05} value={eps} onChange={setEps} format={(v) => `${Math.round(v * 100)} %`} />
          <Button onClick={() => setManual(new Set())}>Remove my edits</Button>
        </>
      }
      readouts={
        <>
          <Readout label="Green tokens / evaluated" value={`${view.green} / ${view.T}`} />
          <Readout label="Green fraction (expected γ)" value={`${num(view.green / view.T, 2)} (${gamma})`} />
          <Readout label="z" value={num(view.z, 2)} emphasis color={view.z > THRESH ? 'var(--viz-3)' : 'var(--viz-8)'} />
          <Readout label="One-sided p-value" value={p < 1e-4 ? p.toExponential(1) : num(p, 4)} />
          <Readout label="Verdict with z > 4" value={view.z > THRESH ? 'watermarked' : "not conclusive"} />
        </>
      }
    >
      <div
        role="group"
        aria-label="Text with colors according to the green list"
        style={{ whiteSpace: 'pre-wrap', lineHeight: 1.9, fontFamily: 'var(--font-mono, monospace)', fontSize: '0.86em', border: '1px solid var(--rule, var(--ink-3))', borderRadius: 8, padding: '10px 12px', margin: 0 }}
      >
        <span style={{ color: 'var(--ink-3)' }}>{data.prompt}</span>
        {view.tokens.map((t, i) => {
          const edited = edit(i);
          const str = edited ? seq.altS[i] : seq.s[i];
          const bg = i === 0 ? 'transparent' : view.status[i] ? 'color-mix(in srgb, var(--viz-3) 38%, transparent)' : 'color-mix(in srgb, var(--viz-8) 26%, transparent)';
          return (
            <button
              key={i}
              type="button"
              onClick={() => toggle(i)}
              title={edited ? "rewritten (click to restore)" : "click to rewrite"}
              style={{ all: 'unset', cursor: 'pointer', background: bg, borderBottom: edited ? '2px dashed var(--ink-1, currentColor)' : '2px solid transparent', whiteSpace: 'pre-wrap', borderRadius: 3 }}
            >
              {str}
            </button>
          );
        })}
      </div>
      <p style={{ margin: '6px 0 10px', fontSize: '0.86em' }}>
        <span style={{ background: 'color-mix(in srgb, var(--viz-3) 38%, transparent)', padding: '0 4px', borderRadius: 3 }}>green</span>{' '}
        <span style={{ background: 'color-mix(in srgb, var(--viz-8) 26%, transparent)', padding: '0 4px', borderRadius: 3 }}>red</span> according to the detector. The first token only provides context. Dashed underline: rewritten position. Tokens that have truly changed: {edits} (sometimes the rewriter chooses the same token).
      </p>
      <LineChart
        height={230}
        series={[
          ...curves.map((c, i) => ({ name: `δ = ${c.d}`, points: c.pts, color: `var(--viz-${[1, 2, 5][i]})` })),
          { name: "threshold z = 4", points: [[0, THRESH], [1, THRESH]] as [number, number][], color: 'var(--ink-3)', dashed: true },
        ]}
        endDots={false}
        marker={eps}
        x={{ label: "fraction of positions rewritten", domain: [0, 1], format: (v) => `${Math.round(v * 100)} %` }}
        y={{ label: "Mean z of 8 rewrites", format: (v) => num(v, 0) }}
      />
      <p style={{ margin: '6px 0 0', fontSize: '0.9em' }}>
        {delta === 0
          ? "Without the mark (δ = 0) the z fluctuates around 0: it is the null hypothesis."
          : erase === undefined
            ? `With δ = ${delta} and γ = ${gamma}, mean z does not fall below 4 before 100% rewriting on this grid.`
            : `With δ = ${delta} and γ = ${gamma}, mean z falls below 4 after rewriting about ${Math.round(erase * 100)} % of positions (T = ${view.T}).`}{' '}
        The rewrites are the tokens that Pythia-14m, without a watermark, would have chosen in each position given the preceding watermarked text.
      </p>
    </Widget>
  );
}
