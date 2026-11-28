import { useEffect, useState } from 'react';
import { Widget, Readout, Legend, Player, Segmented, useStepper, RichText, useWidth, useNarrow } from '@/widgets/kit';
import { EULER, FIRST, LCA_DEPTH, LCA_LABELS, LCA_PARENT, LCA_X, lcaNaive, px } from './lib';

/*
  Interactivo 3 de m08-l10: el LCA como mínimo en un rango.
  Pregunta: ¿por qué el ancestro común más bajo es el nodo menos profundo entre las primeras apariciones?
  Se anima el recorrido de Euler (se anota el nodo al entrar y al volver de cada hijo) y se dibuja a la vez la
  secuencia y su perfil de profundidades, una cordillera con pasos de ±1. Al final se sombrea el intervalo entre las
  primeras apariciones de u y v; su punto más bajo es el LCA, que se ilumina en el árbol.
*/

const L = EULER.length; // 2n − 1
const C_U = 'var(--viz-2)';
const C_V = 'var(--viz-3)';
const C_LCA = 'var(--viz-5)';
const C_TOUR = 'var(--viz-1)';

export default function EulerTourLCA({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [u, setU] = useState(9); // J
  const [v, setV] = useState(4); // E
  const [slot, setSlot] = useState<'u' | 'v'>('u');
  const stepper = useStepper(L + 1, { interval: 520, startAtEnd: true });
  const [wrapRef, w] = useWidth<HTMLDivElement>(600, 280);
  const narrow = useNarrow();

  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(L);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [u, v]);

  const step = Math.min(stepper.step, L);
  const shown = Math.min(step, L - 1); // índice del último elemento de la secuencia ya escrito
  const queryOn = step === L;
  const i0 = Math.min(FIRST[u], FIRST[v]);
  const i1 = Math.max(FIRST[u], FIRST[v]);
  let kMin = i0;
  for (let k = i0; k <= i1; k++) if (LCA_DEPTH[EULER[k]] < LCA_DEPTH[EULER[kMin]]) kMin = k;
  const lca = EULER[kMin];
  const truth = lcaNaive(u, v);
  const dist = LCA_DEPTH[u] + LCA_DEPTH[v] - 2 * LCA_DEPTH[lca];

  const pick = (node: number) => {
    if (slot === 'u') {
      setU(node);
      setSlot('v');
    } else {
      setV(node);
      setSlot('u');
    }
  };
  const reset = () => {
    setU(9);
    setV(4);
    setSlot('u');
  };

  // ---------- geometría ----------
  const m = { l: 12, r: 12 };
  const plotW = w - m.l - m.r;
  const R = narrow ? 12 : 15;
  const treeTop = 22;
  const tdy = narrow ? 46 : 54;
  const nodeXY = (x: number) => ({ x: px(m.l + R + LCA_X[x] * (plotW - 2 * R)), y: px(treeTop + LCA_DEPTH[x] * tdy) });
  const treeBottom = treeTop + 3 * tdy + R;
  const seqTop = treeBottom + 34;
  const cw = plotW / L;
  const cellH = narrow ? 22 : 26;
  const profTop = seqTop + cellH + 26;
  const pdy = narrow ? 16 : 20;
  const H = profTop + 3 * pdy + 26;
  const cellX = (k: number) => px(m.l + k * cw);
  const cellCx = (k: number) => px(m.l + (k + 0.5) * cw);
  const profY = (d: number) => px(profTop + d * pdy);

  // aristas recorridas hasta este paso
  const walked = new Set<string>();
  for (let k = 1; k <= shown; k++) {
    const a = EULER[k - 1];
    const b = EULER[k];
    walked.add(a < b ? `${a}-${b}` : `${b}-${a}`);
  }
  const curNode = EULER[shown];

  // camino entre u y v en el árbol (para la distancia)
  const pathEdges = new Set<string>();
  if (queryOn) {
    for (const s of [u, v]) for (let x = s; x !== lca; x = LCA_PARENT[x]) pathEdges.add(`${Math.min(x, LCA_PARENT[x])}-${Math.max(x, LCA_PARENT[x])}`);
  }

  const nodeColor = (x: number) => (queryOn && x === lca ? C_LCA : x === u ? C_U : x === v ? C_V : null);
  const fsz = narrow ? 10 : 12;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Click two nodes in the tree (alternating $u$ and $v$) or choose which slot to change. Press play to see how the tour is written." : "Haz clic en dos nodos del árbol (se alternan $u$ y $v$) o elige el hueco que quieres cambiar. Pulsa reproducir para ver cómo se escribe el recorrido."}
      controls={
        <>
          <Segmented
            label={en ? "Next click changes" : "El próximo clic cambia"}
            value={slot}
            options={[
              { value: 'u', label: `u = ${LCA_LABELS[u]}` },
              { value: 'v', label: `v = ${LCA_LABELS[v]}` },
            ]}
            onChange={setSlot}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "First occurrence of $u$, $v$" : "Primera aparición de $u$, $v$"} value={`${FIRST[u]}, ${FIRST[v]}`} />
          <Readout label={en ? "Range of $E$" : "Rango de $E$"} value={`[${i0}, ${i1}]`} color={C_TOUR} />
          <Readout label={en ? "Minimum depth" : "Profundidad mínima"} value={queryOn ? `${LCA_DEPTH[lca]} (pos. ${kMin})` : '…'} />
          <Readout label={en ? 'LCA via RMQ' : 'LCA por RMQ'} value={queryOn ? LCA_LABELS[lca] : '…'} color={C_LCA} emphasis />
          <Readout label={en ? "LCA by climbing parents" : "LCA subiendo por padres"} value={LCA_LABELS[truth]} />
          <Readout label={en ? "Distance $d(u) + d(v) - 2d(\\mathrm{lca})$" : "Distancia $d(u) + d(v) - 2d(\\mathrm{lca})$"} value={queryOn ? String(dist) : '…'} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={H} role="img" aria-label={en ? "Tree, its Euler tour and depth profile with the range between two nodes’ first occurrences" : "Árbol, su recorrido de Euler y el perfil de profundidades con el rango entre las primeras apariciones de dos nodos"} style={{ display: 'block', maxWidth: '100%' }}>
          {/* aristas */}
          {LCA_PARENT.map((p, x) => {
            if (p < 0) return null;
            const a = nodeXY(p);
            const b = nodeXY(x);
            const key = `${Math.min(p, x)}-${Math.max(p, x)}`;
            const on = walked.has(key);
            const path = pathEdges.has(key);
            return (
              <g key={`e${x}`}>
                {path && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={C_LCA} strokeWidth={10} strokeLinecap="round" opacity={0.18} />}
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={on ? C_TOUR : 'var(--ink-3)'} strokeWidth={on ? 2.5 : 1.3} opacity={on ? 0.9 : 0.6} />
              </g>
            );
          })}
          {/* nodos */}
          {LCA_LABELS.map((lab, x) => {
            const { x: cx, y: cy } = nodeXY(x);
            const c = nodeColor(x);
            const isCur = !queryOn && x === curNode;
            return (
              <g key={`n${x}`} onClick={() => pick(x)} style={{ cursor: 'pointer' }} role="button" aria-label={en ? `Node ${lab}, depth ${LCA_DEPTH[x]}` : `Nodo ${lab}, profundidad ${LCA_DEPTH[x]}`}>
                {isCur && <circle cx={cx} cy={cy} r={R + 6} fill="none" stroke={C_TOUR} strokeWidth={2} opacity={0.6} />}
                <circle cx={cx} cy={cy} r={R} fill={c ? `color-mix(in srgb, ${c} 32%, var(--viz-surface))` : 'var(--viz-surface)'} stroke={c ?? 'var(--ink-3)'} strokeWidth={c ? 2.6 : 1.4} />
                <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: fsz + 1, fill: 'var(--ink)', pointerEvents: 'none' }}>
                  {lab}
                </text>
              </g>
            );
          })}
          {/* etiquetas u, v junto a sus nodos */}
          {[
            { x: u, t: 'u', c: C_U },
            { x: v, t: 'v', c: C_V },
          ].map(({ x, t, c }) => {
            const { x: cx, y: cy } = nodeXY(x);
            const dx = t === 'u' ? -(R + 9) : R + 9;
            return (
              <text key={t} x={px(cx + dx)} y={px(cy - R + 2)} textAnchor="middle" style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontWeight: 700, fontSize: 15, fill: c, stroke: 'var(--viz-surface)', strokeWidth: 4, paintOrder: 'stroke', strokeLinejoin: 'round', pointerEvents: 'none' }}>
                {t}
              </text>
            );
          })}
          {[0, 1, 2, 3].map((d) => (
            <text key={`dl${d}`} x={px(w - m.r)} y={px(treeTop + d * tdy + 4)} textAnchor="end" style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, fill: 'var(--ink-3)' }}>
              {narrow ? `d=${d}` : `${en ? 'depth' : 'prof.'} ${d}`}
            </text>
          ))}

          {/* rango consultado */}
          {queryOn && (
            <rect x={px(cellX(i0) - 1)} y={seqTop - 6} width={px((i1 - i0 + 1) * cw + 2)} height={px(profTop + 3 * pdy + 8 - (seqTop - 6))} rx={6} fill={`color-mix(in srgb, ${C_TOUR} 10%, transparent)`} stroke={C_TOUR} strokeWidth={1.2} strokeDasharray="4 3" />
          )}
          {/* secuencia de Euler */}
          <text x={m.l} y={seqTop - 12} style={{ font: '600 0.72rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? `Euler tour E (2n − 1 = ${L} positions)` : `Recorrido de Euler E (2n − 1 = ${L} posiciones)`}
          </text>
          {EULER.map((x, k) => {
            const written = k <= shown;
            const c = nodeColor(x);
            const isFirst = k === FIRST[u] || k === FIRST[v];
            const isMin = queryOn && k === kMin;
            return (
              <g key={`s${k}`} opacity={written ? 1 : 0.25}>
                <rect
                  x={px(cellX(k) + 1)}
                  y={seqTop}
                  width={px(cw - 2)}
                  height={cellH}
                  rx={3}
                  fill={isMin ? `color-mix(in srgb, ${C_LCA} 35%, var(--viz-surface))` : written && isFirst && c ? `color-mix(in srgb, ${c} 28%, var(--viz-surface))` : 'var(--surface-sunken)'}
                  stroke={isMin ? C_LCA : !queryOn && k === shown ? C_TOUR : 'var(--viz-grid)'}
                  strokeWidth={isMin || (!queryOn && k === shown) ? 2 : 1}
                />
                <text x={cellCx(k)} y={px(seqTop + cellH / 2)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontSize: fsz - 1, fontWeight: 600, fill: written ? 'var(--ink)' : 'var(--ink-3)' }}>
                  {written ? LCA_LABELS[x] : ''}
                </text>
                {(k % (narrow ? 5 : 2) === 0 || isFirst) && (
                  <text x={cellCx(k)} y={seqTop + cellH + 11} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 9, fill: isFirst ? 'var(--ink-2)' : 'var(--ink-3)', fontWeight: isFirst ? 700 : 400, fontVariantNumeric: 'tabular-nums' }}>
                    {k}
                  </text>
                )}
              </g>
            );
          })}
          {/* perfil de profundidades */}
          {[0, 1, 2, 3].map((d) => (
            <line key={`g${d}`} x1={m.l} x2={px(w - m.r)} y1={profY(d)} y2={profY(d)} stroke="var(--viz-grid)" strokeWidth={1} />
          ))}
          <polyline
            points={EULER.slice(0, shown + 1)
              .map((x, k) => `${cellCx(k)},${profY(LCA_DEPTH[x])}`)
              .join(' ')}
            fill="none"
            stroke={C_TOUR}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          {EULER.slice(0, shown + 1).map((x, k) => {
            const isMin = queryOn && k === kMin;
            return <circle key={`p${k}`} cx={cellCx(k)} cy={profY(LCA_DEPTH[x])} r={isMin ? 6 : 3} fill={isMin ? C_LCA : C_TOUR} stroke={isMin ? 'var(--viz-surface)' : 'none'} strokeWidth={1.5} />;
          })}
          <text x={m.l} y={profY(3) + 20} style={{ font: '500 0.68rem var(--font-sans)', fill: 'var(--ink-3)' }}>
            {en ? 'depth of E[k] (deeper is lower)' : 'profundidad de E[k] (hacia abajo, más profundo)'}
          </text>
        </svg>
        <Legend
          items={[
            { label: en ? '$u$ and its first occurrence' : '$u$ y su primera aparición', color: C_U, kind: 'area' },
            { label: en ? '$v$ and its first occurrence' : '$v$ y su primera aparición', color: C_V, kind: 'area' },
            { label: en ? 'tour and depth profile' : 'recorrido y perfil de profundidad', color: C_TOUR, kind: 'line' },
            { label: en ? 'minimum of range = LCA' : 'mínimo del rango = LCA', color: C_LCA, kind: 'dot' },
          ]}
        />
        <div style={{ marginTop: '0.45rem' }}>
          <Player locale={locale} stepper={stepper} label={(s) => (s >= L ? (en ? 'RMQ query' : 'consulta RMQ') : `E[${s}] = ${LCA_LABELS[EULER[s]]}`)} />
        </div>
        <div style={{ marginTop: '0.4rem', minHeight: '2.9em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText
            text={
              queryOn
                ? (en ? `Between the first occurrences of $u = ${LCA_LABELS[u]}$ (position ${FIRST[u]}) and $v = ${LCA_LABELS[v]}$ (position ${FIRST[v]}), the tour never rises above ${LCA_LABELS[lca]} and passes through it: the minimum depth is ${LCA_LABELS[lca]}${lca === truth ? ', matching the LCA.' : '.'}` : `Entre las primeras apariciones de $u = ${LCA_LABELS[u]}$ (posición ${FIRST[u]}) y $v = ${LCA_LABELS[v]}$ (posición ${FIRST[v]}) el recorrido nunca sube por encima de ${LCA_LABELS[lca]}, y pasa por él: el mínimo de profundidad es ${LCA_LABELS[lca]}${lca === truth ? ', que coincide con el LCA.' : '.'}`)
                : (en ? `Step ${step}: ${step === 0 ? 'enter root A' : LCA_DEPTH[EULER[step]] > LCA_DEPTH[EULER[step - 1]] ? `descend to ${LCA_LABELS[EULER[step]]}` : `return to ${LCA_LABELS[EULER[step]]} from a child`}. Each step changes depth by exactly 1.` : `Paso ${step}: ${step === 0 ? 'se entra en la raíz A' : LCA_DEPTH[EULER[step]] > LCA_DEPTH[EULER[step - 1]] ? `se baja a ${LCA_LABELS[EULER[step]]}` : `se vuelve a ${LCA_LABELS[EULER[step]]} desde un hijo`}. Cada paso cambia la profundidad en exactamente 1.`)
            }
          />
        </div>
      </div>
    </Widget>
  );
}
