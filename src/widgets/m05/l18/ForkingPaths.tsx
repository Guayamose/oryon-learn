import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Widget, Slider, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  panelTitle,
  twoCols,
  scaleOf,
  linearTicks,
  rng,
  pctf,
  pfmt,
  genForkData,
  allPathP,
  configPaths,
  pathLabel,
  FORK_METRICS,
  FORK_OUTLIERS,
  FORK_SUBGROUPS,
  FORK_COVS,
  FORK_SIZES,
  FORK_TOTAL,
} from './lib';

/*
  Interactivo 3 de m05-l18: el jardín de los senderos que se bifurcan.
  Pregunta: si los datos son ruido puro, ¿cuántas decisiones de análisis «razonables» hacen falta para encontrar p < 0.05?
  Modelo: 60 personas, tratamiento asignado por sorteo, tres resultados Y₁, Y₂, Y₃ independientes N(0, 1) (más su media), sexo,
  edad y dos covariables, todo aleatorio: NO hay efecto en ningún sitio. Cuatro decisiones: qué métrica (4), qué atípicos
  excluir (4), en qué subgrupo (5) y con qué covariables (4): 320 caminos. Cada camino da el valor p del efecto del tratamiento
  (mínimos cuadrados y t de Student). La configuración dice cuántas opciones de cada decisión el analista está dispuesto a mirar.
  Panel izquierdo: los valores p de los caminos explorados en este estudio, ordenados. Panel derecho: la tasa real de falsos
  positivos del procedimiento «declaro hallazgo si algún camino da p < 0.05», medida en 250 estudios simulados.
*/

const REPS = 250;
const DEFAULT_CFG: [number, number, number, number] = [3, 3, 3, 2];
const DEFAULT_SEED = 5;
const C_SIG = 'var(--viz-8)';
const C_NS = 'var(--ink-3)';
const C_BEST = 'var(--viz-5)';
const C_FREE = 'var(--viz-1)';
const C_BONF = 'var(--viz-3)';

const OPTION_NAMES = [FORK_METRICS, FORK_OUTLIERS, FORK_SUBGROUPS, FORK_COVS];
const DIM_NAMES = ['Métrica', 'Atípicos', 'Subgrupo', 'Covariables'];

export default function ForkingPaths({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const translatedOptions: Record<string, string> = { 'media(Y₁, Y₂, Y₃)': 'mean(Y₁, Y₂, Y₃)', 'sin excluir': 'exclude none', 'excluir |z| > 3': 'exclude |z| > 3', 'excluir |z| > 2.5': 'exclude |z| > 2.5', 'excluir |z| > 2': 'exclude |z| > 2', 'todos': 'all', 'solo mujeres': 'women only', 'solo hombres': 'men only', 'los más jóvenes': 'youngest', 'los más mayores': 'oldest', 'sin covariables': 'no covariates', '+ C₁ y C₂': '+ C₁ and C₂' };
  const pathEn = (s: string) => s.split(' · ').map(v => translatedOptions[v] ?? v).join(' · ');
  const dimNames = en ? ['Metric', 'Outliers', 'Subgroup', 'Covariates'] : DIM_NAMES;
  const narrow = useNarrow();
  const [cfg, setCfg] = useState<[number, number, number, number]>(DEFAULT_CFG);
  const [seed, setSeed] = useState(DEFAULT_SEED);
  const [mc, setMc] = useState<{ all: Float64Array[]; single: number } | null>(null);
  const [refA, wA] = useWidth<HTMLDivElement>(430, 260);

  useEffect(() => {
    const id = setTimeout(() => {
      const g = rng(2024);
      const all: Float64Array[] = [];
      let hits = 0;
      for (let r = 0; r < REPS; r++) {
        const p = allPathP(genForkData(g));
        all.push(p);
        for (let i = 0; i < p.length; i++) if (p[i] < 0.05) hits++;
      }
      setMc({ all, single: hits / (REPS * FORK_TOTAL) });
    }, 40);
    return () => clearTimeout(id);
  }, []);

  const data = useMemo(() => allPathP(genForkData(rng(seed * 977 + 11))), [seed]);
  const idxs = useMemo(() => configPaths(cfg), [cfg]);
  const K = idxs.length;

  const cur = useMemo(() => {
    const ps = idxs.map((i) => ({ i, p: data[i] })).sort((a, b) => a.p - b.p);
    return { ps, best: ps[0], nSig: ps.filter((q) => q.p < 0.05).length };
  }, [idxs, data]);

  const rates = useMemo(() => {
    if (!mc) return null;
    let any = 0;
    let bonf = 0;
    let all = 0;
    for (const p of mc.all) {
      let mn = 1;
      for (const i of idxs) if (p[i] < mn) mn = p[i];
      if (mn < 0.05) any++;
      if (mn * K < 0.05) bonf++;
      let mnAll = 1;
      for (let i = 0; i < p.length; i++) if (p[i] < mnAll) mnAll = p[i];
      if (mnAll < 0.05) all++;
    }
    return { any: any / REPS, bonf: bonf / REPS, all: all / REPS };
  }, [mc, idxs, K]);

  const setDim = (d: number, v: number) =>
    setCfg((c) => {
      const n = [...c] as [number, number, number, number];
      n[d] = Math.round(v);
      return n;
    });

  /* panel izquierdo: valores p ordenados de los K caminos */
  const hA = narrow ? 240 : 270;
  const mA = { l: 40, r: 12, t: 14, b: 40 };
  const sxA = scaleOf(0, K + 1, mA.l, wA - mA.r);
  const syA = scaleOf(0, 1, hA - mA.b, mA.t);
  const rad = K > 150 ? 1.9 : K > 60 ? 2.5 : K > 20 ? 3.2 : 4;
  const dots: ReactNode[] = cur.ps.map((q, r) => <circle key={q.i} cx={sxA(r + 1)} cy={syA(q.p)} r={r === 0 ? rad + 2 : rad} fill={q.p < 0.05 ? C_SIG : 'var(--viz-surface)'} stroke={r === 0 && q.p < 0.05 ? C_BEST : q.p < 0.05 ? C_SIG : C_NS} strokeWidth={r === 0 ? 2.2 : 1.2} />);

  const reset = () => {
    setCfg(DEFAULT_CFG);
    setSeed(DEFAULT_SEED);
  };

  const found = cur.best.p < 0.05;
  const message = found
    ? `«Hallazgo»: p = ${pfmt(cur.best.p)} para ${pathLabel(cur.best.i)}. Pero el tratamiento se asignó por sorteo y no hay efecto en nada: ${cur.nSig} de los ${K} caminos que has mirado salen significativos por azar.`
    : `Esta vez ningún camino de los ${K} llega a $p < 0.05$ (el mejor, ${pfmt(cur.best.p)}). Con otro conjunto de datos, o con más caminos, es cuestión de tiempo.`;

  const chip = (active: boolean): CSSProperties => ({
    fontSize: 11,
    lineHeight: 1.2,
    padding: '2px 7px',
    borderRadius: 999,
    border: `1px solid ${active ? 'var(--accent)' : 'var(--viz-grid)'}`,
    background: active ? 'var(--accent-soft)' : 'transparent',
    color: active ? 'var(--ink)' : 'var(--ink-muted)',
    fontFamily: 'var(--font-sans)',
    whiteSpace: 'nowrap',
  });

  const cell = (v: number | null, color: string, mark?: number): ReactNode => (
    <div style={{ position: 'relative', height: 22, background: 'var(--surface-3)', borderRadius: 4, minWidth: 0 }}>
      {v !== null && <div style={{ position: 'absolute', inset: '0 auto 0 0', width: `${Math.min(100, 100 * v)}%`, background: color, borderRadius: 4, opacity: 0.9 }} />}
      {mark !== undefined && <div style={{ position: 'absolute', top: -2, bottom: -2, left: `${100 * mark}%`, width: 2, background: 'var(--ink)', opacity: 0.8 }} />}
      <span style={{ position: 'absolute', right: 6, top: 0, lineHeight: '22px', fontSize: 11.5, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: 'var(--ink)', textShadow: '0 0 3px var(--viz-surface), 0 0 3px var(--viz-surface)' }}>{v === null ? (en ? "calculating…" : 'calculando…') : pctf(v, v < 0.1 ? 1 : 0)}</span>
    </div>
  );
  const rowLabel: CSSProperties = { fontSize: 11.5, color: 'var(--ink)', lineHeight: 1.3, minWidth: 0 };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "The data are noise: treatment was randomly assigned. Start with all four decisions at 1 (one preregistered path), then open more options: each is a “reasonable” analysis. Watch the bar on the right rise: it is the actual false positive rate for someone choosing the best path." : "Los datos son ruido: el tratamiento se asignó por sorteo. Empieza con las cuatro decisiones en 1 (un solo camino, prerregistrado) y ve abriendo opciones: cada una es un análisis «razonable». Mira cómo sube la barra de la derecha, que es la tasa real de falsos positivos de quien se queda con el mejor camino."}
      controls={
        <>
          <Slider label={en ? "Metrics considered (of 4)" : "Métricas que miro (de 4)"} value={cfg[0]} min={1} max={FORK_SIZES[0]} step={1} onChange={(v) => setDim(0, v)} format={(v) => String(Math.round(v))} />
          <Slider label={en ? "Outlier exclusion rules (of 4)" : "Reglas de exclusión de atípicos (de 4)"} value={cfg[1]} min={1} max={FORK_SIZES[1]} step={1} onChange={(v) => setDim(1, v)} format={(v) => String(Math.round(v))} />
          <Slider label={en ? "Subgroups tested (of 5)" : "Subgrupos que pruebo (de 5)"} value={cfg[2]} min={1} max={FORK_SIZES[2]} step={1} onChange={(v) => setDim(2, v)} format={(v) => String(Math.round(v))} />
          <Slider label={en ? "Covariate sets (of 4)" : "Conjuntos de covariables (de 4)"} value={cfg[3]} min={1} max={FORK_SIZES[3]} step={1} onChange={(v) => setDim(3, v)} format={(v) => String(Math.round(v))} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? "Another pure-noise study" : "Otro estudio de ruido puro"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Paths explored" : "Caminos explorados"} value={en ? `${K} of ${FORK_TOTAL}` : `${K} de ${FORK_TOTAL}`} emphasis />
          <Readout label={en ? "Best p-value in this study" : "Mejor valor p de este estudio"} value={pfmt(cur.best.p)} color={C_BEST} emphasis />
          <Readout label={en ? "Paths with $p < 0.05$ in this study" : "Caminos con $p < 0.05$ en este estudio"} value={en ? `${cur.nSig} of ${K}` : `${cur.nSig} de ${K}`} color={C_SIG} />
          <Readout label={en ? "Actual false positives of your procedure" : "Falsos positivos reales de tu procedimiento"} value={rates ? pctf(rates.any, 0) : (en ? "calculating…" : 'calculando…')} emphasis color={C_FREE} />
          <Callout tone={found ? 'warn' : 'info'}>
            <RichText text={en ? (found ? `“Finding”: p = ${pfmt(cur.best.p)} for ${pathEn(pathLabel(cur.best.i))}. But treatment was randomly assigned and has no effect anywhere: ${cur.nSig} of the ${K} paths you examined are significant by chance.` : `This time none of the ${K} paths reaches $p < 0.05$ (the best is ${pfmt(cur.best.p)}). With another dataset or more paths, it is a matter of time.`) : message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.2)}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: '0.25rem 0.6rem', alignItems: 'center', margin: '0.1rem 0.25rem 0.5rem' }}>
            {OPTION_NAMES.map((opts, d) => (
              <div key={DIM_NAMES[d]} style={{ display: 'contents' }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--ink-2)', fontFamily: 'var(--font-sans)' }}>{dimNames[d]}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, minWidth: 0 }}>
                  {opts.map((o, k) => (
                    <span key={o} style={chip(k < cfg[d])}>
                      {en ? (translatedOptions[o] ?? o) : o}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div style={panelTitle}>
            <RichText text={en ? `Ordered p-values of the ${K} paths explored (red points: $p < 0.05$)` : `Valores p de los ${K} caminos explorados, ordenados (puntos rojos: $p < 0.05$)`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(0, K, 5)} yTicks={linearTicks(0, 1, 4)} xLabel={en ? "path (ordered by p-value)" : "camino (ordenado por valor p)"} yLabel={en ? "p-value" : "valor p"} ariaLabel={en ? "Ordered p-values of analysis paths explored on random data" : "Valores p ordenados de los caminos de análisis explorados sobre datos aleatorios"}>
              <rect x={mA.l} y={syA(0.05)} width={wA - mA.l - mA.r} height={Math.max(0, syA(0) - syA(0.05))} fill={C_SIG} fillOpacity={0.08} />
              <line x1={mA.l} x2={wA - mA.r} y1={syA(0.05)} y2={syA(0.05)} stroke={C_SIG} strokeWidth={1.5} strokeDasharray="5 3" />
              <line x1={sxA(1)} x2={sxA(K)} y1={syA(1 / K)} y2={syA(1)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 4" opacity={0.7} />
              {dots}
              <SvgText x={wA - mA.r - 4} y={syA(0.05) - 6} anchor="end" color={C_SIG} size={10.5}>
                p = 0.05
              </SvgText>
              <SvgText x={sxA(1) + 12} y={syA(Math.max(cur.best.p, 0.05)) - 9} color={C_BEST} size={10.5}>
                {en ? `best: ${pfmt(cur.best.p)}` : `mejor: ${pfmt(cur.best.p)}`}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: '$p < 0.05$', color: C_SIG, kind: 'dot' },
                { label: '$p \\ge 0.05$', color: C_NS, kind: 'dot' },
                { label: (en ? "ordered uniform p-values (reference)" : 'valores p uniformes ordenados (referencia)'), color: 'var(--ink-3)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Actual false positive rate in ${REPS} pure-noise studies (marker: 5%)` : `Tasa real de falsos positivos en ${REPS} estudios de ruido puro (marca: 5 %)`} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 0.95fr) minmax(0, 1.05fr)', gap: '0.5rem 0.7rem', alignItems: 'center', padding: '0.2rem 0.25rem' }}>
            <div style={rowLabel}>{en ? "One path, fixed before seeing the data" : "Un solo camino, fijado antes de ver los datos"}</div>
            {cell(mc ? mc.single : null, 'var(--ink-3)', 0.05)}
            <div style={rowLabel}>
              {en ? `Your procedure: best of ${K} ${K === 1 ? 'path' : 'paths'}` : `Tu procedimiento: mejor de ${K} ${K === 1 ? 'camino' : 'caminos'}`}
            </div>
            {cell(rates ? rates.any : null, C_FREE, 0.05)}
            <div style={rowLabel}>
              {en ? `Same, Bonferroni corrected (× ${K})` : `Lo mismo, corregido por Bonferroni (× ${K})`}
            </div>
            {cell(rates ? rates.bonf : null, C_BONF, 0.05)}
            <div style={rowLabel}>{en ? `Best of all ${FORK_TOTAL} paths` : `Mejor de los ${FORK_TOTAL} caminos`}</div>
            {cell(rates ? rates.all : null, C_SIG, 0.05)}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--ink-2)', margin: '0.6rem 0.25rem 0', lineHeight: 1.45 }}>
            <RichText
              text={en ? `The ${K} paths are not ${K} independent tests: they share data, so the actual rate (${rates ? pctf(rates.any, 0) : '…'}) is below $1 - 0.95^{${K}}$ = ${pctf(1 - 0.95 ** K, 0)}. Bonferroni, which assumes the worst case, stays below 5%: ${rates ? pctf(rates.bonf, 1) : '…'}.` : `Los ${K} caminos no son ${K} tests independientes: comparten datos, y por eso la tasa real (${rates ? pctf(rates.any, 0) : '…'}) queda por debajo de $1 - 0.95^{${K}}$ = ${pctf(1 - 0.95 ** K, 0)}. Bonferroni, que supone el peor caso, queda por debajo de 5 %: ${rates ? pctf(rates.bonf, 1) : '…'}.`}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}

