import { useMemo, useState, type ReactElement } from 'react';
import { Widget, Slider, Segmented, ControlGroup, Readout, Callout, RichText, LineChart, Legend, useWidth, r2, num } from '@/widgets/kit';
import { bloomPositions, bloomTheory, buildBloom, measureFpr, type BloomMode } from './lib';

/*
  Interactivo 1 de m08-l24: falsos positivos de un filtro de Bloom.
  Pregunta: ¿cuántos hashes conviene usar y cuánto se equivoca el filtro?
  Izquierda: el array de m bits tras insertar n claves con k hashes; una consulta de una clave ausente se dibuja con sus
  k posiciones (verde si alguna está a 0: negativo correcto; roja si todas están a 1: falso positivo). Debajo, 48 consultas.
  Derecha: tasa de falsos positivos medida (20 filtros × 1000 consultas por cada k) frente a (1 − e^(−kn/m))^k.
  Con posiciones consecutivas (hashes correlacionados) la medida se separa de la teoría.
*/

const MODES: { value: BloomMode; label: string }[] = [
  { value: 'indep', label: 'Independientes' },
  { value: 'double', label: 'Doble' },
  { value: 'run', label: 'Consecutivas' },
];
const KMAX = 14;
const NQ = 48;
const SEED = 1;
const REPS = 20;
const QUERIES = 1000;

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
/** etiquetas compactas del eje logarítmico (10⁻³ en lugar de 0.001, que choca con el título del eje) */
const pow10 = (v: number) => {
  const e = Math.round(Math.log10(v));
  return e === 0 ? '1' : `10${String(e).split('').map((c) => SUP[c] ?? c).join('')}`;
};

const fmtP = (p: number) => (p === 0 ? '0' : p < 0.001 ? p.toExponential(1).replace('-', '−') : `${num(100 * p, p < 0.01 ? 2 : 1)} %`);

export default function BloomFPR({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [m, setM] = useState(256);
  const [n, setN] = useState(32);
  const [k, setK] = useState(3);
  const [mode, setMode] = useState<BloomMode>('indep');
  const [q, setQ] = useState<number | null>(null);
  const [wrapRef, W] = useWidth<HTMLDivElement>(360, 240);

  const nEff = Math.min(n, Math.floor(m / 2));
  const { bits } = useMemo(() => buildBloom(nEff, k, m, mode, SEED), [nEff, k, m, mode]);
  const ones = bits.reduce((a, b) => a + b, 0);

  // 48 consultas de claves ausentes sobre el filtro dibujado
  const queries = useMemo(
    () =>
      Array.from({ length: NQ }, (_, i) => {
        const pos = bloomPositions(1_000_000 + i, k, m, mode, SEED);
        return { pos, fp: pos.every((p) => bits[p] === 1) };
      }),
    [bits, k, m, mode],
  );
  const fpShown = queries.filter((x) => x.fp).length;
  const firstFp = queries.findIndex((x) => x.fp);
  const sel = q ?? (firstFp >= 0 ? firstFp : 0);
  const cur = queries[sel];

  // curva medida para k = 1..KMAX (solo depende de m, n y el modo)
  const measured = useMemo(() => {
    const pts: [number, number][] = [];
    for (let kk = 1; kk <= KMAX; kk++) pts.push([kk, measureFpr(nEff, kk, m, mode, REPS, QUERIES)]);
    return pts;
  }, [nEff, m, mode]);
  const fine = Array.from({ length: 80 }, (_, i) => 1 + ((KMAX - 1) * i) / 79).map((kk) => [r2(kk), bloomTheory(nEff, kk, m)] as [number, number]);
  const kStar = nEff > 0 ? (m / nEff) * Math.LN2 : KMAX;
  const fprMin = nEff > 0 ? 0.5 ** kStar : 0;
  const meas = measured[k - 1][1];
  const theo = bloomTheory(nEff, k, m);
  const floor = 1e-4;
  const measPts = measured.filter((p) => p[1] > 0).map((p) => [p[0], Math.max(p[1], floor)] as [number, number]);
  const kBestInt = measured.reduce((b, p) => (p[1] < measured[b - 1][1] ? p[0] : b), 1);

  const message = (() => {
    if (en) {
      if (nEff === 0) return 'With no inserted keys, all bits are 0 and no query returns positive.';
      if (mode === 'run' && meas > 1.5 * theo) return `With consecutive positions, a key's $k$ positions are not independent: if the first falls in a region marked by another key, the others almost certainly do too. The measured rate is ${num(meas / Math.max(theo, 1e-9), 1)} times the theoretical rate.`;
      if (k > kStar * 1.6) return `Too many hashes: each key sets ${k} bits and the array saturates (${num((100 * ones) / m, 0)}% ones). Above $k^* \\approx ${num(kStar, 1)}$, each extra hash worsens the rate.`;
      if (k < kStar / 1.6) return `Too few hashes: ${num((100 * (m - ones)) / m, 0)}% of the array remains 0, but a query checks only ${k} bit(s). Increase $k$ toward $k^* = (m/n)\\ln 2 \\approx ${num(kStar, 1)}$.`;
      return `Near the optimum: at $k^* = (m/n)\\ln 2 \\approx ${num(kStar, 1)}$, exactly half the bits would be 1 (here ${num((100 * ones) / m, 0)}%) and the rate would be $2^{-k^*}$. Try neighboring integers and compare measured rates.`;
    }
    if (nEff === 0) return 'Sin claves insertadas, todos los bits están a 0 y ninguna consulta da positivo.';
    if (mode === 'run' && meas > 1.5 * theo)
      return `Con posiciones consecutivas, las $k$ posiciones de una clave no son independientes: si la primera cae en una zona marcada por otra clave, las siguientes casi seguro también. La tasa medida es ${num(meas / Math.max(theo, 1e-9), 1)} veces la teórica.`;
    if (k > kStar * 1.6) return `Demasiados hashes: cada clave pone ${k} bits a 1 y el array se satura (${num((100 * ones) / m, 0)} % de unos). Por encima de $k^* \\approx ${num(kStar, 1)}$ cada hash extra empeora la tasa.`;
    if (k < kStar / 1.6) return `Pocos hashes: el ${num((100 * (m - ones)) / m, 0)} % del array sigue a 0, pero una consulta solo mira ${k} bit${k > 1 ? 's' : ''}. Sube $k$ hacia $k^* = (m/n)\\ln 2 \\approx ${num(kStar, 1)}$.`;
    return `Zona del óptimo: en $k^* = (m/n)\\ln 2 \\approx ${num(kStar, 1)}$ exactamente la mitad de los bits estaría a 1 (aquí ${num((100 * ones) / m, 0)} %) y la tasa valdría $2^{-k^*}$. Prueba los enteros vecinos y compara la tasa medida.`;
  })();

  /* ------------------------------ dibujo del array ------------------------------ */
  const cols = W < 330 ? 16 : 32;
  const pad = 4;
  const cs = Math.max(8, Math.floor((W - 2 * pad) / cols));
  const rows = Math.ceil(m / cols);
  const H = rows * cs + 2 * pad;
  const qset = new Set(cur?.pos ?? []);
  const cells: ReactElement[] = [];
  for (let i = 0; i < m; i++) {
    const x = pad + (i % cols) * cs;
    const y = pad + Math.floor(i / cols) * cs;
    const on = bits[i] === 1;
    const inQ = qset.has(i);
    cells.push(
      <rect
        key={i}
        x={r2(x + 0.75)}
        y={r2(y + 0.75)}
        width={r2(cs - 1.5)}
        height={r2(cs - 1.5)}
        rx={2}
        fill={on ? 'var(--viz-1)' : 'var(--surface-3)'}
        fillOpacity={on ? 0.8 : 1}
        stroke={inQ ? (on ? 'var(--viz-8)' : 'var(--viz-3)') : 'none'}
        strokeWidth={inQ ? 2.6 : 0}
      />,
    );
  }

  const qcs = Math.max(10, Math.min(18, Math.floor((W - 8) / 24)));
  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? 'Click a query in the lower row to see its k positions. Use the k slider to find the curve minimum.' : 'Pulsa una consulta de la fila inferior para ver sus k posiciones. Busca con el deslizador de k el mínimo de la curva.'}
      onReset={() => {
        setM(256);
        setN(32);
        setK(3);
        setMode('indep');
        setQ(null);
      }}
      controls={
        <>
          <ControlGroup title={en ? 'Size' : 'Tamaño'}>
            <Slider label="Bits $m$" value={m} min={64} max={512} step={32} onChange={(v) => { setM(v); setQ(null); }} format={(v) => String(v)} />
            <Slider label={en ? 'Inserted keys $n$' : 'Claves insertadas $n$'} value={nEff} min={0} max={Math.floor(m / 2)} step={1} onChange={(v) => { setN(v); setQ(null); }} format={(v) => String(v)} />
          </ControlGroup>
          <ControlGroup title="Hashes">
            <Slider label={en ? 'Number of hashes $k$' : 'Número de hashes $k$'} value={k} min={1} max={KMAX} step={1} onChange={(v) => { setK(v); setQ(null); }} format={(v) => String(v)} color="var(--viz-1)" />
            <Segmented label={en ? 'How positions are chosen' : 'Cómo se eligen las posiciones'} value={mode} onChange={(v) => { setMode(v); setQ(null); }} options={MODES.map((x) => ({ ...x, label: en ? ({ indep: 'Independent', double: 'Double', run: 'Consecutive' } as Record<BloomMode, string>)[x.value] : x.label }))} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Measured false positives (20,000 queries)' : 'Falsos positivos medidos (20 000 consultas)'} value={fmtP(meas)} emphasis />
          <Readout label={en ? 'Theory $(1 - e^{-kn/m})^k$' : 'Teoría $(1 - e^{-kn/m})^k$'} value={fmtP(theo)} />
          <Readout label={en ? 'Bits set: measured / $1 - e^{-kn/m}$' : 'Bits a 1: medido / $1 - e^{-kn/m}$'} value={`${num(ones / m, 3)} / ${num(1 - Math.exp((-k * nEff) / m), 3)}`} />
          <Readout label={en ? 'Optimum $k^* = (m/n)\\ln 2$' : 'Óptimo $k^* = (m/n)\\ln 2$'} value={nEff > 0 ? `${num(kStar, 2)} (${en ? 'best measured integer' : 'mejor entero medido'}: ${kBestInt})` : '∞'} />
          <Readout label={en ? 'Minimum rate $2^{-k^*}$ and bits per key' : 'Tasa mínima $2^{-k^*}$ y bits por clave'} value={nEff > 0 ? `${fmtP(fprMin)} ${en ? 'with' : 'con'} ${num(m / nEff, 1)} ${en ? 'bits/key' : 'bits/clave'}` : '0'} />
          <Callout tone={mode === 'run' && meas > 1.5 * theo ? 'warn' : Math.abs(k - kStar) <= Math.max(1, kStar * 0.3) ? 'good' : 'info'}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '0.75rem 1rem', alignItems: 'start', minWidth: 0 }}>
        <div ref={wrapRef} style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.25rem' }}>
            <RichText text={en ? `The array: $m = ${m}$ bits, $n = ${nEff}$ keys, $k = ${k}$ (${ones} bits set)` : `El array: $m = ${m}$ bits, $n = ${nEff}$ claves, $k = ${k}$ (${ones} bits a 1)`} />
          </div>
          <svg width={W} height={H} role="img" aria-label={en ? 'Bloom filter bit array with positions of the selected query' : 'Array de bits del filtro de Bloom con las posiciones de la consulta seleccionada'} style={{ display: 'block', background: 'var(--surface-2)', borderRadius: 6 }}>
            {cells}
          </svg>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0.6rem 0.1rem 0.25rem' }}>
            {en ? `${NQ} queries for absent keys: ${fpShown} false positive(s)` : `${NQ} consultas de claves que no están: ${fpShown} falso${fpShown === 1 ? '' : 's'} positivo${fpShown === 1 ? '' : 's'}`}
          </div>
          <div role="group" aria-label={en ? 'Queries for absent keys' : 'Consultas de claves ausentes'} style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
            {queries.map((x, i) => (
              <button
                key={i}
                type="button"
                aria-label={en ? `query ${i + 1}: ${x.fp ? 'false positive' : 'correct negative'}` : `consulta ${i + 1}: ${x.fp ? 'falso positivo' : 'negativo correcto'}`}
                aria-pressed={i === sel}
                onClick={() => setQ(i)}
                style={{
                  width: qcs,
                  height: qcs,
                  padding: 0,
                  borderRadius: 3,
                  cursor: 'pointer',
                  background: x.fp ? 'var(--viz-8)' : 'var(--surface-3)',
                  border: i === sel ? '2px solid var(--ink)' : '1px solid var(--line-strong)',
                }}
              />
            ))}
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', padding: '0.45rem 0.1rem 0' }}>
            {cur && (
              <RichText
                text={
                  en ? (cur.fp ? `Query ${sel + 1}: all ${k} positions are 1 (red outline), although the key was never inserted. **False positive.**` : `Query ${sel + 1}: ${cur.pos.filter((p) => bits[p] === 0).length} of its ${k} positions are 0 (green outline). The filter answers “absent” and is certainly correct.`) : cur.fp
                    ? `Consulta ${sel + 1}: sus ${k} posiciones están a 1 (contorno rojo), aunque la clave nunca se insertó. **Falso positivo.**`
                    : `Consulta ${sel + 1}: ${cur.pos.filter((p) => bits[p] === 0).length} de sus ${k} posiciones están a 0 (contorno verde). El filtro responde «no está» y acierta seguro.`
                }
              />
            )}
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.25rem' }}>
            <RichText text={en ? 'False-positive rate versus $k$ (log scale)' : 'Tasa de falsos positivos frente a $k$ (escala log)'} />
          </div>
          <LineChart
            height={Math.max(240, Math.min(320, H + 120))}
            x={{ label: en ? 'k (number of hashes)' : 'k (número de hashes)', domain: [1, KMAX], ticks: 7 }}
            y={{ label: en ? 'false positives' : 'falsos positivos', log: true, domain: [floor, 1], format: pow10 }}
            marker={k}
            endDots={false}
            series={[
              { name: en ? 'measured' : 'medida', points: measPts, color: 'var(--viz-1)' },
              { name: en ? 'theory (1 − e^(−kn/m))^k' : 'teoría (1 − e^(−kn/m))^k', points: fine.map(([a, b]) => [a, Math.max(b, floor)] as [number, number]), color: 'var(--ink-2)', dashed: true },
              ...(nEff > 0 && kStar <= KMAX
                ? [{ name: 'k* = (m/n) ln 2', points: [[r2(kStar), floor], [r2(kStar), 1]] as [number, number][], color: 'var(--viz-5)', dashed: true }]
                : []),
            ]}
          />
          <div style={{ marginTop: '0.35rem' }}>
            <Legend
              items={[
                { label: en ? 'bit set to 1' : 'bit a 1', color: 'var(--viz-1)', kind: 'area' },
                { label: en ? 'query position at 0' : 'posición a 0 de la consulta', color: 'var(--viz-3)', kind: 'line' },
                { label: en ? 'query position at 1' : 'posición a 1 de la consulta', color: 'var(--viz-8)', kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
