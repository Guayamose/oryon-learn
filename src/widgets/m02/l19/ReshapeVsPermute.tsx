import { useMemo, useState } from 'react';
import { Widget, Select, Button, Readout, Callout, RichText, Player, useStepper, Legend } from '@/widgets/kit';
import { TensorGrid, gridSize, type CellLook } from './TensorGrid';
import { reshape, permute, contiguous, isContiguous, addressOf, viewStrides, rowMajorStrides, shapeStr, prod, unravel, useMounted, useElementWidth, type Strided } from './lib';

/*
  Reshape no es permute.
  Pregunta: ¿por qué x.reshape(B, H, T, dk) no separa las cabezas y x.reshape(B, T, H, dk).permute(0, 2, 1, 3) sí?
  Un tensor (2, 3, 4) leído como (lote B, token T, característica D = H·dk con H = 2 cabezas de dk = 2) se dibuja
  a la vez como memoria (una fila de 24 celdas) y como vista lógica. reshape relee la misma secuencia por filas con
  otra forma; permute cambia los strides sin mover datos. El color dice a qué token y a qué cabeza pertenece cada número,
  de modo que una vista que mezcla cabezas o tokens salta a la vista.
*/

type Op = { kind: 'reshape'; shape: number[] } | { kind: 'permute'; perm: number[] } | { kind: 'contiguous' };
interface Scenario {
  label: string;
  ops: Op[];
  /** letras de los ejes tras cada paso (lo que el programador cree que significan) */
  axes: string[][];
  note: string;
}

const R = (...shape: number[]): Op => ({ kind: 'reshape', shape });
const P = (...perm: number[]): Op => ({ kind: 'permute', perm });

const SCEN: Record<string, Scenario> = {
  splitOk: {
    label: 'Separar: reshape y permute',
    ops: [R(2, 3, 2, 2), P(0, 2, 1, 3)],
    axes: [['b', 't', 'd'], ['b', 't', 'h', 'k'], ['b', 'h', 't', 'k']],
    note: 'El reshape solo parte el último eje $D = 4$ en $(H, d_k) = (2, 2)$: ejes vecinos, mismo orden, así que preserva el significado. El permute lleva la cabeza delante del token sin mover un solo dato: cada bloque $(b, h)$ es la matriz de una cabeza, con un token por fila.',
  },
  splitBad: {
    label: 'Separar: solo reshape',
    ops: [R(2, 2, 3, 2)],
    axes: [['b', 't', 'd'], ['b', 'h', 't', 'k']],
    note: 'Forma correcta, contenido equivocado. El reshape relee la memoria por filas: el bloque que crees «cabeza 0» son los seis primeros números del lote, que mezclan tokens y cabezas. Ningún error: la red entrena igual, peor.',
  },
  mergeOk: {
    label: 'Juntar: permute y reshape',
    ops: [R(2, 3, 2, 2), P(0, 2, 1, 3), P(0, 2, 1, 3), R(2, 3, 4)],
    axes: [['b', 't', 'd'], ['b', 't', 'h', 'k'], ['b', 'h', 't', 'k'], ['b', 't', 'h', 'k'], ['b', 't', 'd']],
    note: 'Para volver a $(B, T, D)$ primero se deshace el permute (cabeza otra vez detrás del token) y después se juntan $(H, d_k)$, que vuelven a ser vecinos. El tensor final es idéntico al original y el reshape ni siquiera copia: deshacer el permute devolvió los strides por filas.',
  },
  mergeBad: {
    label: 'Juntar sin deshacer permute',
    ops: [R(2, 3, 2, 2), P(0, 2, 1, 3), R(2, 3, 4)],
    axes: [['b', 't', 'd'], ['b', 't', 'h', 'k'], ['b', 'h', 't', 'k'], ['b', 't', 'd']],
    note: 'El reshape de $(B, H, T, d_k)$ a $(B, T, D)$ junta ejes que no son los de $D$: cada «token» de la salida contiene trozos de dos tokens. Fíjate además en que este reshape tuvo que copiar, porque el tensor permutado no era contiguo (view habría fallado).',
  },
  transBad: {
    label: 'Trasponer con reshape',
    ops: [R(2, 4, 3)],
    axes: [['b', 't', 'd'], ['b', 'd', 't']],
    note: 'reshape(2, 4, 3) tiene la forma de la traspuesta pero no su contenido: las columnas no son las filas de antes. Para intercambiar ejes, permute (o transpose).',
  },
  transOk: {
    label: 'Trasponer con permute',
    ops: [P(0, 2, 1)],
    axes: [['b', 't', 'd'], ['b', 'd', 't']],
    note: 'permute(0, 2, 1) intercambia los strides de los dos últimos ejes, de (4, 1) a (1, 4). La memoria no cambia; la vista deja de ser contigua.',
  },
  free: { label: 'Libre', ops: [], axes: [['b', 't', 'd']], note: '' },
};
const SCEN_EN: Record<string, {label: string; note: string}> = {
  splitOk: { label: 'Split: reshape and permute', note: 'The reshape only splits the last axis $D = 4$ into $(H, d_k) = (2, 2)$: adjacent axes, same order, preserving meaning. Permute moves heads before tokens without moving data: each $(b, h)$ block is one head’s matrix, one token per row.' },
  splitBad: { label: 'Split: reshape alone', note: 'Correct shape, wrong contents. Reshape rereads memory row by row: the block you call “head 0” contains the first six numbers of the batch, mixing tokens and heads. No error: the network still trains, but worse.' },
  mergeOk: { label: 'Merge: permute and reshape', note: 'To return to $(B, T, D)$, first undo the permute (head after token), then merge adjacent $(H, d_k)$ axes. The final tensor equals the original, and reshape does not copy: undoing permute restored row-major strides.' },
  mergeBad: { label: 'Merge without undoing permute', note: 'Reshaping $(B, H, T, d_k)$ to $(B, T, D)$ merges axes other than those of $D$: each output “token” contains pieces of two tokens. This reshape also copied because the permuted tensor was noncontiguous (view would fail).' },
  transBad: { label: 'Transpose with reshape', note: 'reshape(2, 4, 3) has the transpose’s shape but not its contents: columns are not the former rows. Use permute (or transpose) to exchange axes.' },
  transOk: { label: 'Transpose with permute', note: 'permute(0, 2, 1) exchanges the last two axes’ strides, from (4, 1) to (1, 4). Memory is unchanged; the view becomes noncontiguous.' },
  free: { label: 'Free', note: '' },
};
type ScenKey = keyof typeof SCEN;

const BASE: Strided = { storage: Array.from({ length: 24 }, (_, i) => i), shape: [2, 3, 4], strides: [12, 4, 1], copies: 0 };
const TOK = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-6)'];
const mix = (c: string, p: number) => `color-mix(in oklab, ${c} ${p}%, var(--viz-surface))`;
const sem = (id: number) => ({ b: Math.floor(id / 12), t: Math.floor(id / 4) % 3, d: id % 4, h: Math.floor((id % 4) / 2) });

const RESHAPES = [[24], [2, 12], [6, 4], [4, 6], [2, 3, 4], [2, 4, 3], [3, 2, 4], [2, 6, 2], [2, 3, 2, 2], [2, 2, 3, 2], [2, 2, 2, 3], [3, 2, 2, 2]];
function perms(n: number): number[][] {
  if (n === 1) return [[0]];
  const out: number[][] = [];
  for (const p of perms(n - 1)) for (let k = 0; k <= p.length; k++) out.push([...p.slice(0, k), n - 1, ...p.slice(k)]);
  return out.sort((a, b) => a.join('').localeCompare(b.join('')));
}

function applyOps(ops: Op[]): { states: Strided[]; copied: boolean[] } {
  const states = [BASE];
  const copied = [false];
  let t = BASE;
  for (const op of ops) {
    let c = false;
    if (op.kind === 'reshape') {
      const r = reshape(t, op.shape);
      t = r.t;
      c = r.copied;
    } else if (op.kind === 'permute') t = permute(t, op.perm);
    else {
      c = !isContiguous(t);
      t = contiguous(t);
    }
    states.push(t);
    copied.push(c);
  }
  return { states, copied };
}

const opText = (op: Op) => (op.kind === 'reshape' ? `.reshape(${op.shape.join(', ')})` : op.kind === 'permute' ? `.permute(${op.perm.join(', ')})` : '.contiguous()');

export default function ReshapeVsPermute({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 600 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [scen, setScen] = useState<ScenKey>('splitBad');
  const [freeOps, setFreeOps] = useState<Op[]>([]);
  const [rsh, setRsh] = useState('2,3,2,2');
  const [prm, setPrm] = useState('0,2,1');
  const [hover, setHover] = useState<number | null>(null);
  const [ref, width] = useElementWidth<HTMLDivElement>(600);

  const isFree = scen === 'free';
  const ops = isFree ? freeOps : SCEN[scen].ops;
  const { states, copied } = useMemo(() => applyOps(ops), [JSON.stringify(ops)]);
  const stepper = useStepper(states.length, { interval: 1300, startAtEnd: true });
  const step = Math.min(stepper.step, states.length - 1);
  const t = states[step];
  const nd = t.shape.length;
  const axes = isFree ? ['p', 'q', 'r', 's'].slice(0, nd) : SCEN[scen].axes[step];

  const choose = (k: ScenKey) => {
    setScen(k);
    setHover(null);
    stepper.setPlaying(false);
    stepper.setStep(k === 'free' ? freeOps.length : SCEN[k].ops.length);
  };
  const pushFree = (op: Op) => {
    const next = [...freeOps, op];
    setFreeOps(next);
    stepper.setPlaying(false);
    setTimeout(() => stepper.setStep(next.length), 0);
  };

  // comprobaciones de significado
  const logical = useMemo(() => {
    const out: number[] = [];
    const n = prod(t.shape);
    for (let f = 0; f < n; f++) out.push(t.storage[addressOf(t, unravel(f, t.shape))]);
    return out;
  }, [t]);
  const checks: { label: string; value: string; ok: boolean }[] = [];
  const key = t.shape.join(',');
  if (key === '2,2,3,2' || (key === '2,3,2,2' && axes.join('') === 'bthk')) {
    const isBHTK = key === '2,2,3,2';
    const [A0, A1, A2] = t.shape;
    let blocksOk = 0;
    let rowsOk = 0;
    let rows = 0;
    for (let i = 0; i < A0; i++)
      for (let j = 0; j < A1; j++) {
        const ids: number[] = [];
        for (let r = 0; r < A2; r++) {
          const rowIds = [0, 1].map((c) => logical[((i * A1 + j) * A2 + r) * 2 + c]);
          ids.push(...rowIds);
          rows++;
          // la fila [i, j, r, :] debería contener el lote, el token y la cabeza que dicen sus índices
          const want = isBHTK ? { b: i, h: j, t: r } : { b: i, t: j, h: r };
          if (rowIds.every((id, c) => {
            const s = sem(id);
            return s.b === want.b && s.t === want.t && s.h === want.h && s.d % 2 === c;
          }))
            rowsOk++;
        }
        const s = ids.map(sem);
        if (isBHTK && s.every((x) => x.b === s[0].b && x.h === s[0].h)) blocksOk++;
        if (!isBHTK && s.every((x) => x.b === s[0].b && x.t === s[0].t)) blocksOk++;
      }
    checks.push({ label: isBHTK ? (en ? '(b, h) blocks of one head' : 'bloques (b, h) de una sola cabeza') : (en ? '(b, t) blocks of one token' : 'bloques (b, t) de un solo token'), value: `${blocksOk} ${en ? "of" : "de"} ${A0 * A1}`, ok: blocksOk === A0 * A1 });
    checks.push({ label: en ? 'rows correctly placed (batch, head, token)' : 'filas en su sitio (lote, cabeza, token)', value: `${rowsOk} ${en ? "of" : "de"} ${rows}`, ok: rowsOk === rows });
  }
  if (key === '2,3,4') {
    const same = logical.every((id, f) => id === f);
    let rowsOk = 0;
    for (let r = 0; r < 6; r++) {
      const s = [0, 1, 2, 3].map((c) => sem(logical[r * 4 + c]));
      if (s.every((x) => x.t === s[0].t && x.b === s[0].b)) rowsOk++;
    }
    checks.push({ label: en ? 'rows with one token' : 'filas con un solo token', value: `${rowsOk} ${en ? "of" : "de"} 6`, ok: rowsOk === 6 });
    checks.push({ label: en ? 'identical to x' : 'idéntico a x', value: same ? (en ? 'yes' : 'sí') : 'no', ok: same });
  }
  if (key === '2,4,3') {
    let good = 0;
    for (let f = 0; f < 24; f++) {
      const [b, d, tt] = unravel(f, [2, 4, 3]);
      if (logical[f] === b * 12 + tt * 4 + d) good++;
    }
    checks.push({ label: en ? 'matches transpose of x' : 'coincide con la traspuesta de x', value: `${good} ${en ? "of" : "de"} 24`, ok: good === 24 });
  }

  const lastOp = step > 0 ? ops[step - 1] : null;
  const contig = isContiguous(t);
  const shares = t.copies === 0;
  const reshapeTarget = rsh.split(',').map(Number);
  const canView = viewStrides(t.shape, t.strides, reshapeTarget) !== null;

  // tamaño de celda
  const memCols = width < 520 ? 12 : 24;
  const memCell = Math.max(18, Math.min(30, Math.floor((width - 8) / memCols)));
  const lcell = [30, 27, 24, 21, 19].find((c) => gridSize(t.shape, c).w <= width) ?? 19;
  const hoverAddr = hover !== null ? addressOf(t, unravel(hover, t.shape)) : null;
  const hoverIdx = hover !== null ? unravel(hover, t.shape) : null;

  const look = (id: number, emph: boolean): CellLook => {
    const s = sem(id);
    const c = TOK[s.t];
    return {
      fill: mix(c, s.h === 0 ? 58 : 20),
      stroke: emph ? 'var(--ink)' : mix(c, 80),
      strokeWidth: emph ? 2.5 : 1,
      text: String(id),
      bold: emph,
      textColor: 'var(--ink)',
      title: en ? `element ${id}: batch ${s.b}, token ${s.t}, head ${s.h}, component ${s.d % 2}` : `elemento ${id}: lote ${s.b}, token ${s.t}, cabeza ${s.h}, componente ${s.d % 2}`,
    };
  };

  const controls = (
    <>
      <Select label={en ? "Scenario" : "Escenario"} value={scen} options={Object.entries(SCEN).map(([value, v]) => ({ value: value as ScenKey, label: en ? SCEN_EN[value].label : v.label }))} onChange={choose} />
      {isFree && (
        <>
          <Select label={en ? "New shape" : "Nueva forma"} value={rsh} options={RESHAPES.map((s) => ({ value: s.join(','), label: shapeStr(s) }))} onChange={setRsh} />
          <Button onClick={() => pushFree({ kind: 'reshape', shape: reshapeTarget })}>reshape</Button>
          <Select
            label={en ? "Axis permutation" : "Permutación de ejes"}
            value={perms(nd).some((p) => p.join(',') === prm) ? prm : perms(nd)[0].join(',')}
            options={perms(nd).map((p) => ({ value: p.join(','), label: `(${p.join(', ')})` }))}
            onChange={setPrm}
          />
          <Button
            onClick={() => {
              const cur = perms(nd).some((p) => p.join(',') === prm) ? prm : perms(nd)[0].join(',');
              pushFree({ kind: 'permute', perm: cur.split(',').map(Number) });
            }}
          >
            permute
          </Button>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button onClick={() => pushFree({ kind: 'contiguous' })}>contiguous()</Button>
            <Button
              onClick={() => {
                const next = freeOps.slice(0, -1);
                setFreeOps(next);
                stepper.setStep(next.length);
              }}
              disabled={freeOps.length === 0}
            >
              {en ? 'Undo' : 'Deshacer'}
            </Button>
          </div>
        </>
      )}
    </>
  );

  const readouts = (
    <>
      <Readout label={en ? "shape" : "forma"} value={shapeStr(t.shape)} emphasis />
      <Readout label={en ? "strides (in elements)" : "strides (en elementos)"} value={`(${t.strides.join(', ')})`} emphasis />
      <Readout label={en ? "contiguous" : "contiguo"} value={contig ? (en ? 'yes' : 'sí') : 'no'} />
      <Readout label={en ? "memory" : "memoria"} value={shares ? (en ? 'x storage (view)' : 'la de x (vista)') : (en ? 'new copy' : 'copia nueva')} />
      {isFree && <Readout label={en ? `view${shapeStr(reshapeTarget)} without copying` : `view${shapeStr(reshapeTarget)} sin copiar`} value={canView ? (en ? 'possible' : 'posible') : (en ? 'impossible' : 'imposible')} />}
      {checks.map((c) => (
        <Readout key={c.label} label={c.label} value={`${c.ok ? '✓' : '✗'} ${c.value}`} color={c.ok ? 'var(--status-good)' : 'var(--status-critical)'} />
      ))}
    </>
  );

  const memRows = Math.ceil(24 / memCols);
  return (
    <Widget
      locale={locale}
      controls={controls}
      readouts={readouts}
      onReset={() => {
        setFreeOps([]);
        choose('splitBad');
      }}
      hint={en ? "Choose a scenario and step through it. Hover over a logical-view cell to see where it lives in memory." : "Elige un escenario y recorre sus pasos. Pasa el ratón por una celda de la vista lógica para ver dónde vive en memoria."}
    >
      <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
        <Legend
          items={[
            { label: 'token 0', color: TOK[0], kind: 'area' },
            { label: 'token 1', color: TOK[1], kind: 'area' },
            { label: 'token 2', color: TOK[2], kind: 'area' },
          ]}
        />
        <div style={{ fontSize: '0.78rem', color: 'var(--ink-2)', marginTop: -6 }}>
          {en ? 'Strong fill: head 0; pale fill: head 1. The number is the element position in original memory (0–11 batch 0; 12–23 batch 1).' : 'Relleno intenso: cabeza 0; relleno tenue: cabeza 1. El número es la posición del elemento en la memoria original (0 a 11, lote 0; 12 a 23, lote 1).'}
        </div>
        <div
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: width < 420 ? '0.74rem' : '0.82rem',
            background: 'var(--surface-sunken)',
            border: '1px solid var(--line)',
            borderRadius: 8,
            padding: '7px 10px',
            overflowWrap: 'anywhere',
          }}
        >
          <span style={{ color: 'var(--ink-2)' }}>x</span>
          {ops.map((op, i) => (
            <span
              key={i}
              style={{
                padding: '1px 3px',
                borderRadius: 4,
                background: i === step - 1 ? 'var(--accent-soft)' : 'transparent',
                color: i < step ? 'var(--ink)' : 'var(--ink-3)',
                fontWeight: i === step - 1 ? 700 : 400,
              }}
            >
              {opText(op)}
            </span>
          ))}
          {ops.length === 0 && <span style={{ color: 'var(--ink-3)' }}>{en ? '  # apply operations using the panel' : '  # aplica operaciones con el panel'}</span>}
        </div>
        {states.length > 1 && <Player locale={locale} stepper={stepper} label={(s) => (s === 0 ? (en ? 'original x' : 'x original') : `${en ? 'after' : 'tras'} ${opText(ops[s - 1])}`)} />}

        {/* memoria */}
        <div>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 4, display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <span>
              <b style={{ color: 'var(--ink)' }}>{en ? 'Memory' : 'Memoria'}</b> {en ? '(storage, in address order)' : '(storage, en orden de direcciones)'}
            </span>
            <span>{lastOp && copied[step] ? (en ? 'this step copied data' : 'este paso copió los datos') : shares ? (en ? 'shared with x' : 'compartida con x') : (en ? 'copy' : 'copia')}</span>
          </div>
          <svg width={memCols * memCell + 2} height={memRows * (memCell + 12) + 2} role="img" aria-label={en ? "Tensor memory" : "Memoria del tensor"} style={{ display: 'block', maxWidth: '100%' }}>
            {t.storage.map((id, a) => {
              const r = Math.floor(a / memCols);
              const c = a % memCols;
              const L = look(id, hoverAddr === a);
              const x = c * memCell + 1;
              const y = r * (memCell + 12) + 1;
              return (
                <g key={a}>
                  <rect x={x + 0.5} y={y + 0.5} width={memCell - 2} height={memCell - 2} rx={3} fill={L.fill} stroke={L.stroke} strokeWidth={L.strokeWidth} />
                  <text x={x + memCell / 2 - 0.5} y={y + memCell / 2 + 3.6} textAnchor="middle" fontSize={memCell >= 24 ? 10.5 : 9} fontFamily="var(--font-mono)" fontWeight={L.bold ? 700 : 500} fill="var(--ink)">
                    {id}
                  </text>
                  <text x={x + memCell / 2 - 0.5} y={y + memCell + 8.5} textAnchor="middle" fontSize={7.5} fontFamily="var(--font-mono)" fill="var(--ink-3)">
                    {a}
                  </text>
                  <title>{`${en ? "address" : "dirección"} ${a}: ${L.title}`}</title>
                </g>
              );
            })}
          </svg>
        </div>

        {/* vista lógica */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <div style={{ alignSelf: 'stretch', fontSize: '0.8rem', color: 'var(--ink-2)' }}>
            <b style={{ color: 'var(--ink)' }}>{en ? 'Logical view' : 'Vista lógica'}</b> {shapeStr(t.shape)}, {en ? 'axes' : 'ejes'} <span style={{ fontFamily: 'var(--font-mono)' }}>({axes.join(', ')})</span>
          </div>
          <TensorGrid
            shape={t.shape}
            axes={axes}
            cell={lcell}
            look={(flat) => look(logical[flat], hover === flat)}
            onHover={setHover}
            ariaLabel={en ? `Logical view of shape ${shapeStr(t.shape)}` : `Vista lógica de forma ${shapeStr(t.shape)}`}
          />
          <div style={{ minHeight: '1.3em', fontSize: '0.8rem', color: 'var(--ink-2)', fontFamily: 'var(--font-mono)', textAlign: 'center' }}>
            {hoverIdx && hoverAddr !== null
              ? `${step === 0 ? 'x' : en ? 'view' : 'vista'}[${hoverIdx.join(', ')}] → ${en ? 'address' : 'dirección'} ${hoverIdx.map((i, k) => `${i}·${t.strides[k]}`).join(' + ')} = ${hoverAddr}`
              : (en ? 'hover over a cell' : 'pasa el ratón por una celda')}
          </div>
        </div>
        {!isFree && step === states.length - 1 && SCEN[scen].note && (
          <Callout tone={checks.length > 0 && checks.every((c) => c.ok) ? 'good' : 'warn'}>
            <RichText text={en ? SCEN_EN[scen].note : SCEN[scen].note} />
          </Callout>
        )}
        {isFree && lastOp && (
          <Callout tone="info">
            <RichText
              text={
                en ? (lastOp.kind === 'permute'
                  ? `permute does not move data: strides become (${t.strides.join(', ')}). ${contig ? 'The view remains contiguous.' : 'The view is no longer contiguous.'}`
                  : lastOp.kind === 'reshape'
                    ? copied[step] ? 'This reshape could not be a view: it copied data in logical order (view would have failed).' : `This reshape is a view: same data, strides (${t.strides.join(', ')}).`
                    : copied[step] ? 'contiguous() copied data in view order: memory now reads row by row.' : 'Already contiguous: contiguous() does nothing.') : lastOp.kind === 'permute'
                  ? `permute no mueve datos: reordena los strides a (${t.strides.join(', ')}). ${contig ? 'La vista sigue siendo contigua.' : 'La vista ya no es contigua.'}`
                  : lastOp.kind === 'reshape'
                    ? copied[step]
                      ? 'Este reshape no podía ser una vista: ha copiado los datos en orden lógico (view habría lanzado un error).'
                      : `Este reshape es una vista: los mismos datos, strides (${t.strides.join(', ')}).`
                    : copied[step]
                      ? 'contiguous() ha copiado los datos en el orden de la vista: ahora la memoria se lee por filas.'
                      : 'Ya era contiguo: contiguous() no hace nada.'
              }
            />
          </Callout>
        )}
      </div>
    </Widget>
  );
}
