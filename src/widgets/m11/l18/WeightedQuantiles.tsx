import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend, rng } from '@/widgets/kit';
import { useNarrow, useWidth, num, Frame, SvgText, scaleOf, linearTicks, panelTitle, pathOf, sigmoid, splitGain } from './lib';

/*
  Interactivo 3 de m11-l18: candidatos por cuantiles simples frente a ponderados por la hessiana.
  Pregunta: ¿dónde pone XGBoost los umbrales candidatos de la búsqueda aproximada y por qué pondera con h?
  Modelo explícito: 600 valores x_i ~ Exponencial(1) (rng(11)); el modelo actual tiene margen F(x) = 2.5(x − 2),
  y las etiquetas salen de un margen verdadero F(x) + 1.5·[x > 2.3], así que queda algo que aprender justo en la zona
  donde el modelo duda. Con pérdida logística, h_i = p_i(1 − p_i) es máxima donde p ≈ 0.5 (x ≈ 2), donde hay pocos
  datos. Los candidatos simples reparten el número de muestras en q trozos iguales; los ponderados reparten la
  hessiana (la función de rango r_k del artículo). Se compara la mejor ganancia (λ = 1) que permite cada conjunto de
  candidatos con la de la búsqueda exacta.
*/

const NPTS = 600;
const LAM = 1;
const XMAX = 6;

function build() {
  const r = rng(11);
  const x: number[] = [];
  for (let i = 0; i < NPTS; i++) x.push(-Math.log(1 - r.uniform()));
  const y = x.map((xi) => (r.uniform() < sigmoid(2.5 * (xi - 2) + (xi > 2.3 ? 1.5 : 0)) ? 1 : 0));
  const o = x.map((_, i) => i).sort((a, b) => x[a] - x[b]);
  const xs = o.map((i) => x[i]);
  const ys = o.map((i) => y[i]);
  const p = xs.map((xi) => sigmoid(2.5 * (xi - 2)));
  const g = p.map((pi, i) => pi - ys[i]);
  const h = p.map((pi) => pi * (1 - pi));
  const cg: number[] = [];
  const ch: number[] = [];
  let a = 0;
  let b = 0;
  for (let i = 0; i < NPTS; i++) {
    a += g[i];
    b += h[i];
    cg.push(a);
    ch.push(b);
  }
  return { xs, ys, p, g, h, cg, ch, G: a, H: b };
}
const D = build();

/** Ganancia del corte «x < c» (sobre los datos ordenados). */
function gainAt(c: number) {
  let lo = 0;
  let hi = NPTS;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (D.xs[m] < c) lo = m + 1;
    else hi = m;
  }
  if (lo === 0 || lo === NPTS) return 0;
  const GL = D.cg[lo - 1];
  const HL = D.ch[lo - 1];
  return splitGain(GL, HL, D.G - GL, D.H - HL, LAM);
}
const EXACT = (() => {
  let best = 0;
  let at = 0;
  for (let i = 0; i < NPTS - 1; i++) {
    const c = (D.xs[i] + D.xs[i + 1]) / 2;
    const v = gainAt(c);
    if (v > best) {
      best = v;
      at = c;
    }
  }
  return { best, at };
})();

/** Umbrales que reparten la masa (de h o de 1) en q trozos casi iguales: el primer x con rango ≥ j/q, desplazado uno. */
function candidates(q: number, weighted: boolean) {
  const w = weighted ? D.h : D.xs.map(() => 1);
  const tot = w.reduce((s, v) => s + v, 0);
  const out: number[] = [];
  let acc = 0;
  let j = 1;
  for (let i = 0; i < NPTS && j < q; i++) {
    acc += w[i];
    while (j < q && acc / tot >= j / q) {
      const c = D.xs[Math.min(i + 1, NPTS - 1)];
      if (!out.length || c > out[out.length - 1]) out.push(c);
      j++;
    }
  }
  return out;
}

type Show = 'both' | 'plain' | 'weighted';

export default function WeightedQuantiles({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, wpx] = useWidth<HTMLDivElement>(640, 260);
  const [q, setQ] = useState(8);
  const [show, setShow] = useState<Show>('both');

  const cs = useMemo(() => candidates(q, false), [q]);
  const cw = useMemo(() => candidates(q, true), [q]);
  const bestOf = (c: number[]) => c.reduce((m, v) => Math.max(m, gainAt(v)), 0);
  const gS = bestOf(cs);
  const gW = bestOf(cw);
  const inBand = (c: number[]) => c.filter((v) => {
    const pv = sigmoid(2.5 * (v - 2));
    return pv > 0.1 && pv < 0.9;
  }).length;

  // histogramas: fracción de muestras y fracción de hessiana por intervalo
  const NB = narrow ? 24 : 36;
  const bw = XMAX / NB;
  const hist = useMemo(() => {
    const cnt = Array(NB).fill(0);
    const hm = Array(NB).fill(0);
    D.xs.forEach((x, i) => {
      const b = Math.min(NB - 1, Math.floor(x / bw));
      cnt[b] += 1 / NPTS;
      hm[b] += D.h[i] / D.H;
    });
    return { cnt, hm };
  }, [NB, bw]);

  const W = Math.max(270, wpx);
  const H1 = narrow ? 200 : 230;
  const H2 = narrow ? 170 : 190;
  const mg = { l: 44, r: 30, t: 14, b: 32 };
  const sx = scaleOf(0, XMAX, mg.l, W - mg.r);
  const yTop = Math.max(...hist.cnt, ...hist.hm) * 1.1;
  const sy = scaleOf(0, yTop, H1 - mg.b, mg.t);
  const syR = scaleOf(0, 1, H2 - mg.b, mg.t);
  const syp = scaleOf(0, 1, H1 - mg.b, mg.t);

  const cdf = (weighted: boolean) => {
    const pts: [number, number][] = [[sx(0), syR(0)]];
    let acc = 0;
    const tot = weighted ? D.H : NPTS;
    D.xs.forEach((x, i) => {
      if (x > XMAX) return;
      pts.push([sx(x), syR(acc / tot)]);
      acc += weighted ? D.h[i] : 1;
      pts.push([sx(x), syR(acc / tot)]);
    });
    pts.push([sx(XMAX), syR(acc / tot)]);
    return pathOf(pts);
  };
  const pPath = pathOf(Array.from({ length: 121 }, (_, i) => [sx((XMAX * i) / 120), syp(sigmoid(2.5 * ((XMAX * i) / 120 - 2)))] as [number, number]));
  const showS = show !== 'weighted';
  const showW = show !== 'plain';

  const msg =
    gW >= gS
      ? (en ? `With at most ${q - 1} splits, weighted candidates recover ${num((100 * gW) / EXACT.best, 0)}% of the best exact gain and plain ones ${num((100 * gS) / EXACT.best, 0)}%: plain candidates spend splits at $x < 1.5$, where $p \\approx 0$ and there is nothing to correct.` : `Con ${q - 1} cortes como mucho, los ponderados recuperan el ${num((100 * gW) / EXACT.best, 0)} % de la mejor ganancia exacta y los simples el ${num((100 * gS) / EXACT.best, 0)} %: los simples gastan sus cortes en $x < 1.5$, donde $p \\approx 0$ y no hay nada que corregir.`)
      : (en ? `Here plain candidates do better (${num((100 * gS) / EXACT.best, 0)}% versus ${num((100 * gW) / EXACT.best, 0)}%): with few candidates, placing one near the good split also depends on luck.` : `Aquí los simples aciertan más (${num((100 * gS) / EXACT.best, 0)} % frente a ${num((100 * gW) / EXACT.best, 0)} %): con pocos candidatos, que uno caiga cerca del corte bueno es también cuestión de suerte.`);

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setQ(8);
        setShow('both');
      }}
      hint={en ? "Change the number of pieces $q$ (about $1/\\epsilon$ candidates) and compare plain and $h$-weighted splits." : "Cambia el número de trozos $q$ (unos $1/\\epsilon$ candidatos) y compara dónde caen los cortes simples y los ponderados por $h$."}
      controls={
        <>
          <Slider label={en ? "Pieces $q \\approx 1/\\epsilon$" : "Trozos $q \\approx 1/\\epsilon$"} value={q} min={2} max={32} step={1} onChange={setQ} format={(v) => String(v)} />
          <Segmented
            label={en ? "Candidates" : "Candidatos"}
            value={show}
            onChange={setShow}
            options={[
              { value: 'both', label: en ? "Both" : "Ambos" },
              { value: 'plain', label: en ? "Plain" : "Simples" },
              { value: 'weighted', label: en ? "Weighted by $h$" : "Ponderados por $h$" },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Best exact split" : "Mejor corte exacto"} value={`x < ${num(EXACT.at, 2)}, ${en ? 'gain' : 'ganancia'} ${num(EXACT.best, 3)}`} color="var(--ink-2)" />
          <Readout label={en ? "Best plain candidate" : "Mejor entre los simples"} value={`${num(gS, 3)}  (${num((100 * gS) / EXACT.best, 0)} %)`} color="var(--viz-3)" />
          <Readout label={en ? "Best weighted candidate" : "Mejor entre los ponderados"} value={`${num(gW, 3)}  (${num((100 * gW) / EXACT.best, 0)} %)`} color="var(--viz-5)" emphasis />
          <Readout label={en ? "Splits with 0.1 < p < 0.9" : "Cortes con 0.1 < p < 0.9"} value={`${en ? 'plain' : 'simples'} ${inBand(cs)} ${en ? 'of' : 'de'} ${cs.length}; ${en ? 'weighted' : 'ponderados'} ${inBand(cw)} ${en ? 'of' : 'de'} ${cw.length}`} />
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Distribution of samples and Hessian $h_i = p_i(1-p_i)$, with current probability $p(x)$" : "Reparto de las muestras y de la hessiana $h_i = p_i(1-p_i)$, con la probabilidad actual $p(x)$"} />
        </div>
        <Frame width={W} height={H1} m={mg} sx={sx} sy={sy} xTicks={linearTicks(0, XMAX, 6)} yTicks={linearTicks(0, yTop, 4)} xLabel="x" ariaLabel={en ? "Sample and Hessian histograms with candidates" : "Histogramas de muestras y de hessiana con los candidatos"}>
          {hist.cnt.map((v, b) => (
            <rect key={`c${b}`} x={sx(b * bw) + 0.5} y={sy(v)} width={Math.max(0, sx(bw) - sx(0) - 1)} height={Math.max(0, sy(0) - sy(v))} fill="var(--viz-1)" opacity={0.28} />
          ))}
          {hist.hm.map((v, b) => (
            <rect key={`h${b}`} x={sx(b * bw) + (sx(bw) - sx(0)) * 0.25} y={sy(v)} width={Math.max(0, (sx(bw) - sx(0)) * 0.5)} height={Math.max(0, sy(0) - sy(v))} fill="var(--viz-7)" opacity={0.75} />
          ))}
          <path d={pPath} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="2 3" />
          <line x1={sx(EXACT.at)} x2={sx(EXACT.at)} y1={sy(yTop)} y2={sy(0)} stroke="var(--ink-2)" strokeWidth={1.4} />
          {showS && cs.filter((c) => c <= XMAX).map((c, i) => <line key={`s${i}`} x1={sx(c)} x2={sx(c)} y1={mg.t} y2={(mg.t + H1 - mg.b) / 2} stroke="var(--viz-3)" strokeWidth={2} />)}
          {showW && cw.filter((c) => c <= XMAX).map((c, i) => <line key={`w${i}`} x1={sx(c)} x2={sx(c)} y1={(mg.t + H1 - mg.b) / 2} y2={H1 - mg.b} stroke="var(--viz-5)" strokeWidth={2} />)}
        </Frame>
        <div style={{ ...panelTitle, marginTop: '0.4rem' }}>
          <RichText text={en ? "Rank functions: fraction of samples and Hessian with $x < z$; each split occurs where they cross a multiple of $1/q$" : "Funciones de rango: fracción de muestras y fracción de hessiana con $x < z$; cada corte cae donde cruzan un múltiplo de $1/q$"} />
        </div>
        <Frame width={W} height={H2} m={mg} sx={sx} sy={syR} xTicks={linearTicks(0, XMAX, 6)} yTicks={linearTicks(0, 1, 4)} xLabel="z" ariaLabel={en ? "Plain and weighted rank functions" : "Funciones de rango simple y ponderada"}>
          {Array.from({ length: q - 1 }, (_, j) => (
            <line key={j} x1={sx(0)} x2={sx(XMAX)} y1={syR((j + 1) / q)} y2={syR((j + 1) / q)} stroke="var(--viz-grid)" strokeDasharray="2 3" />
          ))}
          {showS && <path d={cdf(false)} fill="none" stroke="var(--viz-3)" strokeWidth={2} />}
          {showW && <path d={cdf(true)} fill="none" stroke="var(--viz-5)" strokeWidth={2} />}
          {showS && cs.filter((c) => c <= XMAX).map((c, i) => <circle key={`s${i}`} cx={sx(c)} cy={syR(0)} r={3.5} fill="var(--viz-3)" />)}
          {showW && cw.filter((c) => c <= XMAX).map((c, i) => <circle key={`w${i}`} cx={sx(c)} cy={syR(0) - 7} r={3.5} fill="var(--viz-5)" />)}
        </Frame>
        <Legend
          items={[
            { label: en ? "fraction of samples" : "fracción de muestras", color: 'var(--viz-1)', kind: 'area' },
            { label: en ? "fraction of Hessian" : "fracción de hessiana", color: 'var(--viz-7)', kind: 'area' },
            { label: en ? "$p(x)$ of current model (0 to 1 over panel height)" : "$p(x)$ del modelo actual (de 0 a 1 en el alto del panel)", color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? "exact split" : "corte exacto", color: 'var(--ink-2)', kind: 'line' },
            { label: en ? "plain candidates" : "candidatos simples", color: 'var(--viz-3)', kind: 'line' },
            { label: en ? "$h$-weighted candidates" : "candidatos ponderados por $h$", color: 'var(--viz-5)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
