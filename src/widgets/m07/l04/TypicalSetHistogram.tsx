import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, Callout, RichText, useWidth, useNarrow } from '@/widgets/kit';
import { classLog2, costLine, h2, klBern, log2Binom, minSetLog2, num, optimalSets, px, seqLog2, typicalStats, typicalWindow } from './lib';

/*
  Interactivo 1 de m07-l04: «Dónde vive la probabilidad».
  Pregunta: ¿dónde está la masa de una moneda sesgada cuando se lanza n veces, y por qué la secuencia más probable no está ahí?
  Panel superior: P(K = k) para k = número de unos (barras o área según n); se sombrea el conjunto típico.
  Panel inferior: contar frente a pesar. La curva h₂(κ) es (1/n) log2 del NÚMERO de secuencias con fracción κ de unos; la recta
  c(κ) = −κ log p − (1−κ) log q es el COSTE por símbolo (−(1/n) log2 prob) de CADA una. Su diferencia c − h₂ = D(κ‖p) es el
  exponente (negativo) de la masa de la clase: la masa se concentra donde la recta es tangente a la curva (κ = p).
  La banda gris H ± ε recorta en la recta la ventana de secuencias típicas.
*/

const EMAX = Math.log10(2000);
const P0 = 0.1;

export default function TypicalSetHistogram({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [p, setP] = useState(P0);
  const [e, setE] = useState(2); // log10 n
  const [eps, setEps] = useState(0.1);
  const [probe, setProbe] = useState(0); // κ de la clase que se inspecciona
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const n = Math.max(1, Math.round(10 ** e));
  const q = 1 - p;
  const H = h2(p);
  const hi1 = p > 0.5; // la secuencia más probable es todo unos si p > 1/2

  const win = useMemo(() => typicalWindow(n, p, eps), [n, p, eps]);
  const ts = useMemo(() => typicalStats(n, p, eps), [n, p, eps]);
  const opt = useMemo(() => optimalSets(n, p), [n, p]);
  const minLog = useMemo(() => minSetLog2(opt, 0.1), [opt]);

  const mass = useMemo(() => Array.from({ length: n + 1 }, (_, k) => 2 ** classLog2(n, k, p)), [n, p]);
  const maxMass = mass.reduce((a, b) => Math.max(a, b), 0);

  // ---------- geometría ----------
  const m = { l: 46, r: 14 };
  const hA = narrow ? 120 : 150;
  const hB = narrow ? 150 : 190;
  const gapAB = 40;
  const topA = 12;
  const topB = topA + hA + gapAB;
  const Hsvg = topB + hB + 38;
  const plotW = w - m.l - m.r;
  const X = (kappa: number) => px(m.l + kappa * plotW);
  const YA = (v: number) => px(topA + hA * (1 - v / (maxMass * 1.1)));
  const yMaxB = Math.max(1.05, costLine(0, p), costLine(1, p)) * 1.04;
  const YB = (v: number) => px(topB + hB * (1 - v / yMaxB));

  const kp = Math.min(n, Math.max(0, Math.round(probe * n)));
  const kappa = kp / n;
  const inWin = !win.empty && kp >= win.kLo && kp <= win.kHi;

  // barras o área
  const useBars = n <= 80;
  const bw = Math.max(2, (plotW / n) * 0.78);
  const areaPath = (k0: number, k1: number) => {
    if (k1 < k0) return '';
    let d = `M${X(k0 / n)},${YA(0)}`;
    for (let k = k0; k <= k1; k++) d += `L${X(k / n)},${YA(mass[k])}`;
    return d + `L${X(k1 / n)},${YA(0)}Z`;
  };

  const hCurve = (() => {
    let d = '';
    for (let i = 0; i <= 200; i++) {
      const kk = i / 200;
      d += `${i === 0 ? 'M' : 'L'}${X(kk)},${YB(h2(kk))}`;
    }
    return d;
  })();

  const modeK = hi1 ? n : 0;
  const modeKappa = hi1 ? 1 : 0;
  const lMode = seqLog2(n, modeK, p); // log2 prob de la secuencia más probable
  const lTyp = -n * H; // log2 prob de una secuencia típica «media»

  const lClassSize = log2Binom(n, kp);
  const lSeq = seqLog2(n, kp, p);
  const lMass = lClassSize + lSeq;

  const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };
  const halo = { paintOrder: 'stroke' as const, stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' as const };

  const reset = () => {
    setP(P0);
    setE(2);
    setEps(0.1);
    setProbe(0);
  };

  const note = (() => {
    if (Math.abs(p - 0.5) < 0.005) return { tone: 'warn' as const, text: en ? 'With $p = 1/2$ all sequences are equally likely: there is no unique most likely sequence or sloping line, and the whole space is typical.' : 'Con $p = 1/2$ todas las secuencias son igual de probables: no hay secuencia «más probable» ni recta inclinada, y todo el espacio es típico.' };
    if (win.empty) return { tone: 'warn' as const, text: en ? 'At this $n$ and $\\varepsilon$ no class fits in the window: the typical set is empty. Increase $n$ or $\\varepsilon$.' : 'Con este $n$ y $\\varepsilon$ ninguna clase cabe en la ventana: el conjunto típico está vacío. Sube $n$ o $\\varepsilon$.' };
    if (n < 40) return { tone: 'info' as const, text: en ? 'For small $n$, mass is spread out and the typical window captures little. Concentration is asymptotic: increase $n$.' : 'Con $n$ pequeño la masa está repartida y la ventana típica captura poca. La concentración es un fenómeno asintótico: sube $n$.' };
    if (ts.prob > 0.99 && lMode > lTyp + 1) return { tone: 'good' as const, text: en ? `The typical window retains ${num(100 * ts.prob, 1)}% of the mass. The most likely sequence is $2^{${num(lMode - lTyp, 1)}}$ times likelier than a typical one, but there are $2^{${num(ts.log2Size, 1)}}$ typical sequences and only one most likely sequence.` : `La ventana típica retiene el ${num(100 * ts.prob, 1)} % de la masa. La secuencia más probable lo es $2^{${num(lMode - lTyp, 1)}}$ veces más que una típica, pero hay $2^{${num(ts.log2Size, 1)}}$ típicas y ella está sola.` };
    return { tone: 'info' as const, text: en ? 'Move the inspected class from $\\kappa = 0$ to $\\kappa = p$: the individual sequence goes from most likely to one among $2^{nH}$.' : 'Mueve la clase inspeccionada de $\\kappa = 0$ a $\\kappa = p$: la secuencia individual pasa de ser la más probable a ser una entre $2^{nH}$.' };
  })();

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? 'Increase $n$ and watch the peak sharpen. Move the inspected class from $\\kappa = 0$ (the most likely sequence) to $\\kappa = p$.' : 'Sube $n$ y mira cómo se afila el pico. Arrastra la clase inspeccionada desde $\\kappa = 0$ (la secuencia más probable) hasta $\\kappa = p$.'}
      controls={
        <>
          <Slider label={en ? 'Bias $p = \\Pr(1)$' : 'Sesgo $p = \\Pr(1)$'} value={p} min={0.05} max={0.95} step={0.01} onChange={setP} color="var(--viz-1)" />
          <Slider label={en ? 'Length $n$' : 'Longitud $n$'} value={e} min={0} max={EMAX} step={0.01} onChange={setE} format={() => String(n)} />
          <Slider label={en ? 'Tolerance $\\varepsilon$ (bits)' : 'Tolerancia $\\varepsilon$ (bits)'} value={eps} min={0.02} max={0.5} step={0.01} onChange={setEps} color="var(--viz-3)" />
          <Slider label={en ? 'Inspected class $\\kappa$' : 'Clase $\\kappa$ inspeccionada'} value={probe} min={0} max={1} step={0.005} onChange={setProbe} color="var(--viz-5)" format={() => num(kappa, 3)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Typical-set mass $\\Pr(A_\\varepsilon)$' : 'Masa del conjunto típico $\\Pr(A_\\varepsilon)$'} value={num(ts.prob, 4)} emphasis color="var(--viz-3)" />
          <Readout label="$\frac{1}{n}\log_2\abs{A_\varepsilon}$" value={ts.empty ? (en ? 'n/a' : 'n/d') : num(ts.log2Size / n, 3)} />
          <Readout label={en ? '$\\frac{1}{n}\\log_2$ of minimum with prob. $\\ge 0.9$' : '$\\frac{1}{n}\\log_2$ del mínimo con prob. $\\ge 0.9$'} value={num(minLog / n, 3)} />
          <Readout label="$h_2(p)$" value={num(H, 3)} color="var(--viz-1)" />
          <Readout label={hi1 ? (en ? 'Most likely sequence (all 1)' : 'Secuencia más probable (todo 1)') : (en ? 'Most likely sequence (all 0)' : 'Secuencia más probable (todo 0)')} value={`2^{${num(lMode, 1)}}`} tex />
          <Readout label={en ? 'Typical sequence' : 'Secuencia típica'} value={`2^{${num(lTyp, 1)}}`} tex />
          <Readout label={`${en ? 'Class' : 'Clase'} $\\kappa = ${num(kappa, 3)}$: ${en ? 'sequences' : 'secuencias'}`} value={`2^{${num(lClassSize, 1)}}`} tex />
          <Readout label={en ? 'Inspected class: total mass' : 'Clase inspeccionada: masa total'} value={`2^{${num(lMass, 1)}}`} tex color="var(--viz-5)" />
          <Readout label={en ? 'Is it typical?' : '¿Es típica?'} value={inWin ? (en ? 'yes' : 'sí') : 'no'} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
          <RichText text={en ? `Weigh: mass $\\Pr(K = k)$ of each class (number $k$ of ones), $n = ${n}$` : `Pesar: masa $\\Pr(K = k)$ de cada clase (número $k$ de unos), $n = ${n}$`} />
        </div>
        <svg width={w} height={Hsvg} role="img" aria-label={en ? 'Mass of each class and comparison between sequence count and cost per symbol' : 'Masa de cada clase y comparación entre el número de secuencias y su coste por símbolo'} style={{ display: 'block', maxWidth: '100%' }}>
          {/* ventana típica en ambos paneles */}
          {!win.empty && (
            <>
              <rect x={X(win.kLo / n) - (useBars ? bw / 2 : 0)} y={topA} width={Math.max(2, px(X(win.kHi / n) - X(win.kLo / n) + (useBars ? bw : 0)))} height={hA} fill="var(--viz-3)" opacity={0.14} />
              <rect x={X(win.kLo / n) - (useBars ? bw / 2 : 0)} y={topB} width={Math.max(2, px(X(win.kHi / n) - X(win.kLo / n) + (useBars ? bw : 0)))} height={hB} fill="var(--viz-3)" opacity={0.14} />
            </>
          )}

          {/* ---------- panel A ---------- */}
          <line x1={m.l} x2={w - m.r} y1={YA(0)} y2={YA(0)} stroke="var(--viz-axis)" strokeWidth={1.5} />
          <line x1={m.l} x2={m.l} y1={topA} y2={YA(0)} stroke="var(--viz-grid)" strokeWidth={1} />
          <text x={m.l - 6} y={YA(maxMass)} textAnchor="end" dominantBaseline="middle" style={txt}>
            {num(maxMass, maxMass < 0.1 ? 3 : 2)}
          </text>
          <text x={m.l - 6} y={YA(0)} textAnchor="end" dominantBaseline="middle" style={txt}>
            0
          </text>
          {useBars ? (
            mass.map((v, k) => {
              const typical = !win.empty && k >= win.kLo && k <= win.kHi;
              return <rect key={k} x={px(X(k / n) - bw / 2)} y={YA(v)} width={px(bw)} height={Math.max(0, px(YA(0) - YA(v)))} fill={typical ? 'var(--viz-3)' : 'var(--viz-1)'} opacity={typical ? 0.9 : 0.55} />;
            })
          ) : (
            <>
              <path d={areaPath(0, n)} fill="var(--viz-1)" opacity={0.45} />
              {!win.empty && <path d={areaPath(win.kLo, win.kHi)} fill="var(--viz-3)" opacity={0.9} />}
            </>
          )}
          <line x1={X(p)} x2={X(p)} y1={topA} y2={YA(0)} stroke="var(--ink-2)" strokeWidth={1.25} strokeDasharray="4 4" />
          <text x={X(p) + (p > 0.8 ? -5 : 5)} y={topA + 10} textAnchor={p > 0.8 ? 'end' : 'start'} style={{ ...txt, fill: 'var(--ink-2)', fontWeight: 600, ...halo }}>
            κ = p
          </text>
          {/* secuencia más probable: la clase es una sola secuencia, su masa es 2^lMode */}
          <text x={X(modeKappa) + (hi1 ? -4 : 4)} y={YA(0) - 6} textAnchor={hi1 ? 'end' : 'start'} style={{ ...txt, fill: 'var(--viz-8)', fontWeight: 600, ...halo }}>
            {hi1 ? (en ? 'all 1' : 'todo 1') : (en ? 'all 0' : 'todo 0')}
          </text>
          <line x1={X(kappa)} x2={X(kappa)} y1={topA} y2={topB + hB} stroke="var(--viz-5)" strokeWidth={1.5} strokeDasharray="2 3" />

          {/* ---------- panel B ---------- */}
          <text x={m.l} y={topB - 24} style={{ font: '600 0.78rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? 'Counting versus weighing, in bits per symbol' : 'Contar frente a pesar, en bits por símbolo'}
          </text>
          {[0, 1, 2, 3, 4].filter((v) => v <= yMaxB).map((v) => (
            <g key={v}>
              <line x1={m.l} x2={w - m.r} y1={YB(v)} y2={YB(v)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={m.l - 6} y={YB(v)} textAnchor="end" dominantBaseline="middle" style={txt}>
                {v}
              </text>
            </g>
          ))}
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <text key={v} x={X(v)} y={topB + hB + 15} textAnchor="middle" style={txt}>
              {v}
            </text>
          ))}
          <text x={w - m.r} y={Hsvg - 4} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            {en ? 'κ = k/n, fraction of ones' : 'κ = k/n, fracción de unos'}
          </text>
          {/* banda H ± ε */}
          <rect x={m.l} y={YB(Math.min(yMaxB, H + eps))} width={plotW} height={Math.max(0, px(YB(Math.max(0, H - eps)) - YB(Math.min(yMaxB, H + eps))))} fill="var(--ink-3)" opacity={0.13} />
          <line x1={m.l} x2={w - m.r} y1={YB(H)} y2={YB(H)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="5 4" />
          <text x={w - m.r - 4} y={YB(H) - 5} textAnchor="end" style={{ ...txt, fill: 'var(--ink-2)', ...halo }}>
            H ± ε
          </text>
          <path d={hCurve} fill="none" stroke="var(--viz-1)" strokeWidth={2.5} strokeLinecap="round" />
          <line x1={X(0)} y1={YB(costLine(0, p))} x2={X(1)} y2={YB(costLine(1, p))} stroke="var(--viz-2)" strokeWidth={2.5} />
          {/* el punto de tangencia */}
          <circle cx={X(p)} cy={YB(H)} r={5} fill="var(--viz-surface)" stroke="var(--ink)" strokeWidth={2} />
          {/* secuencia más probable: menor coste, pero una sola */}
          <circle cx={X(modeKappa)} cy={YB(costLine(modeKappa, p))} r={4.5} fill="var(--viz-8)" />
          {Math.abs(kappa - modeKappa) > 0.2 && (
            <text x={X(modeKappa) + (hi1 ? -8 : 8)} y={YB(costLine(modeKappa, p)) - 8} textAnchor={hi1 ? 'end' : 'start'} style={{ ...txt, fill: 'var(--viz-8)', fontWeight: 600, ...halo }}>
              {en ? 'most likely' : 'la más probable'}
            </text>
          )}
          {/* hueco D(κ‖p) en la clase inspeccionada */}
          <line x1={X(kappa)} x2={X(kappa)} y1={YB(h2(kappa))} y2={YB(costLine(kappa, p))} stroke="var(--viz-5)" strokeWidth={3} />
          <circle cx={X(kappa)} cy={YB(h2(kappa))} r={3.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          <circle cx={X(kappa)} cy={YB(costLine(kappa, p))} r={3.5} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          <text
            x={X(kappa) + (kappa > 0.6 ? -8 : 8)}
            y={Math.abs(kappa - modeKappa) < 0.05 ? YB(costLine(kappa, p)) - 24 : YB((h2(kappa) + costLine(kappa, p)) / 2) + 4}
            textAnchor={kappa > 0.6 ? 'end' : 'start'}
            style={{ ...txt, fill: 'var(--viz-5)', fontWeight: 700, ...halo }}
          >
            {`D = ${num(klBern(kappa, p), 2)}`}
          </text>
        </svg>
        <Legend
          items={[
            { label: en ? '$\\frac{1}{n}\\log_2$ (class sequence count) $\\approx h_2(\\kappa)$' : '$\\frac{1}{n}\\log_2$ (nº de secuencias de la clase) $\\approx h_2(\\kappa)$', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'cost per symbol of each, $-\\frac{1}{n}\\log_2 p(x^n)$' : 'coste por símbolo de cada una, $-\\frac{1}{n}\\log_2 p(x^n)$', color: 'var(--viz-2)', kind: 'line' },
            { label: en ? 'typical window' : 'ventana típica', color: 'var(--viz-3)', kind: 'area' },
            { label: en ? 'gap $D(\\kappa\\|p)$ for inspected class' : 'hueco $D(\\kappa\\|p)$ de la clase inspeccionada', color: 'var(--viz-5)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
