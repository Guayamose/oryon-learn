import { useState, type CSSProperties, type ReactNode } from 'react';
import { Widget, Segmented, Callout, RichText, Readout, Legend } from '@/widgets/kit';
import { useWidth, num, PanelTitle, GROUP_COLORS, rng } from './lib';
import { sqDists, affinities, Tsne, randomInit, groupStats } from './tsne';
import { noiseCase, sizesCase, lineCase, type Labeled } from './data';
import { EmbeddingPlot, autoDomain } from './plots';
import { useTsneRun, type RunResult } from './useTsneRun';

/*
  Interactivo 7 de m12-l17: antes de ver, predice.
  Pregunta: ¿qué de lo que se ve en un gráfico de t-SNE es una propiedad de los datos y qué lo es del algoritmo?
  Modelo explícito: tres casos sintéticos en dimensión 10 o 20 (data.ts: ruido gaussiano; dos grupos con σ = 1 y 0.2; tres
  grupos con centros a 0, 8 y 24 sobre una recta). Eliges una predicción y después se ejecuta t-SNE en tu navegador
  (500 iteraciones, inicialización aleatoria con semilla 5, tasa 100, exageración 12 durante 100 iteraciones). Todas las
  lecturas son medidas sobre esa ejecución: grupos con al menos 5 puntos (componentes conexas con enlace a 2.5 veces la
  distancia mediana al vecino más próximo), radio RMS de cada grupo y distancias entre centros.
*/

interface Case {
  id: 'noise' | 'sizes' | 'line';
  label: string;
  data: Labeled;
  perp: number;
  question: string;
  options: string[];
  answer: number;
}

const CASES: Case[] = [
  {
    id: 'noise',
    label: 'Ruido',
    data: noiseCase(),
    perp: 2,
    question: 'Los 200 puntos salen de una gaussiana isótropa en dimensión 20: no hay grupos. ¿Qué verás con perplejidad 2?',
    options: ['Una nube homogénea y sin estructura, como los datos.', 'Varias islas pequeñas separadas por huecos.', 'Un anillo con el centro vacío.'],
    answer: 1,
  },
  {
    id: 'sizes',
    label: 'Tamaños',
    data: sizesCase(),
    perp: 30,
    question: 'Dos grupos de 100 puntos; el B tiene la desviación típica por coordenada 5 veces menor que el A. Con perplejidad 30, ¿cuánto vale el cociente entre el radio aparente de A y el de B?',
    options: ['Cerca de 5, como en los datos.', 'Cerca de 2.2, la raíz cuadrada de 5.', 'Cerca de 1: los dos grupos ocupan áreas parecidas.'],
    answer: 2,
  },
  {
    id: 'line',
    label: 'Distancias',
    data: lineCase(),
    perp: 30,
    question: 'Tres grupos de 100 puntos con centros en una recta a 0, 8 y 24 (AB = 8, BC = 16, AC = 24). Con perplejidad 30, ¿qué disposición verás?',
    options: ['Los tres centros casi equidistantes, como un triángulo equilátero.', 'Una fila con B más cerca de A que de C, como en los datos.', 'B pegado a A y C lejos de los dos.'],
    answer: 0,
  },
];

const CACHE = new Map<string, RunResult>();
const PCACHE = new Map<string, Float64Array>();
const ITERS = 500;
const flat2 = (X: number[][]) => Float64Array.from(X.flatMap((x) => [x[0], x[1]]));

function pFor(c: Case, perp: number) {
  const key = `${c.id}-${perp}`;
  let P = PCACHE.get(key);
  if (!P) {
    P = affinities(sqDists(c.data.X), c.data.X.length, perp).P;
    PCACHE.set(key, P);
  }
  return P;
}

function bigPieces(Y: Float64Array, n: number): number {
  const D = sqDists(Array.from({ length: n }, (_, i) => [Y[2 * i], Y[2 * i + 1]]));
  const nn: number[] = [];
  for (let i = 0; i < n; i++) {
    let m = Infinity;
    for (let j = 0; j < n; j++) if (j !== i) m = Math.min(m, D[i * n + j]);
    nn.push(Math.sqrt(m));
  }
  nn.sort((a, b) => a - b);
  const thr2 = (2.5 * nn[n >> 1]) ** 2;
  const seen = new Array(n).fill(false);
  let big = 0;
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    let size = 0;
    const st = [s];
    seen[s] = true;
    while (st.length) {
      const a = st.pop()!;
      size++;
      for (let b = 0; b < n; b++) if (!seen[b] && D[a * n + b] < thr2) {
        seen[b] = true;
        st.push(b);
      }
    }
    if (size >= 5) big++;
  }
  return big;
}

const dist = (st: ReturnType<typeof groupStats>, a: number, b: number) => Math.hypot(st.cx[a] - st.cx[b], st.cy[a] - st.cy[b]);

function useReveal({ c, perp, pw, ph }: { c: Case; perp: number; pw: number; ph: number }) {
  const n = c.data.X.length;
  const run = useTsneRun(
    `${c.id}-${perp}`,
    () => {
      const g = rng(5);
      return new Tsne(pFor(c, perp), n, randomInit(n, () => g.normal()), { eta: 100, exag: 12, exagIters: 100 });
    },
    ITERS,
    CACHE,
  );
  const colors = c.data.lab.map((l) => GROUP_COLORS[l]);
  const Y = run.Y ?? new Float64Array(2 * n);
  const dom = run.Y ? autoDomain(run.Y, n, pw, ph) : { cx: 0, cy: 0, half: 1 };
  return { run, Y, dom, colors };
}

export default function Misreadings({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [ci, setCi] = useState(0);
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [perps, setPerps] = useState<Record<string, number>>({});
  const labelsEn = ['Noise', 'Sizes', 'Distances'];
  const questionsEn = ['The 200 points come from an isotropic Gaussian in 20 dimensions: there are no groups. What will you see with perplexity 2?', 'Two groups of 100 points; B has per-coordinate standard deviation five times smaller than A. With perplexity 30, what is the ratio of the apparent radii of A and B?', 'Three groups of 100 points have centers along a line at 0, 8 and 24 (AB = 8, BC = 16, AC = 24). With perplexity 30, what arrangement will you see?'];
  const optionsEn = [['A homogeneous, structureless cloud like the data.', 'Several small islands separated by gaps.', 'A ring with an empty center.'], ['Close to 5, as in the data.', 'Close to 2.2, the square root of 5.', 'Close to 1: the groups occupy similar areas.'], ['Centers nearly equidistant, like an equilateral triangle.', 'A line with B closer to A than C, as in the data.', 'B next to A and C far from both.']];
  const c = en ? { ...CASES[ci], label: labelsEn[ci], question: questionsEn[ci], options: optionsEn[ci] } : CASES[ci];
  const pick = picked[c.id];
  const revealed = pick !== undefined;
  const perp = perps[c.id] ?? c.perp;
  const n = c.data.X.length;

  const W = Math.max(260, w);
  const stacked = W < 520;
  const pw = stacked ? W : Math.floor((W - 12) / 2);
  const ph = Math.round(pw * 0.85);

  const dataY = flat2(c.data.X);
  const dataDom = autoDomain(dataY, n, pw, ph, false);
  const colors = c.data.lab.map((l) => GROUP_COLORS[l]);

  const optBtn = (i: number): CSSProperties => ({
    textAlign: 'left',
    padding: '0.45rem 0.7rem',
    borderRadius: 8,
    border: `1.5px solid ${revealed ? (i === c.answer ? 'var(--viz-6)' : i === pick ? 'var(--viz-8)' : 'var(--viz-grid)') : 'var(--viz-grid)'}`,
    background: revealed && i === pick ? 'color-mix(in oklab, var(--viz-surface) 90%, var(--ink-2))' : 'var(--viz-surface)',
    color: 'var(--ink)',
    font: 'inherit',
    fontSize: '0.88rem',
    cursor: revealed ? 'default' : 'pointer',
  });

  return (
    <Widget
      onReset={() => {
        setPicked({});
        setPerps({});
        setCi(0);
      }}
      hint={en ? "Choose a prediction before seeing the result. Then change perplexity to see how much the plot depends on it." : "Elige una predicción antes de ver el resultado. Después puedes cambiar la perplejidad para ver cuánto del dibujo depende de ella."}
      controls={<Segmented label={en ? "Case" : "Caso"} value={c.id} options={CASES.map((k, i) => ({ value: k.id, label: en ? labelsEn[i] : k.label }))} onChange={(v) => setCi(CASES.findIndex((k) => k.id === v))} />}
      layout="bottom"
    >
      <div ref={ref}>
        <div style={{ fontSize: '0.92rem', margin: '0.1rem 0 0.6rem', color: 'var(--ink)' }}>
          <RichText text={c.question} />
        </div>
        <div style={{ display: 'grid', gap: 6, margin: '0 0 0.8rem' }}>
          {c.options.map((o, i) => (
            <button key={i} type="button" style={optBtn(i)} disabled={revealed} onClick={() => setPicked((p) => ({ ...p, [c.id]: i }))}>
              <RichText text={o} />
            </button>
          ))}
        </div>
        {revealed ? <Result key={c.id} locale={locale} c={c} pick={pick} perp={perp} setPerp={(p) => setPerps((s) => ({ ...s, [c.id]: p }))} pw={pw} ph={ph} stacked={stacked} dataY={dataY} dataDom={dataDom} colors={colors} /> : (
          <div style={{ fontSize: '0.85rem', color: 'var(--ink-3)', padding: '0.3rem 0.1rem' }}>{en ? "Choose an option to run t-SNE on these data." : "Elige una opción para ejecutar t-SNE sobre estos datos."}</div>
        )}
      </div>
    </Widget>
  );
}

function Result({ c, pick, perp, setPerp, pw, ph, stacked, dataY, dataDom, colors, locale }: { locale: 'es' | 'en'; c: Case; pick: number; perp: number; setPerp: (p: number) => void; pw: number; ph: number; stacked: boolean; dataY: Float64Array; dataDom: ReturnType<typeof autoDomain>; colors: string[] }) {
  const en = locale === 'en';
  const n = c.data.X.length;
  const { run, Y, dom } = useReveal({ c, perp, pw, ph });
  const k = c.data.names.length;
  const st = run.done ? groupStats(Y, c.data.lab, k) : null;
  // medidas sobre los datos completos (todas las coordenadas) para los radios
  const dim = c.data.X[0].length;
  const radFull = (() => {
    const cen = Array.from({ length: k }, () => new Array(dim).fill(0));
    const cnt = new Array(k).fill(0);
    c.data.X.forEach((x, i) => {
      cnt[c.data.lab[i]]++;
      x.forEach((v, j) => (cen[c.data.lab[i]][j] += v));
    });
    cen.forEach((a, g) => a.forEach((_, j) => (a[j] /= cnt[g])));
    const r = new Array(k).fill(0);
    c.data.X.forEach((x, i) => {
      const g = c.data.lab[i];
      r[g] += x.reduce((s, v, j) => s + (v - cen[g][j]) ** 2, 0);
    });
    return r.map((v, g) => Math.sqrt(v / cnt[g]));
  })();
  const f2 = (v: number) => num(v, 2);
  let readouts: ReactNode = null;
  let verdict = '';
  if (st) {
    if (c.id === 'noise') {
      const pieces = bigPieces(Y, n);
      readouts = <Readout label={en ? "Groups of at least 5 points" : "Grupos de al menos 5 puntos"} value={String(pieces)} emphasis />;
      verdict = `En los datos no hay ningún grupo. Con perplejidad ${perp}, el dibujo muestra ${pieces}. ${perp <= 10 ? 'Con perplejidades pequeñas cada punto solo «ve» unos pocos vecinos y las fluctuaciones del azar se amplifican hasta parecer grupos.' : 'Con perplejidades mayores cada punto «ve» más vecinos y las islas se funden en una nube; compara el número de grupos con el de perplejidad 2.'} Cambia la perplejidad y compara.`;
    } else if (c.id === 'sizes') {
      const rd = radFull[0] / radFull[1];
      const re = st.rad[0] / st.rad[1];
      readouts = (
        <>
          <Readout label={en ? "Radius of A / radius of B in data" : "Radio de A / radio de B en los datos"} value={f2(rd)} />
          <Readout label={en ? "Radius of A / radius of B in t-SNE" : "Radio de A / radio de B en t-SNE"} value={f2(re)} emphasis />
        </>
      );
      verdict = `En los datos, A es ${f2(rd)} veces más ancho que B; en el gráfico, ${f2(re)}. La perplejidad fija cuántos vecinos efectivos tiene cada punto, así que cada grupo se despliega hasta tener una densidad parecida: el tamaño del dibujo no mide la dispersión.`;
    } else {
      const dd = [8, 16, 24];
      const de = [dist(st, 0, 1), dist(st, 1, 2), dist(st, 0, 2)];
      const me = (de[0] + de[1] + de[2]) / 3;
      const md = 16;
      readouts = (
        <>
          <Readout label={en ? "AB : BC : AC in data" : "AB : BC : AC en los datos"} value={dd.map((v) => f2(v / md)).join(' : ')} />
          <Readout label="AB : BC : AC en t-SNE" value={de.map((v) => f2(v / me)).join(' : ')} emphasis />
        </>
      );
      verdict = `Los datos están en proporción 8 : 16 : 24 (relativas a su media, 0.50 : 1.00 : 1.50). En el gráfico, ${de.map((v) => f2(v / me)).join(' : ')}. Prueba perplejidad 100: la geometría global empieza a recuperarse porque cada punto ya «ve» a otros grupos.`;
    }
  }
  if (en && st) {
    if (c.id === 'noise') { const pieces = bigPieces(Y, n); verdict = 'There are no groups in the data. With perplexity ' + perp + ', the plot shows ' + pieces + '. ' + (perp <= 10 ? 'At low perplexity each point sees only a few neighbors, amplifying random fluctuations into apparent groups.' : 'At higher perplexity each point sees more neighbors and islands merge into a cloud; compare with perplexity 2.') + ' Change perplexity and compare.'; }
    else if (c.id === 'sizes') { const rd = radFull[0] / radFull[1], re = st.rad[0] / st.rad[1]; verdict = 'In the data A is ' + f2(rd) + ' times wider than B; in the plot, ' + f2(re) + '. Perplexity fixes each point’s effective number of neighbors, so groups expand to similar density: plotted size does not measure dispersion.'; }
    else { const de = [dist(st, 0, 1), dist(st, 1, 2), dist(st, 0, 2)], me = (de[0] + de[1] + de[2]) / 3; verdict = 'Data distances are in ratio 8 : 16 : 24 (relative to their mean, 0.50 : 1.00 : 1.50). In the plot: ' + de.map((v) => f2(v / me)).join(' : ') + '. Try perplexity 100: global geometry begins to return because each point can see other groups.'; }
  }
  const ok = pick === c.answer;
  return (
    <div>
      <Callout tone={ok ? 'good' : 'warn'}>
        <RichText text={ok ? (en ? 'Correct: ' : 'Acertaste: ') + c.options[c.answer] : (en ? 'Not quite. What happens: ' : 'No era eso. Lo que ocurre: ') + c.options[c.answer]} />
      </Callout>
      <div style={{ display: 'grid', gridTemplateColumns: stacked ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12, marginTop: 10 }}>
        <div style={{ minWidth: 0 }}>
          <PanelTitle text={en ? "Data: two coordinates" : "Datos: dos de sus coordenadas"} />
          <EmbeddingPlot Y={dataY} n={n} w={pw} h={ph} colors={colors} r={2.4} dom={dataDom} ariaLabel={en ? "Two coordinates of the original data" : "Dos coordenadas de los datos originales"} />
        </div>
        <div style={{ minWidth: 0 }}>
          <PanelTitle text={`${en ? "t-SNE with perplexity" : "t-SNE con perplejidad"} ${perp}${run.done ? "" : (en ? " (computing)" : " (calculando)")}`} />
          <EmbeddingPlot Y={Y} n={n} w={pw} h={ph} colors={colors} r={2.4} dom={dom} ariaLabel={en ? "t-SNE embedding" : "Incrustación de t-SNE"} style={{ opacity: run.done ? 1 : 0.6 }} />
        </div>
      </div>
      <div style={{ marginTop: 10 }}>
        <Segmented label={en ? "Perplexity" : "Perplejidad"} value={String(perp)} options={[2, 5, 10, 30, 100].map((v) => ({ value: String(v), label: String(v) }))} onChange={(v) => setPerp(Number(v))} />
      </div>
      <div style={{ display: 'grid', gap: 4, margin: '0.6rem 0' }}>{readouts}</div>
      {verdict && (
        <div style={{ fontSize: '0.88rem', color: 'var(--ink-2)', lineHeight: 1.5 }}>
          <RichText text={verdict} />
        </div>
      )}
      <Legend items={c.data.names.map((nm, g) => ({ label: en && nm === "ruido" ? "noise" : nm, color: GROUP_COLORS[g], kind: 'dot' as const }))} />
    </div>
  );
}
