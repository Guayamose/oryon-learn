import { useEffect, useRef, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, fitScales, panelTitle, GROUP_COLORS, TXT, SvgText } from './lib';
import { TsneRun, decodeDigits, decodeEmb, sqDists, tsneConditional, symmetrizeTsne, pca2, knnFromD2, knnRecall, distCorr } from './umapMath';
import { DIGITS, LABELS, UMAP_EMB, LE_EMB } from './spectrumData';

/*
  Interactivo «Un continuo de incrustaciones» de m12-l18.
  Pregunta: ¿qué pasa al multiplicar la atracción de t-SNE por un factor ρ?
  Modelo explícito: t-SNE exacto en el navegador (TsneRun de umapMath.ts) sobre 500 dígitos (50 por clase) con perplejidad
  30, inicialización PCA escalada a desviación 1e-4, 250 iteraciones de exageración temprana max(12, ρ) y 500 con ρ.
  Referencias precalculadas (spectrumData.ts): UMAP de umap-learn con inicialización PCA y mapas propios del Laplaciano
  del grafo de 15 vecinos. Lecturas al terminar cada ejecución: fracción de los 15 vecinos conservados y correlación de
  Pearson entre las distancias por pares de t-SNE y las de UMAP o de los mapas propios. Los umbrales de colapso
  ρ₃ = 1/((n − 1)λ₃) ≈ 20.6 y ρ₂ = 1/((n − 1)λ₂) ≈ 24.5 salen de los autovalores del Laplaciano de P que calcula la
  celda «El umbral de colapso» de la lección.
*/

const RHOS = [1, 1.5, 2, 3, 4, 6, 8, 12, 16, 20, 24, 30, 50, 100];
const RHO_C3 = 20.6;
const RHO_C2 = 24.5;
const K = 15;

let prepCache: ReturnType<typeof prepare> | null = null;
function prepare() {
  const X = decodeDigits(DIGITS);
  const n = X.length;
  const D2 = sqDists(X);
  const P = symmetrizeTsne(tsneConditional(D2, n, 30).Pc, n);
  const nb = knnFromD2(D2, n, K);
  const pc = pca2(X);
  const sd = Math.sqrt(pc.reduce((s, p) => s + p[0] ** 2, 0) / n);
  const init = pc.map((p) => [(p[0] / sd) * 1e-4, (p[1] / sd) * 1e-4] as [number, number]);
  return { n, P, nb, init, U: decodeEmb(UMAP_EMB.s, UMAP_EMB.bb), L: decodeEmb(LE_EMB.s, LE_EMB.bb) };
}
const getPrep = () => (prepCache ??= prepare());

interface Res {
  recall: number;
  cu: number;
  cl: number;
  span: number;
}

export default function ExaggerationSpectrum({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [ri, setRi] = useState(0);
  const [pts, setPts] = useState<[number, number][] | null>(null);
  const [iter, setIter] = useState(0);
  const [results, setResults] = useState<Record<number, Res>>({});
  const [sweep, setSweep] = useState(false);
  const [epoch, setEpoch] = useState(0);
  const runRef = useRef<TsneRun | null>(null);
  const rafRef = useRef(0);
  const rho = RHOS[ri];

  // se prepara después de montar, para que el HTML del servidor y el primer render del cliente coincidan
  const [prep, setPrep] = useState<ReturnType<typeof prepare> | null>(null);
  useEffect(() => setPrep(getPrep()), []);

  // incrustaciones terminadas: volver a una ρ ya calculada es instantáneo
  const embRef = useRef<Record<number, [number, number][]>>({});

  useEffect(() => {
    if (!prep) return;
    const cached = embRef.current[rho];
    if (cached) {
      runRef.current = null;
      setPts(cached);
      setIter(750);
      return;
    }
    const run = new TsneRun(prep.P, prep.n, prep.init, rho);
    runRef.current = run;
    setIter(0);
    const tick = () => {
      if (runRef.current !== run) return;
      run.step(25);
      const Y = run.points();
      setPts(Y);
      setIter(run.it);
      if (run.done) {
        const span = Math.max(...Y.map((p) => Math.max(Math.abs(p[0]), Math.abs(p[1]))));
        const res: Res = { recall: knnRecall(prep.nb, Y, K), cu: distCorr(Y, prep.U), cl: distCorr(Y, prep.L), span };
        embRef.current[rho] = Y;
        setResults((r) => ({ ...r, [rho]: res }));
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [prep, rho, epoch]);

  // barrido: al terminar una ejecución, pasa a la siguiente ρ sin resultado
  useEffect(() => {
    if (!sweep || !results[rho]) return;
    const next = RHOS.findIndex((r) => !results[r]);
    if (next < 0) setSweep(false);
    else setRi(next);
  }, [sweep, results, rho]);

  const W = Math.max(260, w);
  const mainW = narrow ? W : Math.round(W * 0.62);
  const sideW = narrow ? Math.floor((W - 8) / 2) : W - mainW - 10;
  const mainH = narrow ? 280 : 330;
  const sideH = narrow ? 150 : Math.floor((mainH - 40) / 2);
  const res = results[rho];

  const scatter = (P: [number, number][] | null, ww: number, hh: number, label: string, r: number) => {
    if (!P) return <div style={{ height: hh, border: '1px dashed var(--viz-grid)' }} />;
    const { sx, sy } = fitScales(P, ww, hh, 8);
    return (
      <svg viewBox={`0 0 ${ww} ${hh}`} width={ww} height={hh} role="img" aria-label={label} style={{ display: 'block', maxWidth: '100%' }}>
        <rect x={0.5} y={0.5} width={ww - 1} height={hh - 1} fill="none" stroke="var(--viz-grid)" />
        {P.map((p, i) => (
          <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={r} fill={GROUP_COLORS[LABELS[i]]} opacity={0.85} />
        ))}
      </svg>
    );
  };

  // gráfico de lecturas frente a ρ (escala log)
  const cw = W;
  const ch = narrow ? 150 : 170;
  const padL = 34;
  const padR = 10;
  const padB = 24;
  const lx = (r: number) => Math.round((padL + (Math.log(r) / Math.log(100)) * (cw - padL - padR)) * 100) / 100;
  const ly = (v: number) => Math.round((ch - padB - v * (ch - padB - 8)) * 100) / 100;
  const series: { key: keyof Res; color: string; label: string }[] = [
    { key: 'recall', color: 'var(--viz-1)', label: (en ? 'neighbors preserved (15)' : 'vecinos conservados (15)') },
    { key: 'cu', color: 'var(--viz-5)', label: (en ? 'correlation with UMAP' : 'correlación con UMAP') },
    { key: 'cl', color: 'var(--viz-3)', label: (en ? 'correlation with eigenmaps' : 'correlación con mapas propios') },
  ];
  const done = RHOS.filter((r) => results[r]);

  const collapsed = rho >= RHO_C3;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setSweep(false);
        setResults({});
        embRef.current = {};
        setRi(0);
        setEpoch((e) => e + 1);
      }}
      hint={en ? "Adjust ρ and wait for completion (750 iterations). Each run adds a point below; “Sweep” runs them all." : "Mueve ρ y espera a que termine (750 iteraciones). Cada ejecución deja un punto en la gráfica de abajo; «Barrer» las recorre todas."}
      controls={
        <>
          <Slider label={en ? "Exaggeration $\\rho$" : "Exageración $\\rho$"} value={ri} min={0} max={RHOS.length - 1} step={1} onChange={(v) => setRi(Math.round(v))} format={(v) => String(RHOS[Math.round(v)])} />
          <Button onClick={() => setSweep(true)} disabled={sweep}>
            {sweep ? (en ? 'Sweeping…' : 'Barriendo…') : (en ? 'Sweep all ρ' : 'Barrer todas las ρ')}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Iteration" : "Iteración"} value={`${iter} / 750`} />
          <Readout label={en ? "Neighbors preserved (15)" : "Vecinos conservados (15)"} value={res ? num(res.recall, 3) : '…'} />
          <Readout label={en ? "Distance correlation with UMAP" : "Correlación de distancias con UMAP"} value={res ? num(res.cu, 3) : '…'} emphasis={!!res && done.length > 2 && res.cu === Math.max(...done.map((r) => results[r].cu))} />
          <Readout label={en ? "Correlation with eigenmaps" : "Correlación con los mapas propios"} value={res ? num(res.cl, 3) : '…'} />
          <Readout label={en ? "Scale (maximum coordinate)" : "Escala (coordenada máxima)"} value={res ? (res.span < 1e-3 ? res.span.toExponential(1).replace('-', '−') : num(res.span, 3)) : '…'} />
          {collapsed && (
            <Callout tone="warn">
              <RichText text={en ? `Near a small centered cloud, the linearized model contracts modes from $\\lambda_3$ above $\\rho \\approx ${RHO_C3}$ and all nonconstant modes above $\\rho \\approx ${RHO_C2}$, for a sufficiently short step. The slowest mode can dominate after rescaling; inspect the run's scale separately.` : `Cerca de una nube pequeña y centrada, el modelo linealizado contrae los modos desde $\\lambda_3$ por encima de $\\rho \\approx ${RHO_C3}$ y todos los no constantes por encima de $\\rho \\approx ${RHO_C2}$, con paso suficientemente corto. El modo más lento puede dominar al reescalar; observa aparte la escala de esta ejecución.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${mainW}fr) minmax(0, ${sideW}fr)`, gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>
              <RichText text={`t-SNE ${en ? "with" : "con"} $\\rho = ${rho}$${iter < 750 ? (en ? " (optimizing…)" : " (optimizando…)") : ""}`} />
            </div>
            {scatter(pts, mainW, mainH, `t-SNE ${en ? "with exaggeration" : "con exageración"} ${rho}`, narrow ? 2.2 : 2.6)}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)', gap: 8, minWidth: 0 }}>
            <div style={{ minWidth: 0 }}>
              <div style={panelTitle}>UMAP (umap-learn)</div>
              {scatter(prep ? prep.U : null, sideW, sideH, (en ? 'UMAP embedding' : 'Incrustación de UMAP'), 1.8)}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={panelTitle}>{en ? "Laplacian eigenmaps" : "Mapas propios del Laplaciano"}</div>
              {scatter(prep ? prep.L : null, sideW, sideH, (en ? 'Laplacian eigenmaps' : 'Mapas propios del Laplaciano'), 1.8)}
            </div>
          </div>
        </div>
        <Legend items={Array.from({ length: 10 }, (_, c) => ({ label: String(c), color: GROUP_COLORS[c], kind: 'dot' as const }))} />
        <div style={panelTitle}>
          <RichText text={en ? "Readouts versus $\\rho$ (logarithmic scale), one mark per completed run" : "Lecturas frente a $\\rho$ (escala logarítmica), una marca por ejecución terminada"} />
        </div>
        <svg viewBox={`0 0 ${cw} ${ch}`} width={cw} height={ch} role="img" aria-label={en ? "Readouts versus exaggeration" : "Lecturas frente a la exageración"} style={{ display: 'block', maxWidth: '100%' }}>
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <g key={v}>
              <line x1={padL} x2={cw - padR} y1={ly(v)} y2={ly(v)} stroke="var(--viz-grid)" />
              <text x={padL - 4} y={ly(v) + 3.5} textAnchor="end" style={TXT}>
                {num(v, 2)}
              </text>
            </g>
          ))}
          {[1, 2, 4, 10, 30, 100].map((r) => (
            <text key={r} x={lx(r)} y={ch - 6} textAnchor="middle" style={TXT}>
              {r}
            </text>
          ))}
          <rect x={lx(RHO_C3)} y={8} width={Math.round((cw - padR - lx(RHO_C3)) * 100) / 100} height={Math.round((ch - padB - 8) * 100) / 100} fill="var(--viz-8)" opacity={0.07} />
          <SvgText x={lx(RHO_C3) + 4} y={20} color="var(--viz-8)" size={10}>
            {en ? "local thresholds" : "umbrales locales"}
          </SvgText>
          <line x1={lx(rho)} x2={lx(rho)} y1={8} y2={ch - padB} stroke="var(--ink-3)" strokeDasharray="3 3" />
          {series.map((s) => (
            <g key={s.key}>
              <polyline fill="none" stroke={s.color} strokeWidth={1.75} points={done.map((r) => `${lx(r)},${ly(results[r][s.key])}`).join(' ')} />
              {done.map((r) => (
                <circle key={r} cx={lx(r)} cy={ly(results[r][s.key])} r={3.2} fill={s.color} />
              ))}
            </g>
          ))}
        </svg>
        <Legend items={series.map((s) => ({ label: s.label, color: s.color }))} />
      </div>
    </Widget>
  );
}
