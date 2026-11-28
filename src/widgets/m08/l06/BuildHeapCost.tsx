import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Legend, Callout, RichText, useWidth, useNarrow, num, rng } from '@/widgets/kit';
import { buildByFloyd, buildByInsertion, depthOf, heightOf, log2floor, popcount, px, sumDepths, sumHeights } from './lib';

/*
  Interactivo 2 de m08-l06: por qué construir un montículo cuesta O(n).
  Arriba, el árbol como «icicle»: cada celda es un nodo y su color es el trabajo (intercambios) que provoca con el método elegido.
  En medio, el trabajo total por nivel frente al máximo posible. Abajo, intercambios por elemento según n (escala logarítmica):
  la construcción ascendente se queda por debajo de 1 y las n inserciones crecen como log n.
*/

type Method = 'floyd' | 'insert';
type Input = 'dec' | 'rand';

const N_MAX = 255;

function permutation(n: number, seed: number): number[] {
  const g = rng(seed);
  const a = Array.from({ length: n }, (_, i) => i + 1);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(g.uniform() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const values = (n: number, input: Input, seed: number) => (input === 'dec' ? Array.from({ length: n }, (_, i) => n - i) : permutation(n, seed * 1009 + n));

export default function BuildHeapCost({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [n, setN] = useState(31);
  const [method, setMethod] = useState<Method>('floyd');
  const [input, setInput] = useState<Input>('dec');
  const [seed, setSeed] = useState(3);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const vals = useMemo(() => values(n, input, seed), [n, input, seed]);
  const fl = useMemo(() => buildByFloyd(vals), [vals]);
  const ins = useMemo(() => buildByInsertion(vals), [vals]);
  const cur = method === 'floyd' ? fl : ins;

  // swaps por elemento para n = 1..N_MAX con la misma entrada (aleatoria: media de 4 permutaciones)
  const curves = useMemo(() => {
    const f: number[] = [];
    const s: number[] = [];
    for (let k = 1; k <= N_MAX; k++) {
      if (input === 'dec') {
        const v = Array.from({ length: k }, (_, i) => k - i);
        f.push(buildByFloyd(v).swaps / k);
        s.push(buildByInsertion(v).swaps / k);
      } else {
        let a = 0;
        let b = 0;
        const reps = 4;
        for (let r = 0; r < reps; r++) {
          const v = permutation(k, seed * 7919 + k * 31 + r);
          a += buildByFloyd(v).swaps;
          b += buildByInsertion(v).swaps;
        }
        f.push(a / reps / k);
        s.push(b / reps / k);
      }
    }
    return { f, s };
  }, [input, seed]);

  const H = log2floor(n);
  const levels = H + 1;
  const leaves = n - (n >> 1);
  const sH = sumHeights(n);
  const sD = sumDepths(n);

  // ---------- geometría ----------
  const m = { l: 12, r: 12 };
  const plotW = w - m.l - m.r;
  const rowH = narrow ? 24 : 28;
  const topA = 22;
  const hA = levels * rowH;
  const topB = topA + hA + 52;
  const barH = narrow ? 14 : 16;
  const gapB = 8;
  const labW = narrow ? 70 : 108;
  const hB = levels * (barH + gapB);
  const topC = topB + hB + 56;
  const hC = narrow ? 130 : 150;
  const Hsvg = topC + hC + 40;

  const color = method === 'floyd' ? 'var(--viz-1)' : 'var(--viz-2)';
  const maxPer = Math.max(1, H);

  // trabajo por nivel (realizado y máximo posible)
  const perLevel = Array.from({ length: levels }, () => ({ real: 0, max: 0, nodes: 0 }));
  for (let i = 0; i < n; i++) {
    const d = depthOf(i);
    perLevel[d].real += cur.cost[i];
    perLevel[d].nodes += 1;
    perLevel[d].max += method === 'floyd' ? heightOf(i, n) : depthOf(i);
  }
  const maxBar = Math.max(1, ...perLevel.map((p) => p.max));
  const BX = (v: number) => px(m.l + labW + (v / maxBar) * (plotW - labW - 44));

  // gráfico C
  const XC = (k: number) => px(m.l + 34 + ((Math.log(k) - 0) / Math.log(N_MAX)) * (plotW - 34 - 8));
  const yTop = Math.max(1.2, Math.ceil(Math.max(...curves.s) + 0.2));
  const YC = (v: number) => px(topC + hC * (1 - v / yTop));
  const pathOf = (arr: number[]) => arr.map((v, i) => `${i ? 'L' : 'M'}${XC(i + 1)},${YC(v)}`).join('');
  const refLog = Array.from({ length: N_MAX }, (_, i) => Math.log2(i + 1));

  const txt = { fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

  const reset = () => {
    setN(31);
    setMethod('floyd');
    setInput('dec');
    setSeed(3);
  };

  return (
    <Widget
      onReset={reset}
      hint={en ? "Switch between the two methods with fixed $n$ and compare the rows below: bottom-up construction concentrates work near the top, where there are few nodes; insertions concentrate it near the bottom, where there are many." : "Alterna entre los dos métodos con $n$ fijo y compara el color de las filas de abajo: en la construcción ascendente el trabajo se amontona arriba, donde hay pocos nodos; en las inserciones, abajo, donde hay muchos."}
      controls={
        <>
          <Slider label={en ? "Nodes $n$" : "Nodos $n$"} value={n} min={3} max={63} step={1} onChange={setN} format={(v) => String(v)} />
          <Segmented
            label={en ? "Method" : "Método"}
            value={method}
            options={[
              { value: 'floyd', label: en ? 'Bottom-up (Floyd)' : 'Ascendente (Floyd)' },
              { value: 'insert', label: en ? '$n$ insertions' : '$n$ inserciones' },
            ]}
            onChange={setMethod}
          />
          <Segmented
            label={en ? "Input" : "Entrada"}
            value={input}
            options={[
              { value: 'dec', label: en ? 'Worst case' : 'Peor caso' },
              { value: 'rand', label: en ? 'Random' : 'Aleatoria' },
            ]}
            onChange={setInput}
          />
          {input === 'rand' && <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another permutation' : 'Otra permutación'}</Button>}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Swaps, bottom-up" : "Intercambios, ascendente"} value={String(fl.swaps)} color="var(--viz-1)" emphasis={method === 'floyd'} />
          <Readout label={en ? "Swaps, $n$ insertions" : "Intercambios, $n$ inserciones"} value={String(ins.swaps)} color="var(--viz-2)" emphasis={method === 'insert'} />
          <Readout label={en ? "Bottom-up bound $\\sum h(v) = n - s_2(n)$" : "Cota de la ascendente $\\sum h(v) = n - s_2(n)$"} value={`${sH}  (${n} − ${popcount(n)})`} />
          <Readout label={en ? "Insertion bound $\\sum \\text{depth}(v)$" : "Cota de las inserciones $\\sum \\text{prof}(v)$"} value={String(sD)} />
          <Readout label={en ? "Leaves (no work in Floyd)" : "Hojas (sin trabajo en Floyd)"} value={`${leaves} ${en ? 'of' : 'de'} ${n}`} color="var(--viz-3)" />
          <Readout label={en ? "Comparisons (current method)" : "Comparaciones (método actual)"} value={String(cur.cmps)} />
          <Callout tone={method === 'floyd' ? 'good' : 'warn'}>
            <RichText
              text={
                method === 'floyd'
                  ? (en ? `Bottom-up makes ${fl.swaps} swaps, never more than $n - s_2(n) = ${sH}$, less than $n = ${n}$. At least half the nodes (${leaves}) are leaves: they do no work.` : `La ascendente hace ${fl.swaps} intercambios, nunca más de $n - s_2(n) = ${sH}$, menos que $n = ${n}$. Al menos la mitad de los nodos (${leaves}) son hojas: no hacen nada.`)
                  : (en ? `The insertions make ${ins.swaps} swaps${input === 'dec' ? `, the worst case: each element rises to the root and the sum of depths grows like $n\\log_2 n$` : ''}.` : `Las inserciones hacen ${ins.swaps} intercambios${input === 'dec' ? `, el peor caso: cada elemento sube hasta la raíz y la suma de profundidades crece como $n\\log_2 n$` : ''}.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={Hsvg} role="img" aria-label={en ? "Work per node, level, and size for two heap construction methods" : "Trabajo por nodo, por nivel y por tamaño al construir un montículo con dos métodos"} style={{ display: 'block', maxWidth: '100%' }}>
          {/* ---------- A: icicle ---------- */}
          <text x={m.l} y={13} style={{ font: '600 0.78rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {narrow
              ? method === 'floyd'
                ? (en ? 'Sift-down per node (darker = more)' : 'Hundimiento de cada nodo (oscuro = más)')
                : (en ? 'Sift-up per insertion (darker = more)' : 'Subida de cada inserción (oscuro = más)')
              : method === 'floyd'
                ? (en ? 'Swaps while sifting each node down (darker = more work)' : 'Intercambios del hundimiento de cada nodo (más oscuro = más trabajo)')
                : (en ? 'Swaps while sifting each insertion up (darker = more work)' : 'Intercambios de la subida de cada inserción (más oscuro = más trabajo)')}
          </text>
          {Array.from({ length: n }, (_, i) => {
            const d = depthOf(i);
            const k = i + 1 - 2 ** d;
            const cw = plotW / 2 ** d;
            const x = px(m.l + k * cw);
            const y = topA + d * rowH;
            const c = cur.cost[i];
            const leaf = 2 * i + 1 >= n;
            const t = c / maxPer;
            const fill = leaf && method === 'floyd' ? 'color-mix(in srgb, var(--viz-3) 22%, var(--viz-surface))' : `color-mix(in srgb, ${color} ${Math.round(8 + 80 * t)}%, var(--viz-surface))`;
            return (
              <g key={i}>
                <rect x={x + 0.75} y={y + 0.75} width={Math.max(1, px(cw - 1.5))} height={rowH - 1.5} rx={3} fill={fill} stroke="var(--viz-surface)" />
                {cw >= 15 && (
                  <text x={px(x + cw / 2)} y={y + rowH / 2} textAnchor="middle" dominantBaseline="central" style={{ ...txt, fontSize: 11, fontWeight: 600, fill: t > 0.55 ? 'var(--viz-surface)' : 'var(--ink-2)' }}>
                    {leaf && method === 'floyd' ? '·' : c}
                  </text>
                )}
              </g>
            );
          })}
          <text x={m.l} y={topA + hA + 14} style={txt}>
            {narrow
              ? method === 'floyd'
                ? (en ? `dot = leaf: nothing to sift down` : `punto = hoja: nada que hundir`)
                : (en ? `maximum per cell: its depth` : `máximo por celda: su profundidad`)
              : method === 'floyd'
                ? (en ? `dot = leaf (${leaves} nodes): nothing to sift down · each cell costs at most its height` : `punto = hoja (${leaves} nodos): nada que hundir · cada celda cuesta como mucho su altura`)
                : (en ? `each cell costs at most its depth (level)` : `cada celda cuesta como mucho su profundidad (nivel)`)}
          </text>

          {/* ---------- B: trabajo por nivel ---------- */}
          <text x={m.l} y={topB - 12} style={{ font: '600 0.78rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? 'Total work per tree level' : 'Trabajo total por nivel del árbol'}
          </text>
          {perLevel.map((p, d) => {
            const y = topB + d * (barH + gapB);
            return (
              <g key={d}>
                <text x={m.l + labW - 8} y={y + barH / 2} textAnchor="end" dominantBaseline="central" style={txt}>
                  {narrow ? `${en ? 'l.' : 'n.'}${d} · ${p.nodes}` : `${en ? 'level' : 'nivel'} ${d} · ${p.nodes} ${en ? 'node' : 'nodo'}${p.nodes === 1 ? '' : 's'}`}
                </text>
                <rect x={m.l + labW} y={y} width={Math.max(0, px(BX(p.max) - BX(0)))} height={barH} rx={3} fill="none" stroke="var(--ink-3)" strokeDasharray="3 3" />
                <rect x={m.l + labW} y={y} width={Math.max(0, px(BX(p.real) - BX(0)))} height={barH} rx={3} fill={color} opacity={0.82} />
                <text x={px(BX(Math.max(p.max, p.real)) + 5)} y={y + barH / 2} dominantBaseline="central" style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
                  {p.real}
                </text>
              </g>
            );
          })}
          <text x={m.l + labW} y={topB + hB + 8} style={txt}>
            {narrow ? (en ? 'solid: actual · dashed: level maximum' : 'sólido: real · discontinuo: máximo del nivel') : (en ? `solid: actual · dashed: level maximum (${method === 'floyd' ? 'nodes × height' : 'nodes × depth'})` : `sólido: realizado · discontinuo: máximo posible del nivel (${method === 'floyd' ? 'nodos × altura' : 'nodos × profundidad'})`)}
          </text>

          {/* ---------- C: swaps por elemento según n ---------- */}
          <text x={m.l} y={topC - 14} style={{ font: '600 0.78rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {narrow ? (en ? 'Swaps per element by n' : 'Intercambios por elemento según n') : (en ? `Swaps per element by n (${input === 'dec' ? 'worst case' : 'mean of 4 permutations'})` : `Intercambios por elemento según n (${input === 'dec' ? 'peor caso' : 'media de 4 permutaciones'})`)}
          </text>
          {Array.from({ length: Math.floor(yTop) + 1 }, (_, t) => t).map((t) => (
            <g key={t}>
              <line x1={m.l + 34} x2={w - m.r} y1={YC(t)} y2={YC(t)} stroke="var(--viz-grid)" />
              <text x={m.l + 28} y={YC(t)} textAnchor="end" dominantBaseline="central" style={txt}>
                {t}
              </text>
            </g>
          ))}
          {[7, 15, 31, 63, 127, 255].map((k) => (
            <text key={k} x={XC(k)} y={topC + hC + 14} textAnchor="middle" style={txt}>
              {k}
            </text>
          ))}
          <text x={w - m.r} y={topC + hC + 30} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            {en ? 'n (logarithmic scale)' : 'n (escala logarítmica)'}
          </text>
          <line x1={m.l + 34} x2={w - m.r} y1={YC(1)} y2={YC(1)} stroke="var(--ink-2)" strokeDasharray="5 4" strokeWidth={1.4} />
          <path d={refLog.map((v, i) => (v <= yTop ? `${i ? 'L' : 'M'}${XC(i + 1)},${YC(v)}` : '')).join('')} fill="none" stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="1 3" />
          <path d={pathOf(curves.s)} fill="none" stroke="var(--viz-2)" strokeWidth={method === 'insert' ? 3 : 2} opacity={method === 'insert' ? 1 : 0.7} strokeLinejoin="round" />
          <path d={pathOf(curves.f)} fill="none" stroke="var(--viz-1)" strokeWidth={method === 'floyd' ? 3 : 2} opacity={method === 'floyd' ? 1 : 0.7} strokeLinejoin="round" />
          <line x1={XC(n)} x2={XC(n)} y1={topC} y2={topC + hC} stroke="var(--viz-5)" strokeWidth={1.5} strokeDasharray="2 3" />
          <circle cx={XC(n)} cy={YC(curves.f[n - 1])} r={4} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          <circle cx={XC(n)} cy={YC(curves.s[n - 1])} r={4} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
        </svg>
        <Legend
          items={[
            { label: en ? 'bottom-up (Floyd)' : 'ascendente (Floyd)', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? '$n$ insertions' : '$n$ inserciones', color: 'var(--viz-2)', kind: 'line' },
            { label: en ? '1 swap per element' : '1 intercambio por elemento', color: 'var(--ink-2)', kind: 'dash' },
            { label: '$\\log_2 n$', color: 'var(--ink-3)', kind: 'dash' },
            { label: en ? 'leaf (nothing to sift down)' : 'hoja (nada que hundir)', color: 'var(--viz-3)', kind: 'area' },
          ]}
        />
        <div style={{ marginTop: '0.3rem', font: '0.78rem var(--font-sans)', color: 'var(--ink-3)' }}>
          {en ? `With n = ${n}: n log₂ n ≈ ${num(n * Math.log2(n), 0)} and 2n = ${2 * n}.` : `Con n = ${n}: n log₂ n ≈ ${num(n * Math.log2(n), 0)} y 2n = ${2 * n}.`}
        </div>
      </div>
    </Widget>
  );
}
