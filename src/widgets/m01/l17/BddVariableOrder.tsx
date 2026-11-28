import { useEffect, useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, Player, useStepper, useWidth, rng, r2 } from '@/widgets/kit';
import { type FamVar, buildFamily, familySize, famName, interleaved, separated } from './lib';

/*
  Interactivo 4 de m01-l17: el orden de variables en un ROBDD.
  Pregunta: ¿por qué la misma función tiene un ROBDD lineal con un orden y exponencial con otro?
  f = x1y1 ∨ ... ∨ xnyn. Con el orden intercalado (x1, y1, x2, y2, ...) basta recordar «ya se cumplió algún par o no»;
  con el separado (x1..xn, y1..yn) hay que recordar qué x valían 1: 2^n subfunciones distintas. El lector cambia n y el
  orden (también uno propio, intercambiando variables), reproduce la construcción nivel a nivel y pulsa nodos para ver
  la subfunción que representa cada uno.
*/

type OrderKind = 'inter' | 'sep' | 'custom';

const C_LO = 'var(--ink-3)';
const C_HI = 'var(--viz-1)';
const C_X = 'var(--viz-2)';
const C_Y = 'var(--viz-3)';
const C_PATH = 'var(--viz-5)';

/** Subfunción del nodo a partir de una asignación parcial que llega a él (desde la raíz). */
function residual(n: number, assign: Map<string, number>): string {
  const terms: string[] = [];
  for (let i = 0; i < n; i++) {
    const x = assign.get(`x${i}`);
    const y = assign.get(`y${i}`);
    if (x === 0 || y === 0) continue;
    if (x === 1 && y === 1) return '1';
    if (x === 1) terms.push(`y_${i + 1}`);
    else if (y === 1) terms.push(`x_${i + 1}`);
    else terms.push(`x_${i + 1}y_${i + 1}`);
  }
  return terms.length ? terms.join(' \\lor ') : '0';
}

export default function BddVariableOrder({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n, setN] = useState(3);
  const [kind, setKind] = useState<OrderKind>('sep');
  const [custom, setCustom] = useState<FamVar[]>(() => separated(3));
  const [pick, setPick] = useState<number | null>(null);
  const [focus, setFocus] = useState<number | null>(null);
  const [seed, setSeed] = useState(1);
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);

  const order = kind === 'inter' ? interleaved(n) : kind === 'sep' ? separated(n) : custom;
  const orderKey = order.map(famName).join(',');
  const { bdd, root } = useMemo(() => buildFamily(order), [orderKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const L = 2 * n;

  // niveles: nodos alcanzables agrupados por variable, ordenados por baricentro de sus padres
  const layout = useMemo(() => {
    const nodes = bdd.reachable(root);
    const byLevel: number[][] = Array.from({ length: L + 1 }, () => []);
    for (const u of nodes) byLevel[u > 1 ? bdd.nodes[u].level : L].push(u);
    byLevel[L].sort();
    // camino (asignación) que llega a cada nodo, por BFS desde la raíz con lo antes que hi
    const assign = new Map<number, Map<string, number>>();
    const parent = new Map<number, number>();
    assign.set(root, new Map());
    const queue = [root];
    while (queue.length) {
      const u = queue.shift()!;
      if (u < 2) continue;
      const v = order[bdd.nodes[u].level];
      for (const [child, bit] of [
        [bdd.nodes[u].lo, 0],
        [bdd.nodes[u].hi, 1],
      ] as const) {
        if (assign.has(child)) continue;
        const a = new Map(assign.get(u)!);
        a.set(`${v.kind}${v.i}`, bit);
        assign.set(child, a);
        parent.set(child, u);
        queue.push(child);
      }
    }
    const xOf = new Map<number, number>();
    for (let l = 0; l <= L; l++) {
      const list = byLevel[l];
      if (l > 0 && l < L) {
        const bary = (u: number) => {
          const ps: number[] = [];
          for (const p of nodes) if (p > 1 && (bdd.nodes[p].lo === u || bdd.nodes[p].hi === u) && xOf.has(p)) ps.push(xOf.get(p)!);
          return ps.length ? ps.reduce((s, x) => s + x, 0) / ps.length : 0.5;
        };
        list.sort((a, b) => bary(a) - bary(b));
      }
      list.forEach((u, j) => xOf.set(u, (j + 1) / (list.length + 1)));
    }
    return { nodes, byLevel, xOf, assign, parent };
  }, [bdd, root, L, orderKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = layout.nodes.length;
  const widest = Math.max(...layout.byLevel.slice(0, L).map((l) => l.length));

  // construcción nivel a nivel
  const stepper = useStepper(L + 2, { interval: 700, startAtEnd: true });
  const { setStep, setPlaying } = stepper;
  useEffect(() => {
    setPlaying(false);
    setStep(L + 1);
    setFocus(null);
  }, [orderKey, L, setStep, setPlaying]);
  const shownLevels = stepper.step; // se ven los niveles 0..step−1; con step = L + 1, también los terminales

  // series del gráfico de tamaños
  const series = useMemo(() => {
    const ns = Array.from({ length: 12 }, (_, i) => i + 1);
    return [
      { name: en ? 'separated' : 'separado', color: C_X, points: ns.map((k) => [k, familySize(separated(k))] as [number, number]) },
      { name: en ? 'interleaved' : 'intercalado', color: C_Y, points: ns.map((k) => [k, familySize(interleaved(k))] as [number, number]) },
    ];
  }, [en]);

  /* ------------------------------ geometría ------------------------------ */
  const W = Math.max(300, Math.min(w, 760));
  const narrow = W < 480;
  const left = narrow ? 34 : 44;
  const levH = narrow ? 44 : 52;
  const top = 18;
  const H = top + (L + 1) * levH;
  const innerW = W - left - 10;
  const P = (u: number): [number, number] => {
    const l = u > 1 ? bdd.nodes[u].level : L;
    return [r2(left + layout.xOf.get(u)! * innerW), r2(top + l * levH + levH / 2)];
  };
  const maxCount = Math.max(...layout.byLevel.map((l) => l.length));
  const nodeR = Math.max(4, Math.min(13, (innerW / (maxCount + 1)) * 0.36));
  const showLabels = nodeR >= 9;

  // camino resaltado hasta el nodo enfocado
  const pathEdges = new Set<string>();
  if (focus !== null) {
    let u = focus;
    while (layout.parent.has(u)) {
      const p = layout.parent.get(u)!;
      pathEdges.add(`${p}-${u}`);
      u = p;
    }
  }
  const focusTex = focus !== null ? residual(n, layout.assign.get(focus) ?? new Map()) : null;

  const changeN = (k: number) => {
    setN(k);
    setCustom(kind === 'custom' ? (k > n ? [...custom, ...separated(k).filter((v) => !custom.some((c) => c.kind === v.kind && c.i === v.i))] : custom.filter((v) => v.i < k)) : separated(k));
    setPick(null);
  };
  const shuffle = () => {
    const r = rng(seed * 7919 + n).uniform;
    const a = [...order];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    setSeed((s) => s + 1);
    setCustom(a);
    setKind('custom');
    setPick(null);
  };
  const tapChip = (i: number) => {
    if (kind !== 'custom') {
      setCustom(order);
      setKind('custom');
    }
    if (pick === null) {
      setPick(i);
      return;
    }
    if (pick !== i) {
      const a = kind === 'custom' ? [...custom] : [...order];
      [a[pick], a[i]] = [a[i], a[pick]];
      setCustom(a);
    }
    setPick(null);
  };

  const formula = n <= 4 ? Array.from({ length: n }, (_, i) => `x_${i + 1}y_${i + 1}`).join(' \\lor ') : `x_1y_1 \\lor \\cdots \\lor x_${n}y_${n}`;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setN(3);
        setKind('sep');
        setCustom(separated(3));
        setPick(null);
        setFocus(null);
      }}
      locale={locale}
      hint={en ? 'Change $n$ and the order. Select a node to see the subfunction it remembers; select two order variables to swap them.' : 'Cambia $n$ y el orden. Pulsa un nodo para ver qué subfunción recuerda; pulsa dos variables del orden para intercambiarlas.'}
      controls={
        <>
          <Slider label={en ? 'Pairs $n$' : 'Pares $n$'} value={n} min={1} max={6} step={1} onChange={changeN} format={(v) => `${v}`} />
          <Segmented
            label={en ? 'Order' : 'Orden'}
            value={kind}
            onChange={(k) => {
              if (k === 'custom') setCustom(order);
              setKind(k);
              setPick(null);
            }}
            options={[
              { value: 'inter', label: en ? 'Interleaved' : 'Intercalado' },
              { value: 'sep', label: en ? 'Separated' : 'Separado' },
              { value: 'custom', label: en ? 'Custom' : 'Propio' },
            ]}
          />
          <Button onClick={shuffle}>{en ? 'Random order' : 'Orden aleatorio'}</Button>
          <Player locale={locale} stepper={stepper} label={(s) => (s === 0 ? (en ? 'empty' : 'vacío') : s <= L ? `${en ? 'levels 1 to' : 'niveles 1 a'} ${s}` : en ? 'complete' : 'completo')} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Nodes (including terminals)' : 'Nodos (con terminales)'} value={`${total}`} emphasis />
          <Readout label={en ? 'Interleaved: $2n + 2$' : 'Intercalado: $2n + 2$'} value={`${2 * n + 2}`} />
          <Readout label={en ? 'Separated: $2^{n+1}$' : 'Separado: $2^{n+1}$'} value={`${2 ** (n + 1)}`} />
          <Readout label={en ? 'Widest level' : 'Nivel más ancho'} value={`${widest} ${en ? 'nodes' : 'nodos'}`} />
          {focusTex !== null && (
            <Callout tone="info">
              <RichText text={en ? `This node represents $${focusTex}$: what remains to decide after the highlighted path.` : `Este nodo representa $${focusTex}$: es lo que queda por decidir tras el camino resaltado.`} />
            </Callout>
          )}
          {focusTex === null && (
            <Callout tone={kind === 'inter' ? 'good' : total > 4 * n ? 'warn' : 'info'}>
              <RichText
                text={
                  en ? (kind === 'inter'
                    ? 'Interleaved: after each pair one only needs to remember whether any $x_iy_i$ has been satisfied. Two nodes per pair.'
                    : kind === 'sep' ? `Separated: on reaching the $y$ variables one must remember which $x_i$ were 1, and each subset yields a different subfunction: $2^{${n}} = ${2 ** n}$ subfunctions, distributed across $y$ levels and the 0 terminal.`
                      : `Custom order: ${total} nodes. The more $x_i, y_i$ pairs remain separated, the more must be remembered.`) : kind === 'inter'
                    ? 'Intercalado: tras cada par solo hay que recordar si ya se ha cumplido algún $x_iy_i$. Dos nodos por par.'
                    : kind === 'sep'
                      ? `Separado: al llegar a las $y$ hay que recordar qué $x_i$ valían 1, y cada subconjunto da una subfunción distinta: $2^{${n}} = ${2 ** n}$ subfunciones, repartidas por los niveles de las $y$ y el terminal 0.`
                      : `Orden propio: ${total} nodos. Cuantos más pares $x_i, y_i$ queden separados, más hay que recordar.`
                }
              />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.3rem 0.2rem' }}>
          <RichText text={`$f = ${formula}$. ${en ? 'Order (select two to swap them)' : 'Orden (pulsa dos para intercambiarlas)'}:`} />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', margin: '0 0 0.4rem 0.2rem' }}>
          {order.map((v, i) => (
            <button
              key={`${famName(v)}`}
              type="button"
              onClick={() => tapChip(i)}
              aria-pressed={pick === i}
              style={{
                font: '600 0.82rem var(--font-sans)',
                padding: '0.12rem 0.5rem',
                borderRadius: 'var(--r-pill)',
                border: `1.5px solid ${pick === i ? 'var(--accent)' : v.kind === 'x' ? C_X : C_Y}`,
                background: pick === i ? 'var(--accent-soft)' : 'transparent',
                color: 'var(--ink)',
                cursor: 'pointer',
              }}
            >
              <RichText text={`$${famName(v)}$`} />
            </button>
          ))}
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ display: 'block', maxWidth: '100%', height: 'auto' }} role="img" aria-label={en ? 'Reduced ordered binary decision diagram' : 'Diagrama de decisión binaria ordenado y reducido'}>
          {/* bandas de nivel */}
          {order.map((v, l) => (
            <g key={`lv${l}`} opacity={l < shownLevels ? 1 : 0.25}>
              <line x1={left - 4} x2={W - 6} y1={r2(top + l * levH + levH / 2)} y2={r2(top + l * levH + levH / 2)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={4} y={r2(top + l * levH + levH / 2)} dominantBaseline="central" fontSize={narrow ? 12 : 13} fontStyle="italic" fontWeight={600} fill={v.kind === 'x' ? C_X : C_Y}>
                {v.kind}
                <tspan fontSize={narrow ? 9 : 10} dy={4}>
                  {v.i + 1}
                </tspan>
              </text>
              <text x={W - 8} y={r2(top + l * levH + levH / 2 - 9)} textAnchor="end" fontSize={10} fill="var(--ink-3)">
                {l < shownLevels ? layout.byLevel[l].length : ''}
              </text>
            </g>
          ))}
          {/* aristas */}
          {layout.nodes
            .filter((u) => u > 1 && bdd.nodes[u].level < shownLevels)
            .flatMap((u) =>
              ([
                [bdd.nodes[u].lo, false],
                [bdd.nodes[u].hi, true],
              ] as const).map(([c, hi]) => {
                const cl = c > 1 ? bdd.nodes[c].level : L;
                if (cl >= shownLevels) return null;
                const [x1, y1] = P(u);
                const [x2, y2] = P(c);
                const onPath = pathEdges.has(`${u}-${c}`);
                // si el segmento recto atraviesa otro nodo (aristas que saltan niveles), se curva hacia un lado:
                // las ramas 0 a la izquierda y las 1 a la derecha
                const dx = x2 - x1;
                const dy = y2 - y1;
                const len = Math.hypot(dx, dy) || 1;
                const blocked = layout.nodes.some((w) => {
                  if (w === u || w === c) return false;
                  const [px, py] = P(w);
                  const t = ((px - x1) * dx + (py - y1) * dy) / (len * len);
                  if (t <= 0.02 || t >= 0.98) return false;
                  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy)) < nodeR + 3;
                });
                const bend = blocked ? (hi ? 1 : -1) * Math.min(64, 0.5 * len) : 0;
                // las aristas siempre bajan (dy > 0), así que (dy, −dx) apunta a la derecha
                const qx = r2((x1 + x2) / 2 + (dy / len) * bend);
                const qy = r2((y1 + y2) / 2 - (dx / len) * bend);
                const stroke = onPath ? C_PATH : hi ? C_HI : C_LO;
                const common = { stroke, strokeWidth: onPath ? 3 : hi ? 1.6 : 1.3, strokeDasharray: hi ? undefined : '4 3', opacity: onPath ? 1 : focus !== null ? 0.3 : c < 2 ? 0.45 : 0.9 };
                return blocked ? (
                  <path key={`${u}-${c}-${hi}`} d={`M${x1} ${y1} Q${qx} ${qy} ${x2} ${y2}`} fill="none" {...common} />
                ) : (
                  <line key={`${u}-${c}-${hi}`} x1={x1} y1={y1} x2={x2} y2={y2} {...common} />
                );
              }),
            )}
          {/* nodos */}
          {layout.nodes.map((u) => {
            const l = u > 1 ? bdd.nodes[u].level : L;
            if (l >= shownLevels) return null;
            const [x, y] = P(u);
            if (u < 2) {
              return (
                <g key={u} onClick={() => setFocus(focus === u ? null : u)} style={{ cursor: 'pointer' }}>
                  <rect x={r2(x - 12)} y={r2(y - 12)} width={24} height={24} rx={4} fill="var(--surface)" stroke={focus === u ? C_PATH : 'var(--ink-2)'} strokeWidth={focus === u ? 2.6 : 1.6} />
                  <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={13} fontWeight={700} fontFamily="var(--font-mono)" fill="var(--ink)">
                    {u}
                  </text>
                </g>
              );
            }
            const v = order[l];
            return (
              <g key={u} onClick={() => setFocus(focus === u ? null : u)} style={{ cursor: 'pointer' }} role="button" aria-label={`${en ? 'node for' : 'nodo de'} ${famName(v)}`}>
                <circle cx={x} cy={y} r={Math.max(nodeR, 6)} fill="transparent" />
                <circle cx={x} cy={y} r={nodeR} fill="var(--surface)" stroke={focus === u ? C_PATH : v.kind === 'x' ? C_X : C_Y} strokeWidth={focus === u ? 3 : 2} />
                {showLabels && (
                  <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={Math.min(11, nodeR)} fontStyle="italic" fill="var(--ink)">
                    {v.kind}
                    <tspan fontSize={Math.min(8, nodeR * 0.7)} dy={3}>
                      {v.i + 1}
                    </tspan>
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem 1rem', fontSize: 'var(--text-xs)', color: 'var(--ink-2)', margin: '0.2rem 0 0.6rem 0.2rem' }}>
          <span>
            <svg width={26} height={8} aria-hidden="true">
              <line x1={0} x2={26} y1={4} y2={4} stroke={C_HI} strokeWidth={2} />
            </svg>{' '}
            {en ? 'branch 1' : 'rama 1'}
          </span>
          <span>
            <svg width={26} height={8} aria-hidden="true">
              <line x1={0} x2={26} y1={4} y2={4} stroke={C_LO} strokeWidth={1.6} strokeDasharray="4 3" />
            </svg>{' '}
            {en ? 'branch 0' : 'rama 0'}
          </span>
          <span>{en ? 'The number to the right of each level is its node count.' : 'El número a la derecha de cada nivel es su cantidad de nodos.'}</span>
        </div>
        <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.2rem' }}>
          <RichText text={en ? 'ROBDD nodes versus $n$ (logarithmic scale); the vertical line marks the current $n$' : 'Nodos del ROBDD según $n$ (escala logarítmica); la línea vertical marca el $n$ actual'} />
        </div>
        <SizeChart series={series} n={n} width={W} height={narrow ? 190 : 210} locale={locale} />
      </div>
    </Widget>
  );
}

/**
 * Gráfico de tamaños en escala logarítmica (base 2), dibujado a mano con coordenadas redondeadas: el LineChart del kit
 * con eje logarítmico produce coordenadas que difieren en el último decimal entre servidor y navegador (fallo de
 * hidratación).
 */
function SizeChart({ series, n, width, height, locale }: { series: { name: string; color: string; points: [number, number][] }[]; n: number; width: number; height: number; locale: Locale }) {
  const ml = 46;
  const mr = 100;
  const mt = 10;
  const mb = 30;
  const X = (k: number) => r2(ml + ((k - 1) / 11) * (width - ml - mr));
  const lo = 1; // log2(2)
  const hi = 13.2; // algo más que log2(8192)
  const Y = (v: number) => r2(mt + (1 - (Math.log2(v) - lo) / (hi - lo)) * (height - mt - mb));
  const ticks = [4, 16, 64, 256, 1024, 4096];
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} style={{ display: 'block', maxWidth: '100%', height: 'auto' }} role="img" aria-label={locale === 'en' ? 'ROBDD node count versus n for both orders' : 'Número de nodos del ROBDD frente a n, con los dos órdenes'}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={ml} x2={width - mr} y1={Y(t)} y2={Y(t)} stroke="var(--viz-grid)" strokeWidth={1} />
          <text x={ml - 6} y={Y(t)} textAnchor="end" dominantBaseline="central" fontSize={11} fill="var(--viz-text)">
            {t}
          </text>
        </g>
      ))}
      {Array.from({ length: 12 }, (_, i) => i + 1).map((k) => (
        <text key={k} x={X(k)} y={height - mb + 16} textAnchor="middle" fontSize={11} fill="var(--viz-text)">
          {k}
        </text>
      ))}
      <text x={r2((ml + width - mr) / 2)} y={height - 2} textAnchor="middle" fontSize={11} fontStyle="italic" fill="var(--ink-2)">
        n
      </text>
      <line x1={X(n)} x2={X(n)} y1={mt} y2={height - mb} stroke="var(--ink-3)" strokeWidth={1.25} strokeDasharray="3 3" />
      {series.map((s) => {
        const last = s.points[s.points.length - 1];
        const cur = s.points.find((p) => p[0] === n);
        return (
          <g key={s.name}>
            <polyline points={s.points.map(([k, v]) => `${X(k)},${Y(v)}`).join(' ')} fill="none" stroke={s.color} strokeWidth={2.25} />
            {cur && <circle cx={X(cur[0])} cy={Y(cur[1])} r={4.5} fill={s.color} stroke="var(--viz-surface)" strokeWidth={1.5} />}
            <text x={X(last[0]) + 8} y={Y(last[1])} dominantBaseline="central" fontSize={11} fontWeight={600} fill={s.color}>
              {`${s.name}: ${last[1]}`}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
