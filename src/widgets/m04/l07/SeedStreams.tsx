import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, Legend, RichText } from '@/widgets/kit';
import { type SeedScheme, fx, hash32, panelTitle, pearson, piHat, r2, sci, seedPair, stream, sup, svgHalo, svgText, useNarrow, useWidth } from './lib';

/*
  Interactivo 5 de m04-l07: ¿son independientes dos flujos aleatorios?
  Pregunta: si dos procesos paralelos usan semillas «distintas», ¿sus números son independientes?
  Dos procesos generan flujos con mulberry32 (generador de 32 bits) y cada uno estima π con 100 puntos; se repite 300 veces. Cuatro maneras de sembrarlos:
  la misma semilla; semillas consecutivas; semillas separadas por dos pasos internos del generador (el segundo flujo es el primero adelantado dos
  lugares); y semillas derivadas por mezcla hash de (semilla, índice), como hace SeedSequence.spawn. Tres vistas: los pares (A_k, B_k),
  la correlación cruzada por desfases (un pico revela el solape que la nube de puntos no ve) y las estimaciones de π de los dos procesos.
  Abajo, la cota de cumpleaños: probabilidad de que dos de W flujos de longitud L se solapen según el tamaño del estado del generador.
*/

const SCHEMES: { value: SeedScheme; label: string }[] = [
  { value: 'same', label: 'misma semilla' },
  { value: 'consecutive', label: 's y s + 1' },
  { value: 'overlap', label: 's y s + 2 pasos' },
  { value: 'spawn', label: 'hash (spawn)' },
];

const NS = 400; // longitud de los flujos para la correlación cruzada y la nube de puntos
const LAGS = 6;
const REPS = 300;
const M = 100; // puntos por estimación de π

function Scatter({ pts, W, label, lo, hi, diag, color }: { pts: [number, number][]; W: number; label: string; lo: number; hi: number; diag?: boolean; color: string }) {
  const s = Math.max(170, Math.min(W, 300));
  const pad = 26;
  const sc = (v: number) => pad + ((v - lo) / (hi - lo)) * (s - pad - 8);
  const sy = (v: number) => s - pad - ((v - lo) / (hi - lo)) * (s - pad - 8);
  const mid = (lo + hi) / 2;
  return (
    <svg width="100%" viewBox={`0 0 ${r2(s)} ${r2(s)}`} role="img" aria-label={label} style={{ display: 'block', maxWidth: 300, margin: '0 auto' }}>
      <rect x={pad} y={8} width={r2(s - pad - 8)} height={r2(s - pad - 8)} fill="var(--viz-surface)" stroke="var(--viz-axis)" />
      {[lo, mid, hi].map((v) => (
        <g key={v}>
          <text x={r2(sc(v) + (v === lo ? 8 : 0))} y={r2(s - pad + 13)} textAnchor="middle" style={svgText}>
            {fx(v, 1)}
          </text>
          <text x={pad - 4} y={r2(sy(v) + 4)} textAnchor="end" style={svgText}>
            {fx(v, 1)}
          </text>
        </g>
      ))}
      {diag && <line x1={r2(sc(lo))} y1={r2(sy(lo))} x2={r2(sc(hi))} y2={r2(sy(hi))} stroke="var(--ink-3)" strokeDasharray="4 3" />}
      {pts.map(([a, b], k) => (
        <circle key={k} cx={r2(sc(a))} cy={r2(sy(b))} r={2.2} fill={color} fillOpacity={0.6} />
      ))}
    </svg>
  );
}

export default function SeedStreams({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [scheme, setScheme] = useState<SeedScheme>('same');
  const [base, setBase] = useState(2024);
  const [lw, setLw] = useState(2); // log10 del número de procesos
  const [ll, setLl] = useState(9); // log10 de la longitud de cada flujo
  const narrow = useNarrow();
  const [ref, W] = useWidth<HTMLDivElement>(640, 280);

  const data = useMemo(() => {
    const [sa, sb] = seedPair(scheme, base, 0);
    const A = stream(sa, NS + 2 * LAGS);
    const B = stream(sb, NS + 2 * LAGS);
    // correlación cruzada: corr(A_k, B_{k+ℓ}) sobre NS valores
    const cc = Array.from({ length: 2 * LAGS + 1 }, (_, idx) => {
      const l = idx - LAGS;
      const xa: number[] = [];
      const xb: number[] = [];
      for (let k = LAGS; k < LAGS + NS; k++) {
        xa.push(A[k]);
        xb.push(B[k + l]);
      }
      return pearson(xa, xb);
    });
    const pairs: [number, number][] = Array.from({ length: 300 }, (_, k) => [A[LAGS + k], B[LAGS + k]]);
    // 300 repeticiones del experimento de dos procesos que estiman π
    const ea: number[] = [];
    const eb: number[] = [];
    for (let r = 0; r < REPS; r++) {
      const [s1, s2] = seedPair(scheme, hash32(base, 77), r);
      ea.push(piHat(stream(s1, 2 * M), M));
      eb.push(piHat(stream(s2, 2 * M), M));
    }
    const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
    const variance = (x: number[]) => {
      const mu = mean(x);
      return x.reduce((s, t) => s + (t - mu) ** 2, 0) / x.length;
    };
    const avg = ea.map((x, i) => (x + eb[i]) / 2);
    const vars = (variance(ea) + variance(eb)) / 2;
    return { cc, pairs, est: ea.map((x, i) => [x, eb[i]] as [number, number]), corrEst: pearson(ea, eb), ratio: variance(avg) / vars };
  }, [scheme, base]);

  const lagVals = data.cc.map((v, i) => ({ l: i - LAGS, v }));
  const peak = lagVals.reduce((b, x) => (Math.abs(x.v) > Math.abs(b.v) ? x : b), lagVals[0]);

  const colW = narrow ? W : Math.max(170, (W - 24) / 3);

  /* cota de cumpleaños: dos arcos de longitud L sobre un ciclo de periodo 2^b */
  const Wn = Math.round(10 ** lw);
  const L = Math.round(10 ** ll);
  const pairsN = (Wn * (Wn - 1)) / 2;
  // Cota por unión: posiciones iniciales iid uniformes sobre un ciclo de 2^b estados.
  const overlapBound = (bits: number) => Math.min(1, pairsN * Math.min(1, (2 * L - 1) / 2 ** bits));

  const status: Record<SeedScheme, { tone: 'info' | 'warn' | 'good'; text: string }> = {
    same: { tone: 'warn', text: (en ? "Both processes generate exactly the same numbers: $\\rho = 1$ at lag $0$ and pairs fall on the diagonal. Averaging estimates does not reduce variance (ratio $\\approx 1$ rather than $1/2$)." : 'Los dos procesos generan exactamente los mismos números: $\\rho = 1$ en el desfase $0$ y los pares caen sobre la diagonal. Promediar sus estimaciones no reduce la varianza (cociente $\\approx 1$, en lugar de $1/2$).') },
    consecutive: { tone: 'info', text: (en ? "Compare the observed correlations for consecutive seeds. Low observed correlation does not establish independence; other generators can produce strongly dependent streams from nearby seeds." : 'Compara las correlaciones observadas para semillas consecutivas. Una correlación observada pequeña no demuestra independencia; otros generadores pueden producir flujos muy dependientes a partir de semillas cercanas.') },
    overlap: { tone: 'warn', text: (en ? "The second stream is the first advanced two positions: $B_k = A_{k+2}$. The cloud of pairs $(A_k, B_k)$ looks perfect, but cross-correlation peaks at $\\rho = 1$ at lag $-2$, and $\\pi$ estimates are almost identical: averaging gains nothing." : 'El segundo flujo es el primero adelantado dos lugares: $B_k = A_{k+2}$. La nube de pares $(A_k, B_k)$ parece perfecta, pero la correlación cruzada tiene un pico $\\rho = 1$ en el desfase $-2$, y las estimaciones de $\\pi$ salen casi idénticas: el promedio no gana nada.') },
    spawn: { tone: 'info', text: (en ? "Seeds are derived by mixing the base seed and index with a hash. Compare the observed correlations and variance ratio: a hash and small observed correlations do not prove independence. For independent estimates of equal variance, averaging would halve the variance." : 'Las semillas se derivan mezclando la semilla base y el índice con una función hash. Compara las correlaciones observadas y el cociente de varianzas: el hash y unas correlaciones pequeñas no demuestran independencia. Para estimaciones independientes de igual varianza, el promedio reduciría la varianza a la mitad.') },
  };

  const cw = Math.max(170, Math.min(colW, 300));
  const bx0 = 30;
  const bwid = (cw - bx0 - 8) / (2 * LAGS + 1);
  const yb = (v: number) => 12 + (1 - (v + 0.3) / 1.3) * (cw - 12 - 30); // rango [−0.3, 1]

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setScheme('same');
        setBase(2024);
        setLw(2);
        setLl(9);
      }}
      hint={en ? "Try all four schemes and compare the three views. The point cloud alone is insufficient: inspect cross-correlation and estimates of $\\pi$." : "Prueba los cuatro esquemas y compara las tres vistas. La nube de puntos sola no basta: mira la correlación cruzada y las estimaciones de $\\pi$."}
      controls={
        <>
          <Segmented<SeedScheme> label={en ? "How the two processes are seeded" : "Cómo se siembran los dos procesos"} value={scheme} onChange={setScheme} options={en ? SCHEMES.map((s) => ({ ...s, label: ({ same: 'same seed', consecutive: 's and s + 1', overlap: 's and s + 2 steps', spawn: 'hash (spawn)' } as Record<SeedScheme, string>)[s.value] })) : SCHEMES} />
          <Button onClick={() => setBase((b) => b + 1)}>{en ? 'Another base seed' : 'Otra semilla base'}</Button>
          <Slider label={en ? "Parallel processes $W$" : "Procesos en paralelo $W$"} value={lw} min={1} max={5} step={0.25} onChange={setLw} format={(v) => String(Math.round(10 ** v))} color="var(--viz-3)" />
          <Slider label={en ? "Numbers per process $L$" : "Números por proceso $L$"} value={ll} min={3} max={15} step={0.5} onChange={setLl} format={(v) => (v % 1 === 0 ? `10${sup(v)}` : sci(10 ** v, 1))} color="var(--viz-2)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Correlation of $(A_k, B_k)$ (lag 0)" : "Correlación de $(A_k, B_k)$ (desfase 0)"} value={fx(data.cc[LAGS], 3)} />
          <Readout label={en ? "Cross-correlation peak" : "Pico de la correlación cruzada"} value={(en ? `${fx(peak.v, 2)} at lag ${peak.l}` : `${fx(peak.v, 2)} en el desfase ${peak.l}`).replace('-', '−')} emphasis />
          <Readout label={en ? "Correlation of the two $\\pi$ estimates" : "Correlación de las dos estimaciones de $\\pi$"} value={fx(data.corrEst, 3)} />
          <Readout label={en ? "$\\Var$(average) / $\\Var$(one process)" : "$\\Var$(promedio) / $\\Var$(un proceso)"} value={fx(data.ratio, 2)} emphasis />
          <Callout tone="info">
            <RichText text={en ? "Ideal model: $W$ starting positions are independent and uniform on a cycle of $2^b$ states. For one pair, the overlap probability is the smaller of $1$ and $(2L-1)/2^b$. Multiply it by $W(W-1)/2$ and cap at $1$ to obtain an upper bound; the values below are rounded approximations of that bound. They are not measured probabilities or guarantees for the hash." : 'Modelo ideal: las $W$ posiciones iniciales son independientes y uniformes sobre un ciclo de $2^b$ estados. Para una pareja, la probabilidad de solape es el menor de $1$ y $(2L-1)/2^b$. Multiplícala por $W(W-1)/2$ y limita el resultado a $1$ para obtener una cota superior; los valores siguientes son aproximaciones redondeadas de esa cota. No son probabilidades medidas ni garantías para el hash.'} />
          </Callout>
          <Readout label={en ? "Rounded approximation of bound, ideal 32-bit cycle" : "Aproximación redondeada de la cota, ciclo ideal de 32 bits"} value={overlapBound(32) === 1 ? '1' : sci(overlapBound(32), 1)} color="var(--viz-8)" />
          <Readout label={en ? "Rounded approximation of bound, ideal 128-bit cycle" : "Aproximación redondeada de la cota, ciclo ideal de 128 bits"} value={overlapBound(128) === 1 ? '1' : sci(overlapBound(128), 1)} color="var(--viz-3)" />
          <Callout tone={status[scheme].tone}>
            <RichText text={status[scheme].text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))', gap: '0.4rem 0.8rem', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Pairs $(A_k, B_k)$ from the two streams" : "Pares $(A_k, B_k)$ de los dos flujos"} />
          </div>
          <Scatter pts={data.pairs} W={colW} label={en ? "Pairs of numbers from the two streams" : "Pares de números de los dos flujos"} lo={0} hi={1} diag={scheme === 'same'} color="var(--viz-1)" />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Cross-correlation $\\mathrm{corr}(A_k, B_{k+\\ell})$ by lag $\\ell$" : "Correlación cruzada $\\mathrm{corr}(A_k, B_{k+\\ell})$ por desfase $\\ell$"} />
          </div>
          <svg width="100%" viewBox={`0 0 ${r2(cw)} ${r2(cw)}`} role="img" aria-label={en ? "Cross-correlation of the two streams by lag" : "Correlación cruzada entre los dos flujos según el desfase"} style={{ display: 'block', maxWidth: 300, margin: '0 auto' }}>
            {[0, 0.5, 1].map((t) => (
              <g key={t}>
                <line x1={bx0} x2={r2(cw - 6)} y1={r2(yb(t))} y2={r2(yb(t))} stroke={t === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} />
                <text x={bx0 - 4} y={r2(yb(t) + 4)} textAnchor="end" style={svgText}>
                  {fx(t, 1)}
                </text>
              </g>
            ))}
            {lagVals.map(({ l, v }, i) => {
              const big = Math.abs(v) > 0.5;
              const x = bx0 + i * bwid;
              return (
                <g key={l}>
                  <rect x={r2(x + bwid * 0.15)} y={r2(Math.min(yb(0), yb(v)))} width={r2(bwid * 0.7)} height={r2(Math.max(1, Math.abs(yb(v) - yb(0))))} rx={1.5} fill={big ? 'var(--viz-8)' : 'var(--viz-1)'} fillOpacity={0.85} />
                  {(bwid >= 24 || l % 2 === 0) && (
                    <text x={r2(x + bwid / 2)} y={r2(cw - 14)} textAnchor="middle" style={{ ...svgText, fontSize: 10, fontWeight: l === 0 ? 700 : 400 }}>
                      {String(l).replace('-', '−')}
                    </text>
                  )}
                  {big && (
                    <text x={r2(x + bwid / 2)} y={r2(yb(v) - 4)} textAnchor="middle" style={{ ...svgHalo, fontSize: 10.5, fontWeight: 700 }}>
                      {fx(v, 2)}
                    </text>
                  )}
                </g>
              );
            })}
            <text x={r2(bx0 + (bwid * (2 * LAGS + 1)) / 2)} y={r2(cw - 2)} textAnchor="middle" style={{ ...svgText, fontSize: 10.5, fill: 'var(--ink-3)' }}>
              {en ? 'lag ℓ' : 'desfase ℓ'}
            </text>
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "$\\pi$ estimates: process $A$ versus $B$" : "Estimaciones de $\\pi$: proceso $A$ frente a $B$"} />
          </div>
          <Scatter pts={data.est} W={colW} label={en ? "Pi estimates from both processes" : "Estimaciones de pi de los dos procesos"} lo={2.4} hi={3.9} diag color="var(--viz-5)" />
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? "small correlation (noise, $\\approx 1/\\sqrt{400}$)" : 'correlación pequeña (ruido, $\\approx 1/\\sqrt{400}$)'), color: 'var(--viz-1)', kind: 'area' },
          { label: (en ? "large correlation: overlap" : 'correlación grande: solape'), color: 'var(--viz-8)', kind: 'area' },
          { label: (en ? `diagonal: identical estimates (${REPS} repetitions of ${M} points)` : `diagonal: estimaciones idénticas (${REPS} repeticiones de ${M} puntos)`), color: 'var(--ink-3)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
