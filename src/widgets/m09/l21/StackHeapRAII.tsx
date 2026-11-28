import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { Widget, Segmented, Toggle, Readout, Callout, RichText, Player, useStepper, Legend, useWidth, r2 } from '@/widgets/kit';
import { CodeView } from './lib';
import type { Locale } from '@/lib/i18n';

/*
  Interactivo 1 de m09-l21: pila, montón y RAII.
  Pregunta: ¿dónde vive cada cosa cuando una función crea un std::vector, toma una referencia a un elemento,
  lo mueve, le añade un elemento y sale de su ámbito?
  El modelo es la semántica de libstdc++ para este programa concreto: reserve(n) deja la capacidad exactamente en n,
  y push_back sin sitio reserva el doble, mueve los elementos y libera el bloque viejo. Las direcciones son
  simbólicas (bloque 1, 2...): lo que importa es quién apunta a qué. Variantes: mover o copiar en la línea 11 y
  reservar capacidad de sobra en crea.
*/

type VecV = { kind: 'vec'; block: number | null; size: number; cap: number };
type RefV = { kind: 'ref'; block: number; cell: number };
type PtrV = { kind: 'uptr'; block: number | null };
type ValV = { kind: 'val'; text: string };
type Var = (VecV | RefV | PtrV | ValV) & { name: string };
interface Frame {
  fn: string;
  slots: string[];
  vars: Record<string, Var | undefined>;
}
interface Block {
  id: number;
  cap: number;
  vals: (number | null)[];
  freed: boolean;
  owner: string;
  badCell?: number;
}
interface State {
  line: number;
  frames: Frame[];
  blocks: Block[];
  text: string;
  copies: number;
  moves: number;
  frees: number;
  ub: boolean;
}

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

function codeLines(move: boolean, spare: boolean) {
  return [
    'std::vector<double> crea(std::size_t n) {',
    '    std::vector<double> v;',
    spare ? '    v.reserve(2 * n);           // capacidad de sobra' : '    v.reserve(n);               // capacidad justa',
    '    for (std::size_t i = 0; i < n; ++i) v.push_back(i + 1.0);',
    '    return v;                   // no copia el buffer',
    '}',
    '',
    'void ejemplo() {',
    '    std::vector<double> a = crea(3);',
    '    double& r = a[0];',
    move ? '    std::vector<double> b = std::move(a);' : '    std::vector<double> b = a;           // copia',
    '    b.push_back(4.0);',
    '    r = 10.0;',
    '    {',
    '        auto p = std::make_unique<double[]>(2);',
    '    }                           // destructor de p',
    '}                               // destructores de b y de a',
  ];
}

function simulate(move: boolean, spare: boolean): State[] {
  const out: State[] = [];
  let st: State = {
    line: 7,
    frames: [{ fn: 'ejemplo()', slots: ['a', 'r', 'b', 'p'], vars: {} }],
    blocks: [],
    text: 'Entras en `ejemplo()`: se reserva su marco en la pila. Sus variables todavía no existen.',
    copies: 0,
    moves: 0,
    frees: 0,
    ub: false,
  };
  const push = (patch: Partial<State>) => {
    st = { ...clone(st), ...patch };
    out.push(st);
  };
  const ej = () => st.frames[0];
  const blk = (id: number) => st.blocks.find((b) => b.id === id)!;
  let nextId = 1;
  const alloc = (cap: number, owner: string) => {
    const b: Block = { id: nextId++, cap, vals: Array(cap).fill(null), freed: false, owner };
    st.blocks.push(b);
    return b.id;
  };
  const isDangling = () => {
    const r = ej().vars.r;
    return !!r && r.kind === 'ref' && blk(r.block).freed;
  };

  out.push(clone(st));
  // llamada a crea
  st = clone(st);
  st.frames.push({ fn: 'crea(3)', slots: ['n', 'v'], vars: { n: { name: 'n', kind: 'val', text: '3' }, v: { name: 'v', kind: 'vec', block: null, size: 0, cap: 0 } } });
  push({ line: 1, text: 'Llamas a `crea(3)`: se apila su marco con `n` y `v`. Un `std::vector` vacío son tres palabras en la pila (puntero, tamaño y capacidad) y ningún byte en el montón.' });

  st = clone(st);
  const capA = spare ? 6 : 3;
  const b1 = alloc(capA, 'v');
  (st.frames[1].vars.v as VecV).block = b1;
  (st.frames[1].vars.v as VecV).cap = capA;
  push({ line: 2, text: `\`reserve\` pide al montón un bloque para ${capA} \`double\` (${capA * 8} bytes). El vector guarda su dirección; el bloque no tiene nombre propio: su dueño es \`v\`.` });

  st = clone(st);
  blk(b1).vals = blk(b1).vals.map((_, i) => (i < 3 ? i + 1 : null));
  (st.frames[1].vars.v as VecV).size = 3;
  push({ line: 3, text: 'Tres `push_back` llenan el bloque. Caben sin reservar de nuevo porque la capacidad ya estaba reservada.' });

  st = clone(st);
  ej().vars.a = { name: 'a', kind: 'vec', block: b1, size: 3, cap: capA };
  st.frames[1].vars.v = { name: 'v', kind: 'vec', block: null, size: 0, cap: 0 };
  blk(b1).owner = 'a';
  push({ line: 4, text: '`return v` no copia los datos: `a` se queda con el puntero de `v` y `v` queda vacío (en la práctica gcc construye `v` directamente en `a`, NRVO, y ni siquiera mueve). Se copian 3 palabras, no 3 elementos.' });

  st = clone(st);
  st.frames.pop();
  push({ line: 8, text: 'Sale `crea`: su marco se desapila y el destructor de `v` no libera nada porque ya no posee ningún bloque. El bloque sobrevive a la función que lo creó porque ahora es de `a`.' });

  st = clone(st);
  ej().vars.r = { name: 'r', kind: 'ref', block: b1, cell: 0 };
  push({ line: 9, text: '`r` es otro nombre para `a[0]`: por dentro, la dirección de la primera celda del bloque. No es dueño de nada.' });

  st = clone(st);
  if (move) {
    ej().vars.b = { name: 'b', kind: 'vec', block: b1, size: 3, cap: capA };
    ej().vars.a = { name: 'a', kind: 'vec', block: null, size: 0, cap: 0 };
    blk(b1).owner = 'b';
    push({ line: 10, text: '`std::move(a)` convierte `a` en un valor que se puede saquear: `b` se queda con su bloque y `a` queda vacío. `r` sigue apuntando a la misma celda, que ahora es `b[0]`: todavía es válida.' });
  } else {
    const b2 = alloc(3, 'b');
    blk(b2).vals = [1, 2, 3];
    ej().vars.b = { name: 'b', kind: 'vec', block: b2, size: 3, cap: 3 };
    push({ line: 10, copies: st.copies + 3, text: 'La copia reserva un bloque nuevo para `b`, con capacidad justa para sus 3 elementos, y copia los 3 `double`. `a` conserva el suyo y `r` sigue apuntando a `a[0]`.' });
  }

  st = clone(st);
  const bv = ej().vars.b as VecV;
  const old = blk(bv.block!);
  if (bv.size < bv.cap) {
    old.vals[bv.size] = 4;
    bv.size += 1;
    push({ line: 11, text: `Queda sitio (capacidad ${bv.cap}): \`push_back\` escribe el 4 en la celda libre. Nadie se muda y \`r\` sigue siendo válida.` });
  } else {
    const nb = alloc(2 * bv.cap, 'b');
    blk(nb).vals = blk(nb).vals.map((_, i) => (i < bv.size ? old.vals[i] : i === bv.size ? 4 : null));
    old.freed = true;
    old.owner = '';
    bv.block = nb;
    bv.cap = 2 * bv.cap;
    bv.size += 1;
    const dangling = isDangling();
    push({
      line: 11,
      moves: st.moves + 3,
      frees: st.frees + 1,
      text: dangling
        ? '`b` está lleno: `push_back` reserva un bloque del doble, mueve los 3 elementos, añade el 4 y **libera el bloque viejo**. `r` apuntaba dentro de ese bloque: ahora es una referencia colgante, y nada en el lenguaje te avisa.'
        : '`b` está lleno: `push_back` reserva un bloque del doble, mueve los 3 elementos, añade el 4 y libera el bloque viejo de `b`. `r` apunta al bloque de `a`, que no se ha tocado: sigue siendo válida.',
    });
  }

  st = clone(st);
  const r = ej().vars.r as RefV;
  const target = blk(r.block);
  target.vals[r.cell] = 10;
  if (target.freed) {
    target.badCell = r.cell;
    push({ line: 12, ub: true, text: '`r = 10.0` escribe en un bloque que ya pertenece al asignador: **comportamiento indefinido**. Normalmente no falla nada (el bloque sigue en una página de tu proceso) y el valor de `b[0]` no cambia. Es el caso «uso tras liberar» de la galería, y ASan lo detecta.' });
  } else {
    push({ line: 12, text: `\`r = 10.0\` cambia ${target.owner}[0] a través de la referencia. Correcto: el bloque sigue vivo.` });
  }

  st = clone(st);
  const pb = alloc(2, 'p');
  blk(pb).vals = [0, 0];
  ej().vars.p = { name: 'p', kind: 'uptr', block: pb };
  push({ line: 14, text: '`std::make_unique<double[]>(2)` reserva un bloque de 2 `double` a cero y su único dueño es `p`. `unique_ptr` no se puede copiar, solo mover: la propiedad es exclusiva.' });

  st = clone(st);
  blk(pb).freed = true;
  blk(pb).owner = '';
  ej().vars.p = undefined;
  push({ line: 15, frees: st.frees + 1, text: 'Al cerrar la llave, `p` sale de ámbito y su destructor ejecuta `delete[]`. Eso es RAII: la liberación va atada al fin de la vida del objeto, también si se sale por una excepción.' });

  st = clone(st);
  let f = st.frees;
  for (const nm of ['b', 'a']) {
    const v = ej().vars[nm] as VecV | undefined;
    if (v && v.block !== null && !blk(v.block).freed) {
      blk(v.block).freed = true;
      blk(v.block).owner = '';
      f += 1;
    }
  }
  st.frames = [];
  push({ line: 16, frees: f, text: 'Sale `ejemplo`: se destruyen `b` y luego `a`, en orden inverso al de construcción, y cada vector libera su bloque. `r` desaparece sin hacer nada: no era dueña. Todo lo reservado se ha liberado exactamente una vez, sin una sola llamada a `delete` escrita a mano.' });
  return out;
}

/* ------------------------------------------------------------------ */
/* Dibujo                                                              */
/* ------------------------------------------------------------------ */

const ROW = 30;
const HEAD = 22;
const CELL = 32;

export default function StackHeapRAII({ locale = 'es' }: { locale?: Locale }) {
  const t = (es: string, en: string) => locale === 'en' ? en : es;
  const [move, setMove] = useState<'move' | 'copy'>('move');
  const [spare, setSpare] = useState(false);
  const states = useMemo(() => simulate(move === 'move', spare), [move, spare]);
  const stepper = useStepper(states.length, { interval: 1700 });
  const DANGLE = 8; // paso de b.push_back: el estado inicial ya muestra la referencia colgante
  useEffect(() => {
    stepper.setStep(DANGLE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const step = Math.min(stepper.step, states.length - 1);
  const s = states[step];
  const lines = codeLines(move === 'move', spare).map(line => locale === 'en' ? line
    .replace('capacidad de sobra', 'spare capacity').replace('capacidad justa', 'exact capacity')
    .replace('no copia el buffer', 'does not copy the buffer').replace('// copia', '// copy')
    .replace('destructor de p', 'p destructor').replace('destructores de b y de a', 'b and a destructors') : line);
  const englishText = [
    'Enter `ejemplo()`: its stack frame is allocated. Its variables do not yet exist.',
    'Call `crea(3)`: its frame is pushed with `n` and `v`. An empty `std::vector` has three stack words (pointer, size and capacity) and no heap bytes.',
    `\`reserve\` requests a heap block for ${spare ? 6 : 3} \`double\` values (${(spare ? 6 : 3) * 8} bytes). The vector stores its address; the unnamed block belongs to \`v\`.`,
    'Three `push_back` calls fill the block. They fit without another allocation because capacity was already reserved.',
    '`return v` does not copy data: `a` takes the pointer and `v` becomes empty (gcc normally constructs `v` directly in `a` via NRVO, without even moving). Three words are copied, not three elements.',
    '`crea` returns: its frame is popped and `v`’s destructor frees nothing because it owns no block. The block survives its creating function because it now belongs to `a`.',
    '`r` is another name for `a[0]`: internally, the address of the block’s first cell. It owns nothing.',
    move === 'move' ? '`std::move(a)` makes `a` eligible to be moved from: `b` takes its block and `a` becomes empty. `r` still points to the same cell, now `b[0]`, and remains valid.' : 'Copying allocates a new block for `b` with exact capacity for three elements and copies the three `double` values. `a` keeps its block and `r` still points to `a[0]`.',
    spare && move === 'move' ? `There is room (capacity 6): \`push_back\` writes 4 into the free cell. Nothing moves and \`r\` stays valid.` : move === 'move' ? '`b` is full: `push_back` allocates a block twice as large, moves the three elements, adds 4 and **frees the old block**. `r` pointed inside it and is now dangling; the language gives no warning.' : '`b` is full: `push_back` allocates a block twice as large, moves the three elements, adds 4 and frees its old block. `r` points to `a`’s untouched block and remains valid.',
    s.ub ? '`r = 10.0` writes to a block already returned to the allocator: **undefined behavior**. Normally nothing visibly fails and `b[0]` does not change. This is use-after-free, detected by ASan.' : `\`r = 10.0\` changes ${move === 'move' ? 'b' : 'a'}[0] through the reference. This is valid: the block is still alive.`,
    '`std::make_unique<double[]>(2)` allocates two zeroed `double` values with `p` as sole owner. `unique_ptr` can move but cannot be copied: ownership is exclusive.',
    'At the closing brace, `p` leaves scope and its destructor calls `delete[]`. This is RAII: release is tied to object lifetime, including exceptions.',
    '`ejemplo` returns: `b` and then `a` are destroyed in reverse construction order, and each vector frees its block. `r` disappears without action: it owned nothing. Every allocation is freed exactly once without a handwritten `delete`.',
  ];
  const [ref, width] = useWidth<HTMLDivElement>(680);
  const wide = width >= 540;

  // geometría en unidades del viewBox
  const VW = wide ? 680 : 360;
  const stackX = 10;
  const stackW = wide ? 280 : 340;
  const heapX = wide ? 360 : 10;
  const heapY0 = wide ? 30 : 300;
  const slotH = 54;
  const frameY: number[] = [];
  let y = 30;
  for (const fr of s.frames) {
    frameY.push(y);
    y += HEAD + fr.slots.length * ROW + 14;
  }
  const VH = wide ? 300 : heapY0 + 4 * slotH + 8;

  const blockPos = (id: number) => ({ x: heapX + 6, y: heapY0 + (id - 1) * slotH + 14 });
  const cellCenter = (id: number, cell: number) => {
    const p = blockPos(id);
    return { x: p.x + cell * CELL + CELL / 2, y: p.y };
  };

  // flechas desde los campos de puntero
  const arrows: { from: { x: number; y: number }; to: { x: number; y: number }; color: string; dashed?: boolean; key: string }[] = [];
  const fields: ReactElement[] = [];
  s.frames.forEach((fr, fi) => {
    const fy = frameY[fi];
    fr.slots.forEach((nm, si) => {
      const v = fr.vars[nm];
      const ry = fy + HEAD + si * ROW;
      const fx = stackX + 38;
      const px = fx + 124; // campo del puntero, a la derecha: las flechas no cruzan los demás campos
      if (!v) {
        fields.push(
          <text key={`${fi}-${nm}`} x={stackX + 12} y={ry + 19} fontSize={12} fill="var(--ink-3)" fontFamily="var(--font-mono)" opacity={0.6}>
            {nm}
          </text>,
        );
        return;
      }
      const els: ReactElement[] = [
        <text key="n" x={stackX + 12} y={ry + 19} fontSize={12.5} fill="var(--ink)" fontFamily="var(--font-mono)" fontWeight={600}>
          {nm}
        </text>,
      ];
      if (v.kind === 'vec') {
        const lab = ['size', 'cap', 'ptr'];
        const vals = [String(v.size), String(v.cap), v.block === null ? 'null' : '•'];
        lab.forEach((l, k) => {
          const x = fx + k * 62;
          els.push(
            <g key={l}>
              <rect x={x} y={ry + 3} width={58} height={22} rx={3} fill="var(--surface)" stroke="var(--line-strong)" />
              <text x={x + 4} y={ry + 12} fontSize={7.5} fill="var(--ink-3)" fontFamily="var(--font-sans)">
                {l}
              </text>
              <text x={x + 54} y={ry + 20} fontSize={11} textAnchor="end" fill={k === 2 && v.block !== null ? 'var(--viz-1)' : 'var(--ink-2)'} fontFamily="var(--font-mono)">
                {vals[k]}
              </text>
            </g>,
          );
        });
        if (v.block !== null) {
          const p = blockPos(v.block);
          arrows.push({ key: `${fi}-${nm}`, from: wide ? { x: px + 58, y: ry + 14 } : { x: px + 29, y: ry + 25 }, to: wide ? { x: p.x - 2, y: p.y + 13 } : { x: p.x + 4, y: p.y - 1 }, color: 'var(--viz-1)' });
        }
      } else if (v.kind === 'ref') {
        const dang = states[step].blocks.find((b) => b.id === v.block)!.freed;
        const col = dang ? 'var(--status-critical)' : 'var(--viz-3)';
        els.push(
          <g key="r">
            <rect x={px} y={ry + 3} width={58} height={22} rx={3} fill={dang ? 'color-mix(in srgb, var(--status-critical) 14%, var(--surface))' : 'var(--surface)'} stroke={col} strokeWidth={dang ? 1.6 : 1} />
            <text x={px + 4} y={ry + 12} fontSize={7.5} fill="var(--ink-3)" fontFamily="var(--font-sans)">
              double&amp;
            </text>
            <text x={px + 54} y={ry + 21} fontSize={dang ? 9 : 11} textAnchor="end" fill={col} fontFamily={dang ? 'var(--font-sans)' : 'var(--font-mono)'} fontWeight={dang ? 700 : 400}>
              {dang ? t('colgante', 'dangling') : '•'}
            </text>
          </g>,
        );
        const c = cellCenter(v.block, v.cell);
        arrows.push({ key: 'ref', from: wide ? { x: px + 58, y: ry + 14 } : { x: px + 29, y: ry + 25 }, to: { x: c.x, y: c.y - 1 }, color: col, dashed: !dang });
      } else if (v.kind === 'uptr') {
        els.push(
          <g key="p">
            <rect x={px} y={ry + 3} width={58} height={22} rx={3} fill="var(--surface)" stroke="var(--viz-5)" />
            <text x={px + 4} y={ry + 12} fontSize={7.5} fill="var(--ink-3)" fontFamily="var(--font-sans)">
              unique_ptr
            </text>
            <text x={px + 54} y={ry + 20} fontSize={11} textAnchor="end" fill="var(--viz-5)" fontFamily="var(--font-mono)">
              •
            </text>
          </g>,
        );
        if (v.block !== null) {
          const p = blockPos(v.block);
          arrows.push({ key: 'p', from: wide ? { x: px + 58, y: ry + 14 } : { x: px + 29, y: ry + 25 }, to: wide ? { x: p.x - 2, y: p.y + 13 } : { x: p.x + 4, y: p.y - 1 }, color: 'var(--viz-5)' });
        }
      } else {
        els.push(
          <text key="v" x={fx} y={ry + 19} fontSize={12} fill="var(--ink-2)" fontFamily="var(--font-mono)">
            {`= ${v.text}`}
          </text>,
        );
      }
      fields.push(<g key={`${fi}-${nm}`}>{els}</g>);
    });
  });

  const curve = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    if (wide) {
      const mx = r2((a.x + b.x) / 2);
      return `M${r2(a.x)},${r2(a.y)} C${mx},${r2(a.y)} ${mx},${r2(b.y)} ${r2(b.x)},${r2(b.y)}`;
    }
    const my = r2((a.y + b.y) / 2);
    return `M${r2(a.x)},${r2(a.y)} C${r2(a.x)},${my} ${r2(b.x)},${my} ${r2(b.x)},${r2(b.y)}`;
  };

  const live = s.blocks.filter((b) => !b.freed);
  const dangling = s.frames.length > 0 && (() => {
    const r = s.frames[0].vars.r;
    return !!r && r.kind === 'ref' && s.blocks.find((b) => b.id === r.block)!.freed;
  })();

  const label = (k: number) => `${t('línea', 'line')} ${states[k].line + 1}`;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setMove('move');
        setSpare(false);
        stepper.setPlaying(false);
        stepper.setStep(DANGLE);
      }}
      hint={t('Avanza línea a línea. Las flechas azules son los punteros de los vectores; la aguamarina, la referencia r. Cambia mover por copiar o da capacidad de sobra y mira si r sobrevive.', 'Advance line by line. Blue arrows are vector pointers; aqua is reference r. Switch move to copy or reserve spare capacity and see whether r survives.')}
      controls={
        <>
          <Player stepper={stepper} label={label} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1.25rem', alignItems: 'center' }}>
            <Segmented
              label={t('Línea 11', 'Line 11')}
              value={move}
              onChange={setMove}
              options={[
                { value: 'move', label: 'b = std::move(a)' },
                { value: 'copy', label: 'b = a' },
              ]}
            />
            <Toggle label={t('crea reserva capacidad de sobra', 'crea reserves spare capacity')} checked={spare} onChange={setSpare} />
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={t('Bloques vivos en el montón', 'Live heap blocks')} value={`${live.length} (${live.reduce((t, b) => t + 8 * b.cap, 0)} bytes)`} />
          <Readout label={t('Elementos copiados', 'Elements copied')} value={String(s.copies)} />
          <Readout label={t('Elementos movidos al realojar', 'Elements moved on reallocation')} value={String(s.moves)} />
          <Readout label={t('Liberaciones hechas por destructores', 'Releases by destructors')} value={String(s.frees)} />
          <Readout label={t('Referencias colgantes', 'Dangling references')} value={dangling ? '1: r' : '0'} emphasis={dangling} />
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: wide ? 'minmax(0, 11fr) minmax(0, 9fr)' : 'minmax(0, 1fr)', gap: '0.75rem', minWidth: 0 }}>
        <CodeView lines={lines} current={s.line} currentColor={s.ub ? 'var(--status-critical)' : 'var(--accent)'} fontSize="0.68rem" />
        <div style={{ minWidth: 0 }}>
          {s.ub || dangling ? (
            <Callout tone="warn">
              <RichText text={locale === 'en' ? englishText[step] : s.text} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={locale === 'en' ? englishText[step] : s.text} />
            </Callout>
          )}
        </div>
      </div>
      <div ref={ref} style={{ marginTop: '0.75rem', minWidth: 0 }}>
        <svg viewBox={`0 0 ${VW} ${VH}`} width="100%" role="img" aria-label={t('Marcos de pila, bloques del montón y punteros', 'Stack frames, heap blocks and pointers')} style={{ display: 'block' }}>
          <defs>
            {['viz-1', 'viz-3', 'viz-5', 'status-critical'].map((c) => (
              <marker key={c} id={`sh-arrow-${c}`} viewBox="0 0 10 10" refX={9} refY={5} markerWidth={7} markerHeight={7} orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill={`var(--${c})`} />
              </marker>
            ))}
          </defs>
          <text x={stackX} y={16} fontSize={12} fontWeight={700} fill="var(--ink-2)" fontFamily="var(--font-sans)">
            {t('Pila', 'Stack')}
          </text>
          <text x={wide ? heapX : VW - 10} y={heapY0 - 14} textAnchor={wide ? 'start' : 'end'} fontSize={12} fontWeight={700} fill="var(--ink-2)" fontFamily="var(--font-sans)">
            {t('Montón', 'Heap')}
          </text>
          {s.frames.length === 0 && (
            <text x={stackX + 12} y={50} fontSize={11.5} fill="var(--ink-3)" fontFamily="var(--font-sans)">
              {t('(vacía: ejemplo() ha terminado)', '(empty: ejemplo() has returned)')}
            </text>
          )}
          {s.frames.map((fr, fi) => (
            <g key={fr.fn}>
              <rect x={stackX} y={frameY[fi]} width={stackW} height={HEAD + fr.slots.length * ROW + 6} rx={6} fill="var(--surface-2)" stroke="var(--line-strong)" />
              <text x={stackX + 10} y={frameY[fi] + 15} fontSize={11} fontWeight={700} fill="var(--ink-2)" fontFamily="var(--font-mono)">
                {t(`marco de ${fr.fn}`, `${fr.fn} frame`)}
              </text>
            </g>
          ))}
          {fields}
          {s.blocks.map((b) => {
            const p = blockPos(b.id);
            const col = b.freed ? 'var(--ink-3)' : b.owner === 'p' ? 'var(--viz-5)' : 'var(--viz-1)';
            return (
              <g key={b.id} opacity={b.freed ? 0.75 : 1}>
                {b.vals.map((v, i) => (
                  <g key={i}>
                    <rect
                      x={p.x + i * CELL}
                      y={p.y}
                      width={CELL}
                      height={26}
                      fill={b.badCell === i ? 'color-mix(in srgb, var(--status-critical) 22%, var(--surface))' : b.freed ? 'var(--surface-sunken)' : v === null ? 'var(--surface)' : `color-mix(in srgb, ${col} 13%, var(--surface))`}
                      stroke={b.badCell === i ? 'var(--status-critical)' : col}
                      strokeDasharray={b.freed ? '4 3' : undefined}
                    />
                    <text x={p.x + i * CELL + CELL / 2} y={p.y + 17} fontSize={11} textAnchor="middle" fontFamily="var(--font-mono)" fill={b.badCell === i ? 'var(--status-critical)' : b.freed ? 'var(--ink-3)' : 'var(--ink)'}>
                      {v === null ? '' : String(v)}
                    </text>
                  </g>
                ))}
                <text x={p.x + b.cap * CELL + 6} y={p.y + 17} fontSize={10.5} fill={b.freed ? 'var(--ink-3)' : 'var(--ink-2)'} fontFamily="var(--font-sans)" fontStyle={b.freed ? 'italic' : undefined}>
                  {t(`bloque ${b.id}: ${b.freed ? 'liberado' : `de ${b.owner}`}`, `block ${b.id}: ${b.freed ? 'freed' : `owned by ${b.owner}`}`)}
                </text>
              </g>
            );
          })}
          {arrows.map((a) => {
            const c = a.color.replace('var(--', '').replace(')', '');
            return <path key={a.key} d={curve(a.from, a.to)} fill="none" stroke={a.color} strokeWidth={1.8} strokeDasharray={a.dashed ? '5 3' : undefined} markerEnd={`url(#sh-arrow-${c})`} />;
          })}
        </svg>
        <Legend
          items={[
            { label: t('puntero de un vector', 'vector pointer'), color: 'var(--viz-1)', kind: 'arrow' },
            { label: t('referencia r', 'reference r'), color: 'var(--viz-3)', kind: 'dash' },
            { label: 'unique_ptr', color: 'var(--viz-5)', kind: 'arrow' },
            { label: t('referencia colgante', 'dangling reference'), color: 'var(--status-critical)', kind: 'arrow' },
          ]}
        />
      </div>
    </Widget>
  );
}
