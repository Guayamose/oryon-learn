import type { Locale } from '@/lib/i18n';
import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, useStepper, Player } from '@/widgets/kit';
import { CodeView, useNarrow, r2, type CodeLine } from './lib';

type Mode = 'clase' | 'factory' | 'frozen' | 'tupla';

interface Obj {
  id: string;
  kind: 'config' | 'list' | 'tuple';
  /** fila en la que se dibuja (0, 1, 2) */
  row: number;
  lr?: string;
  tags?: string;
  items?: string[];
  /** sin referencias: se dibuja tenue */
  garbage?: boolean;
}
interface Heap {
  a?: string;
  b?: string;
  /** objeto al que apunta Config.__init__.__defaults__ (solo en la clase normal) */
  defaults?: string;
  objs: Obj[];
}
interface Step {
  code: string;
  out?: string;
  err?: boolean;
  heap: Heap;
  note: string;
  noteEn: string;
}

const C = (id: string, row: number, tags: string, lr = '0.001', garbage = false): Obj => ({ id, kind: 'config', row, lr, tags, garbage });
const Lst = (id: string, row: number, items: string[], garbage = false): Obj => ({ id, kind: 'list', row, items, garbage });
const Tup = (id: string, row: number, items: string[], garbage = false): Obj => ({ id, kind: 'tuple', row, items, garbage });

const CLASS_CODE: Record<Mode, string[]> = {
  clase: ['class Config:', '    def __init__(self, lr=1e-3, tags=[]):', '        self.lr = lr', '        self.tags = tags'],
  factory: ['@dataclass', 'class Config:', '    lr: float = 1e-3', '    tags: list[str] = field(default_factory=list)'],
  frozen: ['@dataclass(frozen=True)', 'class Config:', '    lr: float = 1e-3', '    tags: list[str] = field(default_factory=list)'],
  tupla: ['@dataclass(frozen=True)', 'class Config:', '    lr: float = 1e-3', '    tags: tuple[str, ...] = ()'],
};

const FROZEN_ERR = "FrozenInstanceError: cannot assign to field 'lr'";

const SCRIPTS: Record<Mode, Step[]> = {
  clase: [
    { code: '# (se ejecuta class: def evalúa tags=[] una sola vez)', heap: { defaults: 'L0', objs: [Lst('L0', 1, [])] }, note: 'Al ejecutar `def`, Python evalúa `[]` **una vez** y guarda esa lista en `Config.__init__.__defaults__`.', noteEn: "When Python executes `def`, it evaluates `[]` **once** and stores the resulting list in `Config.__init__.__defaults__`." },
    { code: 'a = Config()', heap: { a: 'A', defaults: 'L0', objs: [C('A', 0, 'L0'), Lst('L0', 1, [])] }, note: '`a.tags` no es una lista nueva: es la misma lista guardada en los valores por defecto.', noteEn: "`a.tags` refers to the same list stored in the defaults." },
    { code: 'a.tags.append("aug")', heap: { a: 'A', defaults: 'L0', objs: [C('A', 0, 'L0'), Lst('L0', 1, ['"aug"'])] }, note: '`append` modifica esa lista compartida, y con ella el valor por defecto.', noteEn: "`append` modifies that shared list and changes the default value." },
    { code: 'b = Config()', heap: { a: 'A', b: 'B', defaults: 'L0', objs: [C('A', 0, 'L0'), C('B', 2, 'L0'), Lst('L0', 1, ['"aug"'])] }, note: 'El segundo experimento recibe **la misma** lista, ya contaminada.', noteEn: "The second experiment receives **the same** list, with the existing modification." },
    { code: 'print(b.tags)', out: "['aug']", heap: { a: 'A', b: 'B', defaults: 'L0', objs: [C('A', 0, 'L0'), C('B', 2, 'L0'), Lst('L0', 1, ['"aug"'])] }, note: 'Nadie añadió `"aug"` a `b`, pero ahí está. Sin error ni aviso.', noteEn: "`\"aug\"` appears in `b` without a direct append to `b` or a warning." },
    { code: 'b.lr = 3e-4', heap: { a: 'A', b: 'B', defaults: 'L0', objs: [C('A', 0, 'L0'), C('B', 2, 'L0', '0.0003'), Lst('L0', 1, ['"aug"'])] }, note: 'Cualquiera puede reasignar un atributo, en cualquier punto del código.', noteEn: "Any part of the code can reassign the attribute." },
    { code: 'print(a.tags is b.tags)', out: 'True', heap: { a: 'A', b: 'B', defaults: 'L0', objs: [C('A', 0, 'L0'), C('B', 2, 'L0', '0.0003'), Lst('L0', 1, ['"aug"'])] }, note: 'Una sola lista para todos los experimentos que se creen con el valor por defecto.', noteEn: "Every experiment created with the default shares one list." },
  ],
  factory: [
    { code: '# (se ejecuta class: default_factory guarda la función list, no una lista)', heap: { objs: [] }, note: '`field(default_factory=list)` guarda una **función**; no se crea ninguna lista todavía.', noteEn: "`field(default_factory=list)` stores a **function**. No list has been created yet." },
    { code: 'a = Config()', heap: { a: 'A', objs: [C('A', 0, 'L1'), Lst('L1', 0, [])] }, note: 'El `__init__` generado llama a `list()` en cada construcción: lista nueva.', noteEn: "The generated `__init__` calls `list()` for each construction, creating a new list." },
    { code: 'a.tags.append("aug")', heap: { a: 'A', objs: [C('A', 0, 'L1'), Lst('L1', 0, ['"aug"'])] }, note: 'Modifica solo la lista de `a`.', noteEn: "Only the list belonging to `a` changes." },
    { code: 'b = Config()', heap: { a: 'A', b: 'B', objs: [C('A', 0, 'L1'), C('B', 2, 'L2'), Lst('L1', 0, ['"aug"']), Lst('L2', 2, [])] }, note: '`b` recibe su propia lista vacía.', noteEn: "`b` gets its own empty list." },
    { code: 'print(b.tags)', out: '[]', heap: { a: 'A', b: 'B', objs: [C('A', 0, 'L1'), C('B', 2, 'L2'), Lst('L1', 0, ['"aug"']), Lst('L2', 2, [])] }, note: 'Sin contaminación.', noteEn: "The lists stay separate." },
    { code: 'b.lr = 3e-4', heap: { a: 'A', b: 'B', objs: [C('A', 0, 'L1'), C('B', 2, 'L2', '0.0003'), Lst('L1', 0, ['"aug"']), Lst('L2', 2, [])] }, note: 'Una dataclass normal sigue siendo mutable: la asignación funciona.', noteEn: "A regular dataclass is mutable, so the assignment works." },
    { code: 'print(a.tags is b.tags)', out: 'False', heap: { a: 'A', b: 'B', objs: [C('A', 0, 'L1'), C('B', 2, 'L2', '0.0003'), Lst('L1', 0, ['"aug"']), Lst('L2', 2, [])] }, note: 'Dos listas distintas.', noteEn: "Two distinct lists." },
  ],
  frozen: [
    { code: '# (se ejecuta class: frozen=True genera un __setattr__ que lanza un error)', heap: { objs: [] }, note: '`frozen=True` hace que asignar un campo lance `FrozenInstanceError`.', noteEn: "With `frozen=True`, field assignment raises `FrozenInstanceError`." },
    { code: 'a = Config()', heap: { a: 'A', objs: [C('A', 0, 'L1'), Lst('L1', 0, [])] }, note: 'Lista nueva, como antes.', noteEn: "A new list, as before." },
    { code: 'a.tags.append("aug")', heap: { a: 'A', objs: [C('A', 0, 'L1'), Lst('L1', 0, ['"aug"'])] }, note: '¡Funciona! `frozen` impide **reasignar** `a.tags`, no **mutar** la lista a la que apunta: la congelación es superficial.', noteEn: "This works because freezing is shallow. `a.tags` cannot be reassigned, and its list can still be mutated." },
    { code: 'b = Config()', heap: { a: 'A', b: 'B', objs: [C('A', 0, 'L1'), C('B', 2, 'L2'), Lst('L1', 0, ['"aug"']), Lst('L2', 2, [])] }, note: '`b` recibe su propia lista.', noteEn: "`b` gets its own list." },
    { code: 'b.lr = 3e-4          # lanza; seguimos como en otra celda', out: FROZEN_ERR, err: true, heap: { a: 'A', b: 'B', objs: [C('A', 0, 'L1'), C('B', 2, 'L2'), Lst('L1', 0, ['"aug"']), Lst('L2', 2, [])] }, note: 'La reasignación accidental se detiene en el acto, en la línea culpable.', noteEn: "The accidental assignment stops on the offending line." },
    { code: 'b = replace(b, lr=3e-4)', heap: { a: 'A', b: 'B2', objs: [C('A', 0, 'L1'), C('B', 2, 'L2', '0.001', true), C('B2', 1, 'L2', '0.0003'), Lst('L1', 0, ['"aug"']), Lst('L2', 2, [])] }, note: '`replace` crea un objeto nuevo. Ojo: copia superficial, el nuevo comparte la lista `tags` con el viejo.', noteEn: "`replace` creates a new object with a shallow copy. The new and old objects share the `tags` list." },
    { code: 'print(a.tags is b.tags)', out: 'False', heap: { a: 'A', b: 'B2', objs: [C('A', 0, 'L1'), C('B2', 1, 'L2', '0.0003'), Lst('L1', 0, ['"aug"']), Lst('L2', 2, [])] }, note: 'Cada experimento tiene su lista. El objeto viejo se quedó sin referencias al reasignar `b`, y CPython, que cuenta referencias, lo liberó en ese mismo instante.', noteEn: "Each experiment has its own list. Reassigning `b` removed the old object's last reference. CPython immediately freed it through reference counting." },
  ],
  tupla: [
    { code: '# (se ejecuta class: () es inmutable, así que compartirlo es inocuo)', heap: { objs: [] }, note: 'Una tupla no se puede modificar: no hace falta `default_factory`, y la configuración queda congelada de verdad.', noteEn: "A tuple is immutable, so this configuration needs no `default_factory` and is fully frozen." },
    { code: 'a = Config()', heap: { a: 'A', objs: [C('A', 0, 'T0'), Tup('T0', 1, [])] }, note: 'Todas las instancias comparten la tupla vacía, y da igual: nadie puede cambiarla.', noteEn: "All instances share the empty tuple safely because it cannot change." },
    { code: 'a = replace(a, tags=a.tags + ("aug",))', heap: { a: 'A2', objs: [C('A', 1, 'T0', '0.001', true), C('A2', 0, 'T1'), Tup('T0', 1, []), Tup('T1', 0, ['"aug"'])] }, note: '«Modificar» es construir un objeto nuevo con `replace`; el antiguo queda intacto (y sin referencias).', noteEn: "`replace` builds a new object. The old object is left unchanged and loses its references." },
    { code: 'b = Config()', heap: { a: 'A2', b: 'B', objs: [C('A2', 0, 'T1'), C('B', 2, 'T0'), Tup('T0', 1, []), Tup('T1', 0, ['"aug"'])] }, note: '`b` empieza limpio.', noteEn: "`b` starts with its default value." },
    { code: 'b.lr = 3e-4          # lanza; seguimos como en otra celda', out: FROZEN_ERR, err: true, heap: { a: 'A2', b: 'B', objs: [C('A2', 0, 'T1'), C('B', 2, 'T0'), Tup('T0', 1, []), Tup('T1', 0, ['"aug"'])] }, note: 'Asignar sigue prohibido.', noteEn: "Assignment is still prohibited." },
    { code: 'b = replace(b, lr=3e-4)', heap: { a: 'A2', b: 'B2', objs: [C('A2', 0, 'T1'), C('B', 2, 'T0', '0.001', true), C('B2', 1, 'T0', '0.0003'), Tup('T0', 1, []), Tup('T1', 0, ['"aug"'])] }, note: 'Compartir `T0` entre objetos es seguro porque es inmutable.', noteEn: "Sharing `T0` between objects is safe because it is immutable." },
    { code: 'print(a.tags, b.tags)', out: "('aug',) ()", heap: { a: 'A2', b: 'B2', objs: [C('A2', 0, 'T1'), C('B2', 1, 'T0', '0.0003'), Tup('T0', 1, []), Tup('T1', 0, ['"aug"'])] }, note: 'Cada experimento tiene exactamente lo que se le dio.', noteEn: "Each experiment has precisely the value it was given." },
  ],
};

const OPTIONS: { value: Mode; label: string }[] = [
  { value: 'clase', label: '`tags=[]`' },
  { value: 'factory', label: '`default_factory`' },
  { value: 'frozen', label: '`frozen`' },
  { value: 'tupla', label: '`frozen` + tupla' },
];

const NAME_C = 'var(--ink-2)';
const TAG_C = 'var(--viz-1)';
const SHARED = 'var(--viz-8)';
const FRESH = 'var(--viz-3)';

/**
 * Interactivo 3 de m00-l03: el valor por defecto compartido.
 * Un diagrama de nombres, objetos y referencias (al estilo de Python Tutor) recorre paso a paso el mismo guion con
 * cuatro definiciones de Config: clase con tags=[] (la lista se crea al ejecutar def y la comparten todas las
 * instancias), dataclass con default_factory (una lista por instancia), frozen (impide reasignar campos, pero la
 * lista sigue siendo mutable) y frozen con tupla (inmutable de verdad; se "modifica" con replace).
 */
export default function MutableDefaultTrap({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('clase');
  const steps = SCRIPTS[mode];
  const stepper = useStepper(steps.length, { interval: 1300, startAtEnd: true });
  const s = Math.min(stepper.step, steps.length - 1);
  const st = steps[s];
  // lienzo de ancho fijo (viewBox) que escala con el contenedor: 340 unidades en móvil, 620 en escritorio
  const narrow = useNarrow();
  const width = narrow ? 340 : 620;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(Math.min(stepper.step, SCRIPTS[mode].length - 1));
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps


  // columnas: nombres | objetos Config | contenedores
  const colName = narrow ? 8 : 16;
  const nameW = narrow ? 40 : 64;
  const cfgW = narrow ? 112 : 140;
  const cfgH = 58;
  const colCfg = r2(Math.max(colName + nameW + 26, width * 0.24));
  const contW = narrow ? 92 : 128;
  const colCont = r2(Math.min(width - contW - 8, colCfg + cfgW + Math.max(40, width * 0.12)));
  const rowY = (row: number) => 22 + row * 82;
  const H = rowY(2) + cfgH + 26;

  const heap = st.heap;
  const objs = new Map(heap.objs.map((o) => [o.id, o]));
  const refCount = (id: string) => heap.objs.filter((o) => o.kind === 'config' && !o.garbage && o.tags === id).length + (heap.defaults === id ? 1 : 0);
  const contY = (o: Obj) => r2(rowY(o.row) + cfgH / 2 - 17);

  const lists = heap.objs.filter((o) => o.kind !== 'config' && !o.garbage);
  const liveCfg = heap.objs.filter((o) => o.kind === 'config' && !o.garbage);
  const shared = mode === 'clase' && heap.a && heap.b;

  const curve = (x1: number, y1: number, x2: number, y2: number) => {
    const mx = (x1 + x2) / 2;
    return `M${r2(x1)},${r2(y1)} C${r2(mx)},${r2(y1)} ${r2(mx)},${r2(y2)} ${r2(x2)},${r2(y2)}`;
  };

  const code: CodeLine[] = [
    ...CLASS_CODE[mode].map((t) => ({ text: t, dim: s > 0 })),
    { text: '' },
    ...steps.slice(1).map((x, i) => ({
      text: x.code,
      tint: i + 1 === s ? (x.err ? 'var(--status-critical)' : 'var(--accent)') : undefined,
      bar: i + 1 === s ? (x.err ? 'var(--status-critical)' : 'var(--accent)') : undefined,
      dim: i + 1 > s,
    })),
  ];
  const outputs = steps.slice(1, s + 1).filter((x) => x.out);

  const tr = (x: number, y: number): CSSProperties => ({ transform: `translate(${r2(x)}px, ${r2(y)}px)`, transition: 'transform 380ms ease, opacity 380ms ease' });

  return (
    <Widget locale={locale}
      hint={en ? "Choose a `Config` definition and step through the code. Compare the arrows from `tags`." : "Elige una definición de `Config` y avanza paso a paso. Compara las flechas de `tags`."}
      onReset={() => {
        setMode('clase');
        stepper.setPlaying(false);
        stepper.setStep(SCRIPTS.clase.length - 1);
      }}
      controls={
        <>
          <Segmented label={en ? "`Config` definition" : "Definición de `Config`"} value={mode} onChange={setMode} options={OPTIONS.map((option) => en && option.value === 'tupla' ? { ...option, label: '`frozen` + tuple' } : option)} />
          <Readout label={en ? "Live containers for `tags`" : "Contenedores vivos para `tags`"} value={String(lists.length)} emphasis />
          <Readout label={en ? "Live `Config` objects" : "Objetos `Config` vivos"} value={String(liveCfg.length)} />
          <Readout
            label={en ? "Do they share `tags`?" : "¿Comparten `tags`?"}
            value={heap.a && heap.b ? (objs.get(heap.a)?.tags === objs.get(heap.b)?.tags ? (en ? "yes" : "sí") : 'no') : (en ? "(b is missing)" : "(falta b)")}
            color={heap.a && heap.b ? (objs.get(heap.a)?.tags === objs.get(heap.b)?.tags ? (mode === 'clase' ? SHARED : FRESH) : FRESH) : undefined}
          />
        </>
      }
      readouts={
        <Callout tone={st.err ? 'good' : shared ? 'warn' : 'info'}>
          <RichText text={en ? st.noteEn : st.note} />
        </Callout>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', minWidth: 0 }}>
        <CodeView lines={code} fontSize={narrow ? '0.7rem' : '0.78rem'} />
        <div style={{ width: '100%', minWidth: 0, border: '1px solid var(--line)', borderRadius: 'var(--r-md)', background: 'var(--surface)' }}>
          <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "Names, objects, and references in memory" : "Nombres, objetos y referencias en memoria"}>
            <defs>
              {[
                ['n', NAME_C],
                ['t', TAG_C],
                ['s', SHARED],
              ].map(([k, c]) => (
                <marker key={k} id={`${uid}${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M0,0 L10,5 L0,10 z" fill={c} />
                </marker>
              ))}
            </defs>
            <text x={colName} y={12} fontSize={11} fill="var(--ink-3)">
              {en ? 'names' : 'nombres'}
            </text>
            <text x={colCfg} y={12} fontSize={11} fill="var(--ink-3)">
              {en ? 'objects' : 'objetos'}
            </text>
            {/* nombres */}
            {(['a', 'b'] as const).map((nm, i) => {
              const target = heap[nm];
              const y = rowY(i === 0 ? 0 : 2) + 20;
              const o = target ? objs.get(target) : undefined;
              return (
                <g key={nm} opacity={target ? 1 : 0.25}>
                  <rect x={colName} y={y - 13} width={nameW} height={24} rx={5} fill="var(--surface-2)" stroke="var(--line-strong)" />
                  <text x={colName + 9} y={y + 4} fontFamily="var(--font-mono)" fontSize={13} fill="var(--ink)">
                    {nm}
                  </text>
                  <circle cx={colName + nameW - 10} cy={y - 1} r={3} fill={NAME_C} />
                  {o && <path d={curve(colName + nameW - 10, y - 1, colCfg - 2, rowY(o.row) + 14)} fill="none" stroke={NAME_C} strokeWidth={1.5} markerEnd={`url(#${uid}n)`} style={{ transition: 'd 380ms ease' }} />}
                </g>
              );
            })}
            {heap.defaults && (
              <g>
                <text x={colName} y={rowY(1) + 18} fontFamily="var(--font-mono)" fontSize={narrow ? 9.5 : 11} fill="var(--ink-2)">
                  {narrow ? '__defaults__' : 'Config.__init__'}
                </text>
                {!narrow && (
                  <text x={colName} y={rowY(1) + 32} fontFamily="var(--font-mono)" fontSize={11} fill="var(--ink-2)">
                    .__defaults__
                  </text>
                )}
                <path
                  d={curve(colName + (narrow ? 72 : 96), rowY(1) + 24, colCont - 2, contY(objs.get(heap.defaults)!) + 17)}
                  fill="none"
                  stroke={SHARED}
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  markerEnd={`url(#${uid}s)`}
                />
              </g>
            )}
            {/* flechas tags → contenedor */}
            {heap.objs
              .filter((o) => o.kind === 'config' && o.tags && objs.get(o.tags!))
              .map((o) => {
                const t = objs.get(o.tags!)!;
                const sh = refCount(t.id) > 1 && t.kind === 'list';
                const c = sh ? SHARED : TAG_C;
                return (
                  <path
                    key={`t${o.id}`}
                    d={curve(colCfg + cfgW - 12, rowY(o.row) + 49, colCont - 2, contY(t) + 17)}
                    fill="none"
                    stroke={c}
                    strokeWidth={sh ? 2.2 : 1.5}
                    opacity={o.garbage ? 0.3 : 1}
                    markerEnd={`url(#${uid}${sh ? 's' : 't'})`}
                  />
                );
              })}
            {/* objetos Config */}
            {heap.objs
              .filter((o) => o.kind === 'config')
              .map((o) => (
                <g key={o.id} style={{ ...tr(colCfg, rowY(o.row)), opacity: o.garbage ? 0.35 : 1 }}>
                  <rect width={cfgW} height={cfgH} rx={7} fill="var(--surface-2)" stroke={o.garbage ? 'var(--ink-3)' : 'var(--line-strong)'} strokeDasharray={o.garbage ? '4 3' : undefined} />
                  <text x={9} y={17} fontSize={11.5} fontWeight={650} fill="var(--syn-type)" fontFamily="var(--font-mono)">
                    Config
                  </text>
                  {o.garbage && (
                    <text x={cfgW - 8} y={17} fontSize={10} textAnchor="end" fill="var(--ink-3)">
                      sin referencias
                    </text>
                  )}
                  <line x1={0} x2={cfgW} y1={24} y2={24} stroke="var(--line)" />
                  <text x={9} y={39} fontSize={11.5} fontFamily="var(--font-mono)" fill="var(--ink-2)">
                    lr
                  </text>
                  <text x={cfgW - 10} y={39} fontSize={11.5} fontFamily="var(--font-mono)" fill="var(--syn-number)" textAnchor="end">
                    {o.lr}
                  </text>
                  <text x={9} y={53} fontSize={11.5} fontFamily="var(--font-mono)" fill="var(--ink-2)">
                    tags
                  </text>
                  <circle cx={cfgW - 12} cy={49} r={3.2} fill={TAG_C} />
                </g>
              ))}
            {/* contenedores */}
            {heap.objs
              .filter((o) => o.kind !== 'config')
              .map((o) => {
                const sh = o.kind === 'list' && refCount(o.id) > 1;
                const stroke = sh ? SHARED : o.kind === 'tuple' ? 'var(--viz-7)' : TAG_C;
                const cellW = narrow ? 40 : 48;
                const w = Math.max(contW, 40 + o.items!.length * cellW);
                return (
                  <g key={o.id} style={{ ...tr(colCont, contY(o)), opacity: o.garbage ? 0.35 : 1 }}>
                    <text x={0} y={-5} fontSize={10.5} fill="var(--ink-3)" fontFamily="var(--font-mono)">
                      {sh && narrow ? (en ? "shared list" : "list compartida") : o.kind === 'list' ? 'list' : 'tuple'}
                      {sh && !narrow ? (en ? "  (shared)" : "  (compartida)") : ''}
                    </text>
                    <rect width={w} height={34} rx={6} fill={`color-mix(in srgb, ${stroke} 10%, var(--surface))`} stroke={stroke} strokeWidth={sh ? 2 : 1.3} />
                    {o.items!.length === 0 ? (
                      <text x={12} y={22} fontSize={12} fontFamily="var(--font-mono)" fill="var(--ink-3)">
                        {o.kind === 'list' ? (en ? "[ ]  empty" : "[ ]  vacía") : (en ? "( )  empty" : "( )  vacía")}
                      </text>
                    ) : (
                      o.items!.map((it, k) => (
                        <g key={k}>
                          <rect x={8 + k * cellW} y={6} width={cellW - 4} height={22} rx={4} fill="var(--surface-2)" stroke="var(--line)" />
                          <text x={8 + k * cellW + (cellW - 4) / 2} y={21} fontSize={11.5} textAnchor="middle" fontFamily="var(--font-mono)" fill="var(--syn-string)">
                            {it}
                          </text>
                        </g>
                      ))
                    )}
                  </g>
                );
              })}
          </svg>
        </div>
        <div
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: narrow ? '0.72rem' : '0.78rem',
            background: 'var(--surface-sunken)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--r-md)',
            padding: '0.4rem 0.7rem',
            minHeight: '2.2em',
            overflowX: 'auto',
          }}
          aria-live="polite"
        >
          <div style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-sans)', fontSize: '0.85em', marginBottom: '0.15rem' }}>{en ? 'output' : 'salida'}</div>
          {outputs.length === 0 ? (
            <span style={{ color: 'var(--ink-3)' }}>…</span>
          ) : (
            outputs.map((o, i) => (
              <div key={i} style={{ color: o.err ? 'var(--status-critical)' : 'var(--ink)', whiteSpace: 'pre' }}>
                {o.out}
              </div>
            ))
          )}
        </div>
        <Player locale={locale} stepper={stepper} label={(k) => (k === 0 ? (en ? "definition" : "definición") : (en ? `line ${k} of ${steps.length - 1}` : `línea ${k} de ${steps.length - 1}`))} />
      </div>
    </Widget>
  );
}
