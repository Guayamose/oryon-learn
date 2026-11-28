import { useMemo, useState, type CSSProperties } from 'react';
import type { Locale } from '@/lib/i18n';
import {
  Widget,
  Toggle,
  Segmented,
  Readout,
  Player,
  Callout,
  RichText,
  Tex,
  ControlGroup,
  Legend,
  useStepper,
  useWidth,
  r2,
} from '@/widgets/kit';
import { buildTree, classKey, word, binom, falling, LETTERS, type TreeNode } from './lib';

/*
  Interactivo 1 de m01-l10: el árbol de decisiones de un conteo.
  Pregunta: ¿por qué las cuatro fórmulas de selección son n^k, n!/(n−k)!, C(n, k) y C(n+k−1, k), y por qué
  «dividir por k!» funciona en un caso y falla en otro?
  El lector elige n símbolos y k elecciones, y conmuta «importa el orden» y «se permite repetir». El árbol muestra
  la regla del producto nivel a nivel (las ramas que repiten se apagan). Sin orden, las hojas se agrupan en clases
  (selecciones): cada clase tiene una representante canónica, la secuencia creciente, que es una rama del árbol
  podado. Sin repetición todas las clases tienen k! hojas; con repetición, no, y dividir por k! da un no entero.
*/

const N_OPTS = ['2', '3', '4'] as const;
const K_OPTS = ['1', '2', '3'] as const;

interface Placed {
  seq: number[];
  x: number;
  y: number;
  px: number;
  py: number;
  allowed: boolean;
  canonical: boolean;
  level: number;
}

const COL_SEQ = 'var(--viz-1)';
const COL_CANON = 'var(--viz-2)';
const COL_SEL = 'var(--viz-5)';

function multisetLabel(key: string) {
  return '{' + key.split(',').map((s) => LETTERS[Number(s)]).join(', ') + '}';
}

export default function CountingTree({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n, setN] = useState(4);
  const [k, setK] = useState(3);
  const [ordered, setOrdered] = useState(true);
  const [repeat, setRepeat] = useState(false);
  const [selected, setSelected] = useState<string | null>('0,1,2');
  const stepper = useStepper(k + 1, { interval: 900, startAtEnd: true });
  const shown = Math.min(stepper.step, k);
  const [ref, width] = useWidth<HTMLDivElement>(680, 280);

  const tree = useMemo(() => buildTree(n, k, repeat), [n, k, repeat]);
  const totalLeaves = n ** k;
  const levelH = width < 480 ? 56 : 76;
  const padX = 8;
  const gutter = width < 480 ? 0 : 108; // columna de rótulos de nivel
  const top = 18;
  const H = top + k * levelH + 22;

  // posiciones: hojas del árbol completo equiespaciadas y nodos internos centrados sobre sus hijos
  const placed = useMemo(() => {
    const out: Placed[] = [];
    let leaf = 0;
    const span = width - gutter - 2 * padX;
    const rec = (node: TreeNode, level: number, px: number, py: number): number => {
      const y = top + level * levelH;
      let x: number;
      if (node.children.length === 0) {
        x = gutter + padX + ((leaf + 0.5) * span) / totalLeaves;
        leaf++;
        out.push({ seq: node.seq, x: r2(x), y: r2(y), px: r2(px), py: r2(py), allowed: node.allowed, canonical: node.canonical, level });
        return x;
      }
      // coloca primero los hijos para conocer su centro
      const idx = out.length;
      out.push({ seq: node.seq, x: 0, y: r2(y), px: r2(px), py: r2(py), allowed: node.allowed, canonical: node.canonical, level });
      const firstLeaf = leaf;
      const lastLeaf = leaf + n ** (k - level) - 1;
      x = gutter + padX + (((firstLeaf + lastLeaf) / 2 + 0.5) * span) / totalLeaves;
      out[idx].x = r2(x);
      for (const c of node.children) rec(c, level + 1, x, y);
      return x;
    };
    rec(tree, 0, 0, 0);
    return out;
  }, [tree, width, totalLeaves, levelH, n, k, gutter]);

  const leaves = placed.filter((p) => p.level === k && p.allowed);
  const nLeaves = leaves.length;

  // clases (selecciones sin orden)
  const classes = useMemo(() => {
    const m = new Map<string, number[][]>();
    for (const l of leaves) {
      const key = classKey(l.seq);
      if (!m.has(key)) m.set(key, []);
      m.get(key)!.push(l.seq);
    }
    return [...m.entries()].map(([key, seqs]) => ({ key, seqs }));
  }, [leaves]);

  const sizes = [...new Set(classes.map((c) => c.seqs.length))].sort((a, b) => a - b);
  const uniform = sizes.length <= 1;
  const kf = [1, 1, 2, 6][k];

  // selección activa: una secuencia (con orden) o una clase (sin orden)
  const selKey = (() => {
    if (ordered) {
      const ok = leaves.some((l) => l.seq.join(',') === selected);
      return ok ? selected : leaves[0]?.seq.join(',') ?? null;
    }
    if (selected && classes.some((c) => c.key === selected)) return selected;
    if (selected) {
      const asClass = classKey(selected.split(',').map(Number));
      if (classes.some((c) => c.key === asClass)) return asClass;
    }
    const best = [...classes].sort((a, b) => b.seqs.length - a.seqs.length)[0];
    return best?.key ?? null;
  })();
  const isSelectedLeaf = (seq: number[]) => (ordered ? seq.join(',') === selKey : classKey(seq) === selKey);
  // prefijos de las hojas seleccionadas, para resaltar sus caminos
  const selPrefixes = useMemo(() => {
    const s = new Set<string>();
    for (const l of leaves) if (isSelectedLeaf(l.seq)) for (let i = 0; i <= k; i++) s.add(l.seq.slice(0, i).join(','));
    return s;
  }, [leaves, selKey, ordered, k]);

  const formulas = {
    seqNoRep: { tex: String.raw`n^{\underline{k}}`, val: falling(n, k) },
    seqRep: { tex: 'n^k', val: n ** k },
    setNoRep: { tex: String.raw`\binom{n}{k}`, val: binom(n, k) },
    setRep: { tex: String.raw`\binom{n+k-1}{k}`, val: binom(n + k - 1, k) },
  };
  const active = ordered ? (repeat ? 'seqRep' : 'seqNoRep') : repeat ? 'setRep' : 'setNoRep';
  const result = formulas[active].val;

  const productStr = Array.from({ length: k }, (_, i) => (repeat ? n : Math.max(0, n - i))).join(' · ');

  const reset = () => {
    setN(4);
    setK(3);
    setOrdered(true);
    setRepeat(false);
    setSelected('0,1,2');
    stepper.setPlaying(false);
    stepper.setStep(3);
  };

  const narrow = width < 480;
  const nodeR = (level: number) => {
    const count = n ** level;
    const spacing = (width - gutter - 2 * padX) / count;
    return Math.max(2.2, Math.min(level === 0 ? 9 : 12, spacing / 2 - 1.5));
  };

  const cell = (key: keyof typeof formulas, style?: CSSProperties) => (
    <div
      key={key}
      style={{
        padding: '0.35rem 0.4rem',
        borderRadius: 8,
        textAlign: 'center',
        minWidth: 0,
        background: key === active ? 'color-mix(in srgb, var(--accent) 16%, transparent)' : 'var(--surface-2)',
        outline: key === active ? '2px solid var(--accent)' : '1px solid var(--line)',
        ...style,
      }}
    >
      <div style={{ fontSize: '0.86rem' }}>
        <Tex>{formulas[key].tex}</Tex>
      </div>
      <div style={{ font: '650 0.82rem var(--font-mono)', color: key === active ? 'var(--ink)' : 'var(--ink-2)', marginTop: 2 }}>{formulas[key].val}</div>
    </div>
  );

  const headStyle: CSSProperties = { font: '600 0.68rem var(--font-sans)', color: 'var(--ink-2)', textAlign: 'center', alignSelf: 'end', minWidth: 0 };
  const rowHead: CSSProperties = { font: '600 0.68rem var(--font-sans)', color: 'var(--ink-2)', alignSelf: 'center', minWidth: 0, lineHeight: 1.2 };

  return (
    <Widget
      locale={locale}
      layout="side"
      onReset={reset}
      hint={en ? 'Toggle order and repetition, and select a leaf or selection to see its path. Without order, each class of leaves is one selection.' : 'Conmuta el orden y la repetición, y pulsa una hoja o una selección para ver su camino. Sin orden, cada clase de hojas es una sola selección.'}
      controls={
        <>
          <Toggle label={en ? 'Order matters' : 'Importa el orden'} checked={ordered} onChange={setOrdered} />
          <Toggle label={en ? 'Repetition allowed' : 'Se permite repetir'} checked={repeat} onChange={setRepeat} />
          <Segmented
            label={en ? 'Available symbols $n$' : 'Símbolos disponibles $n$'}
            options={N_OPTS.map((v) => ({ value: v, label: v }))}
            value={String(n) as (typeof N_OPTS)[number]}
            onChange={(v) => setN(Number(v))}
          />
          <Segmented
            label={en ? 'Choices $k$' : 'Elecciones $k$'}
            options={K_OPTS.map((v) => ({ value: v, label: v }))}
            value={String(k) as (typeof K_OPTS)[number]}
            onChange={(v) => {
              setK(Number(v));
              stepper.setPlaying(false);
              stepper.setStep(Number(v));
            }}
          />
          <ControlGroup title={en ? 'Build the tree level by level' : 'Construir el árbol nivel a nivel'}>
            <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'level' : 'nivel'} ${Math.min(s, k)} ${en ? 'of' : 'de'} ${k}`} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '4.6rem minmax(0, 1fr) minmax(0, 1fr)', gap: '0.3rem' }}>
            <span />
            <span style={headStyle}>{en ? 'ordered' : 'con orden'}</span>
            <span style={headStyle}>{en ? 'unordered' : 'sin orden'}</span>
            <span style={rowHead}>{en ? 'no repetition' : 'sin repetir'}</span>
            {cell('seqNoRep')}
            {cell('setNoRep')}
            <span style={rowHead}>{en ? 'repetition' : 'repitiendo'}</span>
            {cell('seqRep')}
            {cell('setRep')}
          </div>
          <Readout label={en ? 'Tree leaves (sequences)' : 'Hojas del árbol (secuencias)'} value={`${productStr} = ${nLeaves}`} emphasis={ordered} />
          {!ordered && <Readout label={en ? 'Selections (leaf classes)' : 'Selecciones (clases de hojas)'} value={String(classes.length)} emphasis />}
          {!ordered && nLeaves > 0 && (
            <Readout label={en ? 'Class sizes' : 'Tamaños de clase'} value={uniform ? `${en ? 'all' : 'todas'} ${sizes[0]} = ${k}!` : `${sizes.join(', ')}: ${en ? 'different' : 'distintos'}`} />
          )}
          {!ordered && nLeaves > 0 && (
            <Readout
              label={en ? 'Leaves $/\\, k!$' : 'Hojas $/\\, k!$'}
              value={`${nLeaves} / ${kf} = ${Number.isInteger(nLeaves / kf) ? nLeaves / kf : (nLeaves / kf).toFixed(2)} ${uniform && nLeaves / kf === classes.length ? '✓' : '✗'}`}
            />
          )}
          {!ordered && nLeaves > 0 && !uniform && (
            <Callout tone="warn">
              <RichText text={en ? `With repetition the classes do not have equal size: $k!$ is not the overcounting factor. The correct count uses increasing branches, $\\binom{${n}+${k}-1}{${k}} = ${result}$.` : `Con repetición las clases no tienen el mismo tamaño: $k!$ no es el factor de sobreconteo. La cuenta correcta es la de las ramas crecientes, $\\binom{${n}+${k}-1}{${k}} = ${result}$.`} />
            </Callout>
          )}
          {!ordered && nLeaves > 0 && uniform && k > 1 && (
            <Callout tone="good">
              <RichText text={en ? `Each selection occurs exactly $${k}! = ${kf}$ times among the leaves: dividing by $${k}!$ is the quotient rule.` : `Cada selección aparece exactamente $${k}! = ${kf}$ veces entre las hojas: dividir por $${k}!$ es la regla del cociente.`} />
            </Callout>
          )}
          {nLeaves === 0 && (
            <Callout tone="info">
              <RichText text={en ? `Without repetition you cannot choose $${k}$ symbols from only $${n}$: the product $${productStr}$ is zero.` : `Sin repetir no se pueden elegir $${k}$ símbolos de solo $${n}$: el producto $${productStr}$ se anula.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} role="img" aria-label={en ? `Decision tree of ${k} choices among ${n} symbols` : `Árbol de decisiones de ${k} elecciones entre ${n} símbolos`} style={{ display: 'block', maxWidth: '100%' }}>
          {/* aristas */}
          {placed
            .filter((p) => p.level > 0 && p.level <= shown)
            .map((p) => {
              const sel = selPrefixes.has(p.seq.join(','));
              const strong = p.allowed && (ordered || p.canonical);
              const stroke = !p.allowed ? 'var(--ink-3)' : sel ? COL_SEL : strong ? (ordered ? COL_SEQ : COL_CANON) : 'var(--ink-3)';
              return (
                <line
                  key={`e${p.seq.join('')}`}
                  x1={p.px}
                  y1={p.py}
                  x2={p.x}
                  y2={p.y}
                  stroke={stroke}
                  strokeWidth={sel ? 2.4 : strong ? 1.5 : 1}
                  strokeOpacity={!p.allowed ? 0.18 : sel ? 1 : strong ? 0.85 : 0.45}
                  strokeDasharray={!p.allowed ? '2 3' : undefined}
                />
              );
            })}
          {/* nodos */}
          {placed
            .filter((p) => p.level <= shown)
            .map((p) => {
              const r = r2(nodeR(p.level));
              const sel = selPrefixes.has(p.seq.join(','));
              const strong = p.allowed && (ordered || p.canonical);
              const fill = !p.allowed ? 'var(--viz-surface)' : sel ? COL_SEL : strong ? (ordered ? COL_SEQ : COL_CANON) : 'var(--surface-2)';
              const isLeaf = p.level === k;
              const showLetter = r >= 7 && p.level > 0;
              return (
                <g
                  key={`n${p.seq.join('')}`}
                  opacity={p.allowed ? 1 : 0.35}
                  style={{ cursor: isLeaf && p.allowed ? 'pointer' : undefined }}
                  onClick={isLeaf && p.allowed ? () => setSelected(ordered ? p.seq.join(',') : classKey(p.seq)) : undefined}
                >
                  <circle cx={p.x} cy={p.y} r={r} fill={fill} stroke={p.allowed ? (sel ? COL_SEL : strong ? 'none' : 'var(--ink-3)') : 'var(--ink-3)'} strokeWidth={1} />
                  {showLetter && (
                    <text x={p.x} y={r2(p.y + 4)} textAnchor="middle" style={{ font: `650 ${r >= 10 ? 12 : 10}px var(--font-mono)`, fill: p.allowed && (sel || strong) ? 'var(--viz-surface)' : 'var(--ink-2)', pointerEvents: 'none' }}>
                      {LETTERS[p.seq[p.seq.length - 1]]}
                    </text>
                  )}
                  {p.level === 0 && (
                    <text x={r2(p.x + 14)} y={r2(p.y + 4)} style={{ font: '500 11px var(--font-sans)', fill: 'var(--ink-2)' }}>
                      {en ? 'start' : 'inicio'}
                    </text>
                  )}
                </g>
              );
            })}
          {/* rótulos de nivel */}
          {!narrow &&
            Array.from({ length: shown }, (_, i) => (
              <text key={`l${i}`} x={2} y={r2(top + (i + 1) * levelH + 4)} style={{ font: '500 10.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
                {`${en ? 'choice' : 'elección'} ${i + 1} · ${repeat ? n : Math.max(0, n - i)} ${en ? 'branches' : 'ramas'}`}
              </text>
            ))}
        </svg>
      </div>
      <Legend
        items={[
          { label: ordered ? (en ? 'allowed sequence' : 'secuencia permitida') : en ? 'canonical representative (increasing)' : 'representante canónica (creciente)', color: ordered ? COL_SEQ : COL_CANON, kind: 'dot' as const },
          ...(ordered ? [] : [{ label: en ? 'another ordering of the same selection' : 'otra ordenación de la misma selección', color: 'var(--ink-3)', kind: 'dot' as const }]),
          ...(!repeat ? [{ label: en ? 'repeated branch (discarded)' : 'rama que repite (descartada)', color: 'var(--ink-3)', kind: 'dash' as const }] : []),
          { label: ordered ? (en ? 'selected sequence' : 'secuencia seleccionada') : en ? 'selected class' : 'clase seleccionada', color: COL_SEL, kind: 'dot' as const },
        ]}
      />
      {/* hojas como palabras, agrupadas por clase cuando no importa el orden */}
      <div style={{ marginTop: '0.6rem', maxHeight: 340, overflowY: 'auto', minWidth: 0 }}>
        {ordered ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
            {leaves.map((l) => (
              <Chip key={l.seq.join('')} text={word(l.seq)} active={isSelectedLeaf(l.seq)} color={COL_SEQ} onClick={() => setSelected(l.seq.join(','))} />
            ))}
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(8.5rem, 1fr))', gap: '0.35rem' }}>
            {classes.map((c) => {
              const act = c.key === selKey;
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setSelected(c.key)}
                  onMouseEnter={() => setSelected(c.key)}
                  aria-pressed={act}
                  style={{
                    textAlign: 'left',
                    minWidth: 0,
                    padding: '0.3rem 0.4rem',
                    borderRadius: 8,
                    border: act ? `2px solid ${COL_SEL}` : '1px solid var(--line)',
                    background: 'var(--surface-2)',
                    cursor: 'pointer',
                    color: 'var(--ink)',
                  }}
                >
                  <div style={{ font: '600 0.72rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>
                    {multisetLabel(c.key)} <span style={{ color: 'var(--ink-3)' }}>· {c.seqs.length}</span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.2rem' }}>
                    {c.seqs.map((s) => {
                      const canon = s.join(',') === c.key;
                      return (
                        <span
                          key={s.join('')}
                          style={{
                            font: '600 0.72rem var(--font-mono)',
                            padding: '0 0.25rem',
                            borderRadius: 4,
                            background: canon ? COL_CANON : 'transparent',
                            color: canon ? 'var(--viz-surface)' : 'var(--ink-2)',
                            border: canon ? 'none' : '1px solid var(--line)',
                          }}
                        >
                          {word(s)}
                        </span>
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Widget>
  );
}

function Chip({ text, active, color, onClick }: { text: string; active: boolean; color: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      style={{
        font: '600 0.74rem var(--font-mono)',
        padding: '0.05rem 0.35rem',
        borderRadius: 5,
        cursor: 'pointer',
        border: active ? `2px solid ${COL_SEL}` : `1px solid color-mix(in srgb, ${color} 45%, transparent)`,
        background: active ? 'color-mix(in srgb, var(--viz-5) 18%, transparent)' : 'transparent',
        color: 'var(--ink)',
      }}
    >
      {text}
    </button>
  );
}
