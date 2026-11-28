import { useMemo, useState, type CSSProperties } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Slider, Button, Readout, Segmented, Player, useStepper, RichText, useWidth, useNarrow, rng, r2 } from '@/widgets/kit';
import { MATH_FONT, pruferDecode, pruferEncode, layoutRooted, ek } from './lib';

/*
  Interactivo 2 de m01-l15: la biyección de Prüfer.
  Pregunta: ¿por qué hay exactamente n^(n−2) árboles etiquetados?
  El lector edita una sucesión de n − 2 números entre 1 y n y ve el árbol que le corresponde. En «Codificar» se anima
  el algoritmo que retira la hoja de menor etiqueta y anota su vecino; en «Decodificar», el inverso, que en cada paso
  une el primer número pendiente con el menor vértice que ya no aparece en lo que queda de la sucesión. Las dos
  animaciones recorren las mismas aristas en el mismo orden. La tabla de grados muestra el lema clave: cada vértice
  aparece en la sucesión exactamente grado − 1 veces, así que las hojas son los que no aparecen.
*/

type Mode = 'enc' | 'dec';

const DEFAULTS: Record<number, number[]> = {
  3: [2],
  4: [2, 4],
  5: [3, 3, 4],
  6: [5, 2, 5, 2],
  7: [4, 6, 4, 2, 6],
  8: [6, 3, 6, 1, 3, 8],
  9: [7, 2, 7, 4, 2, 9, 4],
};

/** miles separados por un espacio fino (el punto se reserva para los decimales) */
const groupInt = (x: number) => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

const C_LEAF = 'var(--viz-8)';
const C_NB = 'var(--viz-1)';

export default function PruferBijection({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n, setN] = useState(7);
  const [seq, setSeq] = useState<number[]>(DEFAULTS[7]);
  const [mode, setMode] = useState<Mode>('enc');
  const [seed, setSeed] = useState(1);
  const total = n + 1; // pasos 0 .. n − 1 y, al final, el resumen
  const stepper = useStepper(total, { interval: 1100, startAtEnd: true });
  const s = stepper.step;
  const [boxRef, W] = useWidth<HTMLDivElement>(560);
  const narrow = useNarrow();

  const { edges, steps } = useMemo(() => pruferDecode(seq, n), [seq, n]);
  const lay = useMemo(() => layoutRooted(n, edges, n), [n, edges]);
  const back = useMemo(() => pruferEncode(n, edges).seq, [n, edges]);
  const roundTrip = back.join(',') === seq.join(',');

  const counts = useMemo(() => {
    const c = Array(n + 1).fill(0);
    for (const v of seq) c[v]++;
    return c;
  }, [seq, n]);
  const deg = useMemo(() => {
    const d = Array(n + 1).fill(0);
    for (const [a, b] of edges) {
      d[a]++;
      d[b]++;
    }
    return d;
  }, [edges, n]);

  const index = seq.reduce((acc, v) => acc * n + (v - 1), 0) + 1;
  const totalTrees = n ** (n - 2);

  const edit = (next: number[], nn = n) => {
    setSeq(next);
    if (nn !== n) setN(nn);
    stepper.setPlaying(false);
    stepper.setStep(nn);
  };
  const bump = (i: number, d: number) => {
    const next = [...seq];
    next[i] = ((next[i] - 1 + d + n) % n) + 1;
    edit(next);
  };

  const reset = () => {
    setN(7);
    setSeq(DEFAULTS[7]);
    setMode('enc');
    setSeed(1);
    stepper.setPlaying(false);
    stepper.setStep(7);
  };

  // estado del paso s: la acción mostrada es la del paso s − 1 (0 = estado inicial)
  const summary = s === n; // árbol y sucesión completos, sin resaltar nada
  const act = !summary && s >= 1 ? steps[s - 1] : null;
  const done = summary ? [] : steps.slice(0, Math.max(0, s - 1)); // pasos ya completados antes de la acción actual
  const doneLeaves = new Set(done.map((st) => st.leaf));
  const doneEdges = new Set(done.map((st) => ek(st.leaf, st.nb)));
  const actEdge = act ? ek(act.leaf, act.nb) : '';
  const isFinal = s === n - 1;

  // geometría del árbol
  const pad = 26;
  const levels = lay.height + 1;
  const spacing = Math.min(70, (W - 2 * pad) / Math.max(1, lay.leaves - 1));
  const offX = (W - spacing * (lay.leaves - 1)) / 2;
  const gap = narrow ? 56 : 64;
  const H = 34 + (levels - 1) * gap + 34;
  const P = (v: number): [number, number] => [r2(lay.leaves === 1 ? W / 2 : offX + lay.x[v] * spacing), r2(30 + lay.depth[v] * gap)];

  const seqShown = (i: number) => (summary || mode === 'dec' ? true : i < s);
  const seqConsumed = (i: number) => mode === 'dec' && i < s - 1;
  const seqCurrent = (i: number) => act !== null && !isFinal && i === s - 1;

  const narrative = (() => {
    if (en) {
      if (summary) return 'A tree and its Prüfer sequence. Play to see how each is obtained from the other.';
      if (s === 0) return mode === 'enc' ? 'Complete tree. At each step remove the **smallest labeled leaf** and record its neighbor.' : 'Complete sequence and no edges. A vertex becomes available as a leaf when it no longer appears in the remaining sequence.';
      if (isFinal) return `Two vertices remain, ${act!.leaf} and ${act!.nb}: the last edge joins them. ${mode === 'enc' ? 'The sequence is complete.' : 'The tree is complete.'}`;
      const cands = act!.candidates.join(', ');
      return mode === 'enc' ? `Leaves now: ${cands}. The smallest is **${act!.leaf}**; its neighbor ${act!.nb} is recorded at position ${s}.` : `Vertices no longer in the remainder and not yet used: ${cands}. The smallest, **${act!.leaf}**, joins ${act!.nb}, the first remaining number.`;
    }
    if (summary) return 'Un árbol y su sucesión de Prüfer. Pulsa reproducir para ver cómo se obtiene uno del otro.';
    if (s === 0)
      return mode === 'enc'
        ? 'Árbol completo. En cada paso se retira la **hoja de menor etiqueta** y se anota su vecino.'
        : `Sucesión completa y ninguna arista. Un vértice queda libre para ser hoja cuando ya no aparece en lo que queda de la sucesión.`;
    if (isFinal) return `Quedan dos vértices, ${act!.leaf} y ${act!.nb}: la última arista los une. ${mode === 'enc' ? 'La sucesión está completa.' : 'El árbol está completo.'}`;
    const cands = act!.candidates.join(', ');
    return mode === 'enc'
      ? `Hojas ahora: ${cands}. La menor es **${act!.leaf}**; su vecino es ${act!.nb}, que se anota en la posición ${s}.`
      : `Vértices que ya no aparecen en lo que queda y aún no se han usado: ${cands}. El menor, **${act!.leaf}**, se une a ${act!.nb}, el primer número pendiente.`;
  })();

  const boxW = narrow ? 34 : 40;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? 'Change the sequence numbers with the arrows: the tree updates live. Play the animation in both directions.' : 'Cambia los números de la sucesión con las flechas: el árbol cambia en directo. Reproduce la animación en los dos sentidos.'}
      controls={
        <>
          <Segmented
            label={en ? 'Direction' : 'Sentido'}
            value={mode}
            onChange={(m) => {
              setMode(m);
              stepper.reset();
            }}
            options={[
              { value: 'enc', label: en ? 'Encode' : 'Codificar' },
              { value: 'dec', label: en ? 'Decode' : 'Decodificar' },
            ]}
          />
          <Slider
            label={en ? 'Vertices $n$' : 'Vértices $n$'}
            value={n}
            min={3}
            max={9}
            step={1}
            onChange={(v) => {
              edit(DEFAULTS[v], v);
            }}
          />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button
              variant="primary"
              onClick={() => {
                const r = rng(seed * 7919 + n).uniform;
                setSeed(seed + 1);
                edit(Array.from({ length: n - 2 }, () => 1 + Math.floor(r() * n)));
              }}
            >
              {en ? 'Random' : 'Aleatoria'}
            </Button>
            <Button
              onClick={() => {
                // siguiente sucesión en orden lexicográfico (con vuelta al principio)
                const next = [...seq];
                let i = next.length - 1;
                while (i >= 0 && next[i] === n) next[i--] = 1;
                if (i >= 0) next[i]++;
                edit(next);
              }}
              title={en ? 'Next sequence in lexicographic order' : 'Siguiente sucesión en orden lexicográfico'}
            >
              {en ? 'Next' : 'Siguiente'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Tree number' : 'Árbol número'} value={`${groupInt(index)} ${en ? 'of' : 'de'} ${groupInt(totalTrees)}`} />
          <Readout label={`$n^{n-2}$ ${en ? 'with' : 'con'} $n = ${n}$`} value={groupInt(totalTrees)} />
          <Readout label={en ? 'Leaves (absent from sequence)' : 'Hojas (no aparecen)'} value={Array.from({ length: n }, (_, i) => i + 1).filter((v) => counts[v] === 0).join(', ')} />
          <Readout label={en ? 'encode(decode(s)) = s' : 'codificar(decodificar(s)) = s'} value={roundTrip ? (en ? 'yes' : 'sí') : 'no'} emphasis={roundTrip} />
        </>
      }
    >
      {/* sucesión */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.3rem' }}>
        <span style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
          <RichText text={en ? 'Prüfer sequence $s$' : 'Sucesión de Prüfer $s$'} />
        </span>
        <div style={{ display: 'flex', gap: '0.25rem' }}>
          {seq.map((v, i) => {
            const shown = seqShown(i);
            const cur = seqCurrent(i);
            const used = seqConsumed(i);
            return (
              <div key={i} style={{ display: 'grid', justifyItems: 'center', width: boxW }}>
                <button type="button" aria-label={`${en ? 'increase position' : 'subir la posición'} ${i + 1}`} onClick={() => bump(i, 1)} style={arrowBtn}>
                  ▲
                </button>
                <div
                  style={{
                    width: boxW,
                    height: boxW,
                    display: 'grid',
                    placeItems: 'center',
                    borderRadius: 8,
                    border: `${cur ? 2.5 : 1.5}px solid ${cur ? C_NB : 'var(--line-strong)'}`,
                    background: cur ? 'color-mix(in srgb, var(--viz-1) 18%, var(--surface))' : used ? 'var(--surface-2)' : 'var(--surface)',
                    font: `${narrow ? 17 : 19}px ${MATH_FONT}`,
                    color: shown ? (used ? 'var(--ink-3)' : 'var(--ink)') : 'transparent',
                    textDecoration: used ? 'line-through' : 'none',
                  }}
                >
                  {v}
                </div>
                <button type="button" aria-label={`${en ? 'decrease position' : 'bajar la posición'} ${i + 1}`} onClick={() => bump(i, -1)} style={arrowBtn}>
                  ▼
                </button>
              </div>
            );
          })}
        </div>
      </div>
      <Player locale={locale} stepper={stepper} label={(k) => (k === 0 ? (en ? 'start' : 'inicio') : k === n ? (en ? 'complete' : 'completo') : k === n - 1 ? (en ? 'last edge' : 'última arista') : `${en ? 'step' : 'paso'} ${k} ${en ? 'of' : 'de'} ${n - 2}`)} />
      <div ref={boxRef} style={{ width: '100%', marginTop: '0.3rem' }}>
        <svg width={W} height={H} role="img" aria-label={`${en ? 'Labeled tree with' : 'Árbol etiquetado con'} ${n} ${en ? 'vertices' : 'vértices'}: ${edges.map(([a, b]) => `${a}-${b}`).join(', ')}`} style={{ display: 'block' }}>
          {edges.map(([a, b]) => {
            const k = ek(a, b);
            const isAct = k === actEdge;
            const isDone = doneEdges.has(k);
            // codificar: las aristas hechas ya se han retirado; decodificar: ya están puestas
            let stroke = 'var(--ink-2)';
            let width = 2;
            let dash: string | undefined;
            let op = 1;
            if (isAct) {
              stroke = C_NB;
              width = 4;
            } else if (mode === 'enc' && isDone) {
              dash = '3 4';
              op = 0.35;
            } else if (mode === 'dec' && !isDone && !summary) {
              op = 0;
            }
            const [x1, y1] = P(a);
            const [x2, y2] = P(b);
            return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} stroke={stroke} strokeWidth={width} strokeDasharray={dash} opacity={op} strokeLinecap="round" />;
          })}
          {Array.from({ length: n }, (_, i) => i + 1).map((v) => {
            const [x, y] = P(v);
            const gone = mode === 'enc' && doneLeaves.has(v);
            const used = mode === 'dec' && doneLeaves.has(v);
            const isLeaf = act && v === act.leaf;
            const isNb = act && v === act.nb;
            const isCand = act && !isFinal && act.candidates.includes(v) && !isLeaf;
            const col = isLeaf ? C_LEAF : isNb ? C_NB : 'var(--ink-3)';
            return (
              <g key={v} opacity={gone ? 0.3 : 1}>
                {isCand && <circle cx={x} cy={y} r={20} fill="none" stroke={C_LEAF} strokeWidth={1.5} strokeDasharray="3 3" opacity={0.8} />}
                {isLeaf && <circle cx={x} cy={y} r={20} fill="none" stroke={C_LEAF} strokeWidth={2.5} />}
                <circle
                  cx={x}
                  cy={y}
                  r={15}
                  fill={isLeaf || isNb ? `color-mix(in srgb, ${col} 24%, var(--surface))` : used ? 'var(--surface-2)' : 'var(--surface)'}
                  stroke={col}
                  strokeWidth={isLeaf || isNb ? 2.5 : 1.75}
                />
                <text x={x} y={r2(y + 5.5)} textAnchor="middle" style={{ font: `16px ${MATH_FONT}`, fill: 'var(--ink)' }}>
                  {v}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ minHeight: '2.8rem', fontSize: 'var(--text-sm)', color: 'var(--ink-2)', padding: '0.1rem 0.25rem' }}>
        <RichText text={narrative} />
      </div>
      {/* grados frente a apariciones */}
      <div style={{ marginTop: '0.35rem', border: '1px solid var(--line)', borderRadius: 10, padding: '0.45rem 0.55rem', background: 'var(--surface-2)', overflowX: 'auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: `minmax(0, 6.2rem) repeat(${n}, minmax(1.6rem, 1fr))`, gap: '0.15rem 0.2rem', fontSize: '0.8rem', alignItems: 'center', minWidth: 0 }}>
          <span style={{ color: 'var(--ink-2)' }}>{en ? 'vertex' : 'vértice'}</span>
          {Array.from({ length: n }, (_, i) => (
            <span key={`v${i}`} style={{ textAlign: 'center', font: `15px ${MATH_FONT}`, color: 'var(--ink)' }}>
              {i + 1}
            </span>
          ))}
          <span style={{ color: 'var(--ink-2)' }}>
            <RichText text={en ? 'occurrences in $s$' : 'veces en $s$'} />
          </span>
          {Array.from({ length: n }, (_, i) => (
            <span key={`c${i}`} style={{ textAlign: 'center', fontFamily: 'var(--font-mono)', color: counts[i + 1] === 0 ? C_LEAF : 'var(--ink)', fontWeight: 650 }}>
              {counts[i + 1]}
            </span>
          ))}
          <span style={{ color: 'var(--ink-2)' }}>{en ? 'degree' : 'grado'}</span>
          {Array.from({ length: n }, (_, i) => (
            <span key={`d${i}`} style={{ textAlign: 'center', fontFamily: 'var(--font-mono)', color: 'var(--ink)', fontWeight: 650 }}>
              {deg[i + 1]}
            </span>
          ))}
        </div>
        <div style={{ fontSize: '0.76rem', color: 'var(--ink-2)', marginTop: '0.3rem' }}>
          <RichText text={en ? 'Always $\\operatorname{degree}(v) = 1 + $ (number of times $v$ appears in $s$). Leaves are red.' : 'Siempre $\\operatorname{grado}(v) = 1 + $ (veces que $v$ aparece en $s$). En rojo, las hojas.'} />
        </div>
      </div>
    </Widget>
  );
}

const arrowBtn: CSSProperties = {
  border: 'none',
  background: 'transparent',
  color: 'var(--ink-3)',
  cursor: 'pointer',
  fontSize: '0.62rem',
  lineHeight: 1,
  padding: '0.15rem 0.4rem',
};
