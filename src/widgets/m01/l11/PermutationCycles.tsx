import { useMemo, useRef, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Segmented, Readout, Button, Callout, RichText, ControlGroup, Legend, useWidth, r2, rng } from '@/widgets/kit';
import { type Perm, cycles, cycleIndex, cycleTex, cycleType, inversions, inverse, order, randomPerm, identity, CYCLE_COLORS, useReducedMotion } from './lib';

/*
  Interactivo 1 de m01-l11: permutaciones como flechas y ciclos.
  Pregunta: ¿qué estructura tiene una permutación y qué le pasa al signo cuando la tocas?
  Los n elementos están en un círculo con flechas i → σ(i), coloreadas por ciclo. El lector redirige una flecha
  arrastrándola (o pulsando el origen y después el destino). Para que σ siga siendo biyectiva, la flecha que llegaba
  al destino pasa a apuntar a donde apuntaba la redirigida: el cambio es σ ← σ∘(i k), una transposición. Si i y k
  estaban en el mismo ciclo, se parte en dos; si no, los dos ciclos se funden. En ambos casos el número de ciclos
  cambia en 1 y el signo (−1)^(n − c) cambia. «Aplicar σ» mueve las fichas por las flechas: vuelven todas a su sitio
  al cabo de mcm(longitudes) pasos, el orden de σ.
*/

const N_OPTIONS = ['4', '5', '6', '7', '8', '9'] as const;
// σ inicial (desde 0): (1 4 6 2)(3 7)(5) en notación desde 1
const INITIAL: Perm = [3, 0, 6, 5, 4, 1, 2];

interface Edit {
  i: number;
  j: number;
  k: number;
  merged: boolean;
  cBefore: number;
  cAfter: number;
}

export default function PermutationCycles({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [p, setP] = useState<Perm>(INITIAL);
  const [k, setK] = useState(0); // pasos aplicados (fichas en σ^k)
  const [sel, setSel] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ from: number; at: [number, number] } | null>(null);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [edits, setEdits] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const seed = useRef(7);
  const reduced = useReducedMotion();
  const [ref, width] = useWidth<HTMLDivElement>(440, 260);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const n = p.length;
  const cs = useMemo(() => cycles(p), [p]);
  const cidx = useMemo(() => cycleIndex(p), [p]);
  const ord = useMemo(() => order(p), [p]);
  const inv = useMemo(() => inversions(p), [p]);
  const c = cs.length;
  const sgn = (n - c) % 2 === 0 ? 1 : -1;

  // geometría
  const W = Math.min(width, 440);
  const H = W;
  const cx = W / 2;
  const cy = H / 2;
  const R = W * 0.34;
  const nodeR = W < 330 ? 13 : 16;
  const pos = (i: number): [number, number] => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return [cx + R * Math.cos(a), cy + R * Math.sin(a)];
  };
  const colorOfCycle = (ci: number) => (cs[ci].length === 1 ? 'var(--ink-3)' : CYCLE_COLORS[ci % CYCLE_COLORS.length]);
  const colorOf = (i: number) => colorOfCycle(cidx[i]);

  // posición de cada ficha: la ficha t está en σ^k(t)
  const tokenAt = useMemo(() => {
    const at = identity(n);
    for (let s = 0; s < k; s++) for (let t = 0; t < n; t++) at[t] = p[at[t]];
    return at;
  }, [p, k, n]);
  const home = tokenAt.filter((v, t) => v === t).length;

  const resetAll = (q: Perm) => {
    setP(q);
    setK(0);
    setSel(null);
    setDrag(null);
    setEdit(null);
    setEdits(0);
    setNote(null);
  };

  /** Redirige la flecha de i a j: σ' = σ∘(i k) con σ(k) = j. */
  const redirect = (i: number, j: number) => {
    setSel(null);
    if (p[i] === j) {
      setNote(en ? `The arrow from ${i + 1} already pointed to ${j + 1}: nothing changes.` : `La flecha de ${i + 1} ya apuntaba a ${j + 1}: nada cambia.`);
      setEdit(null);
      return;
    }
    const kk = p.indexOf(j);
    const q = [...p];
    q[i] = j;
    q[kk] = p[i];
    const merged = cidx[i] !== cidx[kk];
    setEdit({ i, j, k: kk, merged, cBefore: c, cAfter: cycles(q).length });
    setEdits((e) => e + 1);
    setNote(null);
    setP(q);
    setK(0);
  };

  const toSvg = (e: React.PointerEvent): [number, number] => {
    const rect = svgRef.current!.getBoundingClientRect();
    return [((e.clientX - rect.left) * W) / rect.width, ((e.clientY - rect.top) * H) / rect.height];
  };
  const nodeAt = (pt: [number, number]) => {
    let best = -1;
    let bd = Infinity;
    for (let i = 0; i < n; i++) {
      const [x, y] = pos(i);
      const d = Math.hypot(pt[0] - x, pt[1] - y);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return bd < nodeR * 2.2 ? best : -1;
  };

  const onDown = (i: number) => (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    setDrag({ from: i, at: toSvg(e) });
  };
  const onMove = (e: React.PointerEvent) => {
    if (drag) setDrag({ from: drag.from, at: toSvg(e) });
  };
  const onUp = (e: React.PointerEvent) => {
    if (!drag) return;
    const target = nodeAt(toSvg(e));
    const from = drag.from;
    setDrag(null);
    if (target === -1) return;
    if (target === from) {
      // pulsación sin arrastre: modo de dos clics
      if (sel === null) setSel(from);
      else if (sel === from) setSel(null);
      else redirect(sel, from);
      return;
    }
    redirect(from, target);
  };

  // flecha curva de i a j (o lazo si es punto fijo)
  const arrowPath = (i: number, j: number) => {
    const [x1, y1] = pos(i);
    const [x2, y2] = pos(j);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const d = Math.hypot(dx, dy);
    // curvatura hacia la derecha del sentido de la flecha: i→j y j→i no se solapan
    const bend = 0.2 * d;
    const qx = (x1 + x2) / 2 + (-dy / d) * bend;
    const qy = (y1 + y2) / 2 + (dx / d) * bend;
    const trim = (px: number, py: number, tx: number, ty: number, by: number): [number, number] => {
      const L = Math.hypot(tx - px, ty - py);
      return [px + ((tx - px) / L) * by, py + ((ty - py) / L) * by];
    };
    const s = trim(x1, y1, qx, qy, nodeR + 3);
    const t = trim(x2, y2, qx, qy, nodeR + 9);
    const tip = trim(x2, y2, qx, qy, nodeR + 2);
    // cabeza: triángulo en la dirección de la tangente final (t - q)
    const ux = tip[0] - qx;
    const uy = tip[1] - qy;
    const ul = Math.hypot(ux, uy);
    const ax = ux / ul;
    const ay = uy / ul;
    const hw = 5.5;
    const hl = 10;
    const b1: [number, number] = [tip[0] - ax * hl - ay * hw, tip[1] - ay * hl + ax * hw];
    const b2: [number, number] = [tip[0] - ax * hl + ay * hw, tip[1] - ay * hl - ax * hw];
    return {
      d: `M ${r2(s[0])} ${r2(s[1])} Q ${r2(qx)} ${r2(qy)} ${r2(t[0])} ${r2(t[1])}`,
      head: `${r2(tip[0])},${r2(tip[1])} ${r2(b1[0])},${r2(b1[1])} ${r2(b2[0])},${r2(b2[1])}`,
    };
  };

  const loop = (i: number) => {
    const [x, y] = pos(i);
    const ox = (x - cx) / R;
    const oy = (y - cy) / R;
    const lr = nodeR * 0.75;
    const lx = x + ox * (nodeR + lr - 3);
    const ly = y + oy * (nodeR + lr - 3);
    return { lx: r2(lx), ly: r2(ly), lr: r2(lr) };
  };

  const signTex = `(-1)^{${n} - ${c}} = (-1)^{${inv}} = ${sgn > 0 ? '+1' : '-1'}`;
  const typeStr = `(${cycleType(p).join(', ')})`;
  const lens = [...new Set(cs.map((x) => x.length))].sort((a, b) => b - a);
  const orderTex = `\\operatorname{${en ? 'lcm' : 'mcm'}}(${lens.join(', ')}) = ${ord}`;

  const editText = (() => {
    if (note) return { tone: 'info' as const, text: note };
    if (!edit) return null;
    const { i, j, k: kk, merged, cBefore, cAfter } = edit;
    return {
      tone: 'good' as const,
      text: en ? `You redirected ${i + 1} to ${j + 1}. Since ${kk + 1} pointed to ${j + 1}, it now points where ${i + 1} used to: the change is $\\sigma \\leftarrow \\sigma\\circ(${i + 1}\\;${kk + 1})$. ${merged ? `${i + 1} and ${kk + 1} were in different cycles: they **merged** (${cBefore} → ${cAfter} cycles).` : `${i + 1} and ${kk + 1} were in the same cycle: it **split** in two (${cBefore} → ${cAfter} cycles).`} The sign changed.` :
        `Has llevado ${i + 1} a ${j + 1}. Como ${kk + 1} iba a ${j + 1}, ahora va a donde iba ${i + 1}: el cambio es $\\sigma \\leftarrow \\sigma\\circ(${i + 1}\\;${kk + 1})$. ` +
        (merged
          ? `${i + 1} y ${kk + 1} estaban en ciclos distintos: se han **fundido** (${cBefore} → ${cAfter} ciclos).`
          : `${i + 1} y ${kk + 1} estaban en el mismo ciclo: se ha **partido** en dos (${cBefore} → ${cAfter} ciclos).`) +
        ' El signo ha cambiado.',
    };
  })();

  const tokenR = nodeR - 1;

  return (
    <Widget
      locale={locale}
      onReset={() => resetAll(INITIAL)}
      hint={en ? 'Drag from one element to another to redirect its arrow (or select source and destination). “Apply σ” moves each token along its arrow.' : 'Arrastra desde un elemento hasta otro para redirigir su flecha (o pulsa el origen y luego el destino). «Aplicar σ» mueve cada ficha por su flecha.'}
      controls={
        <>
          <Segmented
            label={en ? 'Number of elements $n$' : 'Número de elementos $n$'}
            options={N_OPTIONS.map((v) => ({ value: v, label: v }))}
            value={String(n) as (typeof N_OPTIONS)[number]}
            onChange={(v) => {
              const m = Number(v);
              seed.current += 1;
              const g = rng(seed.current);
              resetAll(randomPerm(m, g.uniform));
            }}
          />
          <ControlGroup title={en ? 'Move tokens' : 'Mover las fichas'}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button variant="primary" onClick={() => setK((x) => x + 1)}>
                {en ? 'Apply σ' : 'Aplicar σ'}
              </Button>
              <Button onClick={() => setK(0)} disabled={k === 0}>
                {en ? 'Return to k = 0' : 'Volver a k = 0'}
              </Button>
            </div>
          </ControlGroup>
          <ControlGroup title={en ? 'Change permutation' : 'Cambiar la permutación'}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button
                onClick={() => {
                  setP(inverse(p));
                  setK(0);
                  setEdit(null);
                  setNote(en ? 'You inverted σ: every arrow changes direction. The cycles, type, order and sign remain unchanged.' : 'Has invertido σ: todas las flechas cambian de sentido. Los ciclos, el tipo, el orden y el signo no cambian.');
                }}
              >
                {en ? 'Invert' : 'Invertir'}
              </Button>
              <Button
                onClick={() => {
                  seed.current += 1;
                  const g = rng(seed.current);
                  resetAll(randomPerm(n, g.uniform));
                }}
              >
                {en ? 'Random' : 'Aleatoria'}
              </Button>
              <Button onClick={() => resetAll(identity(n))}>{en ? 'Identity' : 'Identidad'}</Button>
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? '$\\sigma$ in cycles' : '$\\sigma$ en ciclos'} value={cycleTex(p)} tex emphasis />
          <Readout label={en ? 'Cycle type' : 'Tipo de ciclos'} value={typeStr} />
          <Readout label={en ? 'Sign' : 'Signo'} value={signTex} tex />
          <Readout label={en ? 'Order of $\\sigma$' : 'Orden de $\\sigma$'} value={orderTex} tex />
          <Readout label={en ? 'Tokens home after $k$ steps' : 'Fichas en su sitio tras $k$ pasos'} value={`k = ${k}:  ${home} ${en ? 'of' : 'de'} ${n}`} emphasis={k > 0 && home === n} />
          <Readout label={en ? 'Transpositions applied' : 'Transposiciones aplicadas'} value={String(edits)} />
          {k > 0 && home === n && (
            <Callout tone="good">
              <RichText text={en ? `$\\sigma^{${k}} = \\operatorname{id}$: all tokens have returned, because ${k} is a multiple of every cycle length.` : `$\\sigma^{${k}} = \\operatorname{id}$: todas las fichas han vuelto, porque ${k} es múltiplo de cada longitud de ciclo.`} />
            </Callout>
          )}
          {editText && !(k > 0 && home === n) && (
            <Callout tone={editText.tone}>
              <RichText text={editText.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <svg
          ref={svgRef}
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`${en ? 'Permutation' : 'Permutación'} ${en ? 'of' : 'de'} ${n} ${en ? 'elements drawn as arrows' : 'elementos dibujada como flechas'}: ${cycleTex(p, true).replace(/\\,/g, ' ')}`}
          style={{ maxWidth: '100%', height: 'auto', touchAction: 'none', userSelect: 'none' }}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerLeave={() => setDrag(null)}
        >
          <circle cx={r2(cx)} cy={r2(cy)} r={r2(R)} fill="none" stroke="var(--line)" strokeDasharray="2 5" />
          {/* flechas */}
          {p.map((j, i) => {
            const col = colorOf(i);
            const isEdited = edit && (i === edit.i || i === edit.k);
            if (i === j) {
              const { lx, ly, lr } = loop(i);
              return <circle key={`a${i}`} cx={lx} cy={ly} r={lr} fill="none" stroke={col} strokeWidth={1.75} />;
            }
            const a = arrowPath(i, j);
            return (
              <g key={`a${i}`} opacity={drag && drag.from === i ? 0.25 : 1}>
                <path d={a.d} fill="none" stroke={col} strokeWidth={isEdited ? 3.25 : 2.25} strokeLinecap="round" />
                <polygon points={a.head} fill={col} />
              </g>
            );
          })}
          {/* goma elástica al arrastrar */}
          {drag && (
            <line
              x1={r2(pos(drag.from)[0])}
              y1={r2(pos(drag.from)[1])}
              x2={r2(drag.at[0])}
              y2={r2(drag.at[1])}
              stroke="var(--accent)"
              strokeWidth={2}
              strokeDasharray="5 4"
            />
          )}
          {/* casillas (posiciones) */}
          {p.map((_, i) => {
            const [x, y] = pos(i);
            const isSel = sel === i || (drag && drag.from === i);
            return (
              <g key={`n${i}`} onPointerDown={onDown(i)} style={{ cursor: 'grab' }}>
                <circle cx={r2(x)} cy={r2(y)} r={nodeR + 4} fill="var(--viz-surface)" stroke={isSel ? 'var(--accent)' : 'var(--line-strong)'} strokeWidth={isSel ? 2.5 : 1.25} />
              </g>
            );
          })}
          {/* fichas: la ficha t está en la casilla σ^k(t) */}
          {tokenAt.map((at, t) => {
            const [x, y] = pos(at);
            const [x0, y0] = pos(t);
            const col = colorOf(t);
            return (
              <g
                key={`t${t}`}
                pointerEvents="none"
                style={{ transform: `translate(${r2(x - x0)}px, ${r2(y - y0)}px)`, transition: reduced ? 'none' : 'transform 520ms cubic-bezier(.4,.1,.2,1)' }}
              >
                <circle cx={r2(x0)} cy={r2(y0)} r={tokenR} fill={col} fillOpacity={cs[cidx[t]].length === 1 ? 0.35 : 0.9} />
                <text x={r2(x0)} y={r2(y0 + 4.5)} textAnchor="middle" style={{ font: `600 ${nodeR > 14 ? 14 : 12}px var(--font-sans)`, fill: cs[cidx[t]].length === 1 ? 'var(--ink)' : 'var(--viz-surface)' }}>
                  {t + 1}
                </text>
              </g>
            );
          })}
          {/* número de cada casilla, por fuera */}
          {p.map((_, i) => {
            const [x, y] = pos(i);
            const ox = (x - cx) / R;
            const oy = (y - cy) / R;
            const fixed = p[i] === i;
            const dist = nodeR + (fixed ? 2 * nodeR + 4 : 14);
            return (
              <text key={`l${i}`} x={r2(x + ox * dist)} y={r2(y + oy * dist + 4)} textAnchor="middle" style={{ font: '500 11px var(--font-sans)', fill: 'var(--ink-3)' }}>
                {i + 1}
              </text>
            );
          })}
        </svg>
        {/* notación de dos líneas */}
        <div style={{ width: '100%', maxWidth: 440, marginTop: '0.35rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: `auto repeat(${n}, minmax(0, 1fr))`, gap: '2px', font: '500 0.85rem var(--font-mono)', textAlign: 'center' }}>
            <span style={{ color: 'var(--ink-3)', paddingRight: '0.4rem', textAlign: 'right', fontFamily: 'var(--font-sans)', fontSize: '0.75rem', alignSelf: 'center' }}>i</span>
            {p.map((_, i) => (
              <span key={`h${i}`} style={{ color: 'var(--ink-2)', minWidth: 0 }}>
                {i + 1}
              </span>
            ))}
            <span style={{ color: 'var(--ink-3)', paddingRight: '0.4rem', textAlign: 'right', fontFamily: 'var(--font-sans)', fontSize: '0.75rem', alignSelf: 'center' }}>σ(i)</span>
            {p.map((j, i) => (
              <span key={`v${i}`} style={{ minWidth: 0, borderRadius: 4, padding: '0.1rem 0', background: 'var(--surface-2)', color: colorOf(i), fontWeight: 700, boxShadow: `inset 0 -2px 0 ${colorOf(i)}` }}>
                {j + 1}
              </span>
            ))}
          </div>
        </div>
        <div style={{ marginTop: '0.4rem', alignSelf: 'stretch' }}>
          <Legend
            items={[
              { label: en ? 'arrow $i \\to \\sigma(i)$, color by cycle' : 'flecha $i \\to \\sigma(i)$, color por ciclo', color: CYCLE_COLORS[0], kind: 'arrow' },
              { label: en ? 'fixed point' : 'punto fijo', color: 'var(--ink-3)', kind: 'dot' },
              { label: en ? 'token $t$, at position $\\sigma^k(t)$' : 'ficha $t$, en la casilla $\\sigma^k(t)$', color: CYCLE_COLORS[1], kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
