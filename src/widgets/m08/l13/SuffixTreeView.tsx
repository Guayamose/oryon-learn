import { useMemo, useState, type ReactElement } from 'react';
import { Widget, Select, Readout, Legend, RichText, ControlGroup, useWidth, useNarrow } from '@/widgets/kit';
import { kasai, prepText, px, suffixArray, suffixTree, SENT, type STNode } from './lib';

/*
  Interactivo 4 de m08-l13: el árbol de sufijos es el array de sufijos más el LCP.
  Pregunta: ¿qué relación hay entre el árbol de sufijos y el par (SA, LCP)?
  El árbol se dibuja con la profundidad de cadena en vertical: cada carácter de una arista ocupa un escalón, así que
  el camino de la raíz a una hoja deletrea el sufijo de arriba abajo. Las hojas, de izquierda a derecha, salen en el
  orden del array de sufijos, y la altura a la que se separan dos hojas vecinas (su ancestro común) es su lcp.
  El lector escribe un patrón: el camino que lo deletrea acaba en un nodo cuyas hojas forman un intervalo contiguo
  del array de sufijos, el mismo que encontraría la búsqueda binaria.
*/

const PRESETS: Record<string, { t: string; p: string; label: string }> = {
  mis: { t: 'mississippi', p: 'ssi', label: 'mississippi · ssi' },
  ban: { t: 'banana', p: 'ana', label: 'banana · ana' },
  abr: { t: 'abracadabra', p: 'abra', label: 'abracadabra · abra' },
  aaa: { t: 'aaaaaaa', p: 'aa', label: 'aaaaaaa · aa' },
  custom: { t: '', p: '', label: 'Texto y patrón propios' },
};
const MAXT = 12;
const MAXP = 8;

export default function SuffixTreeView({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState('mis');
  const [rawT, setRawT] = useState(PRESETS.mis.t);
  const [rawP, setRawP] = useState(PRESETS.mis.p);
  const [pick, setPick] = useState<number | null>(null);
  const [wrapRef, w] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();

  const t = useMemo(() => prepText(rawT, MAXT), [rawT]);
  const P = rawP.replace(/\$/g, '').slice(0, MAXP);
  const n = t.length;
  const sa = useMemo(() => suffixArray(t), [t]);
  const lcp = useMemo(() => kasai(t, sa).lcp, [t, sa]);
  const tree = useMemo(() => suffixTree(t, sa, lcp), [t, sa, lcp]);
  const internal = tree.nodes.filter((v) => !v.leaf).length;
  const maxR = useMemo(() => {
    let b = 1;
    for (let r = 1; r < n; r++) if (lcp[r] > lcp[b]) b = r;
    return b;
  }, [lcp, n]);
  const rSel = pick !== null && pick >= 1 && pick < n ? pick : n > 1 ? maxR : null;

  // ---------- geometría ----------
  const left = narrow ? 44 : 56;
  const right = 6;
  const colW = Math.max(18, (w - left - right) / n);
  const unit = narrow ? 17 : 21;
  const top = 16;
  const yD = (d: number) => px(top + d * unit);
  const treeBottom = yD(n) + 8;
  const rowsTop = treeBottom + 8;
  const rowH = narrow ? 17 : 19;
  const H = rowsTop + 3 * rowH + 6;
  const totalW = Math.min(w, left + n * colW + right);
  const fs = narrow ? 10.5 : 12;

  const xOf = useMemo(() => {
    const m = new Map<number, number>();
    const visit = (v: STNode): number => {
      if (v.leaf) {
        const x = px(left + (v.lo + 0.5) * colW);
        m.set(v.id, x);
        return x;
      }
      const xs = v.children.map(visit);
      const x = px((xs[0] + xs[xs.length - 1]) / 2);
      m.set(v.id, x);
      return x;
    };
    visit(tree.root);
    return m;
  }, [tree, left, colW]);

  // ---------- patrón: camino desde la raíz ----------
  const match = useMemo(() => {
    const beads = new Set<string>(); // `${childId}:${k}` con k la profundidad del carácter
    let v = tree.root;
    let k = 0;
    let locus: STNode | null = tree.root;
    while (k < P.length) {
      const ch: STNode | undefined = v.children.find((c) => t[sa[c.lo] + v.depth] === P[k]);
      if (!ch) {
        locus = null;
        break;
      }
      let ok = true;
      for (let d = v.depth; d < ch.depth && k < P.length; d++, k++) {
        if (t[sa[ch.lo] + d] !== P[k]) {
          ok = false;
          break;
        }
        beads.add(`${ch.id}:${d}`);
      }
      if (!ok) {
        locus = null;
        break;
      }
      v = ch;
      locus = ch;
    }
    return { beads, locus: P.length === 0 ? tree.root : locus };
  }, [tree, P, t, sa]);

  // ---------- LCA de las hojas rSel − 1 y rSel ----------
  const lca = useMemo(() => {
    if (rSel === null) return null;
    let v: STNode | null = tree.leaves[rSel];
    while (v && v.lo > rSel - 1) v = v.parent;
    return v;
  }, [tree, rSel]);
  const lcaPath = useMemo(() => {
    const ids = new Set<number>();
    let v = lca;
    while (v) {
      ids.add(v.id);
      v = v.parent;
    }
    return ids;
  }, [lca]);

  const choose = (k: string) => {
    setPreset(k);
    if (k !== 'custom') {
      setRawT(PRESETS[k].t);
      setRawP(PRESETS[k].p);
    }
    setPick(null);
  };

  const loc = match.locus;
  const inInterval = (r: number) => loc !== null && r >= loc.lo && r <= loc.hi;

  // ---------- dibujo ----------
  const edges: ReactElement[] = [];
  const beadsEls: ReactElement[] = [];
  const nodeEls: ReactElement[] = [];
  tree.nodes.forEach((v) => {
    const x = xOf.get(v.id)!;
    if (!v.leaf && v.children.length > 0) {
      const x0 = xOf.get(v.children[0].id)!;
      const x1 = xOf.get(v.children[v.children.length - 1].id)!;
      const onLca = lca !== null && v.id === lca.id;
      edges.push(<line key={`h${v.id}`} x1={x0} x2={x1} y1={yD(v.depth)} y2={yD(v.depth)} stroke={onLca ? 'var(--viz-2)' : 'var(--ink-3)'} strokeWidth={onLca ? 3 : 1.4} />);
      v.children.forEach((ch) => {
        const xc = xOf.get(ch.id)!;
        const inPat = loc !== null && ch.lo >= loc.lo && ch.hi <= loc.hi;
        edges.push(<line key={`v${ch.id}`} x1={xc} x2={xc} y1={yD(v.depth)} y2={yD(ch.depth)} stroke={inPat ? 'var(--viz-3)' : 'var(--ink-3)'} strokeWidth={inPat ? 2 : 1.2} opacity={ch.leaf ? 0.75 : 1} />);
        for (let d = v.depth; d < ch.depth; d++) {
          const c = t[sa[ch.lo] + d];
          const isPat = match.beads.has(`${ch.id}:${d}`);
          const isL = lcaPath.has(ch.id);
          const fill = isPat ? 'color-mix(in srgb, var(--viz-3) 45%, var(--viz-surface))' : isL ? 'color-mix(in srgb, var(--viz-2) 30%, var(--viz-surface))' : 'var(--viz-surface)';
          beadsEls.push(
            <g key={`b${ch.id}-${d}`}>
              <rect x={px(xc - unit / 2 + 2)} y={px(yD(d) + 2)} width={unit - 4} height={unit - 4} rx={3} fill={fill} stroke={isPat ? 'var(--viz-3)' : isL ? 'var(--viz-2)' : 'none'} strokeWidth={1.2} />
              <text x={xc} y={px(yD(d) + unit / 2)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-mono)', fontSize: fs, fontWeight: isPat ? 700 : 500, fill: c === SENT ? 'var(--viz-8)' : 'var(--ink)' }}>
                {c}
              </text>
            </g>,
          );
        }
      });
      const isLoc = loc !== null && loc.id === v.id;
      nodeEls.push(<circle key={`n${v.id}`} cx={x} cy={yD(v.depth)} r={v.id === tree.root.id ? 5 : 4} fill={isLoc ? 'var(--viz-3)' : lca && lca.id === v.id ? 'var(--viz-2)' : 'var(--ink-2)'} />);
    } else if (v.leaf) {
      const hit = inInterval(v.lo);
      nodeEls.push(<rect key={`l${v.id}`} x={px(x - 4)} y={px(yD(v.depth) - 1)} width={8} height={5} rx={1.5} fill={hit ? 'var(--viz-3)' : 'var(--ink-2)'} />);
      edges.push(<line key={`d${v.id}`} x1={x} x2={x} y1={yD(v.depth) + 4} y2={treeBottom} stroke="var(--viz-grid)" strokeDasharray="2 3" />);
    }
  });

  // marcas de profundidad
  const depthMarks = Array.from({ length: n + 1 }, (_, d) => d).filter((d) => d % (n > 10 ? 2 : 1) === 0);

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => choose('mis')}
      hint={en ? "Enter a pattern: its path from the root ends at a node whose leaves form an interval of the suffix array. Tap a value in the lcp row to see the depth at which the two leaves separate." : "Escribe un patrón: su camino desde la raíz acaba en un nodo cuyas hojas son un intervalo del array de sufijos. Toca un valor de la fila lcp para ver a qué altura se separan esas dos hojas."}
      controls={
        <>
          <Select label={en ? "Example" : "Ejemplo"} value={preset} options={Object.keys(PRESETS).map((k) => ({ value: k, label: en && k === 'custom' ? 'Your text and pattern' : PRESETS[k].label }))} onChange={choose} />
          <ControlGroup title={en ? "Text and pattern" : "Texto y patrón"}>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', gap: '0.4rem' }}>
              <input
                type="text"
                value={rawT}
                spellCheck={false}
                aria-label={en ? "Text" : "Texto"}
                onChange={(e) => {
                  setRawT(e.target.value.replace(/\$/g, '').slice(0, MAXT));
                  setPreset('custom');
                  setPick(null);
                }}
                style={{ minWidth: 0, boxSizing: 'border-box', padding: '0.4rem 0.5rem', border: '1px solid var(--line-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--ink)', font: '400 0.88rem var(--font-mono)' }}
              />
              <input
                type="text"
                value={rawP}
                spellCheck={false}
                aria-label={en ? "Pattern" : "Patrón"}
                onChange={(e) => {
                  setRawP(e.target.value.replace(/\$/g, '').slice(0, MAXP));
                  setPreset('custom');
                }}
                style={{ minWidth: 0, boxSizing: 'border-box', padding: '0.4rem 0.5rem', border: '1px solid var(--viz-3)', borderRadius: 6, background: 'var(--surface)', color: 'var(--ink)', font: '400 0.88rem var(--font-mono)' }}
              />
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Leaves (suffixes)" : "Hojas (sufijos)"} value={String(n)} />
          <Readout label={en ? "Internal nodes (at most $n - 1$)" : "Nodos internos (como mucho $n - 1$)"} value={String(internal)} />
          <Readout label={en ? `Interval of “${P || 'ε'}” in the SA` : `Intervalo de «${P || 'ε'}» en el SA`} value={loc ? `[${loc.lo}, ${loc.hi + 1})` : (en ? 'empty' : 'vacío')} color="var(--viz-3)" emphasis />
          <Readout label={en ? "Occurrences" : "Apariciones"} value={loc ? String(loc.hi - loc.lo + 1) : '0'} color="var(--viz-3)" />
          {rSel !== null && lca && <Readout label={en ? `lcp[${rSel}] = depth of common ancestor` : `lcp[${rSel}] = profundidad del ancestro común`} value={`${lcp[rSel]} = ${lca.depth}`} color="var(--viz-2)" />}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={totalW} height={H} role="img" aria-label={en ? "Suffix tree drawn with string depth vertically, with the suffix array and LCP below" : "Árbol de sufijos dibujado con la profundidad de cadena en vertical, con el array de sufijos y el LCP debajo"} style={{ display: 'block', maxWidth: '100%' }}>
          {depthMarks.map((d) => (
            <g key={`dm${d}`}>
              <line x1={left - 6} x2={totalW - right} y1={yD(d)} y2={yD(d)} stroke="var(--viz-grid)" strokeWidth={0.8} opacity={0.6} />
              <text x={left - 10} y={yD(d)} textAnchor="end" dominantBaseline="central" style={{ font: '400 9.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
                {d}
              </text>
            </g>
          ))}
          <text x={2} y={top - 6} style={{ font: '600 9.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
            {en ? 'depth' : 'prof.'}
          </text>
          {rSel !== null && lca && <line x1={left - 6} x2={totalW - right} y1={yD(lca.depth)} y2={yD(lca.depth)} stroke="var(--viz-2)" strokeWidth={1} strokeDasharray="5 4" opacity={0.8} />}
          {loc && loc.lo <= loc.hi && (
            <rect x={px(left + loc.lo * colW + 1)} y={rowsTop - 4} width={px((loc.hi - loc.lo + 1) * colW - 2)} height={2 * rowH + 4} rx={5} fill="color-mix(in srgb, var(--viz-3) 14%, transparent)" stroke="var(--viz-3)" strokeWidth={1.2} />
          )}
          {edges}
          {beadsEls}
          {nodeEls}
          {/* filas inferiores: r, SA[r], lcp[r] */}
          {['r', 'SA[r]', 'lcp[r]'].map((lab, k) => (
            <text key={lab} x={2} y={px(rowsTop + k * rowH + rowH / 2)} dominantBaseline="central" style={{ font: `600 ${narrow ? 9.5 : 10.5}px var(--font-sans)`, fill: k === 2 ? 'var(--viz-2)' : 'var(--ink-2)' }}>
              {lab}
            </text>
          ))}
          {Array.from({ length: n }, (_, r) => {
            const x = px(left + (r + 0.5) * colW);
            const xl = px(left + r * colW);
            const sel = rSel === r;
            return (
              <g key={`row${r}`}>
                <text x={x} y={px(rowsTop + rowH / 2)} textAnchor="middle" dominantBaseline="central" style={{ font: `400 ${fs - 1.5}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
                  {r}
                </text>
                <text x={x} y={px(rowsTop + rowH * 1.5)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: fs - 0.5, fill: inInterval(r) ? 'var(--ink)' : 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>
                  {sa[r]}
                </text>
                {r > 0 && (
                  <g style={{ cursor: 'pointer' }} onClick={() => setPick(r)} onMouseEnter={() => setPick(r)} role="button" aria-label={en ? `lcp between leaves ${r - 1} and ${r}` : `lcp entre las hojas ${r - 1} y ${r}`}>
                    <rect x={px(xl - colW / 2 + 2)} y={px(rowsTop + 2 * rowH + 1)} width={px(colW - 4)} height={rowH - 2} rx={4} fill={sel ? 'color-mix(in srgb, var(--viz-2) 30%, transparent)' : 'transparent'} stroke={sel ? 'var(--viz-2)' : 'var(--viz-grid)'} />
                    <text x={xl} y={px(rowsTop + rowH * 2.5)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: fs - 0.5, fill: 'var(--viz-2)', fontVariantNumeric: 'tabular-nums' }}>
                      {lcp[r]}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? 'pattern path and SA interval' : 'camino del patrón e intervalo del SA', color: 'var(--viz-3)', kind: 'area' },
            { label: en ? 'common ancestor of two neighboring leaves (lcp)' : 'ancestro común de dos hojas vecinas (lcp)', color: 'var(--viz-2)', kind: 'area' },
          ]}
        />
        <div style={{ marginTop: '0.45rem', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText
            text={
              loc
                ? en ? `The path for “${P || 'ε'}” ends ${P.length === 0 ? 'at the root' : P.length < loc.depth ? (loc.leaf ? 'halfway along a leaf edge' : `halfway along the edge to the node at depth ${loc.depth}`) : `at a node of depth ${loc.depth}`}; ${loc.hi === loc.lo ? 'its only leaf is row' : `its ${loc.hi - loc.lo + 1} leaves are rows`} $[${loc.lo}, ${loc.hi + 1})$ of the suffix array: ${loc.hi === loc.lo ? 'position' : 'positions'} ${sa.slice(loc.lo, loc.hi + 1).join(', ')}.` : `El camino de «${P || 'ε'}» termina ${
                    P.length === 0
                      ? 'en la raíz'
                      : P.length < loc.depth
                        ? loc.leaf
                          ? 'a mitad de la arista de una hoja'
                          : `a mitad de la arista que baja al nodo de profundidad ${loc.depth}`
                        : `en un nodo de profundidad ${loc.depth}`
                  }; ${loc.hi === loc.lo ? 'su única hoja es la fila' : `sus ${loc.hi - loc.lo + 1} hojas son las filas`} $[${loc.lo}, ${loc.hi + 1})$ del array de sufijos: ${loc.hi === loc.lo ? 'la posición' : 'las posiciones'} ${sa.slice(loc.lo, loc.hi + 1).join(', ')}.`
                : (en ? `“${P}” cannot be spelled from the root: it does not appear in the text.` : `«${P}» no se puede deletrear desde la raíz: no aparece en el texto.`)
            }
          />
          {rSel !== null && lca && (
            <>
              {' '}
              <RichText text={en ? `Leaves ${rSel - 1} and ${rSel} separate at depth ${lca.depth}: they share “${t.slice(sa[rSel], sa[rSel] + lca.depth) || 'ε'}”, so $\\mathrm{lcp}[${rSel}] = ${lcp[rSel]}$.` : `Las hojas ${rSel - 1} y ${rSel} se separan a profundidad ${lca.depth}: comparten «${t.slice(sa[rSel], sa[rSel] + lca.depth) || 'ε'}», y eso es $\\mathrm{lcp}[${rSel}] = ${lcp[rSel]}$.`} />
            </>
          )}
        </div>
      </div>
    </Widget>
  );
}
