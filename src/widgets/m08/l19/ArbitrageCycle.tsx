import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Widget, Select, Slider, Button, Readout, Legend, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import GraphSvg, { type EdgeVis, type NodeVis } from './GraphSvg';
import { CURRENCIES, consistentRates, findArbitrage } from './lib';

/*
  Interactivo 3 de m08-l19: arbitraje de divisas.
  Tabla de tipos de cambio r[i][j] (unidades de j por unidad de i) convertida en un grafo con pesos −ln(tasa efectiva).
  Un ciclo cuyo producto de tasas supera 1 es un ciclo de peso negativo, y Bellman-Ford (con origen virtual) lo encuentra.
  Los precios base son inventados, no cotizaciones.
*/

const n = CURRENCIES.length;
const PAIRS: { i: number; j: number }[] = [];
for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j) PAIRS.push({ i, j });
const POS: [number, number][] = [
  [0.1, 0.16],
  [0.9, 0.16],
  [0.9, 0.84],
  [0.1, 0.84],
];
const EDGES = PAIRS.map((p) => ({ u: p.i, v: p.j }));

const sig = (x: number) => String(Number(x.toPrecision(6)));
const withBias = (pair: number, pct: number) => {
  const r = consistentRates();
  const { i, j } = PAIRS[pair];
  r[i][j] *= 1 + pct / 100;
  return r;
};

export default function ArbitrageCycle({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [pair, setPair] = useState(PAIRS.findIndex((p) => p.i === 0 && p.j === 3));
  const [bias, setBias] = useState(0.6);
  const [fee, setFee] = useState(0.1);
  const [rates, setRates] = useState<number[][]>(() => withBias(PAIRS.findIndex((p) => p.i === 0 && p.j === 3), 0.6));
  const [stamp, setStamp] = useState(0); // fuerza el repintado de las casillas sin control
  const [mounted, setMounted] = useState(false);
  const [wrapRef, w] = useWidth<HTMLDivElement>(600, 280);
  const narrow = useNarrow();
  useEffect(() => setMounted(true), []);

  const res = useMemo(() => (mounted ? findArbitrage(rates, fee) : null), [mounted, rates, fee]);
  const cyc = res?.cycle ?? [];
  const inCycle = (u: number, v: number) => cyc.some((c, k) => c === u && cyc[(k + 1) % cyc.length] === v);

  const applyBias = (p: number, b: number) => {
    setRates(withBias(p, b));
    setStamp((x) => x + 1);
  };
  const reset = () => {
    setPair(PAIRS.findIndex((p) => p.i === 0 && p.j === 3));
    setBias(0.6);
    setFee(0.1);
    applyBias(PAIRS.findIndex((p) => p.i === 0 && p.j === 3), 0.6);
  };

  const H = Math.round(Math.min(300, Math.max(230, w * 0.46)));
  const nodes: NodeVis[] = CURRENCIES.map((c, v) => ({
    label: c,
    fill: cyc.includes(v) ? `color-mix(in srgb, ${VIZ(8)} 24%, var(--viz-surface))` : 'var(--viz-surface)',
    stroke: cyc.includes(v) ? VIZ(8) : 'var(--ink-3)',
    sw: cyc.includes(v) ? 3 : 1.8,
  }));
  const edgeVis: EdgeVis[] = PAIRS.map((p) => {
    const on = inCycle(p.i, p.j);
    return {
      color: on ? VIZ(8) : 'var(--ink-3)',
      width: on ? 3.4 : 1.1,
      opacity: on ? 1 : 0.45,
      label: on ? `×${sig(rates[p.i][p.j] * (1 - fee / 100))}` : undefined,
      labelColor: VIZ(8),
      labelBold: true,
    };
  });

  const gain = res && cyc.length > 0 ? (res.product - 1) * 100 : 0;
  const start = cyc.length > 0 ? CURRENCIES[cyc[0]] : '';
  const cycleText = cyc.length > 0 ? [...cyc, cyc[0]].map((c) => CURRENCIES[c]).join(' → ') : '';

  const cell: CSSProperties = { padding: '0.18rem 0.25rem', textAlign: 'center', borderBottom: '1px solid var(--viz-grid)' };

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Change the pair's inconsistency and the fee. Arbitrage is possible only when the discrepancy exceeds the cost of the cycle. You can also enter rates directly in the table. Prices are hypothetical." : "Mueve la inconsistencia de un par y la comisión: el arbitraje existe solo mientras la desviación supera lo que cuestan las operaciones del ciclo. También puedes escribir tasas a mano en la tabla. Los precios son inventados."}
      controls={
        <>
          <Select label={en ? "Inconsistent pair" : "Par con inconsistencia"} value={String(pair)} onChange={(v) => { const p = Number(v); setPair(p); applyBias(p, bias); }} options={PAIRS.map((p, k) => ({ value: String(k), label: `${CURRENCIES[p.i]} → ${CURRENCIES[p.j]}` }))} />
          <Slider label={en ? "Pair inconsistency (%)" : "Inconsistencia del par (%)"} value={bias} min={-2} max={2} step={0.05} onChange={(v) => { setBias(v); applyBias(pair, v); }} format={(x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(2)} %`} />
          <Slider label={en ? "Fee per exchange (%)" : "Comisión por operación (%)"} value={fee} min={0} max={1} step={0.05} onChange={setFee} format={(x) => `${x.toFixed(2)} %`} />
          <Button onClick={() => { setBias(0); applyBias(pair, 0); }}>{en ? 'Consistent rates' : 'Tasas coherentes'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Cycle found" : "Ciclo encontrado"} value={cyc.length > 0 ? cycleText : res ? (en ? "none" : 'ninguno') : '…'} emphasis color={cyc.length > 0 ? VIZ(8) : VIZ(3)} />
          <Readout label={en ? "Gain per cycle" : "Ganancia por vuelta"} value={cyc.length > 0 ? `+${gain.toFixed(3)} %` : res ? '0 %' : '…'} color={VIZ(5)} />
          <Readout label={en ? "Cycle weight $\\sum -\\ln r$" : "Peso del ciclo $\\sum -\\ln r$"} value={res && cyc.length > 0 ? res.weightSum.toFixed(5).replace('-', '−') : res ? '≥ 0' : '…'} />
          <Readout label={cyc.length > 0 ? (en ? `10,000 ${start} after one cycle` : `10 000 ${start} tras una vuelta`) : (en ? "Starting capital of 10,000" : 'Capital de 10 000')} value={cyc.length > 0 && res ? (10000 * res.product).toFixed(2) : res ? '10 000' : '…'} />
          <Readout label={en ? "Bellman–Ford rounds" : "Rondas de Bellman-Ford"} value={res ? String(res.rounds) : '…'} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <GraphSvg locale={locale}
          width={w}
          height={H}
          pos={POS}
          edges={EDGES}
          nodes={nodes}
          edgeVis={edgeVis}
          narrow={narrow}
          padX={60}
          ariaLabel={en ? "Currency graph with an edge for each ordered pair. A red arbitrage cycle, when present, shows the rate at each step." : "Grafo de divisas con una arista por cada par ordenado; el ciclo de arbitraje, si existe, aparece en rojo con la tasa de cada paso"}
        />
        <Legend
          items={[
            { label: (en ? "arbitrage cycle (product of rates > 1)" : 'ciclo de arbitraje (producto de tasas > 1)'), color: VIZ(8), kind: 'line' },
            { label: (en ? "edge weight: $-\\ln(r \\cdot (1 - \\text{fee}))$" : 'peso de cada arista: $-\\ln(r \\cdot (1 - \\text{comisión}))$'), color: 'var(--ink-3)', kind: 'line' },
          ]}
        />
        <div style={{ overflowX: 'auto', minWidth: 0, margin: '0.5rem 0 0.3rem' }}>
          <table style={{ borderCollapse: 'collapse', font: '0.8rem var(--font-sans)', width: '100%', minWidth: 0, tableLayout: 'fixed' }}>
            <thead>
              <tr>
                <th style={{ ...cell, color: 'var(--ink-3)', fontSize: '0.72rem', textAlign: 'left' }}>{en ? '1 unit of ↓' : '1 unidad de ↓'}</th>
                {CURRENCIES.map((c) => (
                  <th key={c} style={{ ...cell, color: 'var(--ink-2)' }}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {CURRENCIES.map((ci, i) => (
                <tr key={ci}>
                  <td style={{ ...cell, textAlign: 'left', fontWeight: 700 }}>{ci}</td>
                  {CURRENCIES.map((cj, j) =>
                    i === j ? (
                      <td key={cj} style={{ ...cell, color: 'var(--ink-3)' }}>
                        ·
                      </td>
                    ) : (
                      <td key={cj} style={{ ...cell, background: inCycle(i, j) ? `color-mix(in srgb, ${VIZ(8)} 22%, transparent)` : 'transparent' }}>
                        <input
                          key={`${stamp}-${i}-${j}`}
                          type="number"
                          step="any"
                          min="0"
                          defaultValue={sig(rates[i][j])}
                          aria-label={(en ? `Exchange rate from ${ci} to ${cj}` : `Tipo de cambio de ${ci} a ${cj}`)}
                          onChange={(e) => {
                            const x = parseFloat(e.target.value);
                            if (!(x > 0) || !isFinite(x)) return;
                            setRates((r) => r.map((row, a) => row.map((val, b) => (a === i && b === j ? x : val))));
                          }}
                          style={{ width: '100%', maxWidth: '6.2rem', minWidth: 0, boxSizing: 'border-box', font: '0.8rem var(--font-sans)', textAlign: 'center', color: 'var(--ink)', background: 'var(--viz-surface)', border: '1px solid var(--viz-grid)', borderRadius: 6, padding: '0.15rem 0.1rem' }}
                        />
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ marginTop: '0.35rem', minHeight: '3.6em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          {res && cyc.length > 0 && (
            <RichText text={(en ? `Arbitrage exists. Following ${cycleText} multiplies capital by $${res.product.toFixed(5)}$. The cycle has negative weight $\\sum -\\ln r = ${res.weightSum.toFixed(5).replace('-', '−')}$, and $e^{-\\sum} = ${res.product.toFixed(5)}$. Bellman–Ford returns **one** negative cycle, which may not be the most profitable.` : `Hay arbitraje: dando la vuelta ${cycleText} el capital se multiplica por $${res.product.toFixed(5)}$. Es una vuelta de peso negativo, $\\sum -\\ln r = ${res.weightSum.toFixed(5).replace('-', '−')}$, y $e^{-\\sum} = ${res.product.toFixed(5)}$. Bellman-Ford devuelve **un** ciclo negativo, no necesariamente el más rentable.`)} />
          )}
          {res && cyc.length === 0 && <RichText text={en ? "There are no negative-weight cycles. The product of effective rates is at most 1 around any closed sequence of exchanges. Bellman–Ford distances then give consistent currency prices." : "No hay ciclos de peso negativo: para toda secuencia de cambios, el producto de las tasas efectivas es como mucho 1. Las distancias de Bellman-Ford son entonces unos precios coherentes de cada divisa."} />}
          {!res && 'Calculando…'}
        </div>
      </div>
    </Widget>
  );
}
