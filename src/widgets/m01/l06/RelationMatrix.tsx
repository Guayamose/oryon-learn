import { useMemo, useState, type KeyboardEvent } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Segmented, Slider, Select, Button, Readout, Callout, RichText, Tex, Player, Legend, useStepper, useWidth, r2 } from '@/widgets/kit';
import { type Rel, fromPairs, cloneRel, resize, countPairs, relProps, reflexiveClosure, symmetricClosure, warshall } from './lib';

/*
  La matriz de una relación y su clausura.
  Pregunta: ¿cómo se leen en la matriz booleana las cuatro propiedades, y qué añade exactamente la clausura transitiva?
  Modo «Editar»: el lector activa pares (i, j) en la matriz o mira el grafo; cada propiedad muestra su testigo cuando
  falla (el par o el trío que la rompe). Modo «Warshall»: el algoritmo avanza vértice intermedio a vértice intermedio;
  en el paso k se resaltan la fila y la columna de k y los pares nuevos, cada uno con su camino i → k → j.
*/

type Mode = 'edit' | 'warshall';
type Prop = 'refl' | 'sym' | 'anti' | 'trans';
type Preset = 'ciclo' | 'cadena' | 'menor' | 'equiv' | 'divide' | 'vacia' | 'custom';

const C_BASE = 'var(--viz-1)';
const C_NEW = 'var(--viz-5)';
const C_WIT = 'var(--viz-2)';
const C_MISS = 'var(--viz-8)';
const C_PIVOT = 'var(--viz-4)';

const PRESETS: Record<Exclude<Preset, 'custom'>, { label: string; n: number; pairs: (n: number) => [number, number][] }> = {
  ciclo: { label: 'Ciclo con cola', n: 5, pairs: () => [[0, 1], [1, 2], [2, 0], [2, 3], [4, 3]] },
  cadena: { label: 'Cadena 1 → 2 → … → n', n: 5, pairs: (n) => Array.from({ length: n - 1 }, (_, i) => [i, i + 1] as [number, number]) },
  menor: { label: 'Orden ≤', n: 4, pairs: (n) => allPairs(n).filter(([i, j]) => i <= j) },
  equiv: { label: 'Misma paridad', n: 5, pairs: (n) => allPairs(n).filter(([i, j]) => (i - j) % 2 === 0) },
  divide: { label: 'Divide a', n: 6, pairs: (n) => allPairs(n).filter(([i, j]) => (j + 1) % (i + 1) === 0) },
  vacia: { label: 'Vacía', n: 4, pairs: () => [] },
};

function allPairs(n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) out.push([i, j]);
  return out;
}

const PROP_INFO: Record<Prop, { name: string; tex: string }> = {
  refl: { name: 'Reflexiva', tex: '\\mat{I} \\le \\mat{M}' },
  sym: { name: 'Simétrica', tex: '\\mat{M} = \\mat{M}\\T' },
  anti: { name: 'Antisimétrica', tex: '\\mat{M} \\wedge \\mat{M}\\T \\le \\mat{I}' },
  trans: { name: 'Transitiva', tex: '\\mat{M} \\odot \\mat{M} \\le \\mat{M}' },
};

const key = (i: number, j: number) => `${i},${j}`;

/** Interactivo 1 de m01-l06: matriz booleana de una relación, sus propiedades con testigos y la clausura de Warshall. */
export default function RelationMatrix({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n, setN] = useState(5);
  const [R, setR] = useState<Rel>(() => fromPairs(5, PRESETS.ciclo.pairs(5)));
  const [preset, setPreset] = useState<Preset>('ciclo');
  const [mode, setMode] = useState<Mode>('edit');
  const [inspect, setInspect] = useState<Prop>('trans');
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [ref, w] = useWidth<HTMLDivElement>(560, 280);

  const steps = useMemo(() => warshall(R), [R]);
  const stepper = useStepper(n + 1, { interval: 1300 });
  const step = Math.min(stepper.step, n);
  const W = mode === 'warshall' ? steps[step].W : R;
  const P = relProps(W);
  const pivot = mode === 'warshall' && step > 0 ? step - 1 : -1;
  const justAdded = new Set(mode === 'warshall' && step > 0 ? steps[step].added.map(([i, j]) => key(i, j)) : []);

  /* ------------------------------ geometría ------------------------------ */
  const side = w >= 540;
  const matW = side ? Math.min(300, Math.floor(w * 0.5)) : Math.min(w, 340);
  const cs = Math.floor(Math.min(46, (matW - 34) / n));
  const m0x = 30;
  const m0y = 30;
  const matH = m0y + cs * n + 8;
  const gW = side ? w - matW - 8 : Math.min(w, 340);
  const gH = side ? Math.max(matH, 240) : Math.min(300, gW);
  const gcx = gW / 2;
  const gcy = gH / 2;
  const nodeR = 14;
  const ringR = Math.min(gW, gH) / 2 - nodeR - 22;
  const pos = (i: number): [number, number] => {
    const t = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return [r2(gcx + ringR * Math.cos(t)), r2(gcy + ringR * Math.sin(t))];
  };

  /* ------------------------------ acciones ------------------------------ */
  const edit = (next: Rel, added: Set<string> = new Set()) => {
    setR(next);
    setPreset('custom');
    setFresh(added);
    stepper.reset();
  };
  const toggle = (i: number, j: number) => {
    if (mode !== 'edit') return;
    const next = cloneRel(R);
    next[i][j] = !next[i][j];
    edit(next);
  };
  const applyClosure = (C: Rel) => {
    const added = new Set<string>();
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (C[i][j] && !R[i][j]) added.add(key(i, j));
    edit(C, added);
  };
  const loadPreset = (p: Exclude<Preset, 'custom'>) => {
    const spec = PRESETS[p];
    setN(spec.n);
    setR(fromPairs(spec.n, spec.pairs(spec.n)));
    setPreset(p);
    setFresh(new Set());
    stepper.reset();
  };

  /* ------------------------------ testigos ------------------------------ */
  const witOn = new Set<string>();
  const witMiss = new Set<string>();
  let witText = '';
  const lab = (i: number) => `${i + 1}`;
  if (inspect === 'refl') {
    if (P.reflW !== null) {
      witMiss.add(key(P.reflW, P.reflW));
      witText = `No es reflexiva: falta el par $(${lab(P.reflW)}, ${lab(P.reflW)})$ de la diagonal.`;
    } else witText = 'Reflexiva: la diagonal entera está a 1.';
  } else if (inspect === 'sym') {
    if (P.symW) {
      const [i, j] = P.symW;
      witOn.add(key(i, j));
      witMiss.add(key(j, i));
      witText = `No es simétrica: $${lab(i)}\\,R\\,${lab(j)}$ pero no $${lab(j)}\\,R\\,${lab(i)}$ (la casilla reflejada en la diagonal está vacía).`;
    } else witText = 'Simétrica: la matriz coincide con su traspuesta.';
  } else if (inspect === 'anti') {
    if (P.antiW) {
      const [i, j] = P.antiW;
      witOn.add(key(i, j));
      witOn.add(key(j, i));
      witText = `No es antisimétrica: $${lab(i)}\\,R\\,${lab(j)}$ y $${lab(j)}\\,R\\,${lab(i)}$ con $${lab(i)} \\ne ${lab(j)}$.`;
    } else witText = 'Antisimétrica: ningún par fuera de la diagonal tiene su reflejo. La diagonal no cuenta.';
  } else {
    if (P.transW) {
      const [i, j, k] = P.transW;
      witOn.add(key(i, j));
      witOn.add(key(j, k));
      witMiss.add(key(i, k));
      witText = `No es transitiva: $${lab(i)}\\,R\\,${lab(j)}$ y $${lab(j)}\\,R\\,${lab(k)}$, pero falta $(${lab(i)}, ${lab(k)})$.`;
    } else witText = 'Transitiva: todo camino de dos pasos tiene su atajo directo.';
  }
  if (en) {
    if (inspect === 'refl') witText = P.reflW !== null ? `Not reflexive: the diagonal pair $(${lab(P.reflW)}, ${lab(P.reflW)})$ is missing.` : 'Reflexive: the entire diagonal is 1.';
    else if (inspect === 'sym') {
      if (P.symW) { const [i, j] = P.symW; witText = `Not symmetric: $${lab(i)}\\,R\\,${lab(j)}$ but not $${lab(j)}\\,R\\,${lab(i)}$ (the cell reflected across the diagonal is empty).`; }
      else witText = 'Symmetric: the matrix equals its transpose.';
    } else if (inspect === 'anti') {
      if (P.antiW) { const [i, j] = P.antiW; witText = `Not antisymmetric: $${lab(i)}\\,R\\,${lab(j)}$ and $${lab(j)}\\,R\\,${lab(i)}$ with $${lab(i)} \\ne ${lab(j)}$.`; }
      else witText = 'Antisymmetric: no off-diagonal pair has its reflection. The diagonal does not count.';
    } else {
      if (P.transW) { const [i, j, k] = P.transW; witText = `Not transitive: $${lab(i)}\\,R\\,${lab(j)}$ and $${lab(j)}\\,R\\,${lab(k)}$, but $(${lab(i)}, ${lab(k)})$ is missing.`; }
      else witText = 'Transitive: every two-step path has a direct shortcut.';
    }
  }
  // durante la animación de Warshall manda el algoritmo: los testigos solo se dibujan al editar
  if (mode !== 'edit') {
    witOn.clear();
    witMiss.clear();
  }

  const addedSoFar = mode === 'warshall' ? countPairs(W) - countPairs(R) : 0;
  const stepText =
    mode !== 'warshall'
      ? ''
      : step === 0
        ? `$W_0 = R$: solo caminos de un paso, sin vértices intermedios. Avanza para permitir pasar por $1$, luego por $1$ o $2$, y así hasta $${n}$.`
        : steps[step].added.length === 0
          ? `$k = ${pivot + 1}$: pasar por $${pivot + 1}$ no crea ningún camino nuevo (la fila o la columna de $${pivot + 1}$ no aportan).`
          : `$k = ${pivot + 1}$: ${steps[step].added
              .slice(0, 5)
              .map(([i, j]) => `$${lab(i)} \\to ${pivot + 1} \\to ${lab(j)}$`)
              .join(', ')}${steps[step].added.length > 5 ? ` y ${steps[step].added.length - 5} más` : ''}.`;
  const stepTextEn = mode !== 'warshall' ? '' : step === 0
    ? `$W_0 = R$: only one-step paths, with no intermediate vertices. Advance to allow paths via $1$, then via $1$ or $2$, and so on up to $${n}$.`
    : steps[step].added.length === 0 ? `$k = ${pivot + 1}$: passing through $${pivot + 1}$ creates no new paths (its row or column contributes nothing).`
      : `$k = ${pivot + 1}$: ${steps[step].added.slice(0, 5).map(([i, j]) => `$${lab(i)} \\to ${pivot + 1} \\to ${lab(j)}$`).join(', ')}${steps[step].added.length > 5 ? ` and ${steps[step].added.length - 5} more` : ''}.`;

  /* ------------------------------ dibujo ------------------------------ */
  const cellFill = (i: number, j: number) => {
    if (!W[i][j]) return null;
    const isNew = mode === 'warshall' ? !R[i][j] : fresh.has(key(i, j));
    return isNew ? C_NEW : C_BASE;
  };

  const onCellKey = (i: number, j: number) => (ev: KeyboardEvent) => {
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      toggle(i, j);
    }
  };

  const matrix = (
    <svg width={matW} height={matH} viewBox={`0 0 ${matW} ${matH}`} role="group" aria-label={en ? 'Boolean matrix of the relation' : 'Matriz booleana de la relación'} style={{ display: 'block', margin: side ? undefined : '0 auto', overflow: 'visible' }}>
      <text x={r2(m0x + (cs * n) / 2)} y={10} textAnchor="middle" fontSize={11} fill="var(--ink-3)">{en ? 'destination j' : 'destino j'}</text>
      <text x={8} y={r2(m0y + (cs * n) / 2)} textAnchor="middle" fontSize={11} fill="var(--ink-3)" transform={`rotate(-90 8 ${r2(m0y + (cs * n) / 2)})`}>{en ? 'source i' : 'origen i'}</text>
      {Array.from({ length: n }, (_, j) => (
        <text key={`c${j}`} x={r2(m0x + cs * j + cs / 2)} y={m0y - 6} textAnchor="middle" fontSize={12} fontWeight={pivot === j ? 700 : 500} fill={pivot === j ? 'var(--ink)' : 'var(--ink-2)'}>
          {j + 1}
        </text>
      ))}
      {Array.from({ length: n }, (_, i) => (
        <text key={`r${i}`} x={m0x - 8} y={r2(m0y + cs * i + cs / 2)} textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={pivot === i ? 700 : 500} fill={pivot === i ? 'var(--ink)' : 'var(--ink-2)'}>
          {i + 1}
        </text>
      ))}
      {pivot >= 0 && (
        <g>
          <rect x={m0x} y={r2(m0y + cs * pivot)} width={cs * n} height={cs} fill={C_PIVOT} fillOpacity={0.16} />
          <rect x={r2(m0x + cs * pivot)} y={m0y} width={cs} height={cs * n} fill={C_PIVOT} fillOpacity={0.16} />
        </g>
      )}
      {Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => {
          const x = m0x + cs * j;
          const y = m0y + cs * i;
          const fill = cellFill(i, j);
          const k = key(i, j);
          const wit = witOn.has(k);
          const miss = witMiss.has(k);
          const now = justAdded.has(k);
          return (
            <g
              key={k}
              role={mode === 'edit' ? 'button' : undefined}
              tabIndex={mode === 'edit' ? 0 : undefined}
              aria-label={`${en ? 'pair' : 'par'} (${i + 1}, ${j + 1}): ${W[i][j] ? (en ? 'in the relation' : 'en la relación') : en ? 'outside' : 'fuera'}`}
              aria-pressed={mode === 'edit' ? W[i][j] : undefined}
              onClick={() => toggle(i, j)}
              onKeyDown={onCellKey(i, j)}
              style={{ cursor: mode === 'edit' ? 'pointer' : 'default', outline: 'none' }}
            >
              <rect x={r2(x + 1.5)} y={r2(y + 1.5)} width={cs - 3} height={cs - 3} rx={4} fill={fill ?? 'var(--surface-sunken)'} fillOpacity={fill ? 0.88 : 1} stroke={i === j ? 'var(--line-strong)' : 'var(--line)'} strokeWidth={1} />
              <text x={r2(x + cs / 2)} y={r2(y + cs / 2)} textAnchor="middle" dominantBaseline="central" fontSize={Math.min(15, cs * 0.42)} fontFamily="var(--font-mono)" fill={fill ? '#fff' : 'var(--ink-3)'} style={{ pointerEvents: 'none' }}>
                {W[i][j] ? 1 : 0}
              </text>
              {(wit || miss) && <rect x={r2(x + 3)} y={r2(y + 3)} width={cs - 6} height={cs - 6} rx={4} fill="none" stroke={miss ? C_MISS : C_WIT} strokeWidth={2.6} strokeDasharray={miss ? '4 3' : undefined} />}
              {now && <rect x={r2(x + 0.5)} y={r2(y + 0.5)} width={cs - 1} height={cs - 1} rx={5} fill="none" stroke="var(--ink)" strokeWidth={1.8} />}
            </g>
          );
        }),
      )}
    </svg>
  );

  // aristas del grafo: curvas para que (i, j) y (j, i) no se solapen
  const edgePath = (i: number, j: number) => {
    const [x1, y1] = pos(i);
    const [x2, y2] = pos(j);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const L = Math.hypot(dx, dy) || 1;
    const ux = dx / L;
    const uy = dy / L;
    const sx = x1 + ux * (nodeR + 2);
    const sy = y1 + uy * (nodeR + 2);
    const ex = x2 - ux * (nodeR + 5);
    const ey = y2 - uy * (nodeR + 5);
    const bend = 14;
    const mx = (sx + ex) / 2 + uy * bend;
    const my = (sy + ey) / 2 - ux * bend;
    return `M${r2(sx)},${r2(sy)} Q${r2(mx)},${r2(my)} ${r2(ex)},${r2(ey)}`;
  };
  const loopPath = (i: number) => {
    const [x, y] = pos(i);
    const ox = x - gcx;
    const oy = y - gcy;
    const L = Math.hypot(ox, oy) || 1;
    const cx = x + (ox / L) * (nodeR + 8);
    const cy = y + (oy / L) * (nodeR + 8);
    return { cx: r2(cx), cy: r2(cy) };
  };

  const edgeColor = (i: number, j: number) => {
    const k = key(i, j);
    if (witOn.has(k)) return C_WIT;
    return cellFill(i, j) === C_NEW ? C_NEW : 'var(--ink-2)';
  };
  const markers: [string, string][] = [
    ['ink', 'var(--ink-2)'],
    ['new', C_NEW],
    ['wit', C_WIT],
    ['miss', C_MISS],
  ];
  const markerOf = (c: string) => (c === C_NEW ? 'new' : c === C_WIT ? 'wit' : c === C_MISS ? 'miss' : 'ink');

  const graph = (
    <svg width={gW} height={gH} viewBox={`0 0 ${gW} ${gH}`} role="img" aria-label={en ? 'Directed graph of the relation' : 'Grafo dirigido de la relación'} style={{ display: 'block', margin: side ? undefined : '0.4rem auto 0' }}>
      <defs>
        {markers.map(([k, c]) => (
          <marker key={k} id={`rm-${k}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse" markerUnits="userSpaceOnUse">
            <path d="M0,0 L10,5 L0,10 z" fill={c} />
          </marker>
        ))}
      </defs>
      {Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => {
          const k = key(i, j);
          const miss = witMiss.has(k);
          if (!W[i][j] && !miss) return null;
          const c = miss ? C_MISS : edgeColor(i, j);
          const dashed = miss || justAdded.has(k);
          const wide = witOn.has(k) || miss || justAdded.has(k);
          if (i === j) {
            const { cx, cy } = loopPath(i);
            return <circle key={k} cx={cx} cy={cy} r={8} fill="none" stroke={c} strokeWidth={wide ? 2.4 : 1.6} strokeDasharray={dashed ? '4 3' : undefined} />;
          }
          return <path key={k} d={edgePath(i, j)} fill="none" stroke={c} strokeWidth={wide ? 2.4 : 1.6} strokeDasharray={dashed ? '5 4' : undefined} markerEnd={`url(#rm-${markerOf(c)})`} />;
        }),
      )}
      {Array.from({ length: n }, (_, i) => {
        const [x, y] = pos(i);
        const isPivot = pivot === i;
        return (
          <g key={`n${i}`}>
            <circle cx={x} cy={y} r={nodeR} fill="var(--surface)" />
            <circle cx={x} cy={y} r={nodeR} fill={isPivot ? C_PIVOT : 'var(--surface)'} fillOpacity={isPivot ? 0.35 : 1} stroke={isPivot ? C_PIVOT : 'var(--ink-2)'} strokeWidth={isPivot ? 2.4 : 1.5} />
            <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={13} fontWeight={600} fill="var(--ink)">
              {i + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );

  const propRow = (p: Prop) => {
    const ok = p === 'refl' ? P.refl : p === 'sym' ? P.sym : p === 'anti' ? P.anti : P.trans;
    const sel = inspect === p;
    return (
      <button
        key={p}
        type="button"
        onClick={() => setInspect(p)}
        aria-pressed={sel}
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) auto',
          alignItems: 'center',
          gap: '0.4rem',
          width: '100%',
          minWidth: 0,
          padding: '0.3rem 0.5rem',
          borderRadius: 'var(--r-sm)',
          border: `1px solid ${sel ? 'var(--accent)' : 'var(--line)'}`,
          background: sel ? 'var(--accent-softer)' : 'transparent',
          color: 'var(--ink)',
          font: 'inherit',
          fontSize: 'var(--text-sm)',
          textAlign: 'left',
          cursor: 'pointer',
        }}
      >
        <span style={{ minWidth: 0 }}>
          <span style={{ fontWeight: 600 }}>{en ? ({ refl: 'Reflexive', sym: 'Symmetric', anti: 'Antisymmetric', trans: 'Transitive' } as const)[p] : PROP_INFO[p].name}</span>{' '}
          <span style={{ color: 'var(--ink-3)', fontSize: 'var(--text-xs)', whiteSpace: 'nowrap' }}>
            <Tex>{PROP_INFO[p].tex}</Tex>
          </span>
        </span>
        <span
          style={{
            fontWeight: 650,
            fontSize: 'var(--text-xs)',
            padding: '0.05rem 0.45rem',
            borderRadius: 'var(--r-pill)',
            color: ok ? 'var(--success-ink)' : 'var(--danger-ink)',
            border: `1px solid ${ok ? 'var(--status-good)' : 'var(--viz-8)'}`,
          }}
        >
          {ok ? (en ? 'yes' : 'sí') : 'no'}
        </span>
      </button>
    );
  };

  return (
    <Widget
      locale={locale}
      hint={en ? (mode === 'edit' ? 'Select cells to add or remove pairs. Select a property to see what breaks it.' : 'Advance step by step: at step $k$, paths may pass through vertex $k$.') : mode === 'edit' ? 'Pulsa casillas para añadir o quitar pares. Pulsa una propiedad para ver qué la rompe.' : 'Avanza paso a paso: en el paso $k$ se permite pasar por el vértice $k$.'}
      onReset={() => {
        loadPreset('ciclo');
        setMode('edit');
        setInspect('trans');
      }}
      controls={
        <>
          <Segmented
            label={en ? 'Mode' : 'Modo'}
            value={mode}
            onChange={(m) => {
              setMode(m);
              setFresh(new Set());
              stepper.reset();
            }}
            options={[
              { value: 'edit', label: en ? 'Edit' : 'Editar' },
              { value: 'warshall', label: 'Warshall' },
            ]}
          />
          <Select
            label={en ? 'Examples' : 'Ejemplos'}
            value={preset}
            onChange={(p) => {
              if (p !== 'custom') loadPreset(p);
            }}
            options={[
              ...(preset === 'custom' ? [{ value: 'custom' as Preset, label: en ? 'Custom' : 'Personalizada' }] : []),
              ...(Object.keys(PRESETS) as Exclude<Preset, 'custom'>[]).map((k) => ({ value: k as Preset, label: en ? ({ ciclo: 'Cycle with tail', cadena: 'Chain 1 → 2 → … → n', menor: 'Order ≤', equiv: 'Same parity', divide: 'Divides', vacia: 'Empty' } as const)[k] : PRESETS[k].label })),
            ]}
          />
          <Slider
            label={en ? 'Elements $n$' : 'Elementos $n$'}
            value={n}
            min={3}
            max={6}
            step={1}
            onChange={(v) => {
              setN(v);
              setR((r) => resize(r, v));
              setPreset('custom');
              setFresh(new Set());
              stepper.reset();
            }}
          />
          {mode === 'edit' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
              <Button onClick={() => applyClosure(reflexiveClosure(R))}>{en ? 'Reflexive closure' : 'Clausura reflexiva'}</Button>
              <Button onClick={() => applyClosure(symmetricClosure(R))}>{en ? 'Symmetric closure' : 'Clausura simétrica'}</Button>
              <Button onClick={() => applyClosure(steps[n].W)} variant="primary">
                {en ? 'Transitive closure' : 'Clausura transitiva'}
              </Button>
            </div>
          )}
        </>
      }
      readouts={
        <>
          <div style={{ display: 'grid', gap: '0.3rem', minWidth: 0 }}>{(['refl', 'sym', 'anti', 'trans'] as Prop[]).map(propRow)}</div>
          <Readout label={en ? 'Pairs in the relation' : 'Pares en la relación'} value={`${countPairs(W)} ${en ? 'of' : 'de'} ${n * n}`} />
          {mode === 'warshall' && <Readout label={en ? 'Added by closure' : 'Añadidos por la clausura'} value={`${addedSoFar}`} color={C_NEW} emphasis />}
          <Callout tone={mode === 'warshall' ? 'info' : witMiss.size || witOn.size ? 'warn' : 'good'}>
            <RichText text={mode === 'warshall' ? (en ? stepTextEn : stepText) : witText} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', flexDirection: side ? 'row' : 'column', gap: 8, alignItems: side ? 'center' : 'stretch', minWidth: 0 }}>
          {matrix}
          {graph}
        </div>
        {mode === 'warshall' && (
          <div style={{ marginTop: '0.4rem' }}>
            <Player locale={locale} stepper={stepper} label={(s) => (s === 0 ? 'W₀ = R' : `k = ${Math.min(s, n)} ${en ? 'of' : 'de'} ${n}`)} />
          </div>
        )}
        <div style={{ padding: '0.35rem 0.25rem 0' }}>
          <Legend
            items={[
              { label: en ? 'pair in $R$' : 'par de $R$', color: C_BASE, kind: 'area' },
              { label: en ? (mode === 'warshall' ? 'added by closure' : 'added by the last closure') : mode === 'warshall' ? 'añadido por la clausura' : 'añadido por la última clausura', color: C_NEW, kind: 'area' },
              ...(mode === 'warshall' ? [{ label: en ? 'row and column of intermediate vertex $k$' : 'fila y columna del vértice intermedio $k$', color: C_PIVOT, kind: 'area' as const }] : []),
              ...(mode === 'edit'
                ? [
                    { label: en ? 'witness' : 'testigo', color: C_WIT, kind: 'line' as const },
                    { label: en ? 'missing pair' : 'par que falta', color: C_MISS, kind: 'dash' as const },
                  ]
                : [{ label: en ? 'added in this step' : 'añadido en este paso', color: 'var(--ink)', kind: 'line' as const }]),
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
