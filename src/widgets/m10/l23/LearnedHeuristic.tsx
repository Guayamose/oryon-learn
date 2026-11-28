import { useMemo, useState } from 'react';
import { scaleLinear, scaleLog } from 'd3-scale';
import { Widget, Slider, Segmented, Toggle, Readout, Callout, RichText, Legend, useWidth, useNarrow, r2, num, pct, fmtCount, VIZ, rng } from '@/widgets/kit';
import D from './deepcubea.json';

/*
  Interactivo 1 de m10-l23: heurística aprendida frente a diseñada.
  Pregunta: ¿en qué se diferencia una heurística aprendida por DAVI de Manhattan y de la PDB aditiva, y qué pasa al
  usarla en A* ponderado por lotes?
  Datos: deepcubea.json, salida de la ejecución corta del laboratorio 1 de la lección (celdas locales; variable de
  entorno ORYON_EXPORT_DIR). Arriba, 300 estados de evaluación: h(s) frente a h*(s), con h* calculado por IDA* con
  la PDB 5-5-5. Abajo, BWAS con la red en las instancias con 20 <= C* <= 40 para 5 valores de λ y 4 de N, y la
  referencia de A* con la PDB (óptimo).
*/

type HKey = 'md' | 'pdb' | 'red';
const NOMBRE: Record<HKey, string> = { md: 'Manhattan', pdb: 'PDB 5-5-5', red: 'Aprendida' };
const COLOR: Record<HKey, string> = { md: VIZ(3), pdb: VIZ(2), red: VIZ(1) };
const LAMS = [0.2, 0.4, 0.6, 0.8, 1.0];
const NS = [1, 10, 100, 1000];

interface Celda {
  lam: number;
  N: number;
  resueltas: number;
  optimas: number;
  ratio_medio: number | null;
  ratio_max: number | null;
  gen_med: number;
  iters_med: number;
}

const K = D.cfg.K as number;
const HOPT = D.hopt as number[];
const KS = D.k as number[];
const NSEL = (D.sel as number[]).length;
const REJ = D.rejilla as Celda[];
const BASE = D.base as Celda;

// pequeño desplazamiento horizontal fijo para que los valores enteros repetidos no se tapen
const JIT = (() => {
  const r = rng(7);
  return HOPT.map(() => (r.uniform() - 0.5) * 0.5);
})();

function stats(h: number[]) {
  let over = 0, err = 0, rat = 0, nr = 0, maxo = 0, errIn = 0, nIn = 0, errOut = 0, nOut = 0;
  h.forEach((v, i) => {
    const e = v - HOPT[i];
    if (e > 0.5) over++;
    err += Math.abs(e);
    maxo = Math.max(maxo, e);
    if (HOPT[i] > 0) {
      rat += v / HOPT[i];
      nr++;
    }
    if (KS[i] <= K) {
      errIn += Math.abs(e);
      nIn++;
    } else {
      errOut += Math.abs(e);
      nOut++;
    }
  });
  return { over: over / h.length, err: err / h.length, rat: rat / nr, maxo, errIn: errIn / nIn, errOut: errOut / nOut };
}

export default function LearnedHeuristic({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const hName = (k: HKey) => en && k === 'red' ? 'Learned' : NOMBRE[k];
  const [hk, setHk] = useState<HKey>('red');
  const [marcar, setMarcar] = useState(true);
  const [li, setLi] = useState(3); // λ = 0.8
  const [ni, setNi] = useState(2); // N = 100
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();

  const h = (D as unknown as Record<HKey, number[]>)[hk];
  const st = useMemo(() => stats(h), [h]);
  const celda = REJ.find((c) => c.lam === LAMS[li] && c.N === NS[ni])!;

  const W = width;
  const M = { l: narrow ? 36 : 44, r: 12, t: 12, b: 34 };
  const H1 = narrow ? 260 : 320;
  const hmax = Math.max(...HOPT) + 2;
  const x1 = scaleLinear().domain([0, hmax]).range([M.l, W - M.r]);
  const y1 = scaleLinear().domain([0, hmax]).range([H1 - M.b, M.t]);
  const t1 = x1.ticks(narrow ? 5 : 8);

  const H2 = narrow ? 210 : 240;
  const gens = REJ.map((c) => c.gen_med).concat([BASE.gen_med]);
  const x2 = scaleLog().domain([Math.min(...gens) * 0.6, Math.max(...gens) * 1.6]).range([M.l, W - M.r]);
  const rmax = Math.max(...REJ.map((c) => c.ratio_medio ?? 1));
  const y2 = scaleLinear().domain([0.99, Math.max(1.05, rmax * 1.02)]).range([H2 - M.b, M.t]);
  const x2t = [1e2, 1e3, 1e4, 1e5, 1e6].filter((v) => v >= x2.domain()[0] && v <= x2.domain()[1]);

  const eje = (hh: number, xs: (v: number) => number, xt: number[], fx: (v: number) => string, ys: (v: number) => number, yt: number[], fy: (v: number) => string, xl: string, yl: string) => (
    <g>
      {yt.map((v) => (
        <g key={`y${v}`}>
          <line x1={M.l} x2={W - M.r} y1={r2(ys(v))} y2={r2(ys(v))} stroke="var(--viz-grid)" />
          <text x={M.l - 5} y={r2(ys(v) + 3.5)} textAnchor="end" fontSize={10.5} fill="var(--viz-text)">
            {fy(v)}
          </text>
        </g>
      ))}
      {xt.map((v) => (
        <g key={`x${v}`}>
          <line x1={r2(xs(v))} x2={r2(xs(v))} y1={M.t} y2={hh - M.b} stroke="var(--viz-grid)" />
          <text x={r2(xs(v))} y={hh - M.b + 14} textAnchor="middle" fontSize={10.5} fill="var(--viz-text)">
            {fx(v)}
          </text>
        </g>
      ))}
      <line x1={M.l} x2={W - M.r} y1={hh - M.b} y2={hh - M.b} stroke="var(--viz-axis)" />
      <text x={r2((M.l + W - M.r) / 2)} y={hh - 4} textAnchor="middle" fontSize={11} fill="var(--viz-text)">
        {xl}
      </text>
      <text x={11} y={r2((M.t + hh - M.b) / 2)} textAnchor="middle" fontSize={11} fill="var(--viz-text)" transform={`rotate(-90 11 ${r2((M.t + hh - M.b) / 2)})`}>
        {yl}
      </text>
    </g>
  );
  const pot = (v: number) => {
    const e = Math.round(Math.log10(v));
    return e <= 3 ? String(10 ** e) : `10${'⁰¹²³⁴⁵⁶⁷⁸⁹'[e]}`;
  };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setHk('red');
        setMarcar(true);
        setLi(3);
        setNi(2);
      }}
      hint={en ? 'Change the heuristic and look for points above the diagonal. Then adjust λ and N: what does each buy you?' : 'Cambia de heurística y busca los puntos por encima de la diagonal. Después mueve λ y N: ¿qué compras con cada uno?'}
      controls={
        <>
          <Segmented label={en ? 'Heuristic' : 'Heurística'} value={hk} options={(['md', 'pdb', 'red'] as HKey[]).map((k) => ({ value: k, label: hName(k) }))} onChange={setHk} />
          <Toggle label={en ? `Hollow: states more than K = ${K} moves from the goal` : `Huecos: estados a más de K = ${K} movimientos de la meta`} checked={marcar} onChange={setMarcar} />
          <Slider label={en ? String.raw`Weight of g, $\lambda$` : String.raw`Peso de g, $\lambda$`} value={li} min={0} max={LAMS.length - 1} step={1} onChange={setLi} format={(v) => num(LAMS[v], 1)} color={VIZ(1)} />
          <Slider label={en ? 'Batch size, $N$' : 'Tamaño del lote, $N$'} value={ni} min={0} max={NS.length - 1} step={1} onChange={setNi} format={(v) => fmtCount(NS[v])} color={VIZ(1)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Overestimate by more than 0.5' : 'Sobreestiman en más de 0.5'} value={pct(st.over, 1)} color={st.over > 0 ? VIZ(8) : undefined} emphasis={st.over > 0} />
          <Readout label={en ? 'Mean $|h - h^*|$' : '$|h - h^*|$ medio'} value={num(st.err, 2)} />
          {hk === 'red' && <Readout label={en ? 'Mean error inside / outside distribution' : 'Error medio dentro / fuera de la distribución'} value={`${num(st.errIn, 2)} / ${num(st.errOut, 2)}`} />}
          <Readout label={en ? 'Maximum overestimate' : 'Mayor sobreestimación'} value={num(Math.max(0, st.maxo), 2)} />
          <Readout label={en ? `BWAS: solved (of ${NSEL})` : `BWAS: resueltas (de ${NSEL})`} value={`${celda.resueltas}`} />
          <Readout label={en ? 'Optimal' : 'Óptimas'} value={`${celda.optimas} ${en ? 'of' : 'de'} ${celda.resueltas}`} />
          <Readout label={en ? 'Mean cost / $C^*$ (worst)' : 'Coste medio / $C^*$ (peor)'} value={celda.ratio_medio == null ? (en ? 'none solved' : 'ninguna resuelta') : `${num(celda.ratio_medio, 3)} (${num(celda.ratio_max ?? 0, 2)})`} />
          <Readout label={en ? 'Median generated nodes' : 'Mediana de nodos generados'} value={num(celda.gen_med, 1)} emphasis />
          <Readout label={en ? 'Median iterations (batches)' : 'Mediana de iteraciones (lotes)'} value={num(celda.iters_med, 1)} />
          <Callout tone="info">
            <RichText text={en ? `Reference, A* with PDB: ${BASE.optimas} of ${NSEL} optimal with a median of ${num(BASE.gen_med, BASE.gen_med % 1 ? 1 : 0)} generated nodes.` : `Referencia, A* con la PDB: ${BASE.optimas} de ${NSEL} óptimas con una mediana de ${num(BASE.gen_med, BASE.gen_med % 1 ? 1 : 0)} nodos generados.`} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
          {en ? `${hName(hk)}: h(s) versus optimal cost h*(s), 300 states` : `${hName(hk)}: h(s) frente al coste óptimo h*(s), 300 estados`}
        </div>
        <svg width={W} height={H1} viewBox={`0 0 ${W} ${H1}`} role="img" aria-label={en ? 'Scatter plot of heuristic versus optimal cost' : 'Diagrama de dispersión de la heurística frente al coste óptimo'} style={{ display: 'block' }}>
          {eje(H1, x1, t1, (v) => String(v), y1, t1, (v) => String(v), en ? 'optimal cost h*(s)' : 'coste óptimo h*(s)', 'h(s)')}
          <line x1={r2(x1(0))} y1={r2(y1(0))} x2={r2(x1(hmax))} y2={r2(y1(hmax))} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="6 4" />
          <text x={r2(x1(hmax * 0.97))} y={r2(y1(hmax * 0.97) + 16)} textAnchor="start" fontSize={10.5} fill="var(--viz-text)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
            h = h*
          </text>
          {h.map((v, i) => {
            const over = v - HOPT[i] > 0.5;
            const fuera = KS[i] > K;
            const c = over ? VIZ(8) : COLOR[hk];
            return (
              <circle
                key={i}
                cx={r2(x1(HOPT[i] + JIT[i]))}
                cy={r2(y1(v))}
                r={narrow ? 2.4 : 3}
                fill={marcar && fuera ? 'none' : c}
                fillOpacity={0.6}
                stroke={c}
                strokeWidth={1}
              >
                <title>{`h* = ${HOPT[i]}, h = ${num(v, 2)}, ${KS[i]} ${en ? 'random moves' : 'movimientos aleatorios'}`}</title>
              </circle>
            );
          })}
        </svg>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.15rem 0.25rem' }}>
          {en ? `BWAS with the network: ${NSEL} instances, all λ and N combinations (selected one enlarged)` : `BWAS con la red: ${NSEL} instancias, todas las combinaciones de λ y N (la seleccionada, grande)`}
        </div>
        <svg width={W} height={H2} viewBox={`0 0 ${W} ${H2}`} role="img" aria-label={en ? 'Generated nodes versus relative BWAS cost for each lambda and N combination' : 'Nodos generados frente a coste relativo de BWAS para cada combinación de lambda y N'} style={{ display: 'block' }}>
          {eje(H2, x2, x2t, pot, y2, y2.ticks(5).filter((v) => v >= 1), (v) => num(v, 2), en ? 'median generated nodes (log scale)' : 'mediana de nodos generados (escala log)', en ? 'cost / C*' : 'coste / C*')}
          {NS.map((N, j) => {
            const pts = LAMS.map((l) => REJ.find((c) => c.lam === l && c.N === N)!).filter((c) => c.ratio_medio != null);
            return <path key={N} d={pts.map((c, i) => `${i ? 'L' : 'M'}${r2(x2(c.gen_med))},${r2(y2(c.ratio_medio!))}`).join(' ')} fill="none" stroke={VIZ(j + 4)} strokeWidth={1.4} strokeOpacity={0.8} />;
          })}
          {REJ.filter((c) => c.ratio_medio != null).map((c) => {
            const sel = c === celda;
            const j = NS.indexOf(c.N);
            return (
              <circle
                key={`${c.lam}-${c.N}`}
                cx={r2(x2(c.gen_med))}
                cy={r2(y2(c.ratio_medio!))}
                r={sel ? 7 : 3.5}
                fill={VIZ(j + 4)}
                stroke={sel ? 'var(--ink-1)' : 'var(--viz-surface)'}
                strokeWidth={sel ? 2 : 1}
                style={{ cursor: 'pointer' }}
                role="button"
                tabIndex={0}
                aria-label={`λ = ${c.lam}, N = ${c.N}`}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setLi(LAMS.indexOf(c.lam)); setNi(NS.indexOf(c.N)); } }}
                onClick={() => {
                  setLi(LAMS.indexOf(c.lam));
                  setNi(NS.indexOf(c.N));
                }}
              >
                <title>{`λ = ${c.lam}, N = ${c.N}: ${en ? 'cost' : 'coste'}/C* ${num(c.ratio_medio!, 3)}, ${fmtCount(Math.round(c.gen_med))} ${en ? 'nodes' : 'nodos'}`}</title>
              </circle>
            );
          })}
          <rect x={r2(x2(BASE.gen_med) - 5)} y={r2(y2(1) - 5)} width={10} height={10} fill="var(--ink-2)" transform={`rotate(45 ${r2(x2(BASE.gen_med))} ${r2(y2(1))})`} />
          <text x={r2(x2(BASE.gen_med))} y={r2(y2(1) - 12)} textAnchor="middle" fontSize={10.5} fill="var(--viz-text)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
            A* + PDB
          </text>
        </svg>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: `${hName(hk)}, $h \\le h^* + 0.5$`, color: COLOR[hk], kind: 'dot' },
            { label: en ? 'overestimates: $h > h^* + 0.5$' : 'sobreestima: $h > h^* + 0.5$', color: VIZ(8), kind: 'dot' },
            ...NS.map((N, j) => ({ label: `N = ${fmtCount(N)}`, color: VIZ(j + 4), kind: 'line' as const })),
            { label: en ? 'A* with PDB (optimal)' : 'A* con la PDB (óptimo)', color: 'var(--ink-2)', kind: 'dot' as const },
          ]}
        />
      </div>
    </Widget>
  );
}
