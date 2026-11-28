import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, RichText, Button, useWidth, useNarrow, r2, num, rng } from '@/widgets/kit';
import { sumSequential, sumTree, sumAtomic, ulpOf } from './lib';

/*
  Interactivo extra de m09-l25: el orden de una reducción en float32.
  Pregunta: ¿por qué tres formas correctas de sumar los mismos números en la GPU dan resultados distintos, y por qué
  una de ellas da un resultado distinto en cada ejecución?
  Los datos son n números uniformes en [0, 1) redondeados a float32 (como torch.rand). Las sumas se hacen de verdad en
  float32 (Float32Array redondea cada suma al más cercano, como fadd en la GPU): secuencial (un hilo), en árbol
  (memoria compartida o shuffles: suma por parejas) y con atómicas (cada warp suma sus 32 valores en árbol y hace un
  atomicAdd; el orden de llegada de los warps cambia en cada ejecución y se modela con una permutación aleatoria con
  semilla). Arriba, la estructura de la suma para los primeros 32 valores; abajo, el error de cada ejecución en ulps.
*/

type Method = 'seq' | 'tree' | 'atomic';
const COLOR: Record<Method, string> = { seq: 'var(--viz-8)', tree: 'var(--viz-3)', atomic: 'var(--viz-7)' };
const LABEL: Record<Method, string> = { seq: 'secuencial', tree: 'árbol', atomic: 'atómicas' };

export default function ReductionOrder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const labels = english ? { seq: 'sequential', tree: 'tree', atomic: 'atomics' } : LABEL;
  const [log2n, setLog2n] = useState(16);
  const [method, setMethod] = useState<Method>('atomic');
  const [runs, setRuns] = useState(6);
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);
  const n = 2 ** log2n;

  const data = useMemo(() => {
    const r = rng(2025);
    const x = new Float32Array(n);
    for (let i = 0; i < n; i++) x[i] = r.uniform();
    let exact = 0;
    for (let i = 0; i < n; i++) exact += x[i];
    return { x, exact };
  }, [n]);

  const seq = useMemo(() => sumSequential(data.x), [data]);
  const tree = useMemo(() => sumTree(data.x), [data]);
  const atomics = useMemo(() => Array.from({ length: runs }, (_, k) => sumAtomic(data.x, 1000 + k)), [data, runs]);
  const ulp = ulpOf(data.exact);
  const errU = (v: number) => (v - data.exact) / ulp;
  const results: number[] = method === 'seq' ? Array(runs).fill(seq) : method === 'tree' ? Array(runs).fill(tree) : atomics;
  const distinct = new Set(results).size;
  const cur = results[results.length - 1];
  const u = 2 ** -24;
  const bound = method === 'seq' ? (n - 1) * u : method === 'tree' ? Math.ceil(Math.log2(n)) * u : (5 + n / 32 - 1) * u;

  // diagrama: los 32 primeros valores
  const left = 6;
  const cw = r2((w - 2 * left) / 32);
  const X = (i: number) => r2(left + i * cw + cw / 2);
  const rowH = narrow ? 17 : 20;
  const top = method === 'atomic' ? 24 : 12;
  const diagH = top + 6 * rowH + 10;
  const edges: { x1: number; y1: number; x2: number; y2: number }[] = [];
  const nodes: { x: number; y: number }[] = [];
  if (method === 'seq') {
    // cadena: s = (((x0 + x1) + x2) + ...): se dibuja como una escalera comprimida en 6 filas
    for (let i = 0; i < 32; i++) nodes.push({ x: X(i), y: top });
    let px = X(0);
    let py = top;
    for (let i = 1; i < 32; i++) {
      const y = r2(top + (5 * rowH * i) / 31);
      edges.push({ x1: px, y1: py, x2: X(i), y2: y });
      edges.push({ x1: X(i), y1: top, x2: X(i), y2: y });
      px = X(i);
      py = y;
    }
  } else {
    // árbol con direccionamiento secuencial: en el nivel d, el hilo t < 16/2^d suma t y t + stride
    for (let i = 0; i < 32; i++) nodes.push({ x: X(i), y: top });
    let stride = 16;
    for (let lev = 1; lev <= 5; lev++) {
      for (let t = 0; t < stride; t++) {
        const y0 = top + (lev - 1) * rowH;
        const y1 = top + lev * rowH;
        edges.push({ x1: X(t), y1: y0, x2: X(t), y2: y1 });
        edges.push({ x1: X(t + stride), y1: y0, x2: X(t), y2: y1 });
        nodes.push({ x: X(t), y: y1 });
      }
      stride /= 2;
    }
  }

  // tira de errores en ulps
  const stripTop = diagH + 26;
  const stripH = 54;
  const spanU = Math.max(4, ...[seq, tree, ...atomics].map((v) => Math.abs(errU(v)))) * 1.15;
  const SX = (e: number) => r2(left + 20 + ((e + spanU) / (2 * spanU)) * (w - 2 * left - 40));
  const H = stripTop + stripH + 26;

  const reset = () => {
    setLog2n(16);
    setMethod('atomic');
    setRuns(6);
  };

  const msg = english
    ? method === 'atomic'
      ? distinct > 1
        ? `${distinct} distinct results in ${runs} runs with the same data: warps reach atomicAdd in a different order, and floating-point addition is not associative. None is “the correct one”.`
        : `With n = ${n} there ${n / 32 === 1 ? 'is' : 'are'} ${n / 32} warp${n / 32 > 1 ? 's' : ''}: ${n / 32 > 1 ? 'all runs agree this time, but nothing guarantees that; press “Another run”.' : 'a single atomicAdd, so the order cannot vary.'}`
      : method === 'tree'
        ? `The tree is deterministic and its error bound grows as log₂ n: with n = ${n}, ${num(Math.abs(errU(tree)), 1)} ulps versus ${num(Math.abs(errU(seq)), 1)} for the sequential sum.`
        : `The sequential sum is deterministic, but its error bound grows as n: with n = ${n}, ${num(Math.abs(errU(seq)), 1)} ulps. A GPU only sums the few elements assigned to each thread this way; it combines the rest in a tree.`
    : method === 'atomic'
      ? distinct > 1
        ? `${distinct} resultados distintos en ${runs} ejecuciones con los mismos datos: los warps llegan al atomicAdd en otro orden y la suma en coma flotante no es asociativa. Ninguno es «el correcto».`
        : `Con n = ${n} hay ${n / 32} warp${n / 32 > 1 ? 's' : ''}: ${n / 32 > 1 ? 'esta vez todas las ejecuciones coinciden, pero nada lo garantiza; pulsa «Otra ejecución».' : 'un solo atomicAdd, así que el orden no puede variar.'}`
      : method === 'tree'
        ? `El árbol es determinista y su cota de error crece como log₂ n: con n = ${n}, ${num(Math.abs(errU(tree)), 1)} ulps frente a ${num(Math.abs(errU(seq)), 1)} de la suma secuencial.`
        : `La suma secuencial es determinista, pero su cota de error crece como n: con n = ${n}, ${num(Math.abs(errU(seq)), 1)} ulps. Una GPU solo suma así los pocos elementos que le tocan a cada hilo; el resto lo combina en árbol.`;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={english ? 'Choose a method and a size. With atomics, press “Another run” several times: same data, same code.' : 'Elige un método y un tamaño. Con atómicas, pulsa «Otra ejecución» varias veces: mismos datos, mismo código.'}
      controls={
        <>
          <Segmented
            label={english ? 'Method' : 'Método'}
            value={method}
            options={[
              { value: 'seq', label: english ? 'Sequential' : 'Secuencial' },
              { value: 'tree', label: english ? 'Tree' : 'Árbol' },
              { value: 'atomic', label: english ? 'Atomics' : 'Atómicas' },
            ]}
            onChange={setMethod}
          />
          <Slider label={english ? 'Number of values $n$' : 'Número de valores $n$'} value={log2n} min={5} max={22} step={1} onChange={setLog2n} format={(x) => `2^${x} = ${(2 ** x).toLocaleString(english ? 'en-US' : 'es-ES')}`} />
          <Button onClick={() => setRuns((r) => Math.min(40, r + 1))} variant="primary" disabled={runs >= 40}>
            {english ? 'Another run' : 'Otra ejecución'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Exact sum (float64)' : 'Suma exacta (float64)'} value={num(data.exact, 3)} />
          <Readout label={english ? `Float32 result (${labels[method]}, last)` : `Resultado float32 (${labels[method]}, última)`} value={num(cur, 3)} color={COLOR[method]} />
          <Readout label={english ? 'Error in float32 ulps' : 'Error en ulps de float32'} value={num(errU(cur), 1)} emphasis />
          <Readout label={english ? 'Relative error bound' : 'Cota de error relativo'} value={`${num(bound / u, 0)} u = ${num(bound, 7)}`} />
          <Readout label={english ? `Distinct results in ${runs} runs` : `Resultados distintos en ${runs} ejecuciones`} value={`${distinct}`} color={distinct > 1 ? 'var(--viz-8)' : undefined} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={english ? 'Sum structure for the first 32 values and error of each run in ulps' : 'Estructura de la suma de los primeros 32 valores y error de cada ejecución en ulps'} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          {method === 'atomic' && (
            <text x={left} y={11} fontSize={10} fill="var(--ink-3)">{english ? 'each warp: shuffle tree and one atomicAdd' : 'cada warp: árbol de shuffles y un atomicAdd'}</text>
          )}
          {edges.map((e, i) => (
            <line key={i} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} stroke={COLOR[method]} strokeOpacity={0.55} strokeWidth={1.2} />
          ))}
          {nodes.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={r2(Math.min(3.5, cw * 0.28))} fill={i < 32 ? 'var(--viz-1)' : COLOR[method]} />
          ))}
          <text x={left} y={r2(diagH + 4)} fontSize={10} fill="var(--ink-3)">
            {english
              ? method === 'seq' ? `chain of ${n - 1} additions (first 32 values)` : method === 'tree' ? `${Math.log2(n)} pairwise levels (one warp shown)` : `5 levels per warp + ${n / 32} atomicAdd in variable order`
              : method === 'seq' ? `cadena de ${n - 1} sumas (32 primeros valores)` : method === 'tree' ? `${Math.log2(n)} niveles por parejas (dibujado un warp)` : `5 niveles por warp + ${n / 32} atomicAdd en orden variable`}
          </text>
          <text x={left} y={stripTop - 6} fontSize={11} fontWeight={650} fill="var(--ink-2)">{english ? 'Error per run, in float32 ulps' : 'Error de cada ejecución, en ulps de float32'}</text>
          <line x1={SX(-spanU)} x2={SX(spanU)} y1={stripTop + stripH / 2} y2={stripTop + stripH / 2} stroke="var(--viz-grid)" />
          <line x1={SX(0)} x2={SX(0)} y1={stripTop} y2={stripTop + stripH} stroke="var(--ink-2)" strokeDasharray="3 3" />
          <text x={SX(0)} y={stripTop + stripH + 14} textAnchor="middle" fontSize={10} fill="var(--viz-text)">{english ? 'exact' : 'exacto'}</text>
          <text x={SX(-spanU)} y={stripTop + stripH + 14} textAnchor="start" fontSize={10} fill="var(--viz-text)">{`−${num(spanU, 1)}`}</text>
          <text x={SX(spanU)} y={stripTop + stripH + 14} textAnchor="end" fontSize={10} fill="var(--viz-text)">{`+${num(spanU, 1)}`}</text>
          {(['seq', 'tree'] as Method[]).map((m, q) => (
            <g key={m} opacity={m === method ? 1 : 0.35}>
              <rect x={r2(SX(errU(m === 'seq' ? seq : tree)) - 5)} y={r2(stripTop + 6 + q * 12)} width={10} height={10} fill={COLOR[m]} transform={`rotate(45 ${SX(errU(m === 'seq' ? seq : tree))} ${stripTop + 11 + q * 12})`} />
            </g>
          ))}
          {atomics.map((v, k) => (
            <circle key={k} cx={SX(errU(v))} cy={r2(stripTop + stripH - 10 - (k % 4) * 5)} r={method === 'atomic' && k === atomics.length - 1 ? 5.5 : 4} fill={COLOR.atomic} fillOpacity={method === 'atomic' ? 0.85 : 0.3} stroke="var(--surface)" />
          ))}
        </svg>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: english ? 'sequential' : 'secuencial', color: COLOR.seq, kind: 'dot' },
            { label: english ? 'tree (deterministic)' : 'árbol (determinista)', color: COLOR.tree, kind: 'dot' },
            { label: english ? 'atomics: one run' : 'atómicas: una ejecución', color: COLOR.atomic, kind: 'dot' },
          ]}
        />
      </div>
      <Callout tone={method === 'atomic' && distinct > 1 ? 'warn' : 'info'}>
        <RichText text={msg} />
      </Callout>
    </Widget>
  );
}
