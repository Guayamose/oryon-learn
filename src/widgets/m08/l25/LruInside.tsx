import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, Player, useStepper, useWidth, ControlGroup } from '@/widgets/kit';
import { lruFrames, px, type LruFrame } from './lib';

/*
  Interactivo 3 de m08-l25: la caché LRU por dentro.
  Pregunta: ¿cómo se consigue que cada acceso a una caché LRU cueste O(1), sin recorrer nada?
  Arriba, la tabla hash (8 cubetas; la clave X va a la cubeta código(X) mod 8) con un puntero de cada clave a su nodo.
  Abajo, la lista doblemente enlazada con centinelas: de la cabeza (más reciente) a la cola (menos reciente). Cada acceso
  se descompone en micro-pasos: consulta a la tabla, desenganchar (2 punteros), enganchar en la cabeza (4 punteros) y, si
  la caché está llena, desalojar el nodo anterior a la cola y borrar su clave. Las lecturas cuentan punteros y consultas
  (siempre las mismas) y lo que recorrería un list.remove sobre una lista de Python (crece con k).
*/

const C_NODE = 'var(--viz-1)';
const C_FOCUS = 'var(--viz-2)';
const C_EVICT = 'var(--viz-8)';
const C_HASH = 'var(--viz-7)';
const KEYS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const SCRIPT = ['A', 'B', 'C', 'D', 'A', 'E', 'C', 'F', 'B'];
const NB = 8;
const bucketOf = (key: string) => key.charCodeAt(0) % NB;

const txt = { fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' as const };

export default function LruInside({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [cap, setCap] = useState(4);
  const [ops, setOps] = useState<string[]>(SCRIPT);
  const [ref, W] = useWidth<HTMLDivElement>(560, 280);

  const frames = useMemo(() => lruFrames(ops, cap), [ops, cap]);
  const stepper = useStepper(frames.length, { interval: 900 });
  // estado de partida: el primer desalojo
  const firstEvict = Math.max(0, frames.findIndex((f) => f.kind === 'evict-unlink'));
  const [pending, setPending] = useState<number | null>(null);
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(pending ?? firstEvict);
    if (pending !== null) {
      stepper.setPlaying(true);
      setPending(null);
    }
  }, [frames]); // eslint-disable-line react-hooks/exhaustive-deps

  const f: LruFrame = frames[Math.min(stepper.step, frames.length - 1)];
  const opFrames = frames.filter((g) => g.op === f.op);
  const sub = opFrames.indexOf(f) + 1;
  const done = frames.slice(0, stepper.step + 1);
  const hits = new Set(done.filter((g) => g.hit).map((g) => g.op)).size;
  const misses = new Set(done.filter((g) => !g.hit).map((g) => g.op)).size;

  const access = (key: string) => {
    const startIdx = frames.length;
    setPending(startIdx);
    setOps([...ops, key]);
  };

  // ---------- geometría ----------
  const narrow = W < 460;
  const slots = cap + 2;
  const gap = narrow ? 8 : 14;
  const nodeW = Math.min(58, (W - 8 - gap * (slots - 1)) / slots);
  const nodeH = narrow ? 34 : 40;
  const x0 = (W - (slots * nodeW + (slots - 1) * gap)) / 2;
  const nx = (i: number) => x0 + i * (nodeW + gap);
  const bW = Math.min(52, (W - 8 - 4 * (NB - 1)) / NB);
  const bx0 = (W - (NB * bW + 4 * (NB - 1))) / 2;
  const bx = (b: number) => bx0 + b * (bW + 4);
  const yB = 22;
  const bH = 28;
  const yL = yB + bH + (narrow ? 92 : 124);
  const H = yL + nodeH + 50;

  const listPos = new Map(f.list.map((k, i) => [k, i + 1]));
  const focusPos = f.focus && listPos.has(f.focus) ? listPos.get(f.focus)! : null;
  const isEvictFrame = f.kind === 'evict-unlink';
  // el nodo desalojado (o el que se desengancha en un acierto) se dibuja suelto, encima del hueco que deja en la lista
  const evX = nx(f.list.length + 1);
  const evY = yL - nodeH - 14;
  const unlinkPos = f.kind === 'unlink' && f.focus ? opFrames[0].list.indexOf(f.focus) + 1 : null;
  const bridgeB = unlinkPos !== null ? (unlinkPos > f.list.length ? slots - 1 : unlinkPos) : null;
  const floatKey = isEvictFrame ? f.evicted : unlinkPos !== null ? f.focus : null;
  const floatX = isEvictFrame ? evX : unlinkPos !== null && bridgeB !== null ? (nx(unlinkPos - 1) + nx(bridgeB)) / 2 : 0;
  const floatColor = isEvictFrame ? C_EVICT : C_FOCUS;

  const kindLabel: Record<LruFrame['kind'], string> = {
    'lookup-hit': 'consulta (acierto)',
    'lookup-miss': 'consulta (fallo)',
    unlink: 'desenganchar',
    'link-front': 'enganchar en cabeza',
    'evict-unlink': 'desalojar la cola',
    'hash-del': 'borrar de la tabla',
    'hash-ins': 'insertar en la tabla',
    done: 'nada que mover',
  };
  const kindEn: Record<LruFrame['kind'], string> = { 'lookup-hit': 'lookup (hit)', 'lookup-miss': 'lookup (miss)', unlink: 'unlink', 'link-front': 'link at head', 'evict-unlink': 'evict tail', 'hash-del': 'remove from table', 'hash-ins': 'insert into table', done: 'nothing to move' };
  const textEn: Record<LruFrame['kind'], string> = {
    'lookup-hit': `Access ${f.key}: the hash table returns its node pointer in O(1). This is a hit.`,
    'lookup-miss': `Access ${f.key}: the hash table does not contain it. This is a miss and it must be fetched.`,
    unlink: `Unlink node ${f.key}: its predecessor points to its successor and vice versa. Two pointers, without traversing the list.`,
    'link-front': f.hit ? `Link ${f.key} after the head sentinel: four pointers. It is now most recent.` : `Create node ${f.key} and link it at the head: four pointers.`,
    'evict-unlink': `The cache is full: node ${f.evicted} before the tail sentinel is least recent. Unlink it (two pointers).`,
    'hash-del': `Remove key ${f.evicted} from the hash table in O(1). This is why each node stores its key.`,
    'hash-ins': `Insert ${f.key} → node in the hash table. Access finished with a fixed number of operations.`,
    done: `${f.key} is already at the head: nothing needs moving.`,
  };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setCap(4);
        setPending(null);
        setOps(SCRIPT);
      }}
      hint={en ? 'Advance one micro-step at a time. Then click a letter to access that key: rewritten pointers and table lookups do not depend on cache size.' : 'Avanza micro-paso a micro-paso. Después pulsa una letra para acceder a esa clave: los punteros reescritos y las consultas a la tabla no dependen del tamaño de la caché.'}
      controls={
        <>
          <Slider label={en ? 'Capacity $k$' : 'Capacidad $k$'} value={cap} min={3} max={6} step={1} onChange={(v) => { setPending(null); setCap(v); }} format={(v) => String(v)} />
          <ControlGroup title={en ? 'Access a key' : 'Acceder a una clave'}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '0.35rem' }}>
              {KEYS.map((key) => (
                <Button key={key} onClick={() => access(key)}>
                  {key}
                </Button>
              ))}
            </div>
          </ControlGroup>
          <Button onClick={() => { setPending(null); setOps(SCRIPT); }}>{en ? 'Return to script' : 'Volver al guion'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Access' : 'Acceso'} value={`${f.op + 1}: ${f.key}, ${f.hit ? (en ? 'hit' : 'acierto') : (en ? 'miss' : 'fallo')}`} color={f.hit ? 'var(--viz-3)' : C_EVICT} emphasis />
          <Readout label={en ? 'Micro-step' : 'Micro-paso'} value={`${sub} ${en ? 'of' : 'de'} ${opFrames.length}`} />
          <Readout label={en ? 'Pointers rewritten (step / access)' : 'Punteros reescritos (paso / acceso)'} value={`${f.ptrs} / ${f.ptrsOp}`} color={C_FOCUS} />
          <Readout label={en ? 'Hash table operations' : 'Operaciones de la tabla hash'} value={String(f.hashOps)} color={C_HASH} />
          <Readout label={en ? 'list.remove would traverse' : 'list.remove recorrería'} value={f.hit ? `${f.scan} ${en ? 'of' : 'de'} ${opFrames[0].list.length}` : (en ? '· (miss)' : '· (fallo)')} />
          <Readout label={en ? 'Hits / misses' : 'Aciertos / fallos'} value={`${hits} / ${misses}`} />
          <Callout tone={f.kind === 'evict-unlink' || f.kind === 'hash-del' ? 'warn' : f.hit ? 'good' : 'info'}>
            <RichText text={en ? textEn[f.kind] : f.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? 'Hash table and doubly linked list of an LRU cache' : 'Tabla hash y lista doblemente enlazada de una caché LRU'} style={{ display: 'block', maxWidth: '100%' }}>
          <defs>
            <marker id="lru-arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L8,4 L0,8 z" fill="var(--ink-3)" />
            </marker>
            <marker id="lru-arr-f" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L8,4 L0,8 z" fill={C_FOCUS} />
            </marker>
          </defs>
          <text x={4} y={12} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
            {en ? (narrow ? 'Hash table (bucket = code mod 8)' : 'Hash table: key X goes to bucket code(X) mod 8') : (narrow ? 'Tabla hash (cubeta = código mod 8)' : 'Tabla hash: la clave X va a la cubeta código(X) mod 8')}
          </text>
          {/* cubetas */}
          {Array.from({ length: NB }, (_, b) => {
            const key = f.table.find((k) => bucketOf(k) === b) ?? null;
            const hot = key !== null && key === f.focus && (f.kind === 'lookup-hit' || f.kind === 'hash-ins');
            const gone = f.kind === 'hash-del' && f.evicted !== null && bucketOf(f.evicted) === b;
            const probe = (f.kind === 'lookup-miss' || f.kind === 'lookup-hit') && bucketOf(f.key) === b;
            return (
              <g key={b}>
                <rect x={px(bx(b))} y={yB} width={px(bW)} height={bH} rx={4} fill={hot ? `color-mix(in srgb, ${C_HASH} 26%, var(--viz-surface))` : 'var(--surface-2)'} stroke={probe || hot || gone ? C_HASH : 'var(--line)'} strokeWidth={probe || hot || gone ? 2 : 1} />
                <text x={px(bx(b) + bW / 2)} y={px(yB + bH + 11)} textAnchor="middle" style={{ ...txt, fontSize: 9, fill: 'var(--ink-3)' }}>
                  {b}
                </text>
                {key && (
                  <text x={px(bx(b) + bW / 2)} y={px(yB + 18)} textAnchor="middle" style={{ ...txt, fontSize: 12.5, fontWeight: 700, fill: 'var(--ink)', fontFamily: 'var(--font-mono)' }}>
                    {key}
                  </text>
                )}
                {gone && (
                  <text x={px(bx(b) + bW / 2)} y={px(yB + 18)} textAnchor="middle" style={{ ...txt, fontSize: 12.5, fontWeight: 700, fill: C_EVICT, fontFamily: 'var(--font-mono)', textDecoration: 'line-through' }}>
                    {f.evicted}
                  </text>
                )}
              </g>
            );
          })}
          {/* punteros de la tabla a los nodos */}
          {f.table.map((key) => {
            const pos = listPos.get(key);
            const xN = pos !== undefined ? nx(pos) + nodeW / 2 : floatKey !== null && key === floatKey ? floatX + nodeW / 2 : null;
            if (xN === null) return null;
            const b = bucketOf(key);
            const xB = bx(b) + bW / 2;
            const y1 = yB + bH + 14;
            const y2 = pos === undefined ? evY - 4 : yL - 4;
            const hot = key === f.focus || pos === undefined;
            return (
              <path key={key} d={`M ${px(xB)} ${px(y1)} C ${px(xB)} ${px((y1 + y2) / 2)}, ${px(xN)} ${px((y1 + y2) / 2)}, ${px(xN)} ${px(y2)}`} fill="none" stroke={hot ? C_FOCUS : C_HASH} strokeWidth={hot ? 2 : 1.1} opacity={hot ? 0.95 : 0.4} markerEnd={hot ? 'url(#lru-arr-f)' : 'url(#lru-arr)'} />
            );
          })}
          {/* lista doblemente enlazada */}
          {Array.from({ length: slots }, (_, i) => {
            const sentinel = i === 0 || i === slots - 1;
            const key = sentinel ? null : f.list[i - 1] ?? null;
            if (!sentinel && key === null) return null;
            const isFocus = focusPos === i && f.kind !== 'lookup-miss';
            const fill = sentinel ? 'var(--surface-3)' : isFocus ? `color-mix(in srgb, ${C_FOCUS} 30%, var(--viz-surface))` : `color-mix(in srgb, ${C_NODE} 14%, var(--viz-surface))`;
            return (
              <g key={i}>
                <rect x={px(nx(i))} y={yL} width={px(nodeW)} height={nodeH} rx={6} fill={fill} stroke={sentinel ? 'var(--line-strong)' : isFocus ? C_FOCUS : C_NODE} strokeWidth={isFocus ? 2.4 : 1.2} />
                <text x={px(nx(i) + nodeW / 2)} y={px(yL + (sentinel ? 21 : 22))} textAnchor="middle" style={{ ...txt, fontSize: sentinel ? 9 : 13.5, fontWeight: 700, fill: sentinel ? 'var(--ink-3)' : 'var(--ink)', fontFamily: sentinel ? 'var(--font-sans)' : 'var(--font-mono)' }}>
                  {sentinel ? (i === 0 ? (en ? 'head' : narrow ? 'cab.' : 'cabeza') : (en ? 'tail' : 'cola')) : key}
                </text>
              </g>
            );
          })}
          {/* enlaces entre nodos consecutivos (incluidos los centinelas) */}
          {Array.from({ length: f.list.length + 1 }, (_, j) => {
            const a = j;
            const b = j === f.list.length ? slots - 1 : j + 1;
            const xa = nx(a) + nodeW;
            const xb = nx(b);
            const touched = focusPos !== null && (a === focusPos || b === focusPos) && (f.kind === 'link-front' || f.kind === 'unlink');
            const tailTouched = isEvictFrame && b === slots - 1;
            // al desenganchar en un acierto, el anterior y el siguiente del nodo pasan a apuntarse entre sí
            const bridged = unlinkPos !== null && a === unlinkPos - 1;
            const hot = touched || tailTouched || bridged;
            const col = hot ? C_FOCUS : 'var(--ink-3)';
            return (
              <g key={j}>
                <line x1={px(xa + 1)} x2={px(xb - 2)} y1={px(yL + 11)} y2={px(yL + 11)} stroke={col} strokeWidth={hot ? 2 : 1.1} markerEnd={hot ? 'url(#lru-arr-f)' : 'url(#lru-arr)'} />
                <line x1={px(xb - 1)} x2={px(xa + 2)} y1={px(yL + 23)} y2={px(yL + 23)} stroke={col} strokeWidth={hot ? 2 : 1.1} markerEnd={hot ? 'url(#lru-arr-f)' : 'url(#lru-arr)'} />
              </g>
            );
          })}
          {/* nodo desalojado */}
          {floatKey && (
            <g>
              <rect x={px(floatX)} y={px(evY)} width={px(nodeW)} height={nodeH} rx={6} fill={`color-mix(in srgb, ${floatColor} 18%, var(--viz-surface))`} stroke={floatColor} strokeWidth={1.6} strokeDasharray="4 3" />
              <text x={px(floatX + nodeW / 2)} y={px(evY + nodeH / 2 + 5)} textAnchor="middle" style={{ ...txt, fontSize: 13.5, fontWeight: 700, fill: floatColor, fontFamily: 'var(--font-mono)' }}>
                {floatKey}
              </text>
              <text x={px(isEvictFrame ? floatX + nodeW + 4 : floatX - 4)} y={px(evY + nodeH / 2 + 4)} textAnchor={isEvictFrame ? 'start' : 'end'} style={{ ...txt, fill: floatColor, fontWeight: 600 }}>
                {narrow ? '' : isEvictFrame ? (en ? 'evicted' : 'sale') : (en ? 'unlinked' : 'suelto')}
              </text>
            </g>
          )}
          <text x={px(nx(0))} y={px(H - 6)} style={{ ...txt, fill: 'var(--ink-3)' }}>
            {en ? 'most recent' : 'más reciente'}
          </text>
          <text x={px(W / 2)} y={px(yL + nodeH + 20)} textAnchor="middle" style={{ ...txt, fontSize: 11.5, fill: C_FOCUS, fontWeight: 700 }}>
            {en ? `${f.key}: step ${sub} of ${opFrames.length}, ${kindEn[f.kind]}` : `${f.key}: paso ${sub} de ${opFrames.length}, ${kindLabel[f.kind]}`}
          </text>
          <text x={px(nx(slots - 1) + nodeW)} y={px(H - 6)} textAnchor="end" style={{ ...txt, fill: 'var(--ink-3)' }}>
            {en ? 'least recent' : 'menos reciente'}
          </text>
        </svg>
        <div style={{ margin: '0.15rem 0 0 0.25rem' }}>
          <Player locale={locale} stepper={stepper} label={(q) => en ? `access ${frames[Math.min(q, frames.length - 1)].op + 1} of ${ops.length}` : `acceso ${frames[Math.min(q, frames.length - 1)].op + 1} de ${ops.length}`} />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', margin: '0.35rem 0.25rem 0' }} aria-label={en ? 'Access sequence' : 'Secuencia de accesos'}>
          {ops.map((key, i) => (
            <span key={i} style={{ font: '600 0.78rem var(--font-mono)', padding: '0.05rem 0.4rem', borderRadius: 4, background: i === f.op ? `color-mix(in srgb, ${C_FOCUS} 28%, var(--surface))` : 'var(--surface-2)', color: i <= f.op ? 'var(--ink)' : 'var(--ink-3)', border: '1px solid var(--line)' }}>
              {key}
            </span>
          ))}
        </div>
      </div>
    </Widget>
  );
}
