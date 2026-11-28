import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Widget, Slider, Button, Readout, Legend } from '@/widgets/kit';
import { useWidth, num, PanelTitle, GROUP_COLORS, rng } from './lib';
import { sqDists, affinities, Tsne, randomInit, groupStats } from './tsne';
import { playground } from './data';
import { EmbeddingPlot, autoDomain } from './plots';

/*
  Interactivo 2 de m12-l17: explorador de perplejidad.
  Pregunta: ¿qué conserva t-SNE de los tamaños y de las distancias entre grupos, y cómo cambia con la perplejidad?
  Modelo explícito: tres grupos gaussianos en el plano (playground(): 170, 150 y 110 puntos con σ = 1.3, 0.22 y 0.55).
  Se ejecuta el motor de tsne.ts en tu navegador: 500 iteraciones, inicialización aleatoria N(0, 1e-4²) con la semilla
  elegida, tasa de aprendizaje 100, exageración 12 durante las 100 primeras iteraciones y momento 0.5 y luego 0.8.
  Las lecturas son medidas: radio RMS de cada grupo y distancia entre los centros de cada par, tanto en los datos como
  en la incrustación, divididos por su media para poder compararlos pese a que t-SNE no conserva la escala.
*/

const DATA = playground();
const N = DATA.X.length;
const D2 = sqDists(DATA.X);
const ITERS = 500;
const STEPS_PER_FRAME = 10;
const PCACHE = new Map<number, Float64Array>();
const YCACHE = new Map<string, { Y: Float64Array; kl: number }>();
const COLORS = DATA.lab.map((l) => GROUP_COLORS[l]);

function pOf(perp: number): Float64Array {
  let P = PCACHE.get(perp);
  if (!P) {
    P = affinities(D2, N, perp).P;
    PCACHE.set(perp, P);
  }
  return P;
}

const flat = (X: number[][]) => Float64Array.from(X.flat());
const S0 = groupStats(flat(DATA.X), DATA.lab, 3);
const pairD = (st: ReturnType<typeof groupStats>) => [
  Math.hypot(st.cx[0] - st.cx[1], st.cy[0] - st.cy[1]),
  Math.hypot(st.cx[0] - st.cx[2], st.cy[0] - st.cy[2]),
  Math.hypot(st.cx[1] - st.cx[2], st.cy[1] - st.cy[2]),
];
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const rel = (a: number[]) => a.map((v) => v / mean(a));
const DATA_RAD = rel(S0.rad);
const DATA_DIST = rel(pairD(S0));

export default function PerplexityExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [perp, setPerp] = useState(30);
  const [applied, setApplied] = useState(30);
  const [seed, setSeed] = useState(5);
  const [, setTick] = useState(0);
  const [iter, setIter] = useState(0);
  const tsne = useRef<Tsne | null>(null);
  const [final, setFinal] = useState<{ Y: Float64Array; kl: number } | null>(null);

  useEffect(() => {
    const id = window.setTimeout(() => setApplied(perp), 220);
    return () => window.clearTimeout(id);
  }, [perp]);

  useEffect(() => {
    const key = `${applied}-${seed}`;
    const hit = YCACHE.get(key);
    if (hit) {
      tsne.current = null;
      setFinal(hit);
      setIter(ITERS);
      return;
    }
    let raf = 0;
    let cancelled = false;
    setFinal(null);
    const start = () => {
      const g = rng(seed);
      const T = new Tsne(pOf(applied), N, randomInit(N, () => g.normal()), { eta: 100, exag: 12, exagIters: 100 });
      tsne.current = T;
      const loop = () => {
        if (cancelled) return;
        for (let s = 0; s < STEPS_PER_FRAME && T.iter < ITERS; s++) T.step();
        setIter(T.iter);
        setTick((t) => t + 1);
        if (T.iter < ITERS) raf = requestAnimationFrame(loop);
        else {
          const res = { Y: Float64Array.from(T.Y), kl: T.kl() };
          YCACHE.set(key, res);
          setFinal(res);
        }
      };
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(start);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [applied, seed]);

  const W = Math.max(260, w);
  const stacked = W < 520;
  const pw = stacked ? W : Math.floor((W - 12) / 2);
  const ph = Math.round(pw * (stacked ? 0.8 : 0.9));
  const Y = final ? final.Y : tsne.current ? tsne.current.Y : new Float64Array(2 * N);
  const live = !final;

  const dataY = flat(DATA.X);
  const dataDom = autoDomain(dataY, N, pw, ph, false);

  const embDom = autoDomain(Y, N, pw, ph);
  const st = live && !tsne.current ? null : groupStats(Y, DATA.lab, 3);
  const eRad = st ? rel(st.rad) : null;
  const eDist = st ? rel(pairD(st)) : null;
  const dim = live ? 0.55 : 1;
  const names = ['A', 'B', 'C'];
  const pairs = ['AB', 'AC', 'BC'];
  const f2 = (v: number) => num(v, 2);
  const cell: CSSProperties = { padding: '2px 6px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' };
  const head: CSSProperties = { ...cell, fontWeight: 600, color: 'var(--ink-2)' };

  return (
    <Widget
      onReset={() => {
        setPerp(30);
        setApplied(30);
        setSeed(5);
      }}
      hint={en ? "Change perplexity and compare sizes and distances. The result recomputes in your browser (500 iterations). Try another seed to see which features depend on randomness." : "Cambia la perplejidad y compara tamaños y distancias. El resultado se recalcula en tu navegador (500 iteraciones). Prueba otra semilla para ver qué parte de la figura depende del azar."}
      controls={
        <>
          <Slider label={en ? "Perplexity" : "Perplejidad"} value={perp} min={2} max={100} step={1} onChange={setPerp} format={(v) => String(v)} />
          <Button onClick={() => setSeed((s) => (s % 9) + 1)}>{en ? "Another seed (now" : "Otra semilla (ahora"} {seed})</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Iteration" : "Iteración"} value={`${iter} / ${ITERS}`} />
          <Readout label={en ? "Cost $\\mathrm{KL}(P\\,\\|\\,Q)$" : "Coste $\\mathrm{KL}(P\\,\\|\\,Q)$"} value={final ? num(final.kl, 3) : '...'} emphasis />
          <table style={{ borderCollapse: 'collapse', fontSize: '0.8rem', width: '100%', opacity: dim }}>
            <thead>
              <tr>
                <th style={{ ...head, textAlign: 'left' }}>{en ? "Relative to mean" : "Relativo a la media"}</th>
                <th style={head}>{en ? "data" : "datos"}</th>
                <th style={head}>t-SNE</th>
              </tr>
            </thead>
            <tbody>
              {names.map((nm, g) => (
                <tr key={nm}>
                  <td style={{ ...cell, textAlign: 'left' }}>
                    <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 4, background: GROUP_COLORS[g], marginRight: 6 }} />
                    {en ? "radius of" : "radio de"} {nm}
                  </td>
                  <td style={cell}>{f2(DATA_RAD[g])}</td>
                  <td style={cell}>{eRad ? f2(eRad[g]) : '...'}</td>
                </tr>
              ))}
              {pairs.map((pr, k) => (
                <tr key={pr}>
                  <td style={{ ...cell, textAlign: 'left' }}>{en ? "distance" : "distancia"} {pr}</td>
                  <td style={cell}>{f2(DATA_DIST[k])}</td>
                  <td style={cell}>{eDist ? f2(eDist[k]) : '...'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      }
      layout="bottom"
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: stacked ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <PanelTitle text={en ? "Data (original plane)" : "Datos (plano original)"} />
          <EmbeddingPlot Y={dataY} n={N} w={pw} h={ph} colors={COLORS} r={2.4} dom={dataDom} ariaLabel={en ? "Original data: three Gaussian groups" : "Datos originales: tres grupos gaussianos"} />
        </div>
        <div style={{ minWidth: 0 }}>
          <PanelTitle text={`${en ? "t-SNE with perplexity" : "t-SNE con perplejidad"} ${applied}${live ? (en ? " (computing)" : " (calculando)") : ""}`} />
          <EmbeddingPlot Y={Y} n={N} w={pw} h={ph} colors={COLORS} r={2.4} dom={embDom} ariaLabel={en ? "t-SNE embedding" : "Incrustación de t-SNE"} style={{ opacity: dim }} />
        </div>
      </div>
      <Legend items={DATA.names.map((nm, g) => ({ label: en ? nm.replace("difuso", "diffuse").replace("denso", "dense").replace("medio", "medium") : nm, color: GROUP_COLORS[g], kind: 'dot' as const }))} />
    </Widget>
  );
}
