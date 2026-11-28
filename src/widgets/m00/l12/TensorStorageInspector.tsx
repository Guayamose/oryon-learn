import { useMemo, useState } from 'react';
import { Widget, ControlGroup, Segmented, Select, Button, Readout, Callout, Legend, Tex, RichText } from '@/widgets/kit';
import {
  type Meta,
  prod,
  tup,
  int,
  r2,
  cStride,
  isContiguous,
  viewStride,
  viewBlocker,
  addresses,
  internalOverlapYes,
  factorizations,
  useWidth,
} from './lib';

/**
 * Interactivo 1 de m00-l12: una familia de tensores que comparten (o no) storage.
 * Cada operación crea un tensor derivado del seleccionado con los metadatos que daría PyTorch 2.11
 * (view usa la traducción literal de computeStride; clone conserva strides si el tensor es denso).
 * Los in-place escriben en el storage y se ve qué otros tensores cambian.
 */

type Kind = 'torch' | 'numpy';
type Device = 'cpu' | 'cuda';
interface Cell {
  v: number; // valor
  o: number; // posición de origen en el storage de x (para el color)
}
interface Storage {
  cells: Cell[];
  owner: string;
  version: number;
}
interface TNode {
  id: number;
  name: string;
  expr: string;
  kind: Kind;
  meta: Meta;
  storage: number;
}
interface Msg {
  tone: 'info' | 'good' | 'warn';
  text: string;
}
interface State {
  device: Device;
  nodes: TNode[];
  storages: Storage[];
  sel: number;
  msg: Msg | null;
  written: { storage: number; cells: number[]; nodes: number[] } | null;
}

const NAMES = ['x', 'y', 'z', 'w', 'u', 'v', 'p', 'q'];
const MAX_NODES = 8;
const MAX_NUMEL = 36;
const ROW_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)'];
const STORAGE_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-4)', 'var(--viz-6)', 'var(--viz-8)', 'var(--viz-5)'];
const ERR_VIEW =
  "`RuntimeError: view size is not compatible with input tensor's size and stride (at least one dimension spans across two contiguous subspaces). Use .reshape(...) instead.`";
const ERR_OVERLAP =
  '`RuntimeError: unsupported operation: more than one element of the written-to tensor refers to a single memory location. Please clone() the tensor before performing the operation.`';
const ERR_NUMPY_CUDA = "`TypeError: can't convert cuda:0 device type tensor to numpy. Use Tensor.cpu() to copy the tensor to host memory first.`";

function initial(device: Device, en = false): State {
  const cells = Array.from({ length: 12 }, (_, k) => ({ v: k, o: k }));
  const x: TNode = { id: 0, name: 'x', expr: device === 'cpu' ? 'torch.arange(12.).reshape(3, 4)' : 'torch.arange(12., device="cuda").reshape(3, 4)', kind: 'torch', meta: { shape: [3, 4], stride: [4, 1], offset: 0 }, storage: 0 };
  const y: TNode = { id: 1, name: 'y', expr: 'x.t()', kind: 'torch', meta: { shape: [4, 3], stride: [1, 4], offset: 0 }, storage: 0 };
  return {
    device,
    nodes: [x, y],
    storages: [{ cells, owner: 'x', version: 0 }],
    sel: 1,
    msg: { tone: 'info', text: en ? '`y = x.t()` is a view: the same 12-element storage read with strides $(1, 4)$, no longer in C order. Try `view(12)` on `y`, then `reshape(12)`.' : '`y = x.t()` es una vista: el mismo storage de 12 elementos leído con strides $(1, 4)$, que ya no son los de orden C. Prueba `view(12)` sobre `y`, y después `reshape(12)`.' },
    written: null,
  };
}

/** clone() con memory_format=preserve_format: conserva strides si el tensor es denso y sin solapes */
function denseStrides(m: Meta): boolean {
  const dims = m.shape.map((n, k) => ({ n, s: m.stride[k] })).filter((d) => d.n !== 1);
  dims.sort((a, b) => a.s - b.s);
  let z = 1;
  for (const d of dims) {
    if (d.s !== z) return false;
    z *= d.n;
  }
  return true;
}

/** copia los valores de `m` sobre `src` a un storage nuevo con los strides dados (offset 0) */
function materialize(m: Meta, src: Storage, stride: number[], owner: string): Storage {
  const n = prod(m.shape);
  const cells: Cell[] = new Array(n);
  for (const e of addresses(m)) {
    const a = e.idx.reduce((s, i, k) => s + i * stride[k], 0);
    cells[a] = { ...src.cells[e.addr] };
  }
  return { cells, owner, version: 0 };
}

const fmtStride = (s: number[]) => tup(s);

export default function TensorStorageInspector({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [st, setSt] = useState<State>(() => initial('cpu', en));
  const [hover, setHover] = useState<number | null>(2);
  const [wrapRef, W] = useWidth<HTMLDivElement>(640);

  const node = st.nodes.find((n) => n.id === st.sel) ?? st.nodes[0];
  const m = node.meta;
  const storage = st.storages[node.storage];
  const numel = prod(m.shape);
  const els = useMemo(() => addresses(m), [m]);
  const full = st.nodes.length >= MAX_NODES;
  const isNp = node.kind === 'numpy';
  const elSize = 4; // float32

  /* ----------------------------- operaciones ----------------------------- */
  const addNode = (s: State, meta: Meta, exprSuffix: string, storageIdx: number, kind: Kind = 'torch'): State => {
    const id = Math.max(...s.nodes.map((n) => n.id)) + 1;
    const name = NAMES[s.nodes.length] ?? `t${id}`;
    const nn: TNode = { id, name, expr: `${node.name}${exprSuffix}`, kind, meta, storage: storageIdx };
    return { ...s, nodes: [...s.nodes, nn], sel: id, written: null };
  };

  const apply = (op: string, arg?: number[]) => {
    setHover(0);
    setSt((s) => {
      const sh = [...m.shape];
      const sd = [...m.stride];
      const name = NAMES[s.nodes.length] ?? 't';
      const say = (tone: Msg['tone'], text: string): Msg => ({ tone, text });
      if (op === 'T') {
        [sh[0], sh[1]] = [sh[1], sh[0]];
        [sd[0], sd[1]] = [sd[1], sd[0]];
        const r = addNode(s, { shape: sh, stride: sd, offset: m.offset }, '.transpose(0, 1)', node.storage);
        return { ...r, msg: say('info', en ? `\`transpose(0, 1)\` swaps sizes and strides of axes 0 and 1: a view, nothing moves. Strides ${fmtStride(sd)}; contiguous? ${isContiguous({ shape: sh, stride: sd, offset: 0 }) ? 'yes' : 'no'}.` : `\`transpose(0, 1)\` intercambia tamaños y strides de los ejes 0 y 1: vista, nada se mueve. Strides ${fmtStride(sd)}; ¿contiguo? ${isContiguous({ shape: sh, stride: sd, offset: 0 }) ? 'sí' : 'no'}.`) };
      }
      if (op === 'slice') {
        const k = sh.length - 1;
        sh[k] -= 1;
        const nm = { shape: sh, stride: sd, offset: m.offset + sd[k] };
        const r = addNode(s, nm, '[..., 1:]', node.storage);
        const tail = isContiguous(nm)
          ? (en ? 'It remains contiguous: the slice only shifts the start.' : 'Sigue siendo contiguo: el recorte solo desplaza el principio.')
          : isContiguous(m)
            ? (en ? 'A gap remains between rows, so it is no longer contiguous.' : 'Entre filas queda un hueco, así que deja de ser contiguo.')
            : (en ? 'It was noncontiguous and remains so.' : 'No era contiguo y sigue sin serlo.');
        return { ...r, msg: say('info', en ? `\`[..., 1:]\` adds one last-axis stride to \`storage_offset\` (now ${m.offset + sd[k]}) and shortens that axis: a view. ${tail}` : `\`[..., 1:]\` suma un stride del último eje al \`storage_offset\` (ahora ${m.offset + sd[k]}) y acorta ese eje: vista. ${tail}`) };
      }
      if (op === 'step') {
        sh[0] = Math.ceil(sh[0] / 2);
        sd[0] *= 2;
        const r = addNode(s, { shape: sh, stride: sd, offset: m.offset }, '[::2]', node.storage);
        return { ...r, msg: say('info', en ? `\`[::2]\` doubles the stride of axis 0 (now ${sd[0]}): a view skipping every other row.` : `\`[::2]\` duplica el stride del eje 0 (ahora ${sd[0]}): vista que se salta una de cada dos filas.`) };
      }
      if (op === 'select') {
        const r = addNode(s, { shape: sh.slice(1), stride: sd.slice(1), offset: m.offset }, '[0]', node.storage);
        return { ...r, msg: say('info', en ? '`[0]` fixes axis 0 index and removes it: a view with the same offset and remaining strides.' : '`[0]` fija el índice del eje 0 y lo elimina: vista con el mismo offset y los strides restantes.') };
      }
      if (op === 'unsq') {
        const ns = [1, ...sh];
        const nsd = [sh[0] * sd[0], ...sd];
        const r = addNode(s, { shape: ns, stride: nsd, offset: m.offset }, '.unsqueeze(0)', node.storage);
        return { ...r, msg: say('info', en ? `\`unsqueeze(0)\` adds a size-1 axis. PyTorch gives it stride ${nsd[0]}, but its index is always 0 and never affects the address.` : `\`unsqueeze(0)\` añade un eje de tamaño 1. PyTorch le pone stride ${nsd[0]}, pero da igual: su índice siempre vale 0 y nunca interviene en la dirección.`) };
      }
      if (op === 'expand' && arg) {
        const lead = arg.length - sh.length;
        const nsd = arg.map((n, k) => (k < lead ? 0 : sh[k - lead] === 1 && n !== 1 ? 0 : sd[k - lead]));
        const nm = { shape: arg, stride: nsd, offset: m.offset };
        const uniq = new Set(addresses(nm).map((e) => e.addr)).size;
        const r = addNode(s, nm, `.expand(${arg.join(', ')})`, node.storage);
        return { ...r, msg: say('info', en ? `\`expand\` sets stride 0 on expanded axes: strides ${fmtStride(nsd)}. The ${prod(arg)} logical elements read only ${uniq} storage positions, without copying.` : `\`expand\` pone stride 0 en los ejes estirados: strides ${fmtStride(nsd)}. Los ${prod(arg)} elementos lógicos leen solo ${uniq} posiciones del storage, sin copiar nada.`) };
      }
      if (op === 'view' || op === 'reshape') {
        const ns = arg as number[];
        const vs = viewStride(m.shape, m.stride, ns);
        const call = `.${op}(${ns.join(', ')})`;
        if (vs) {
          const r = addNode(s, { shape: ns, stride: vs, offset: m.offset }, call, node.storage);
          return { ...r, msg: say('good', en ? `\`${op}\` found strides ${fmtStride(vs)} on the same storage: it is a view.` : `\`${op}\` encontró strides ${fmtStride(vs)} sobre el mismo storage: es una vista.`) };
        }
        const b = viewBlocker(m, ns);
        const why = b ? (en ? `Merging axes ${b.k} and ${b.k1} requires $s_{${b.k}} = n_{${b.k1}}\\,s_{${b.k1}}$, namely $${m.stride[b.k]} = ${m.shape[b.k1]} \\cdot ${m.stride[b.k1]}$, which is false.` : `Habría que fundir los ejes ${b.k} y ${b.k1}, y eso exige $s_{${b.k}} = n_{${b.k1}}\\,s_{${b.k1}}$, es decir, $${m.stride[b.k]} = ${m.shape[b.k1]} \\cdot ${m.stride[b.k1]}$, que es falso.`) : (en ? 'No set of strides describes the result.' : 'Ningún juego de strides describe el resultado.');
        if (op === 'view') return { ...s, written: null, msg: say('warn', `${ERR_VIEW} ${why}`) };
        const cs = cStride(ns);
        const nst = materialize({ ...m }, storage, cStride(m.shape), name);
        const r = addNode({ ...s, storages: [...s.storages, nst] }, { shape: ns, stride: cs, offset: 0 }, call, s.storages.length);
        return { ...r, msg: say('warn', en ? `\`reshape\` cannot return a view and copies to new storage: equivalent to \`contiguous().view(${ns.join(', ')})\`. ${why} Writing to \`${name}\` no longer affects \`${node.name}\`.` : `\`reshape\` no puede devolver una vista y copia a un storage nuevo: equivale a \`contiguous().view(${ns.join(', ')})\`. ${why} Escribir en \`${name}\` ya no afecta a \`${node.name}\`.`) };
      }
      if (op === 'contig') {
        if (isContiguous(m)) return { ...s, written: null, msg: say('good', en ? `\`${node.name}\` is already contiguous: \`${node.name}.contiguous()\` returns the same object (\`is\` gives \`True\`), with no copy or creation.` : `\`${node.name}\` ya es contiguo: \`${node.name}.contiguous()\` devuelve el mismo objeto (\`is\` da \`True\`), sin copiar ni crear nada.`) };
        const cs = cStride(m.shape);
        const nst = materialize(m, storage, cs, name);
        const r = addNode({ ...s, storages: [...s.storages, nst] }, { shape: sh, stride: cs, offset: 0 }, '.contiguous()', s.storages.length);
        return { ...r, msg: say('warn', en ? `It was noncontiguous: \`contiguous()\` copies ${numel} elements in logical order into new storage with C-order strides ${fmtStride(cs)}.` : `No era contiguo: \`contiguous()\` copia los ${numel} elementos, en orden lógico, a un storage nuevo con strides de orden C ${fmtStride(cs)}.`) };
      }
      if (op === 'clone') {
        const keep = denseStrides(m) && !internalOverlapYes(m);
        const cs = keep ? m.stride : cStride(m.shape);
        const nst = materialize(m, storage, cs, name);
        const r = addNode({ ...s, storages: [...s.storages, nst] }, { shape: sh, stride: cs, offset: 0 }, '.clone()', s.storages.length);
        return {
          ...r,
          msg: keep
            ? say('info', en ? `\`clone()\` copies to new storage **preserving strides** ${fmtStride(cs)}, because \`${node.name}\` is dense and nonoverlapping (\`memory_format=torch.preserve_format\`). ${isContiguous(m) ? '' : 'A clone of a noncontiguous view remains noncontiguous.'}` : `\`clone()\` copia a un storage nuevo **conservando los strides** ${fmtStride(cs)}, porque \`${node.name}\` es denso y sin solapes (\`memory_format=torch.preserve_format\`). ${isContiguous(m) ? '' : 'El clon de una vista no contigua sigue sin ser contiguo.'}`)
            : say('info', en ? `\`clone()\` copies to new storage. Since \`${node.name}\` has gaps or overlap, the clone uses C order, strides ${fmtStride(cs)}.` : `\`clone()\` copia a un storage nuevo. Como \`${node.name}\` tiene huecos o solapes, el clon sale en orden C, strides ${fmtStride(cs)}.`),
        };
      }
      if (op === 'numpy') {
        if (s.device === 'cuda') return { ...s, written: null, msg: say('warn', `${ERR_NUMPY_CUDA} ${en ? 'An ndarray can only point to CPU memory.' : 'Un ndarray solo puede apuntar a memoria de la CPU.'}`) };
        const r = addNode(s, { ...m }, '.numpy()', node.storage, 'numpy');
        return { ...r, msg: say('info', en ? `\`.numpy()\` does not copy: \`${name}\` is an ndarray on the same storage, with byte strides ${fmtStride(m.stride.map((v) => v * elSize))}.` : `\`.numpy()\` no copia: \`${name}\` es un ndarray sobre el mismo storage, con strides en bytes ${fmtStride(m.stride.map((v) => v * elSize))}.`) };
      }
      if (op === 'add') {
        if (node.kind === 'torch' && internalOverlapYes(m)) return { ...s, written: null, msg: say('warn', `${ERR_OVERLAP} ${en ? `With stride 0, several elements of \`${node.name}\` share one memory location.` : `Con stride 0, varios elementos de \`${node.name}\` son la misma posición de memoria.`}`) };
        const addrs = Array.from(new Set(els.map((e) => e.addr)));
        const cells = storage.cells.map((c) => ({ ...c }));
        for (const a of addrs) cells[a].v += 100;
        const version = node.kind === 'torch' ? storage.version + 1 : storage.version;
        const storages = s.storages.map((x, i) => (i === node.storage ? { ...x, cells, version } : x));
        const hit = new Set(addrs);
        const affected = s.nodes.filter((n) => n.storage === node.storage && n.id !== node.id && addresses(n.meta).some((e) => hit.has(e.addr)));
        const names = affected.map((n) => `\`${n.name}\``);
        const joined = names.length > 1 ? `${names.slice(0, -1).join(', ')} ${en ? 'and' : 'y'} ${names[names.length - 1]}` : names[0];
        const lista = names.length ? (en ? `${joined} also change: they read some of those positions.` : `Cambian también ${joined}: leen alguna de esas posiciones.`) : (en ? 'No other tensor reads those positions.' : 'Ningún otro tensor lee esas posiciones.');
        const verTxt =
          node.kind === 'torch'
            ? (en ? `The \`_version\` counter shared by the base and its views rises to ${version}: autograd uses it to detect a needed value was modified.` : `El contador \`_version\`, común a la base y a todas sus vistas, sube a ${version}: autograd lo usa para detectar que se ha modificado algo que necesitaba.`)
            : (en ? `The \`_version\` counter remains ${version}: NumPy writes outside PyTorch and autograd would not notice.` : `El contador \`_version\` sigue en ${version}: NumPy escribe sin pasar por PyTorch, y autograd no se enteraría.`);
        return {
          ...s,
          storages,
          written: { storage: node.storage, cells: addrs, nodes: [node.id, ...affected.map((n) => n.id)] },
          msg: say(names.length ? 'warn' : 'good', en ? `\`${node.name}${node.kind === 'torch' ? '.add_(100)' : ' += 100'}\` wrote to ${addrs.length} storage positions. ${lista} ${verTxt}` : `\`${node.name}${node.kind === 'torch' ? '.add_(100)' : ' += 100'}\` escribió en ${addrs.length} posiciones del storage. ${lista} ${verTxt}`),
        };
      }
      return s;
    });
  };

  /* --------------------------- opciones de forma --------------------------- */
  const shapeOpts = factorizations(numel).filter((s) => s.join(',') !== m.shape.join(','));
  const expandTarget: number[] | null = (() => {
    if (m.shape.some((n) => n === 1)) {
      const t = m.shape.map((n) => (n === 1 ? 3 : n));
      return prod(t) <= MAX_NUMEL ? t : null;
    }
    if (m.shape.length < 3 && numel * 2 <= MAX_NUMEL) return [2, ...m.shape];
    return null;
  })();

  /* ------------------------------- geometría ------------------------------- */
  const PAD = 10;
  const avail = W - 2 * PAD;
  const nd = m.shape.length;
  const LBL = nd === 2 ? 20 : 0;
  const colsWanted = nd === 1 ? Math.min(m.shape[0], 12) : nd === 2 ? m.shape[1] : m.shape[2];
  const CW = Math.max(22, Math.min(36, Math.floor((avail - LBL) / Math.max(colsWanted, 1))));
  const cells: { x: number; y: number }[] = [];
  const labels: { x: number; y: number; t: string; anchor: 'start' | 'middle' | 'end' }[] = [];
  let lw = 0;
  let lh = 0;
  if (nd === 1) {
    const per = Math.max(1, Math.min(m.shape[0], Math.floor(avail / CW)));
    const rowH = CW + 18;
    for (let f = 0; f < numel; f++) {
      const x = (f % per) * CW;
      const y = 14 + Math.floor(f / per) * rowH;
      cells.push({ x, y });
      labels.push({ x: x + CW / 2, y: y - 4, t: `${f}`, anchor: 'middle' });
    }
    lw = per * CW;
    lh = 14 + Math.ceil(numel / per) * rowH - 18;
  } else if (nd === 2) {
    const [R, C] = m.shape;
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) cells.push({ x: LBL + j * CW, y: 14 + i * CW });
    for (let j = 0; j < C; j++) labels.push({ x: LBL + j * CW + CW / 2, y: 10, t: `${j}`, anchor: 'middle' });
    for (let i = 0; i < R; i++) labels.push({ x: LBL - 6, y: 14 + i * CW + CW / 2 + 4, t: `${i}`, anchor: 'end' });
    lw = LBL + C * CW;
    lh = 14 + R * CW;
  } else {
    const [B, R, C] = m.shape;
    const GAP = 14;
    const bw = C * CW;
    const bpr = Math.max(1, Math.min(B, Math.floor((avail + GAP) / (bw + GAP))));
    const bh = 18 + R * CW;
    for (let b = 0; b < B; b++) {
      const bx = (b % bpr) * (bw + GAP);
      const by = Math.floor(b / bpr) * (bh + 12);
      labels.push({ x: bx + bw / 2, y: by + 12, t: `[${b}]`, anchor: 'middle' });
      for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) cells.push({ x: bx + j * CW, y: by + 18 + i * CW });
    }
    lw = bpr * bw + (bpr - 1) * GAP;
    lh = Math.ceil(B / bpr) * (bh + 12) - 12;
  }

  const N = storage.cells.length;
  // en pantallas estrechas, filas de 6 celdas: con 12 por fila los valores de tres cifras no caben
  const fitsTwelve = Math.floor(avail / Math.min(N, 12)) >= 30;
  const per = fitsTwelve ? Math.min(N, 12) : Math.min(N, 6);
  const SW = Math.max(22, Math.min(34, Math.floor(avail / per)));
  const sRows = Math.ceil(N / per);
  const SROW = SW + 30;
  const stripW = per * SW;
  const lx = PAD + Math.max(0, (avail - lw) / 2);
  const ly = 6;
  const stripY = ly + lh + 52;
  const sx = PAD + (avail - stripW) / 2;
  const height = stripY + sRows * SROW + 4;
  const cellPos = (k: number) => ({ x: sx + (k % per) * SW, y: stripY + Math.floor(k / per) * SROW });

  const refCount = new Array(N).fill(0);
  els.forEach((e) => (refCount[e.addr] += 1));
  const writtenHere = st.written && st.written.storage === node.storage ? new Set(st.written.cells) : new Set<number>();
  const hv = hover !== null && hover < numel ? hover : null;
  const hvEl = hv !== null ? els[hv] : null;
  const colorOf = (c: Cell) => ROW_COLORS[Math.floor(c.o / 4) % 3];

  // quién más lee la posición señalada
  const alsoRead = hvEl
    ? st.nodes
        .filter((n) => n.id !== node.id && n.storage === node.storage)
        .map((n) => {
          const e = addresses(n.meta).find((q) => q.addr === hvEl.addr);
          return e ? `${n.name}[${e.idx.join(', ')}]` : null;
        })
        .filter((t): t is string => !!t)
    : [];

  const formula = hvEl
    ? `\\texttt{${node.name}}[${hvEl.idx.join(', ')}] \\to ${m.offset}${hvEl.idx.map((i, k) => ` + ${i}\\cdot ${m.stride[k]}`).join('')} = ${hvEl.addr}`
    : '';

  const offK = m.offset;
  const offP = cellPos(offK);
  const shares = node.storage === 0;
  const stColor = (i: number) => STORAGE_COLORS[i % STORAGE_COLORS.length];

  return (
    <Widget
      layout="bottom"
      hint={en ? 'Choose a tensor, apply operations and hover or tap its elements. In-place operations (`add_`) write to storage: see what else changes.' : 'Elige un tensor de la familia, aplícale operaciones y pasa el ratón (o toca) por sus elementos. Los in-place (`add_`) escriben en el storage: mira quién más cambia.'}
      onReset={() => {
        setSt(initial(st.device, en));
        setHover(2);
      }}
      controls={
        <>
          <ControlGroup title={en ? 'Where x lives' : 'Dónde vive x'}>
            <Segmented
              label={en ? 'Device' : 'Dispositivo'}
              value={st.device}
              onChange={(d) => {
                setSt(initial(d, en));
                setHover(2);
              }}
              options={[
                { value: 'cpu', label: 'cpu' },
                { value: 'cuda', label: 'cuda' },
              ]}
            />
          </ControlGroup>
          <ControlGroup title={en ? `Operations on ${node.name}` : `Operaciones sobre ${node.name}`}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              <Button onClick={() => apply('T')} disabled={isNp || full || nd < 2} title={en ? 'Swap axes 0 and 1' : 'Intercambia los ejes 0 y 1'}>
                <code>transpose(0, 1)</code>
              </Button>
              <Button onClick={() => apply('slice')} disabled={isNp || full || m.shape[nd - 1] < 2} title={en ? 'Remove the first index of the last axis' : 'Quita el primer índice del último eje'}>
                <code>[..., 1:]</code>
              </Button>
              <Button onClick={() => apply('step')} disabled={isNp || full || m.shape[0] < 2} title={en ? 'Step 2 on axis 0' : 'Paso 2 en el eje 0'}>
                <code>[::2]</code>
              </Button>
              <Button onClick={() => apply('select')} disabled={isNp || full || nd < 2} title={en ? 'Fix index 0 on axis 0' : 'Fija el índice 0 del eje 0'}>
                <code>[0]</code>
              </Button>
              <Button onClick={() => apply('unsq')} disabled={isNp || full || nd >= 3} title={en ? 'Prepend a size-1 axis' : 'Añade un eje de tamaño 1 delante'}>
                <code>unsqueeze(0)</code>
              </Button>
              <Button onClick={() => apply('expand', expandTarget ?? undefined)} disabled={isNp || full || !expandTarget} title={en ? 'Expand size-1 axes (or prepend one) with stride 0' : 'Estira ejes de tamaño 1 (o añade uno delante) con stride 0'}>
                <code>{expandTarget ? `expand(${expandTarget.join(', ')})` : 'expand(…)'}</code>
              </Button>
              <Button onClick={() => apply('contig')} disabled={isNp || full} title={en ? 'Copy to C order only if needed' : 'Copia a orden C solo si hace falta'}>
                <code>contiguous()</code>
              </Button>
              <Button onClick={() => apply('clone')} disabled={isNp || full} title={en ? 'Always copy' : 'Copia siempre'}>
                <code>clone()</code>
              </Button>
              <Button onClick={() => apply('numpy')} disabled={isNp || full} title={en ? 'ndarray sharing memory' : 'ndarray que comparte la memoria'}>
                <code>.numpy()</code>
              </Button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.5rem', minWidth: 0 }}>
              <Select
                label={en ? 'view to' : 'view a'}
                value="none"
                onChange={(v) => v !== 'none' && apply('view', v.split(',').map(Number))}
                options={[{ value: 'none', label: isNp || full ? (en ? 'unavailable' : 'no disponible') : (en ? 'shape…' : 'forma…') }, ...(isNp || full ? [] : shapeOpts.map((s) => ({ value: s.join(','), label: tup(s) })))]}
              />
              <Select
                label={en ? 'reshape to' : 'reshape a'}
                value="none"
                onChange={(v) => v !== 'none' && apply('reshape', v.split(',').map(Number))}
                options={[{ value: 'none', label: isNp || full ? (en ? 'unavailable' : 'no disponible') : (en ? 'shape…' : 'forma…') }, ...(isNp || full ? [] : shapeOpts.map((s) => ({ value: s.join(','), label: tup(s) })))]}
              />
            </div>
          </ControlGroup>
          <ControlGroup title={en ? 'Write in place' : 'Escribir en el sitio'}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              <Button variant="primary" onClick={() => apply('add')}>
                <code>{isNp ? `${node.name} += 100` : `${node.name}.add_(100)`}</code>
              </Button>
              <Button
                onClick={() => {
                  setSt((s) => {
                    if (s.nodes.length <= 1) return s;
                    const last = s.nodes[s.nodes.length - 1];
                    const nodes = s.nodes.slice(0, -1);
                    const storages = last.storage === s.storages.length - 1 && !nodes.some((n) => n.storage === last.storage) ? s.storages.slice(0, -1) : s.storages;
                    return { ...s, nodes, storages, sel: s.sel === last.id ? nodes[nodes.length - 1].id : s.sel, msg: null, written: null };
                  });
                }}
                disabled={st.nodes.length <= 1}
              >
                {en ? 'Remove last' : 'Quitar el último'}
              </Button>
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={isNp ? `${node.name}.shape` : `${node.name}.shape`} value={isNp ? tup(m.shape) : `torch.Size([${m.shape.join(', ')}])`} />
          <Readout label={isNp ? `${node.name}.strides (bytes)` : `${node.name}.stride()`} value={tup(isNp ? m.stride.map((v) => v * elSize) : m.stride)} emphasis />
          <Readout label={isNp ? 'offset (bytes)' : 'storage_offset()'} value={int(isNp ? m.offset * elSize : m.offset)} />
          <Readout label={isNp ? 'C_CONTIGUOUS' : 'is_contiguous()'} value={isContiguous(m) ? 'True' : 'False'} color={isContiguous(m) ? 'var(--viz-3)' : 'var(--viz-2)'} />
          <Readout label={en ? 'Shares memory with x?' : '¿comparte memoria con x?'} value={shares ? (en ? 'yes' : 'sí') : (en ? 'no (copy)' : 'no (copia)')} color={shares ? 'var(--viz-3)' : 'var(--viz-8)'} />
          <Readout label={isNp ? (en ? 'tensor _version' : '_version de los tensores') : `${node.name}._version`} value={`${storage.version}`} />
          {st.msg && (
            <Callout tone={st.msg.tone}>
              <RichText text={st.msg.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        {/* familia de tensores */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', padding: '0 0.15rem 0.5rem', minWidth: 0 }} role="list" aria-label={en ? 'Tensor family' : 'Tensores de la familia'}>
          {st.nodes.map((n) => {
            const selected = n.id === node.id;
            const hit = st.written?.nodes.includes(n.id);
            return (
              <button
                key={n.id}
                type="button"
                role="listitem"
                onClick={() => {
                  setSt((s) => ({ ...s, sel: n.id }));
                  setHover(0);
                }}
                aria-pressed={selected}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  gap: '0.1rem',
                  minWidth: 0,
                  maxWidth: '100%',
                  padding: '0.3rem 0.55rem',
                  borderRadius: '8px',
                  borderStyle: 'solid',
                  borderWidth: `${selected || hit ? 2 : 1}px ${selected || hit ? 2 : 1}px ${selected || hit ? 2 : 1}px 5px`,
                  borderColor: `${hit ? 'var(--viz-5)' : selected ? 'var(--ink)' : 'var(--line-strong)'} ${hit ? 'var(--viz-5)' : selected ? 'var(--ink)' : 'var(--line-strong)'} ${hit ? 'var(--viz-5)' : selected ? 'var(--ink)' : 'var(--line-strong)'} ${stColor(n.storage)}`,
                  background: selected ? 'var(--surface-3)' : 'var(--viz-surface)',
                  color: 'var(--ink)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  font: 'inherit',
                }}
              >
                <code style={{ fontSize: '0.8rem', overflowWrap: 'anywhere', fontWeight: selected ? 700 : 500 }}>
                  {n.id === 0 ? 'x' : `${n.name} = ${n.expr}`}
                  {n.kind === 'numpy' && <span style={{ marginLeft: '0.35rem', fontSize: '0.7rem', color: 'var(--ink-3)' }}>ndarray</span>}
                </code>
                <span style={{ fontSize: '0.7rem', fontFamily: 'var(--font-mono)', color: 'var(--ink-3)' }}>
                  {tup(n.meta.shape)} · {tup(n.kind === 'numpy' ? n.meta.stride.map((v) => v * 4) : n.meta.stride)}
                  {n.kind === 'numpy' ? ' B' : ''} · +{n.kind === 'numpy' ? n.meta.offset * 4 : n.meta.offset}
                  {hit ? (en ? ' · changed' : ' · cambió') : ''}
                </span>
              </button>
            );
          })}
        </div>

        <svg width={W} height={r2(height)} viewBox={`0 0 ${W} ${r2(height)}`} style={{ display: 'block', maxWidth: '100%', touchAction: 'manipulation' }} role="img" aria-label={en ? `Logical shape of ${node.name} and its storage` : `Forma lógica de ${node.name} y su storage`}>
          {/* forma lógica */}
          <g transform={`translate(${r2(lx)}, ${ly})`}>
            {labels.map((t, i) => (
              <text key={i} x={r2(t.x)} y={r2(t.y)} textAnchor={t.anchor} fontSize={10.5} fontFamily="var(--font-mono)" fill="var(--ink-3)">
                {t.t}
              </text>
            ))}
            {els.map((e, f) => {
              const p = cells[f];
              const c = storage.cells[e.addr];
              const isH = hv === f;
              const wr = writtenHere.has(e.addr);
              return (
                <g key={f} onPointerEnter={() => setHover(f)} onClick={() => setHover(f)} style={{ cursor: 'pointer' }}>
                  <rect x={r2(p.x + 1)} y={r2(p.y + 1)} width={CW - 2} height={CW - 2} rx={4} fill={colorOf(c)} fillOpacity={0.28} stroke={isH ? 'var(--ink)' : wr ? 'var(--viz-5)' : colorOf(c)} strokeWidth={isH || wr ? 2.4 : 1} />
                  <text x={r2(p.x + CW / 2)} y={r2(p.y + CW / 2 + 4.5)} textAnchor="middle" fontSize={c.v >= 100 ? 11.5 : 13} fontFamily="var(--font-mono)" fill="var(--ink)">
                    {c.v}
                  </text>
                </g>
              );
            })}
          </g>

          {/* storage */}
          {storage.cells.map((c, k) => {
            const p = cellPos(k);
            const used = refCount[k] > 0;
            const isH = hvEl?.addr === k;
            const wr = writtenHere.has(k);
            return (
              <g
                key={k}
                onPointerEnter={() => {
                  const f = els.findIndex((e) => e.addr === k);
                  if (f >= 0) setHover(f);
                }}
                style={{ cursor: used ? 'pointer' : 'default' }}
              >
                <rect x={r2(p.x + 1)} y={r2(p.y)} width={SW - 2} height={SW - 2} rx={4} fill={colorOf(c)} fillOpacity={used ? 0.3 : 0.06} stroke={isH ? 'var(--ink)' : wr ? 'var(--viz-5)' : used ? colorOf(c) : 'var(--line-strong)'} strokeWidth={isH || wr ? 2.4 : 1} />
                <text x={r2(p.x + SW / 2)} y={r2(p.y + SW / 2 + 4)} textAnchor="middle" fontSize={c.v >= 100 ? 10.5 : 12} fontFamily="var(--font-mono)" fill={used ? 'var(--ink)' : 'var(--ink-3)'}>
                  {c.v}
                </text>
                <text x={r2(p.x + SW / 2)} y={r2(p.y + SW + 9)} textAnchor="middle" fontSize={9} fontFamily="var(--font-mono)" fill="var(--ink-3)">
                  {k}
                </text>
                {refCount[k] > 1 && (
                  <g>
                    <rect x={r2(p.x + SW - 15)} y={r2(p.y - 7)} width={16} height={12} rx={6} fill="var(--viz-5)" />
                    <text x={r2(p.x + SW - 7)} y={r2(p.y + 2)} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="var(--viz-surface)">
                      ×{refCount[k]}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
          {/* offset */}
          <path d={`M${r2(offP.x + SW / 2)},${r2(offP.y + SW + 12)} l-4.5,7 h9 z`} fill="var(--accent)" />
          {/* conexión del elemento señalado */}
          {hvEl &&
            (() => {
              const p = cells[hv as number];
              const q = cellPos(hvEl.addr);
              return <line x1={r2(lx + p.x + CW / 2)} y1={r2(ly + p.y + CW)} x2={r2(q.x + SW / 2)} y2={r2(q.y - 1)} stroke="var(--ink)" strokeWidth={1.3} strokeDasharray="2 3" opacity={0.7} pointerEvents="none" />;
            })()}
          {/* título del storage */}
          <rect x={r2(sx + 1)} y={r2(stripY - 40)} width={5} height={13} rx={1.5} fill={stColor(node.storage)} />
          <text x={r2(sx + 11)} y={r2(stripY - 29)} fontSize={11.5} fontWeight={600} fill="var(--ink-2)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 5, strokeLinejoin: 'round', pointerEvents: 'none' }}>
            {`${en ? 'storage of' : 'storage de'} ${storage.owner}${st.device === 'cuda' ? ' (cuda:0)' : ''}: ${N} × float32 = ${N * 4} B`}
          </text>

        </svg>

        <div style={{ padding: '0.25rem 0.15rem 0', minWidth: 0 }}>
          <Legend
            items={[
              { label: en ? 'row 0 of x' : 'fila 0 de x', color: ROW_COLORS[0], kind: 'area' },
              { label: en ? 'row 1' : 'fila 1', color: ROW_COLORS[1], kind: 'area' },
              { label: en ? 'row 2' : 'fila 2', color: ROW_COLORS[2], kind: 'area' },
              { label: en ? '×k: logical elements sharing this position' : '×k: elementos lógicos que comparten esa posición', color: 'var(--viz-5)', kind: 'area' },
              { label: 'storage_offset', color: 'var(--accent)', kind: 'area' },
            ]}
          />
          {hvEl && (
            <div style={{ overflowX: 'auto', overflowY: 'hidden', textAlign: 'center', padding: '0.25rem 0 0', fontSize: '0.92em' }}>
              <Tex>{formula}</Tex>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', overflowWrap: 'anywhere' }}>
                {alsoRead.length ? (en ? `The same position is also read by: ${alsoRead.join(', ')}.` : `La misma posición la leen también: ${alsoRead.join(', ')}.`) : (en ? 'No other tensor in the family reads this position.' : 'Ningún otro tensor de la familia lee esta posición.')}
              </div>
            </div>
          )}
        </div>
      </div>
    </Widget>
  );
}
