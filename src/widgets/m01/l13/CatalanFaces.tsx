import { useMemo, useState, type ReactNode } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Slider, Button, Readout, LiveTex, Legend, Player, useStepper, useWidth, useNarrow, RichText, ROLE } from '@/widgets/kit';
import { dyckWords, matching, wordToTree, rotateUp, triangles, subtreeIds, findNode, size, catalanNum, px, svgText, type TNode, type Word } from './lib';

/*
  Interactivo 2 de m01-l13: cuatro caras de Catalan.
  Pregunta: ¿por qué caminos de Dyck, paréntesis, árboles binarios y triangulaciones se cuentan con los mismos números?
  Un único objeto (una palabra de Dyck) se dibuja a la vez como camino, como cadena de paréntesis (alineada bajo los
  pasos), como árbol binario y como triangulación de un polígono de n + 2 lados. Al elegir un nodo se colorea su
  descomposición  w = U w_L D w_R  en las cuatro caras: raíz en azul, parte izquierda en naranja, parte derecha en
  aguamarina. Es la ecuación C = 1 + x C² hecha visible. Ediciones: voltear un pico o un valle del camino, voltear una
  diagonal del polígono (que es una rotación del árbol). El reproductor recorre los C_n objetos.
*/

const DEFAULT_WORD: Record<number, string> = {
  1: 'UD',
  2: 'UUDD',
  3: 'UUDDUD',
  4: 'UUDUDDUD',
  5: 'UUDUUDDDUD',
  6: 'UUDUUDDDUUDD',
  7: 'UUDUUDDDUUDUDD',
};

type Role = 'root' | 'left' | 'right' | 'none';
const COLOR: Record<Role, string> = { root: ROLE.u, left: ROLE.e1, right: ROLE.e2, none: 'var(--ink-3)' };

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.25rem 0.1rem' }}>
        <RichText text={title} />
      </div>
      {children}
    </div>
  );
}

export default function CatalanFaces({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n, setN] = useState(4);
  const all = useMemo(() => dyckWords(n), [n]);
  const stepper = useStepper(all.length, { interval: 1100, loop: true });
  const [focus, setFocus] = useState(0);
  const [ref, width] = useWidth<HTMLDivElement>(560, 260);
  const narrow = useNarrow();

  const step = Math.min(stepper.step, all.length - 1);
  const w: Word = all[step];
  const m = useMemo(() => matching(w), [w]);
  const tree = useMemo(() => wordToTree(w), [w]);
  const tris = useMemo(() => triangles(tree, n), [tree, n]);
  const f = w[focus] === 'U' ? focus : 0;
  const fNode = findNode(tree, f)!;
  const leftIds = subtreeIds(fNode.L);
  const rightIds = subtreeIds(fNode.R);
  const roleOfNode = (id: number): Role => (id === f ? 'root' : leftIds.has(id) ? 'left' : rightIds.has(id) ? 'right' : 'none');
  const roleOfStep = (i: number): Role => roleOfNode(w[i] === 'U' ? i : m[i]);
  const sL = size(fNode.L);
  const sR = size(fNode.R);

  const setWord = (nw: Word, nf: number) => {
    const idx = all.indexOf(nw);
    if (idx < 0) return;
    stepper.setPlaying(false);
    stepper.setStep(idx);
    setFocus(nf);
  };
  const changeN = (k: number) => {
    setN(k);
    const words = dyckWords(k);
    stepper.setPlaying(false);
    stepper.setStep(Math.max(0, words.indexOf(DEFAULT_WORD[k])));
    setFocus(0);
  };
  const reset = () => changeN(4);

  // primera vez: colocar el objeto por defecto
  const [init, setInit] = useState(false);
  if (!init) {
    setInit(true);
    const idx = all.indexOf(DEFAULT_WORD[4]);
    if (idx > 0) stepper.setStep(idx);
  }

  const rotate = (id: number) => {
    const r = rotateUp(w, id);
    if (r) setWord(r.word, r.focus);
  };
  const flipCorner = (p: number) => {
    // p: vértice entre los pasos p − 1 y p
    const a = w[p - 1];
    const b = w[p];
    if (a === b) return;
    const nw = w.slice(0, p - 1) + b + a + w.slice(p + 1);
    // validez: altura nunca negativa
    let h = 0;
    for (const c of nw) {
      h += c === 'U' ? 1 : -1;
      if (h < 0) return;
    }
    setWord(nw, nw[f] === 'U' ? f : 0);
  };

  /* ---------------- camino de Dyck y paréntesis ---------------- */
  const W = Math.max(260, width);
  const stepW = Math.min(44, (W - 24) / (2 * n));
  const pathW = stepW * 2 * n;
  const x0 = (W - pathW) / 2;
  let hmax = 0;
  {
    let h = 0;
    for (const c of w) {
      h += c === 'U' ? 1 : -1;
      hmax = Math.max(hmax, h);
    }
  }
  const unitH = Math.min(stepW, 30);
  const pathTop = 14;
  const pathH = Math.max(3, n) * unitH;
  const parenY = pathTop + pathH + 22;
  const pathSvgH = parenY + 16;
  const heights: number[] = [0];
  for (const c of w) heights.push(heights[heights.length - 1] + (c === 'U' ? 1 : -1));
  const PX = (i: number) => px(x0 + i * stepW);
  const PY = (h: number) => px(pathTop + pathH - h * unitH);

  /* ---------------- árbol binario ---------------- */
  const half = narrow ? W : (W - 16) / 2;
  const treeW = half;
  const slots = 2 * n + 1;
  const slotW = treeW / slots;
  type Placed = { id: number | null; x: number; d: number; parent: { x: number; d: number } | null; role: Role };
  const placed: Placed[] = [];
  let maxD = 0;
  {
    let slot = 0;
    const rec = (t: TNode | null, d: number, parent: { x: number; d: number } | null, role: Role) => {
      maxD = Math.max(maxD, d);
      if (!t) {
        placed.push({ id: null, x: (slot + 0.5) * slotW, d, parent, role });
        slot++;
        return;
      }
      const me = { id: t.id, x: 0, d, parent, role: roleOfNode(t.id) };
      const pos = { x: 0, d };
      // in-order: primero la izquierda, luego el nodo, luego la derecha
      rec(t.L, d + 1, pos, roleOfNode(t.id) === 'none' ? 'none' : roleOfNode(t.id));
      me.x = (slot + 0.5) * slotW;
      pos.x = me.x;
      slot++;
      placed.push(me);
      rec(t.R, d + 1, pos, roleOfNode(t.id) === 'none' ? 'none' : roleOfNode(t.id));
    };
    rec(tree, 0, null, 'none');
  }
  const levelH = Math.min(46, Math.max(22, 240 / (maxD + 1)));
  const treeH = (maxD + 1) * levelH + 16;
  const TY = (d: number) => px(14 + d * levelH);
  // un nodo nulo hereda el color de la región en la que cuelga
  const leafRole = (p: Placed): Role => {
    if (!p.parent) return 'none';
    const par = placed.find((q) => q.id !== null && q.x === p.parent!.x && q.d === p.parent!.d);
    if (!par || par.id === null) return 'none';
    const r = roleOfNode(par.id);
    if (par.id === f) return p.x < par.x ? 'left' : 'right';
    return r;
  };

  /* ---------------- triangulación ---------------- */
  const polySize = Math.min(half, 300);
  const R = polySize / 2 - 18;
  const cx = half / 2;
  const cy = polySize / 2 + 4;
  const nv = n + 2;
  const alpha = (2 * Math.PI) / nv;
  const V = Array.from({ length: nv }, (_, v) => {
    const phi = (3 * Math.PI) / 2 - alpha / 2 - v * alpha;
    return [px(cx + R * Math.cos(phi)), px(cy - R * Math.sin(phi))] as [number, number];
  });
  const polyH = polySize + 10;

  const fTri = tris.find((t) => t.id === f)!;
  const canRotate = f !== 0;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? 'Select a step, parenthesis, node or triangle to choose a node. Edit using the path’s hollow circles (peaks and valleys) or the polygon diagonals.' : 'Pulsa un paso, un paréntesis, un nodo o un triángulo para elegir un nodo. Edita con los círculos huecos del camino (picos y valles) o con las diagonales del polígono.'}
      controls={
        <>
          <Slider label={en ? 'Semilength $n$' : 'Semilongitud $n$'} value={n} min={1} max={7} step={1} onChange={(v) => changeN(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'object' : 'objeto'} ${s + 1} ${en ? 'of' : 'de'} ${all.length}`} />
          <Button onClick={() => rotate(f)} disabled={!canRotate}>
            {en ? 'Rotate selected node' : 'Rotar el nodo elegido'}
          </Button>
          <Button onClick={() => setFocus(0)} disabled={f === 0}>
            {en ? 'Return to root' : 'Volver a la raíz'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label="$C_n$" value={String(catalanNum(n))} emphasis />
          <Readout label={en ? 'Parentheses' : 'Paréntesis'} value={w.replace(/U/g, '(').replace(/D/g, ')')} />
          <Readout label={en ? 'Selected node: $\\lvert L\\rvert$, $\\lvert R\\rvert$' : 'Nodo elegido: $\\lvert L\\rvert$, $\\lvert R\\rvert$'} value={`${sL}, ${sR}`} />
          {f === 0 ? (
            <>
              <LiveTex tex={`C_{${n}} = \\sum_{k=0}^{${n - 1}} C_k\\, C_{${n - 1}-k}`} />
              <Readout label={`${en ? 'Objects with this split' : 'Objetos con este reparto'}: $C_{${sL}}\\,C_{${sR}}$`} value={String(catalanNum(sL) * catalanNum(sR))} />
            </>
          ) : (
            <Readout label={en ? 'Diagonal flipped by “Rotate”' : 'Diagonal que voltea «Rotar»'} value={`(${fTri.i}, ${fTri.j})`} />
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <Panel title={en ? 'Dyck path and parentheses: $w = U\\,w_L\\,D\\,w_R$' : 'Camino de Dyck y paréntesis: $w = U\\,w_L\\,D\\,w_R$'}>
          <svg width={W} height={pathSvgH} viewBox={`0 0 ${W} ${pathSvgH}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={`${en ? 'Dyck path' : 'Camino de Dyck'} ${w}`}>
            {Array.from({ length: Math.max(3, n) + 1 }, (_, h) => (
              <line key={h} x1={PX(0)} x2={PX(2 * n)} y1={PY(h)} y2={PY(h)} stroke="var(--viz-grid)" strokeWidth={1} />
            ))}
            <line x1={PX(0)} x2={PX(2 * n)} y1={PY(0)} y2={PY(0)} stroke="var(--viz-axis)" strokeWidth={1.25} />
            {Array.from(w).map((c, i) => {
              const role = roleOfStep(i);
              const node = c === 'U' ? i : m[i];
              return (
                <g key={i} onClick={() => setFocus(node)} style={{ cursor: 'pointer' }}>
                  <line x1={PX(i)} y1={PY(heights[i])} x2={PX(i + 1)} y2={PY(heights[i + 1])} stroke="transparent" strokeWidth={14} />
                  <line
                    x1={PX(i)}
                    y1={PY(heights[i])}
                    x2={PX(i + 1)}
                    y2={PY(heights[i + 1])}
                    stroke={COLOR[role]}
                    strokeWidth={role === 'root' ? 4 : role === 'none' ? 2 : 3}
                    strokeLinecap="round"
                    opacity={role === 'none' ? 0.55 : 1}
                  />
                  <text
                    x={px(x0 + (i + 0.5) * stepW)}
                    y={parenY}
                    textAnchor="middle"
                    dominantBaseline="central"
                    style={{ font: `700 ${Math.min(18, stepW * 0.75)}px var(--font-mono, monospace)`, fill: COLOR[role], opacity: role === 'none' ? 0.6 : 1 }}
                  >
                    {c === 'U' ? '(' : ')'}
                  </text>
                </g>
              );
            })}
            {/* picos y valles editables */}
            {Array.from({ length: 2 * n - 1 }, (_, k) => k + 1).map((p) => {
              const a = w[p - 1];
              const b = w[p];
              if (a === b) return null;
              const peak = a === 'U';
              const ok = !peak || heights[p] >= 2;
              return (
                <circle
                  key={`c${p}`}
                  cx={PX(p)}
                  cy={PY(heights[p])}
                  r={ok ? 5.5 : 3}
                  fill={ok ? 'var(--viz-surface)' : 'var(--ink-3)'}
                  stroke={ok ? 'var(--ink-2)' : 'none'}
                  strokeWidth={1.75}
                  style={{ cursor: ok ? 'pointer' : 'default' }}
                  onClick={ok ? () => flipCorner(p) : undefined}
                >
                  <title>{ok ? (peak ? 'Convertir este pico en valle' : 'Convertir este valle en pico') : 'Este pico toca la altura 1: no se puede bajar'}</title>
                </circle>
              );
            })}
            <circle cx={PX(0)} cy={PY(0)} r={3} fill="var(--ink-2)" />
            <circle cx={PX(2 * n)} cy={PY(0)} r={3} fill="var(--ink-2)" />
          </svg>
        </Panel>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '1rem', marginTop: '0.6rem' }}>
          <Panel title={en ? 'Binary tree: root, left and right subtrees' : 'Árbol binario: raíz, subárbol izquierdo y derecho'}>
            <svg width={treeW} height={treeH} viewBox={`0 0 ${treeW} ${treeH}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'Binary tree' : 'Árbol binario'}>
              {placed.map((p, i) =>
                p.parent ? (
                  <line
                    key={`e${i}`}
                    x1={px(p.parent.x)}
                    y1={TY(p.parent.d)}
                    x2={px(p.x)}
                    y2={TY(p.d)}
                    stroke={p.id === null ? 'var(--ink-3)' : COLOR[p.role === 'root' ? 'none' : p.role]}
                    strokeWidth={p.id === null ? 1 : 2}
                    opacity={p.id === null ? 0.45 : p.role === 'none' ? 0.6 : 0.9}
                  />
                ) : null,
              )}
              {placed.map((p, i) =>
                p.id === null ? (
                  <rect key={`l${i}`} x={px(p.x - 3.5)} y={px(TY(p.d) - 3.5)} width={7} height={7} rx={1.5} fill="var(--viz-surface)" stroke={COLOR[leafRole(p)]} strokeWidth={1.25} opacity={0.8} />
                ) : (
                  <g key={`n${i}`} onClick={() => setFocus(p.id!)} style={{ cursor: 'pointer' }}>
                    <circle cx={px(p.x)} cy={TY(p.d)} r={13} fill="transparent" />
                    <circle
                      cx={px(p.x)}
                      cy={TY(p.d)}
                      r={p.role === 'root' ? 8.5 : 7}
                      fill={COLOR[p.role]}
                      fillOpacity={p.role === 'none' ? 0.35 : 1}
                      stroke="var(--viz-surface)"
                      strokeWidth={2}
                    />
                  </g>
                ),
              )}
            </svg>
          </Panel>
          <Panel title={en ? `Triangulation of the ${n + 2}-sided polygon` : `Triangulación del polígono de ${n + 2} lados`}>
            <svg width={half} height={polyH} viewBox={`0 0 ${half} ${polyH}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'Polygon triangulation' : 'Triangulación del polígono'}>
              {tris.map((t) => {
                const role = roleOfNode(t.id);
                return (
                  <polygon
                    key={`t${t.id}`}
                    points={[V[t.i], V[t.k], V[t.j]].map((p) => p.join(',')).join(' ')}
                    fill={COLOR[role]}
                    fillOpacity={role === 'root' ? 0.5 : role === 'none' ? 0.08 : 0.28}
                    stroke="none"
                    onClick={() => setFocus(t.id)}
                    style={{ cursor: 'pointer' }}
                  />
                );
              })}
              {/* lados del polígono */}
              {V.map((p, v) => {
                const q = V[(v + 1) % nv];
                const rootSide = v === nv - 1;
                return <line key={`s${v}`} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={rootSide ? 'var(--ink)' : 'var(--ink-2)'} strokeWidth={rootSide ? 3 : 1.5} />;
              })}
              {/* diagonales: cada una separa un nodo de su padre; pulsarla la voltea */}
              {tris
                .filter((t) => t.parent !== null)
                .map((t) => {
                  const a = V[t.i];
                  const b = V[t.j];
                  const sel = t.id === f;
                  return (
                    <g key={`d${t.id}`} onClick={() => rotate(t.id)} style={{ cursor: 'pointer' }}>
                      <title>{en ? 'Flip this diagonal (tree rotation)' : 'Voltear esta diagonal (rotación del árbol)'}</title>
                      <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="transparent" strokeWidth={14} />
                      <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={sel ? 'var(--ink)' : 'var(--ink-2)'} strokeWidth={sel ? 2.5 : 1.5} strokeDasharray={sel ? '6 4' : undefined} />
                    </g>
                  );
                })}
              {V.map((p, v) => (
                <g key={`v${v}`}>
                  <circle cx={p[0]} cy={p[1]} r={3.5} fill="var(--ink-2)" />
                  <text
                    x={px(cx + (p[0] - cx) * (1 + 13 / R))}
                    y={px(cy + (p[1] - cy) * (1 + 13 / R))}
                    textAnchor="middle"
                    dominantBaseline="central"
                    style={{ ...svgText, fontSize: 11, fontWeight: 500 }}
                  >
                    {String(v)}
                  </text>
                </g>
              ))}
            </svg>
          </Panel>
        </div>
        <div style={{ marginTop: '0.5rem' }}>
          <Legend
            items={[
              { label: en ? 'selected node: its $U$, $D$ and triangle' : 'nodo elegido: su $U$ y su $D$, su triángulo', color: COLOR.root, kind: 'dot' },
              { label: en ? 'left subtree $w_L$' : 'subárbol izquierdo $w_L$', color: COLOR.left, kind: 'dot' },
              { label: en ? 'right subtree $w_R$' : 'subárbol derecho $w_R$', color: COLOR.right, kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
