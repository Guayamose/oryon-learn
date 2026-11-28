import { useEffect, useRef, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, fitScales, panelTitle, TXT, SvgText, p2, makeNeData, NeRun, knnRecall, distCorr, NE_M, type NeData } from './lib';

/*
  Interactivo «De UMAP a t-SNE con un dial» de m12-l21.
  Pregunta: ¿qué cambia al fijar la constante de normalización de la estimación contrastiva en vez de aprenderla?
  Modelo explícito (lib.ts): 410 puntos en R^20 (3 supergrupos × 3 subgrupos × 40 y un puente de 50), grafo simétrico
  de 15 vecinos, p uniforme sobre sus aristas, ξ uniforme sobre los n(n − 1)/2 pares, m = 5, φ = 1/(1 + d²).
  Primero se ejecuta NCE con Z aprendida (Damrich et al., 2023: su Z se parece a la función de partición de t-SNE);
  esa Z_NCE fija el extremo s = 0 del dial. El otro extremo, s = 1, es la constante implícita de UMAP, Z̄ = |X|/m.
  Para cada s, Z̄ = Z_NCE^{1−s} · Z_UMAP^{s} y se optimiza el muestreo negativo esperado (Neg-t-SNE) con Z̄ fija,
  600 iteraciones de descenso con momento desde la misma inicialización PCA. Referencias: t-SNE exacto y UMAP como
  muestreo negativo con q = 1/d² (lema 3 de Damrich et al.), con la misma optimización.
*/

const SVALS = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
// orden del cálculo en segundo plano: primero el tramo que separa t-SNE de UMAP y lo que hay más allá
const BG_ORDER = [1, 0.5, 2, 1.5, 0.75, 1.25, -1, 0.25, 1.75, -0.5, -0.25, -0.75];
const SUP_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)'];

interface Res {
  Y: Float64Array;
  recall: number;
  corr: number;
  Zbar: number;
  sumPhi: number;
}

let dataCache: NeData | null = null;
const getData = () => (dataCache ??= makeNeData());

function Marks({ data, Y, sx, sy, r }: { data: NeData; Y: Float64Array; sx: (v: number) => number; sy: (v: number) => number; r: number }) {
  const out = [];
  for (let i = 0; i < data.n; i++) {
    const x = sx(Y[2 * i]);
    const y = sy(Y[2 * i + 1]);
    const c = SUP_COLORS[data.sup[i]];
    const t = data.sup[i] === 3 ? 0 : data.sub[i];
    if (t === 0) out.push(<circle key={i} cx={x} cy={y} r={data.sup[i] === 3 ? r * 0.8 : r} fill={c} opacity={0.85} />);
    else if (t === 1) out.push(<rect key={i} x={p2(x - r)} y={p2(y - r)} width={p2(2 * r)} height={p2(2 * r)} fill={c} opacity={0.85} />);
    else out.push(<polygon key={i} points={`${p2(x)},${p2(y - 1.2 * r)} ${p2(x + 1.1 * r)},${p2(y + 0.8 * r)} ${p2(x - 1.1 * r)},${p2(y + 0.8 * r)}`} fill={c} opacity={0.85} />);
  }
  return <>{out}</>;
}

export default function NeighborEmbeddingDial({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [si, setSi] = useState(SVALS.indexOf(0));
  const s = SVALS[si];
  const [data, setData] = useState<NeData | null>(null);
  const [, setFrame] = useState(0);
  const [sweep, setSweep] = useState(false);
  const [epoch, setEpoch] = useState(0);

  const ncej = useRef<NeRun | null>(null);
  const zref = useRef<number | null>(null);
  const nceRes = useRef<Res | null>(null);
  const refs = useRef<{ tsne: NeRun | null; umap: NeRun | null; tsneRes: Res | null; umapRes: Res | null }>({ tsne: null, umap: null, tsneRes: null, umapRes: null });
  const results = useRef<Record<number, Res>>({});
  const main = useRef<{ s: number; run: NeRun } | null>(null);
  const sRef = useRef(s);
  sRef.current = s;

  useEffect(() => setData(getData()), []);

  const finish = (d: NeData, run: NeRun): Res => ({ Y: Float64Array.from(run.Y), recall: knnRecall(d, run.Y), corr: distCorr(d, run.Y), Zbar: run.Zbar, sumPhi: run.sumPhi });

  // bucle único: NCE primero (fija Z_NCE), luego la s actual, luego las referencias
  useEffect(() => {
    if (!data) return;
    let raf = 0;
    const zU = (data.n * (data.n - 1)) / 2 / NE_M;
    const tick = () => {
      const t0 = performance.now();
      let busy = false;
      while (performance.now() - t0 < 22) {
        if (zref.current === null) {
          if (!ncej.current) ncej.current = new NeRun(data, 'nce', 10 * data.n);
          ncej.current.step(10);
          busy = true;
          if (ncej.current.done) {
            zref.current = ncej.current.Zbar;
            nceRes.current = finish(data, ncej.current);
          }
          continue;
        }
        const sc = sRef.current;
        const R = refs.current;
        // objetivo: la s actual; con ella terminada y las referencias hechas, el resto del dial en segundo plano
        const target = !results.current[sc] ? sc : R.tsneRes && R.umapRes ? BG_ORDER.find((v) => !results.current[v]) : undefined;
        if (target !== undefined) {
          if (!main.current || main.current.s !== target) {
            const Zb = Math.exp((1 - target) * Math.log(zref.current) + target * Math.log(zU));
            main.current = { s: target, run: new NeRun(data, 'neg', Zb) };
          }
          main.current.run.step(10);
          busy = true;
          if (main.current.run.done) results.current[target] = finish(data, main.current.run);
          continue;
        }
        if (!R.tsneRes) {
          R.tsne ??= new NeRun(data, 'tsne', 0);
          R.tsne.step(10);
          busy = true;
          if (R.tsne.done) R.tsneRes = finish(data, R.tsne);
          continue;
        }
        if (!R.umapRes) {
          R.umap ??= new NeRun(data, 'umap', 0);
          R.umap.step(10);
          busy = true;
          if (R.umap.done) R.umapRes = finish(data, R.umap);
          continue;
        }
        break;
      }
      setFrame((f) => f + 1);
      if (busy) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [data, s, epoch]);

  // recorrido: avanza por el dial cuando la s actual está terminada, una posición cada 0.9 s
  const cur = results.current[s];
  useEffect(() => {
    if (!sweep || !cur) return;
    const id = setTimeout(() => {
      if (si >= SVALS.length - 1) setSweep(false);
      else setSi(si + 1);
    }, 900);
    return () => clearTimeout(id);
  }, [sweep, cur, si]);

  const W = Math.max(260, w);
  const mainW = narrow ? W : Math.round(W * 0.62);
  const sideW = narrow ? Math.floor((W - 8) / 2) : W - mainW - 10;
  const mainH = narrow ? 280 : 330;
  const sideH = narrow ? 150 : Math.floor((mainH - 40) / 2);

  const scatter = (Y: Float64Array | null, ww: number, hh: number, label: string, r: number) => {
    if (!Y || !data) return <div style={{ height: hh, border: '1px dashed var(--viz-grid)' }} />;
    const pts = Array.from({ length: data.n }, (_, i) => [Y[2 * i], Y[2 * i + 1]]);
    const { sx, sy } = fitScales(pts, ww, hh, 8);
    return (
      <svg viewBox={`0 0 ${ww} ${hh}`} width={ww} height={hh} role="img" aria-label={label} style={{ display: 'block', maxWidth: '100%' }}>
        <rect x={0.5} y={0.5} width={ww - 1} height={hh - 1} fill="none" stroke="var(--viz-grid)" />
        <Marks data={data} Y={Y} sx={sx} sy={sy} r={r} />
      </svg>
    );
  };

  const nceRunning = zref.current === null;
  const mainY = nceRunning ? (ncej.current ? ncej.current.Y : null) : cur ? cur.Y : main.current && main.current.s === s ? main.current.run.Y : null;
  const it = nceRunning ? ncej.current?.it ?? 0 : cur ? 600 : main.current && main.current.s === s ? main.current.run.it : 0;
  const zU = data ? (data.n * (data.n - 1)) / 2 / NE_M : 1;
  const Zb = zref.current !== null ? Math.exp((1 - s) * Math.log(zref.current) + s * Math.log(zU)) : NaN;
  const R = refs.current;

  // gráfica de lecturas frente a s
  const cw = W;
  const ch = narrow ? 150 : 170;
  const padL = 34;
  const padR = 10;
  const padB = 24;
  const lx = (v: number) => p2(padL + ((v + 1) / 3) * (cw - padL - padR));
  const ly = (v: number) => p2(ch - padB - v * (ch - padB - 8));
  const done = SVALS.filter((v) => results.current[v]);
  const series = [
    { key: 'recall' as const, color: 'var(--viz-1)', label: (en ? "neighbors preserved (15)" : 'vecinos conservados (15)') },
    { key: 'corr' as const, color: 'var(--viz-5)', label: (en ? "distance correlation (global)" : 'correlación de distancias (global)') },
  ];

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setSweep(false);
        results.current = {};
        main.current = null;
        setSi(SVALS.indexOf(0));
        setEpoch((e) => e + 1);
      }}
      hint={en ? "Move the dial. Each position is a 600-iteration optimization; the rest of the dial is calculated in the background and fills the graph below." : "Mueve el dial. Cada posición es una optimización de 600 iteraciones; mientras miras, el resto del dial se calcula en segundo plano y llena la gráfica de abajo."}
      controls={
        <>
          <Slider label="Dial $s$: $\bar Z = Z_{\mathrm{NCE}}^{1-s}\,Z_{\mathrm{UMAP}}^{s}$" value={si} min={0} max={SVALS.length - 1} step={1} onChange={(v) => setSi(Math.round(v))} format={(v) => num(SVALS[Math.round(v)], 2)} />
          <Button
            onClick={() => {
              setSi(0);
              setSweep(true);
            }}
            disabled={sweep || nceRunning}
          >
            {sweep ? (en ? "Sweeping…" : 'Recorriendo…') : (en ? "Sweep the dial" : 'Recorrer el dial')}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={nceRunning ? (en ? "NCE learning $Z$, iteration" : 'NCE aprendiendo $Z$, iteración') : (en ? "Iteration" : 'Iteración')} value={`${it} / 600`} />
          <Readout label={en ? "$Z_{\\mathrm{NCE}}$ learned" : "$Z_{\\mathrm{NCE}}$ aprendida"} value={zref.current !== null ? num(zref.current, 0) : '…'} />
          <Readout label={en ? "$\\bar Z$ fixed" : "$\\bar Z$ fijada"} value={Number.isFinite(Zb) ? `${num(Zb, 0)}  (${num(Zb / zU, 3)} · Z_UMAP)` : '…'} emphasis />
          <Readout label={en ? "$Z(\\mat{Y}) = \\sum_{i<j}\\varphi_{ij}$ at the end" : "$Z(\\mat{Y}) = \\sum_{i<j}\\varphi_{ij}$ al final"} value={cur ? num(cur.sumPhi, 0) : '…'} />
          <Readout label={en ? "Equivalent exaggeration $\\bar Z / Z(\\mat{Y})$" : "Exageración equivalente $\\bar Z / Z(\\mat{Y})$"} value={cur ? num(cur.Zbar / cur.sumPhi, 2) : '…'} />
          <Readout label={en ? "Neighbors preserved (15)" : "Vecinos conservados (15)"} value={cur ? num(cur.recall, 3) : '…'} />
          <Readout label={en ? "Correlation de distancias" : "Correlación de distancias"} value={cur ? num(cur.corr, 3) : '…'} />
          {s > 1 && (
            <Callout tone="info">
              <RichText text={en ? "Beyond UMAP: with $\\bar Z$ even larger, repulsion weakens further, subgroups stick together or merge, and the embedding approaches the attraction end of the spectrum." : "Más allá de UMAP: con $\\bar Z$ aún mayor la repulsión se debilita más, los subgrupos se pegan o se funden y la incrustación se acerca al extremo de atracción del espectro."} />
            </Callout>
          )}
          {s < 0 && (
            <Callout tone="info">
              <RichText text={en ? "Beyond t-SNE: with $\\bar Z$ smaller than the $Z$ learned, repulsion is stronger than in t-SNE and groups separate and expand further." : "Más allá de t-SNE: con $\\bar Z$ menor que la $Z$ aprendida, la repulsión es más fuerte que la de t-SNE y los grupos se separan y se expanden más."} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${mainW}fr) minmax(0, ${sideW}fr)`, gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>
              <RichText text={nceRunning ? (en ? 'NCE with learned $Z$ (computing the $s = 0$ endpoint…)' : 'NCE con $Z$ aprendida (calculando el extremo $s = 0$…)') : (en ? `Negative sampling with $\\bar Z$ fixed, $s = ${num(s, 2)}$${cur ? '' : ' (optimizing…)'}` : `Muestreo negativo con $\\bar Z$ fija, $s = ${num(s, 2)}$${cur ? '' : ' (optimizando…)'}`)} />
            </div>
            {scatter(mainY, mainW, mainH, `${en ? 'Embedding with' : 'Incrustación con'} s = ${s}`, narrow ? 2.2 : 2.6)}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)', gap: 8, minWidth: 0 }}>
            <div style={{ minWidth: 0 }}>
              <div style={panelTitle}>{en ? 'Exact t-SNE' : 't-SNE exacto'}</div>
              {scatter(R.tsneRes ? R.tsneRes.Y : null, sideW, sideH, (en ? "t-SNE embedding" : 'Incrustación de t-SNE'), 1.8)}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={panelTitle}>
                <RichText text={en ? "UMAP: negative sampling with $q = 1/d^2$" : "UMAP: muestreo negativo con $q = 1/d^2$"} />
              </div>
              {scatter(R.umapRes ? R.umapRes.Y : null, sideW, sideH, (en ? "UMAP-like embedding" : 'Incrustación tipo UMAP'), 1.8)}
            </div>
          </div>
        </div>
        <Legend
          items={[
            { label: (en ? "supergroup A" : 'supergrupo A'), color: SUP_COLORS[0], kind: 'dot' },
            { label: (en ? "supergroup B" : 'supergrupo B'), color: SUP_COLORS[1], kind: 'dot' },
            { label: (en ? "supergroup C" : 'supergrupo C'), color: SUP_COLORS[2], kind: 'dot' },
            { label: (en ? "bridge from A to B" : 'puente de A a B'), color: SUP_COLORS[3], kind: 'dot' },
          ]}
        />
        <div style={{ ...panelTitle, fontWeight: 500 }}>{en ? 'Within each supergroup, shape (circle, square, triangle) distinguishes the three subgroups.' : 'Dentro de cada supergrupo, la forma (círculo, cuadrado, triángulo) distingue los tres subgrupos.'}</div>
        <div style={panelTitle}>
          <RichText text={en ? "Readouts versus $s$, one mark per completed optimization (diamonds: t-SNE at $s = 0$ and UMAP at $s = 1$)" : "Lecturas frente a $s$, una marca por optimización terminada (rombos: t-SNE en $s = 0$ y UMAP en $s = 1$)"} />
        </div>
        <svg viewBox={`0 0 ${cw} ${ch}`} width={cw} height={ch} role="img" aria-label={en ? "Neighbors preserved y correlación de distancias frente al dial" : "Vecinos conservados y correlación de distancias frente al dial"} style={{ display: 'block', maxWidth: '100%' }}>
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <g key={v}>
              <line x1={padL} x2={cw - padR} y1={ly(v)} y2={ly(v)} stroke="var(--viz-grid)" />
              <text x={padL - 4} y={ly(v) + 3.5} textAnchor="end" style={TXT}>
                {num(v, 2)}
              </text>
            </g>
          ))}
          {[-1, -0.5, 0, 0.5, 1, 1.5, 2].map((v) => (
            <text key={v} x={lx(v)} y={ch - 6} textAnchor="middle" style={TXT}>
              {num(v, 1).replace('-', '−')}
            </text>
          ))}
          {[0, 1].map((v) => (
            <line key={v} x1={lx(v)} x2={lx(v)} y1={8} y2={ch - padB} stroke="var(--ink-3)" strokeDasharray="2 3" />
          ))}
          <SvgText x={lx(0) + 4} y={18} size={10} color="var(--ink-2)">
            t-SNE
          </SvgText>
          <SvgText x={lx(1) + 4} y={18} size={10} color="var(--ink-2)">
            UMAP
          </SvgText>
          <line x1={lx(s)} x2={lx(s)} y1={8} y2={ch - padB} stroke="var(--accent)" strokeDasharray="3 3" />
          {series.map((sr) => (
            <g key={sr.key}>
              <polyline fill="none" stroke={sr.color} strokeWidth={1.75} points={done.map((v) => `${lx(v)},${ly(results.current[v][sr.key])}`).join(' ')} />
              {done.map((v) => (
                <circle key={v} cx={lx(v)} cy={ly(results.current[v][sr.key])} r={3.2} fill={sr.color} />
              ))}
              {[
                { v: 0, r: R.tsneRes },
                { v: 1, r: R.umapRes },
              ].map(({ v, r }) =>
                r ? (
                  <rect key={v} x={p2(lx(v) - 4)} y={p2(ly(r[sr.key]) - 4)} width={8} height={8} transform={`rotate(45 ${lx(v)} ${ly(r[sr.key])})`} fill="none" stroke={sr.color} strokeWidth={1.5} />
                ) : null,
              )}
            </g>
          ))}
        </svg>
        <Legend items={series.map((sr) => ({ label: sr.label, color: sr.color }))} />
      </div>
    </Widget>
  );
}
