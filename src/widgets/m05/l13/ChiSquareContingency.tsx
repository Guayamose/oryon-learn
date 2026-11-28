import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Segmented, Select, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, linePath, rng, f2, pctf, pText, chi2sf, chi2pdf, analyseTable, residuals, permuteChi2 } from './lib';

/*
  Interactivo 3 de m05-l13: residuos de una tabla de contingencia.
  Pregunta: ¿qué celdas de una tabla 3 × 3 «explican» el χ² de independencia, y cuándo es fiable su valor p asintótico?
  El usuario edita los recuentos. Se calculan los esperados bajo independencia E_ij = (fila_i · columna_j)/N, los residuos de
  Pearson (O − E)/√E, los ajustados (aproximadamente N(0, 1) bajo independencia) y la contribución de cada celda al estadístico.
  Panel derecho: la distribución nula simulada (permutando las columnas entre las N unidades, lo que conserva los márgenes)
  frente a la χ² con (r − 1)(c − 1) grados de libertad; con esperados pequeños las dos se separan.
*/

type Mode = 'pearson' | 'adjusted' | 'contrib';
const ROWS = ['Búsqueda', 'Directo', 'Redes'];
const COLS = ['Gratis', 'Pro', 'Empresa'];
const B = 2000;
const NBINS = 36;
const C_SIM = 'var(--ink-3)';
const C_CHI = 'var(--viz-1)';
const C_OBS = 'var(--viz-5)';

const PRESETS: Record<string, { label: string; O: number[][] }> = {
  assoc: { label: 'Asociación moderada', O: [[40, 20, 10], [30, 35, 25], [10, 15, 25]] },
  indep: { label: 'Independencia exacta', O: [[30, 20, 10], [45, 30, 15], [15, 10, 5]] },
  one: { label: 'Una sola celda desviada', O: [[30, 20, 10], [45, 30, 15], [15, 10, 25]] },
  small: { label: 'Pocos datos (esperados pequeños)', O: [[3, 1, 0], [2, 4, 1], [0, 2, 5]] },
};

const tint = (v: number, mode: Mode): string => {
  if (mode === 'contrib') return `color-mix(in srgb, var(--viz-5) ${(Math.min(1, v / 0.4) * 58).toFixed(0)}%, transparent)`;
  const a = Math.min(1, Math.abs(v) / 3.2) * 58;
  return `color-mix(in srgb, ${v >= 0 ? 'var(--viz-1)' : 'var(--viz-8)'} ${a.toFixed(0)}%, transparent)`;
};

const stepBtn: CSSProperties = {
  flex: 1,
  minWidth: 0,
  padding: '0.05rem 0',
  border: '1px solid var(--viz-axis)',
  borderRadius: 5,
  background: 'var(--viz-surface)',
  color: 'var(--ink)',
  font: '600 0.9rem var(--font-sans)',
  cursor: 'pointer',
  lineHeight: 1.3,
};

const head: CSSProperties = { font: '600 0.72rem var(--font-sans)', color: 'var(--ink-2)', textAlign: 'center', alignSelf: 'center', padding: '0.1rem' };

export default function ChiSquareContingency({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const rowLabels = en ? ['Search', 'Direct', 'Social'] : ROWS;
  const colLabels = en ? ['Free', 'Pro', 'Enterprise'] : COLS;
  const presetLabels: Record<string, string> = { assoc: 'Moderate association', indep: 'Exact independence', one: 'One deviating cell', small: 'Few data (small expected counts)' };
  const narrow = useNarrow();
  const [O, setO] = useState<number[][]>(PRESETS.assoc.O.map((r) => [...r]));
  const [preset, setPreset] = useState('assoc');
  const [mode, setMode] = useState<Mode>('adjusted');
  const [seed, setSeed] = useState(1);
  const [ref, w] = useWidth<HTMLDivElement>(340, 240);

  const t = useMemo(() => analyseTable(O), [O]);
  const res = useMemo(() => residuals(O, t), [O, t]);
  const key = O.map((r) => r.join(',')).join(';');
  const sim = useMemo(() => {
    if (t.total === 0 || t.df === 0) return null;
    return permuteChi2(O, B, seed, rng(seed * 6007 + 11));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, seed]);

  const pChi = t.df > 0 ? chi2sf(t.chi2, t.df) : NaN;
  let pMc = NaN;
  if (sim) {
    let c = 0;
    for (let i = 0; i < sim.length; i++) if (sim[i] >= t.chi2 - 1e-9) c++;
    pMc = (c + 1) / (B + 1);
  }
  const small = t.E.flat().filter((e) => e < 5).length;
  const tiny = t.E.flat().filter((e) => e < 1).length;
  const cells = t.r * t.c;
  const cochranOk = small <= 0.2 * cells && tiny === 0;

  const contrib = t.E.map((row, i) => row.map((e, j) => (t.chi2 > 0 && e > 0 ? (O[i][j] - e) ** 2 / e / t.chi2 : 0)));
  let best = { i: 0, j: 0, v: -1 };
  contrib.forEach((row, i) => row.forEach((v, j) => v > best.v && (best = { i, j, v })));

  const setCell = (i: number, j: number, v: number) => {
    const val = Math.max(0, Math.min(999, Math.round(Number.isFinite(v) ? v : 0)));
    setO((prev) => prev.map((r, a) => r.map((x, b) => (a === i && b === j ? val : x))));
    setPreset('custom');
  };

  /* panel derecho */
  const hP = narrow ? 240 : 290;
  const m = { l: 36, r: 12, t: 14, b: 38 };
  let xMax = 8;
  if (t.df > 0) {
    let lo = 0;
    let hi = 400;
    for (let k = 0; k < 60; k++) {
      const mid = (lo + hi) / 2;
      if (chi2sf(mid, t.df) > 0.001) lo = mid;
      else hi = mid;
    }
    xMax = Math.max(lo, t.chi2 * 1.15, 6);
  }
  const bw = xMax / NBINS;
  const dens = new Float64Array(NBINS);
  // los valores más allá del eje se descartan (no se amontonan en la última casilla)
  if (sim) for (let i = 0; i < sim.length; i++) if (sim[i] < xMax) dens[Math.floor(sim[i] / bw)] += 1 / (B * bw);
  let ymax = 0.05;
  for (let b = 0; b < NBINS; b++) ymax = Math.max(ymax, dens[b]);
  const yMax = ymax * 1.2;
  const sx = scaleOf(0, xMax, m.l, w - m.r);
  const sy = scaleOf(0, yMax, hP - m.b, m.t);
  const xs: number[] = [];
  const ys: number[] = [];
  if (t.df > 0) for (let k = 1; k <= 160; k++) {
    const x = (xMax * k) / 160;
    xs.push(x);
    ys.push(chi2pdf(x, t.df));
  }

  const preview = (i: number, j: number) => {
    const v = mode === 'pearson' ? res.pearson[i][j] : mode === 'adjusted' ? res.adjusted[i][j] : contrib[i][j];
    return v;
  };

  const message = t.total === 0 || t.df === 0
    ? (en ? 'The table is degenerate (an empty row or column): there is nothing to test.' : 'La tabla es degenerada (una fila o una columna vacía): no hay nada que contrastar.')
    : !cochranOk
      ? (en ? `${small} of ${cells} cells have expected counts below 5 (${tiny ? `${tiny} below 1` : 'none below 1'}): Cochran's rule is not met. The asymptotic p value is ${f2(pChi, 4)} and the simulated value is ${f2(pMc, 4)}. Use the simulated value or an exact test.` : `${small} de ${cells} celdas tienen esperado menor que 5 (${tiny ? `${tiny} menor que 1` : 'ninguna menor que 1'}): no se cumple la regla de Cochran. El valor p asintótico es ${f2(pChi, 4)} y el de la simulación, ${f2(pMc, 4)}. Fíate del simulado, o usa un test exacto.`)
      : pChi < 0.05
        ? (en ? `Independence is rejected ($p = ${pText(pChi)}$). The “${rowLabels[best.i]} and ${colLabels[best.j]}” cell contributes ${pctf(best.v, 0)} of the statistic; consider it when interpreting the result.` : `Se rechaza la independencia ($p = ${pText(pChi)}$). La celda «${ROWS[best.i]} y ${COLS[best.j]}» aporta el ${pctf(best.v, 0)} del estadístico; cuenta con ella al contar la historia.`)
        : (en ? `Independence is not rejected ($p = ${pText(pChi)}$). A table that appears associated can be consistent with chance when data are scarce.` : `No se rechaza la independencia ($p = ${pText(pChi)}$). Una tabla con apariencia de asociación puede ser compatible con el azar si hay pocos datos.`);

  const reset = () => {
    setO(PRESETS.assoc.O.map((r) => [...r]));
    setPreset('assoc');
    setMode('adjusted');
    setSeed(1);
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Edit counts using the buttons or by typing. Color marks cells that depart from independence: blue for more than expected, red for less. Switch to Few data and compare the asymptotic and simulated p values." : "Edita los recuentos con los botones o escribiendo. El color marca qué celdas se apartan de la independencia: azul, más de lo esperado; rojo, menos. Pasa a «Pocos datos» y compara el valor p asintótico con el simulado."}
      controls={
        <>
          <Select
            label={en ? "Starting table" : "Tabla de partida"}
            value={preset}
            options={[...Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: en ? presetLabels[k] : v.label })), ...(preset === 'custom' ? [{ value: 'custom', label: en ? 'Edited table' : 'Tabla editada' }] : [])]}
            onChange={(k) => {
              if (PRESETS[k]) {
                setO(PRESETS[k].O.map((r) => [...r]));
                setPreset(k);
              }
            }}
          />
          <Segmented
            label={en ? "Color by" : "Colorear por"}
            value={mode}
            options={[
              { value: 'pearson', label: en ? 'Pearson residual' : 'Residuo de Pearson' },
              { value: 'adjusted', label: en ? 'Adjusted residual' : 'Residuo ajustado' },
              { value: 'contrib', label: en ? 'Contribution to $\\chi^2$' : 'Contribución a $\\chi^2$' },
            ]}
            onChange={(v) => setMode(v as Mode)}
          />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Repeat simulation' : 'Repetir la simulación'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Pearson statistic $X^2$ | ratio $G$" : "Estadístico de Pearson $X^2$ | razón $G$"} value={`${f2(t.chi2, 2)} | ${f2(t.g, 2)}`} emphasis />
          <Readout label={en ? "Degrees of freedom $(r-1)(c-1)$" : "Grados de libertad $(r-1)(c-1)$"} value={String(t.df)} />
          <Readout label={en ? "Asymptotic p value (χ²)" : "Valor p asintótico (χ²)"} value={pText(pChi)} color={C_CHI} />
          <Readout label={en ? `Simulated p value (${B} permutations)` : `Valor p por simulación (${B} permutaciones)`} value={pText(pMc)} color={C_SIM} />
          <Readout label={en ? "Cramér's $V$ | minimum expected" : "$V$ de Cramér | esperado mínimo"} value={`${f2(t.cramerV, 2)} | ${f2(Math.min(...t.E.flat()), 1)}`} />
          <Callout tone={!cochranOk || t.df === 0 ? 'warn' : 'info'}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.05)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Entry channel (rows) by subscribed plan (columns), $N = ${t.total}$` : `Canal de entrada (filas) por plan contratado (columnas), $N = ${t.total}$`} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) repeat(3, minmax(0, 1.1fr)) minmax(0, 0.55fr)', gap: 4 }}>
            <div />
            {COLS.map((c) => (
              <div key={c} style={head}>
                {colLabels[COLS.indexOf(c)]}
              </div>
            ))}
            <div style={head}>total</div>
            {O.map((row, i) => (
              <div key={ROWS[i]} style={{ display: 'contents' }}>
                <div style={{ ...head, textAlign: 'right', paddingRight: 4 }}>{rowLabels[i]}</div>
                {row.map((o, j) => {
                  const v = preview(i, j);
                  const lowE = t.E[i][j] < 5;
                  return (
                    <div key={j} style={{ minWidth: 0, background: tint(v, mode), border: `1px solid ${lowE ? 'var(--viz-4)' : 'var(--viz-axis)'}`, borderStyle: lowE ? 'dashed' : 'solid', borderRadius: 8, padding: '0.25rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={999}
                        value={o}
                        aria-label={en ? `Count ${rowLabels[i]}, ${colLabels[j]}` : `Recuento ${ROWS[i]}, ${COLS[j]}`}
                        onChange={(e) => setCell(i, j, Number(e.target.value))}
                        style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', textAlign: 'center', font: '700 1rem var(--font-sans)', fontVariantNumeric: 'tabular-nums', background: 'transparent', color: 'var(--ink)', border: 'none', outline: 'none', padding: '0.05rem 0' }}
                      />
                      <div style={{ display: 'flex', gap: 3 }}>
                        <button type="button" aria-label={en ? "Subtract one" : "Restar uno"} style={stepBtn} onClick={() => setCell(i, j, o - 1)}>
                          −
                        </button>
                        <button type="button" aria-label={en ? "Add one" : "Sumar uno"} style={stepBtn} onClick={() => setCell(i, j, o + 1)}>
                          +
                        </button>
                      </div>
                      <div style={{ font: '500 0.68rem var(--font-sans)', color: 'var(--ink-2)', textAlign: 'center', lineHeight: 1.25, fontVariantNumeric: 'tabular-nums' }}>
                        E = {f2(t.E[i][j], 1)}
                        <br />
                        {mode === 'contrib' ? pctf(contrib[i][j], 0) : `res ${v >= 0 ? '+' : ''}${f2(v, 1)}`}
                      </div>
                    </div>
                  );
                })}
                <div style={{ ...head, fontVariantNumeric: 'tabular-nums' }}>{t.rowSum[i]}</div>
              </div>
            ))}
            <div style={{ ...head, textAlign: 'right', paddingRight: 4 }}>total</div>
            {t.colSum.map((cs, j) => (
              <div key={j} style={{ ...head, fontVariantNumeric: 'tabular-nums' }}>
                {cs}
              </div>
            ))}
            <div style={{ ...head, fontVariantNumeric: 'tabular-nums' }}>{t.total}</div>
          </div>
          <div style={{ marginTop: '0.4rem', font: '500 0.72rem var(--font-sans)', color: 'var(--ink-2)' }}>
            <RichText text={en ? "Dashed border: expected count below 5." : "Borde discontinuo: esperado menor que 5."} />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Statistic distribution under independence: ${B} permutations versus $\\chi^2_{${t.df}}$` : `Distribución del estadístico bajo independencia: ${B} permutaciones frente a $\\chi^2_{${t.df}}$`} />
          </div>
          <div ref={ref} style={{ minWidth: 0 }}>
            <Frame width={w} height={hP} m={m} sx={sx} sy={sy} xTicks={linearTicks(0, xMax, 5)} yTicks={[]} xLabel={en ? "χ² statistic" : "estadístico χ²"} ariaLabel={en ? "Simulated chi-square statistic distribution under independence versus theoretical chi-square distribution" : "Distribución simulada del estadístico chi cuadrado bajo independencia frente a la distribución chi cuadrado teórica"}>
              {Array.from({ length: NBINS }, (_, b) => (
                <rect key={b} x={sx(b * bw) + 0.5} y={sy(dens[b])} width={Math.max(0.5, sx(bw) - sx(0) - 1)} height={Math.max(0, sy(0) - sy(dens[b]))} fill={C_SIM} fillOpacity={0.45} />
              ))}
              {t.df > 0 && <path d={linePath(xs, ys, sx, sy)} fill="none" stroke={C_CHI} strokeWidth={2.4} />}
              {t.df > 0 && (
                <>
                  <line x1={sx(t.chi2)} x2={sx(t.chi2)} y1={m.t} y2={hP - m.b} stroke={C_OBS} strokeWidth={2.4} />
                  <SvgText x={sx(t.chi2) + (t.chi2 > xMax * 0.7 ? -5 : 5)} y={m.t + 12} anchor={t.chi2 > xMax * 0.7 ? 'end' : 'start'} color={C_OBS} size={11}>
                    {`${en ? 'observed' : 'observado'} ${f2(t.chi2, 1)}`}
                  </SvgText>
                </>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'permutations (fixed margins)' : 'permutaciones (márgenes fijos)', color: C_SIM, kind: 'area' },
                { label: en ? `theoretical $\\chi^2_{${t.df}}$` : `$\\chi^2_{${t.df}}$ teórica`, color: C_CHI, kind: 'line' },
                { label: en ? 'observed statistic' : 'estadístico observado', color: C_OBS, kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
