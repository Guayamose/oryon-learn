import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Slider, Segmented, Select, Button, Readout, Legend, Callout, RichText, useWidth, useNarrow, rng } from '@/widgets/kit';
import { chain2, chainRing, entBits, log2, markovRate, num, px, stationary } from './lib';

/*
  Interactivo 3 de m07-l04: «Tasa de entropía de una cadena de Markov».
  Pregunta: ¿cuánto cuesta por símbolo describir una cadena de Markov, y qué se pierde al ignorar el orden?
  Diagrama de transición (el grosor de cada flecha es la probabilidad, el tamaño del nodo es la probabilidad estacionaria),
  barras que comparan log2 k, la entropía marginal H(X₁) y la tasa Σ μ_i H(P_i·) descompuesta por estado, y una secuencia
  muestreada. Estado inicial: marginal uniforme pero cadena casi determinista.
*/

type PresetKey = 'quasi' | 'iid' | 'ex' | 'disguised' | 'ring' | 'cycle' | 'custom';
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)'];

const PRESETS: Record<Exclude<PresetKey, 'custom'>, { label: string; k: 2 | 3; a: number; b: number; s: number[]; r: number[] }> = {
  quasi: { label: 'Casi determinista', k: 2, a: 0.05, b: 0.05, s: [0.9, 0.9, 0.9], r: [0.5, 0.5, 0.5] },
  iid: { label: 'Moneda justa', k: 2, a: 0.5, b: 0.5, s: [0.9, 0.9, 0.9], r: [0.5, 0.5, 0.5] },
  ex: { label: 'Asimétrica 0.1 y 0.3', k: 2, a: 0.1, b: 0.3, s: [0.9, 0.9, 0.9], r: [0.5, 0.5, 0.5] },
  disguised: { label: 'i.i.d. disfrazada', k: 2, a: 0.2, b: 0.8, s: [0.9, 0.9, 0.9], r: [0.5, 0.5, 0.5] },
  ring: { label: '3 estados, quietos', k: 3, a: 0.1, b: 0.1, s: [0.9, 0.9, 0.9], r: [0.5, 0.5, 0.5] },
  cycle: { label: '3 estados, en ciclo', k: 3, a: 0.1, b: 0.1, s: [0.04, 0.04, 0.04], r: [0.95, 0.95, 0.95] },
};

export default function MarkovEntropyRate({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PresetKey>('quasi');
  const [k, setK] = useState<2 | 3>(2);
  const [a, setA] = useState(0.05);
  const [b, setB] = useState(0.05);
  const [s, setS] = useState<number[]>([0.9, 0.9, 0.9]);
  const [r, setR] = useState<number[]>([0.5, 0.5, 0.5]);
  const [seed, setSeed] = useState(5);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const P = useMemo(() => (k === 2 ? chain2(a, b) : chainRing(s, r)), [k, a, b, s, r]);
  const mu = useMemo(() => stationary(P), [P]);
  const Hmarg = entBits(mu);
  const rate = markovRate(P, mu);
  const parts = P.map((row, i) => mu[i] * entBits(row));
  const logk = log2(k);

  // secuencia muestreada
  const NS = 100;
  const seq = useMemo(() => {
    const g = rng(seed * 7919 + 3);
    const pick = (row: number[]) => {
      const u = g.uniform();
      let c = 0;
      for (let j = 0; j < row.length; j++) {
        c += row[j];
        if (u < c) return j;
      }
      return row.length - 1;
    };
    const out: number[] = [pick(mu)];
    for (let t = 1; t < NS; t++) out.push(pick(P[out[t - 1]]));
    return out;
  }, [P, mu, seed]);
  const changes = seq.reduce((acc, x, i) => (i > 0 && x !== seq[i - 1] ? acc + 1 : acc), 0);

  const setPresetValues = (key: PresetKey) => {
    setPreset(key);
    if (key === 'custom') return;
    const q = PRESETS[key];
    setK(q.k);
    setA(q.a);
    setB(q.b);
    setS(q.s);
    setR(q.r);
  };
  const edit = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPreset('custom');
  };
  const setAt = (arr: number[], i: number, v: number) => arr.map((x, j) => (j === i ? v : x));

  // ---------- diagrama ----------
  const hD = narrow ? 230 : 270;
  const cx = w / 2;
  const cy = hD / 2 + (k === 3 ? 26 : 2);
  const rr = k === 2 ? Math.max(72, Math.min(w * 0.24, 130)) : Math.min(hD * 0.32, w * 0.3);
  const centers: [number, number][] =
    k === 2
      ? [
          [cx - rr, cy],
          [cx + rr, cy],
        ]
      : [0, 1, 2].map((i) => {
          const ang = (-90 + 120 * i) * (Math.PI / 180);
          return [cx + rr * Math.cos(ang), cy + rr * Math.sin(ang) + 4] as [number, number];
        });
  const nodeR = (i: number) => 14 + 17 * Math.sqrt(mu[i]);
  const unit = (dx: number, dy: number): [number, number] => {
    const l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  };

  const edges: ReactNode[] = [];
  const labels: ReactNode[] = [];
  const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };
  const halo = { paintOrder: 'stroke' as const, stroke: 'var(--viz-surface)', strokeWidth: 3.5, strokeLinejoin: 'round' as const };
  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) {
      const pij = P[i][j];
      if (pij < 0.004) continue;
      const wd = 1 + 7 * pij;
      if (i === j) {
        const [dx, dy] = k === 2 ? [i === 0 ? -1 : 1, 0] : unit(centers[i][0] - cx, centers[i][1] - cy);
        const lr = 12;
        const lc: [number, number] = [centers[i][0] + dx * (nodeR(i) + lr - 2), centers[i][1] + dy * (nodeR(i) + lr - 2)];
        edges.push(<circle key={`s${i}`} cx={px(lc[0])} cy={px(lc[1])} r={lr} fill="none" stroke={COLORS[i]} strokeWidth={px(wd)} opacity={0.85} />);
        labels.push(
          <text key={`ls${i}`} x={px(centers[i][0] + dx * (nodeR(i) + 2 * lr + 12))} y={px(centers[i][1] + dy * (nodeR(i) + 2 * lr + 12) + 4)} textAnchor="middle" style={{ ...txt, fill: 'var(--ink-2)', fontWeight: 600, ...halo }}>
            {num(pij, 2)}
          </text>,
        );
        continue;
      }
      const [x0, y0] = centers[i];
      const [x1, y1] = centers[j];
      const [ux, uy] = unit(x1 - x0, y1 - y0);
      const len = Math.hypot(x1 - x0, y1 - y0);
      const off = k === 2 ? Math.min(0.2 * len, 38) : Math.min(0.17 * len, 30);
      const ctrl: [number, number] = [(x0 + x1) / 2 - uy * off, (y0 + y1) / 2 + ux * off];
      const [sx, sy] = unit(ctrl[0] - x0, ctrl[1] - y0);
      const [tx, ty] = unit(ctrl[0] - x1, ctrl[1] - y1);
      const p0: [number, number] = [x0 + sx * (nodeR(i) + 2), y0 + sy * (nodeR(i) + 2)];
      const p2: [number, number] = [x1 + tx * (nodeR(j) + 8), y1 + ty * (nodeR(j) + 8)];
      const [dx, dy] = unit(p2[0] - ctrl[0], p2[1] - ctrl[1]);
      const head = `${px(p2[0])},${px(p2[1])} ${px(p2[0] - dx * 9 - dy * 4.5)},${px(p2[1] - dy * 9 + dx * 4.5)} ${px(p2[0] - dx * 9 + dy * 4.5)},${px(p2[1] - dy * 9 - dx * 4.5)}`;
      edges.push(
        <g key={`e${i}-${j}`}>
          <path d={`M${px(p0[0])},${px(p0[1])}Q${px(ctrl[0])},${px(ctrl[1])} ${px(p2[0] - dx * 4)},${px(p2[1] - dy * 4)}`} fill="none" stroke={COLORS[i]} strokeWidth={px(wd)} opacity={0.85} />
          <polygon points={head} fill={COLORS[i]} opacity={0.95} />
        </g>,
      );
      const mid: [number, number] = [0.25 * p0[0] + 0.5 * ctrl[0] + 0.25 * p2[0], 0.25 * p0[1] + 0.5 * ctrl[1] + 0.25 * p2[1]];
      labels.push(
        <text key={`l${i}-${j}`} x={px(mid[0] + (ctrl[0] - (x0 + x1) / 2) * 0.45)} y={px(mid[1] + (ctrl[1] - (y0 + y1) / 2) * 0.45 + 4)} textAnchor="middle" style={{ ...txt, fill: 'var(--ink-2)', fontWeight: 600, ...halo }}>
          {num(pij, 2)}
        </text>,
      );
    }
  }

  // ---------- barras ----------
  const hBars = 118;
  const bl = narrow ? 106 : 150;
  const bx = (v: number) => px(bl + (v / logk) * (w - bl - 54));
  const barRows: { label: string; v: number; kind: 'max' | 'marg' | 'rate' }[] = [
    { label: en ? 'log₂ k (bound)' : 'log₂ k (cota)', v: logk, kind: 'max' },
    { label: narrow ? 'H(X₁)' : 'marginal H(X₁)', v: Hmarg, kind: 'marg' },
    { label: narrow ? (en ? 'rate' : 'tasa') : (en ? 'entropy rate' : 'tasa de entropía'), v: rate, kind: 'rate' },
  ];

  // ---------- secuencia ----------
  const hSeq = 64;
  const cols = 50;
  const cw = (w - 20) / cols;

  const gap = Hmarg - rate;
  const note = (() => {
    if (gap > 0.05) return { tone: 'warn' as const, text: en ? `A compressor treating symbols separately pays $${num(Hmarg, 3)}$ bits; one using the previous state pays $${num(rate, 3)}$. Memory is worth $${num(gap, 3)}$ bits per symbol (${num((100 * gap) / Hmarg, 0)}%).` : `Un compresor que mire cada símbolo por separado paga $${num(Hmarg, 3)}$ bits; uno que use el estado anterior paga $${num(rate, 3)}$. La memoria vale $${num(gap, 3)}$ bits por símbolo (${num((100 * gap) / Hmarg, 0)} %).` };
    if (Math.abs(gap) <= 0.005) return { tone: 'info' as const, text: en ? 'Marginal entropy and rate agree: the matrix rows are (almost) equal and the previous state adds nothing. This source is memoryless.' : 'La entropía marginal y la tasa coinciden: las filas de la matriz son (casi) iguales y el estado anterior no aporta nada. Es una fuente sin memoria.' };
    return { tone: 'info' as const, text: en ? 'Little memory: the rate lies slightly below marginal entropy.' : 'Poca memoria: la tasa queda un poco por debajo de la entropía marginal.' };
  })();

  const reset = () => {
    setPresetValues('quasi');
    setSeed(5);
  };

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? 'Choose an example or move the sliders. Find a chain with uniform marginal and nearly zero rate, and another where rate matches marginal entropy.' : 'Elige un ejemplo o mueve los deslizadores. Busca una cadena con marginal uniforme y tasa casi nula, y otra donde la tasa coincida con la marginal.'}
      controls={
        <>
          <Select label={en ? 'Example' : 'Ejemplo'} value={preset} options={[...(Object.keys(PRESETS) as Exclude<PresetKey, 'custom'>[]).map((key) => ({ value: key as PresetKey, label: en ? ({ quasi: 'Nearly deterministic', iid: 'Fair coin', ex: 'Asymmetric 0.1 and 0.3', disguised: 'Disguised i.i.d.', ring: '3 states, mostly staying', cycle: '3 states, cycling' } as const)[key] : PRESETS[key].label })), { value: 'custom' as PresetKey, label: en ? 'Custom' : 'Personalizada' }]} onChange={setPresetValues} />
          <Segmented
            label={en ? 'States' : 'Estados'}
            value={String(k) as '2' | '3'}
            onChange={(v) => {
              setK(Number(v) as 2 | 3);
              setPreset('custom');
            }}
            options={[
              { value: '2', label: '2' },
              { value: '3', label: '3' },
            ]}
          />
          {k === 2 ? (
            <>
              <Slider label="$a = P(1 \mid 0)$" value={a} min={0.01} max={0.99} step={0.01} onChange={edit(setA)} color={COLORS[0]} />
              <Slider label="$b = P(0 \mid 1)$" value={b} min={0.01} max={0.99} step={0.01} onChange={edit(setB)} color={COLORS[1]} />
            </>
          ) : (
            [0, 1, 2].map((i) => (
              <div key={i} style={{ display: 'grid', gap: '0.25rem' }}>
                <Slider label={en ? `State ${i}: stays` : `Estado ${i}: se queda`} value={s[i]} min={0.01} max={0.99} step={0.01} onChange={(v) => edit(setS)(setAt(s, i, v))} color={COLORS[i]} />
                <Slider label={en ? `State ${i}: goes to ${(i + 1) % 3} (rest to ${(i + 2) % 3})` : `Estado ${i}: va al ${(i + 1) % 3} (resto al ${(i + 2) % 3})`} value={r[i]} min={0} max={1} step={0.01} onChange={(v) => edit(setR)(setAt(r, i, v))} color={COLORS[i]} />
              </div>
            ))
          )}
          <Button onClick={() => setSeed((x) => x + 1)}>{en ? 'New sequence' : 'Nueva secuencia'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Stationary $\\mu$' : 'Estacionaria $\\mu$'} value={`(${mu.map((x) => num(x, k === 2 ? 3 : 2)).join(', ')})`} />
          <Readout label="Marginal $\Ent(X_1)$" value={`${num(Hmarg, 3)} bits`} color="var(--viz-8)" />
          <Readout label={en ? 'Rate $\\sum_i \\mu_i \\Ent(P_{i\\cdot})$' : 'Tasa $\\sum_i \\mu_i \\Ent(P_{i\\cdot})$'} value={`${num(rate, 3)} bits`} emphasis color="var(--ink)" />
          <Readout label={en ? 'Value of memory' : 'Lo que vale la memoria'} value={`${num(gap, 3)} bits`} />
          <Readout label={en ? 'Ideal size relative to raw' : 'Tamaño ideal respecto al bruto'} value={`${num((100 * rate) / logk, 1)} %`} />
          <Readout label={en ? 'State changes in sample' : 'Cambios de estado en la muestra'} value={`${changes} ${en ? 'of' : 'de'} ${NS - 1}`} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
          <RichText text={en ? 'Transition diagram: arrow thickness = $P_{ij}$, node size = $\\mu_i$' : 'Diagrama de transición: grosor de flecha = $P_{ij}$, tamaño de nodo = $\\mu_i$'} />
        </div>
        <svg width={w} height={hD} role="img" aria-label={en ? 'Markov chain transition diagram' : 'Diagrama de transición de la cadena de Markov'} style={{ display: 'block', maxWidth: '100%' }}>
          {edges}
          {centers.map(([x, y], i) => (
            <g key={i}>
              <circle cx={px(x)} cy={px(y)} r={px(nodeR(i))} fill="var(--viz-surface)" stroke={COLORS[i]} strokeWidth={2.5} />
              <circle cx={px(x)} cy={px(y)} r={px(nodeR(i))} fill={COLORS[i]} opacity={0.18} />
              <text x={px(x)} y={px(y) - 2} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 15, fontWeight: 700, fill: 'var(--ink)' }}>
                {i}
              </text>
              <text x={px(x)} y={px(y) + 12} textAnchor="middle" style={{ ...txt, fontSize: 10.5 }}>
                μ={num(mu[i], 2)}
              </text>
            </g>
          ))}
          {labels}
        </svg>

        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.3rem 0 0.1rem 0.25rem' }}>{en ? 'Bits per symbol' : 'Bits por símbolo'}</div>
        <svg width={w} height={hBars} role="img" aria-label={en ? 'Comparison of maximum, marginal entropy, and entropy rate' : 'Comparación entre el máximo, la entropía marginal y la tasa de entropía'} style={{ display: 'block', maxWidth: '100%' }}>
          {barRows.map((row, idx) => {
            const y = 8 + idx * 36;
            return (
              <g key={row.kind}>
                <text x={bl - 8} y={y + 14} textAnchor="end" style={{ ...txt, fill: 'var(--ink-2)', fontWeight: 600 }}>
                  {row.label}
                </text>
                {row.kind === 'rate' ? (
                  (() => {
                    let acc = 0;
                    return parts.map((v, i) => {
                      const x0 = bx(acc);
                      acc += v;
                      return <rect key={i} x={x0} y={y} width={Math.max(0, px(bx(acc) - x0))} height={22} fill={COLORS[i]} opacity={0.9} />;
                    });
                  })()
                ) : (
                  <rect x={bl} y={y} width={Math.max(0, px(bx(row.v) - bl))} height={22} fill={row.kind === 'max' ? 'var(--viz-grid)' : 'var(--viz-8)'} opacity={row.kind === 'max' ? 1 : 0.85} />
                )}
                <text x={px(bx(row.v) + 6)} y={y + 15} style={{ ...txt, fill: 'var(--ink)', fontWeight: 600 }}>
                  {num(row.v, 3)}
                </text>
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? 'state 0 contribution $\\mu_i \\Ent(P_{i\\cdot})$' : 'contribución $\\mu_i \\Ent(P_{i\\cdot})$ del estado 0', color: COLORS[0], kind: 'area' },
            { label: en ? 'from state 1' : 'del estado 1', color: COLORS[1], kind: 'area' },
            ...(k === 3 ? [{ label: en ? 'from state 2' : 'del estado 2', color: COLORS[2], kind: 'area' as const }] : []),
          ]}
        />

        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.35rem 0 0.1rem 0.25rem' }}>{en ? `A sequence of ${NS} symbols from the chain` : `Una secuencia de ${NS} símbolos de la cadena`}</div>
        <svg width={w} height={hSeq} role="img" aria-label={en ? 'Sampled Markov chain sequence' : 'Secuencia muestreada de la cadena de Markov'} style={{ display: 'block', maxWidth: '100%' }}>
          {seq.map((x, t) => {
            const row = Math.floor(t / cols);
            const col = t % cols;
            return <rect key={t} x={px(10 + col * cw)} y={4 + row * 28} width={px(Math.max(1, cw - 1.5))} height={24} rx={2} fill={COLORS[x]} opacity={0.9} />;
          })}
        </svg>
      </div>
    </Widget>
  );
}
