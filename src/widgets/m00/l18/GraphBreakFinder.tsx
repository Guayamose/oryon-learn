import { useState, type CSSProperties } from 'react';
import { Widget, Segmented, Toggle, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { DYN, SEQS, useNarrow, type DynName, type SeqName, type Slot } from './lib';

/*
  Interactivo 2 de m00-l18: caza de rupturas de grafo.
  Pregunta: ¿qué líneas de un forward rompen el grafo de TorchDynamo, qué guardas protegen cada fragmento y cuántas
  veces se recompila al cambiar la forma de la entrada?
  El lector cambia cada trampa por su versión reescrita (pulsando la línea o con los selectores) y ve la función
  dividida en fragmentos, el motivo de cada ruptura, las guardas del fragmento elegido y, para una secuencia de lotes,
  qué llamadas compilan. Todo sale de ejecutar TorchDynamo de PyTorch 2.11 sobre las 24 variantes (datos en lib.ts):
  no hay ninguna regla inventada.
*/

const GCOL = ['var(--viz-1)', 'var(--viz-3)', 'var(--viz-2)', 'var(--viz-7)', 'var(--viz-6)'];
const C_BREAK = 'var(--viz-8)';

type Trap = 'print' | 'item' | 'if' | 'np';
const TRAP_OPTS: Record<Trap, string[]> = {
  print: ['print', 'eliminado'],
  item: ['.item()', 'tensor 0-d'],
  if: ['if', 'torch.where'],
  np: ['SciPy', 'NumPy', 'torch'],
};
const TRAP_LABEL: Record<Trap, string> = { print: 'Depuración', item: 'Escala', if: 'Condición', np: 'Sigmoide' };
const TRAP_LABEL_EN: Record<Trap, string> = { print: 'Debugging', item: 'Scale', if: 'Condition', np: 'Sigmoid' };
const BREAK_TEXT_EN: Record<string, string> = { print: 'break: Dynamo cannot trace builtin print', item: 'break: .item() returns a Python number', jump: 'break: branch depends on a tensor value', ufunc: 'break: Dynamo cannot trace SciPy ufunc' };

const BREAK_TEXT: Record<string, string> = {
  print: 'ruptura: Dynamo no traza el builtin print',
  item: 'ruptura: .item() devuelve un número de Python',
  jump: 'ruptura: salto que depende del valor de un tensor',
  ufunc: 'ruptura: Dynamo no sabe trazar la ufunc de SciPy',
};

interface Line {
  slot: Slot | 'deco';
  text: string;
  trap?: Trap;
  note?: string;
}

function buildLines(v: number[], dyn: DynName, fullgraph: boolean): Line[] {
  const args = [fullgraph ? 'fullgraph=True' : '', dyn === 'auto' ? '' : `dynamic=${dyn === 'true' ? 'True' : 'False'}`].filter(Boolean).join(', ');
  const L: Line[] = [
    { slot: 'deco', text: `@torch.compile${args ? `(${args})` : ''}` },
    { slot: 'def', text: 'def paso(x, w):' },
    { slot: 'mm', text: '    h = x @ w' },
    v[0] === 0 ? { slot: 'print', text: '    print("h:", h.shape)', trap: 'print' } : { slot: 'print', text: '    # print eliminado', trap: 'print' },
    { slot: 'relu', text: '    h = torch.relu(h)' },
    v[1] === 0 ? { slot: 'item', text: '    escala = h.abs().amax().item()', trap: 'item' } : { slot: 'item', text: '    escala = h.abs().amax()', trap: 'item' },
    { slot: 'div', text: '    h = h / escala' },
  ];
  if (v[2] === 0) {
    L.push({ slot: 'if', text: '    if h.mean() > 0.1:', trap: 'if' });
    L.push({ slot: 'if2', text: '        h = h * 2' });
  } else L.push({ slot: 'if', text: '    h = torch.where(h.mean() > 0.1, h * 2, h)', trap: 'if' });
  L.push({ slot: 'shape', text: '    if x.shape[0] > 16:', note: 'guarda, no ruptura' });
  L.push({ slot: 'shape2', text: '        h = h - h.mean(0)' });
  L.push(
    v[3] === 0
      ? { slot: 'np', text: '    h = torch.from_numpy(special.expit(h.numpy()))', trap: 'np' }
      : v[3] === 1
        ? { slot: 'np', text: '    h = torch.from_numpy(1 / (1 + np.exp(-h.numpy())))', trap: 'np' }
        : { slot: 'np', text: '    h = torch.sigmoid(h)', trap: 'np' },
  );
  L.push({ slot: 'ret', text: '    return h.sum(-1)' });
  return L;
}

function guardText(g: string, B: number, english: boolean): string {
  const [k, ...rest] = g.split(':');
  const v = rest.join(':');
  if (english) {
    if (k === 'T') { const shape = v === 'w' ? '[64, 64]' : `[${B}, 64]`; const name = v.startsWith('torch.from_numpy') ? 'the SciPy result converted to a tensor' : `\`${v}\``; return `${name}: float32 tensor on CPU, shape ${shape}, same strides, requires_grad=False`; }
    if (k === 'V') return `\`escala == ${v}\`: the float returned by .item() is treated as a constant`;
    const what: Record<string, string> = { print: '`print` remains the builtin', torch: 'the `torch` module is the same object', 'torch.relu': '`torch.relu` is the same object', 'torch.where': '`torch.where` is the same object', 'torch.sigmoid': '`torch.sigmoid` is the same object', 'torch.from_numpy': '`torch.from_numpy` is the same object', special: 'the `scipy.special` module is the same object', 'special.expit': '`special.expit` remains a ufunc', np: 'the `np` module is the same object', 'np.exp': '`np.exp` is the same object' };
    return what[v] ?? `\`${v}\` is the same object`;
  }
  if (k === 'T') {
    const shape = v === 'w' ? '[64, 64]' : `[${B}, 64]`;
    const name = v.startsWith('torch.from_numpy') ? 'el resultado de SciPy, convertido en tensor' : `\`${v}\``;
    return `${name}: tensor float32 en CPU, forma ${shape}, mismos strides, requires_grad=False`;
  }
  if (k === 'V') return `\`escala == ${v}\`: el float que devolvió .item() se trata como constante`;
  const what: Record<string, string> = {
    print: '`print` sigue siendo el builtin',
    torch: 'el módulo `torch` es el mismo objeto',
    'torch.relu': '`torch.relu` es el mismo objeto',
    'torch.where': '`torch.where` es el mismo objeto',
    'torch.sigmoid': '`torch.sigmoid` es el mismo objeto',
    'torch.from_numpy': '`torch.from_numpy` es el mismo objeto',
    special: 'el módulo `scipy.special` es el mismo objeto',
    'special.expit': '`special.expit` sigue siendo una ufunc',
    np: 'el módulo `np` es el mismo objeto',
    'np.exp': '`np.exp` es el mismo objeto',
  };
  return what[v] ?? `\`${v}\` es el mismo objeto`;
}

function reasonText(c: number, l: number, w: string, i: number, B: number, prevSizes: number[], dyn: DynName, frags: number, english: boolean): string {
  if (english) {
    if (i === 0) return `First call (batch ${B}): Dynamo captures the function and compiles ${frags > 1 ? `its ${frags} fragments` : 'its single graph'}.`;
    if (l) return '`recompile_limit` is reached (8 versions per fragment): Dynamo stops compiling and runs eager. The warning appears once; the cost occurs on every call.';
    if (c === 0) return `Batch ${B}: all guards pass and compiled code is reused.`;
    const parts: string[] = [];
    if (w.includes('s')) parts.push(dyn === 'auto' && !prevSizes.slice(1).some((s) => s !== prevSizes[0]) ? `x has ${B} rows but the shape guard expected ${prevSizes[prevSizes.length - 1]}. This is the second distinct shape: with \`dynamic=None\`, Dynamo recompiles with symbolic dimension 0 (s0), so later shapes no longer fail this guard` : `x has ${B} rows and no compiled version accepts that shape (\`size mismatch at index 0\`)${dyn === 'false' ? ': with `dynamic=False`, every new shape is a new compilation' : ''}`);
    if (w.includes('g')) parts.push(`a symbolic guard on s0 fails: the one for \`if x.shape[0] > 16\`${B <= 1 ? ' or for 2 ≤ s0' : ''}, because now ${B} ${B > 16 ? '>' : '≤'} 16`);
    if (w.includes('o')) parts.push('size 1 is never symbolic: PyTorch specializes sizes 0 and 1');
    if (w.includes('f')) parts.push(`\`escala\` has a different value and the \`escala == …\` guard fails${dyn === 'false' ? '; with `dynamic=False` the float never becomes symbolic and this repeats on each call' : '; with `dynamic=None`, recompilation makes it symbolic'}`);
    if (!parts.length) parts.push('the other `if` branch runs for the first time: its resume function is a new fragment compiled now');
    return `Batch ${B}: ${c} fragment${c > 1 ? 's' : ''} recompiled. ${parts.map((p) => p[0].toUpperCase() + p.slice(1)).join('. ')}.`;
  }
  if (i === 0) return `Primera llamada (lote ${B}): Dynamo captura la función y compila ${frags > 1 ? `sus ${frags} fragmentos` : 'su único grafo'}.`;
  if (l) return `Se alcanza \`recompile_limit\` (8 versiones por fragmento): Dynamo deja de compilar y ejecuta en eager. El aviso sale una vez; el coste, en cada llamada.`;
  if (c === 0) return `Lote ${B}: todas las guardas se cumplen y se reutiliza el código compilado.`;
  const parts: string[] = [];
  if (w.includes('s'))
    parts.push(
      dyn === 'auto' && !prevSizes.slice(1).some((s) => s !== prevSizes[0])
        ? `x llega con ${B} filas y la guarda de forma esperaba ${prevSizes[prevSizes.length - 1]}. Es la segunda forma distinta: con \`dynamic=None\`, Dynamo recompila con la dimensión 0 simbólica (s0), y las formas siguientes ya no fallan esa guarda`
        : `x llega con ${B} filas y ninguna versión compilada acepta esa forma (\`size mismatch at index 0\`)${dyn === 'false' ? ': con `dynamic=False`, cada forma nueva es una compilación nueva' : ''}`,
    );
  if (w.includes('g')) parts.push(`falla una guarda simbólica sobre s0: la del \`if x.shape[0] > 16\`${B <= 1 ? ' o la de 2 ≤ s0' : ''}, porque ahora ${B} ${B > 16 ? '>' : '≤'} 16`);
  if (w.includes('o')) parts.push('el tamaño 1 nunca es simbólico: PyTorch especializa los tamaños 0 y 1');
  if (w.includes('f')) parts.push(`\`escala\` trae otro valor y falla la guarda \`escala == …\`${dyn === 'false' ? '; con `dynamic=False` el float nunca pasa a simbólico y esto se repite en cada llamada' : '; con `dynamic=None`, la recompilación lo vuelve simbólico'}`);
  if (!parts.length) parts.push('se ejecuta por primera vez la otra rama del `if`: su función de reanudación es un fragmento nuevo y se compila ahora');
  return `Lote ${B}: ${c} fragmento${c > 1 ? 's' : ''} recompilado${c > 1 ? 's' : ''}. ${parts.map((p) => p[0].toUpperCase() + p.slice(1)).join('. ')}.`;
}

const DEF = { v: [0, 0, 0, 0], seq: 'ultimo' as SeqName, dyn: 'auto' as DynName, fullgraph: false };

export default function GraphBreakFinder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [v, setV] = useState<number[]>(DEF.v);
  const [seq, setSeq] = useState<SeqName>(DEF.seq);
  const [dyn, setDyn] = useState<DynName>(DEF.dyn);
  const [fullgraph, setFullgraph] = useState(DEF.fullgraph);
  const [sel, setSel] = useState(0);
  const [call, setCall] = useState<number | null>(null);
  const narrow = useNarrow();

  const key = v.join('');
  const d = DYN[key];
  const lines = buildLines(v, dyn, fullgraph);
  const run = d.r[seq][dyn];
  const sizes = SEQS[seq];
  const nG = d.g.length;
  const nB = d.b.length;
  const nOps = d.g.reduce((a, g) => a + g[1].length, 0);
  const blocked = fullgraph && nB > 0;
  const gSel = Math.min(sel, nG - 1);

  const graphsOf = (slot: Slot | 'deco') => d.g.map((g, i) => (g[0].includes(slot as Slot) ? i : -1)).filter((i) => i >= 0);
  const breakAt = (slot: Slot | 'deco') => d.b.find((b) => b[0] === slot);
  const setTrap = (t: Trap, val: number) => {
    const idx = ['print', 'item', 'if', 'np'].indexOf(t);
    setV((old) => old.map((x, i) => (i === idx ? val : x)));
    setSel(0);
  };
  const cycle = (t: Trap) => {
    const idx = ['print', 'item', 'if', 'np'].indexOf(t);
    setTrap(t, (v[idx] + 1) % TRAP_OPTS[t].length);
  };

  const totalC = run.c.reduce((a, b) => a + b, 0);
  const eagerCalls = (() => {
    // tras alcanzar el límite, las llamadas con forma nueva se ejecutan en eager
    let hit = false;
    let n = 0;
    run.c.forEach((c, i) => {
      if (run.l[i]) hit = true;
      if (hit && c === 0 && !sizes.slice(0, i).includes(sizes[i])) n++;
    });
    return n;
  })();
  const callIdx = call !== null && call < sizes.length ? call : null;
  const firstBreak = d.b[0];

  const mono: CSSProperties = { fontFamily: 'var(--font-mono)', fontSize: narrow ? '0.7rem' : '0.78rem', lineHeight: 1.55 };

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setV(DEF.v);
        setSeq(DEF.seq);
        setDyn(DEF.dyn);
        setFullgraph(DEF.fullgraph);
        setSel(0);
        setCall(null);
      }}
      hint={english ? 'Select a marked line to rewrite it. Aim for one graph and no recompilation with the smaller final batch. Select a fragment for guards and a call to see why it compiles.' : 'Pulsa una línea marcada para reescribirla. Objetivo: un solo grafo y ninguna recompilación en «último lote menor». Pulsa un fragmento para ver sus guardas y una llamada para ver por qué compila.'}
      controls={
        <>
          {(['print', 'item', 'if', 'np'] as Trap[]).map((t, i) => (
            <Segmented key={t} label={english ? TRAP_LABEL_EN[t] : TRAP_LABEL[t]} value={String(v[i])} options={TRAP_OPTS[t].map((o, j) => ({ value: String(j), label: english && o === 'eliminado' ? 'removed' : o }))} onChange={(x) => setTrap(t, Number(x))} />
          ))}
          <Segmented
            label={english ? 'Batch sequence' : 'Secuencia de lotes'}
            value={seq}
            options={[
              { value: 'fijo', label: english ? 'fixed' : 'fijo' },
              { value: 'ultimo', label: english ? 'smaller final' : 'último menor' },
              { value: 'variable', label: 'variable' },
            ]}
            onChange={(x) => {
              setSeq(x);
              setCall(null);
            }}
          />
          <Segmented
            label="`dynamic`"
            value={dyn}
            options={[
              { value: 'auto', label: 'None' },
              { value: 'false', label: 'False' },
              { value: 'true', label: 'True' },
            ]}
            onChange={setDyn}
          />
          <Toggle label="`fullgraph=True`" checked={fullgraph} onChange={setFullgraph} color={C_BREAK} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Captured graphs' : 'Grafos capturados'} value={blocked ? 'error' : String(nG)} emphasis />
          <Readout label={english ? 'Graph breaks' : 'Rupturas de grafo'} value={String(nB)} color={C_BREAK} />
          <Readout label={english ? 'Operations in graphs' : 'Operaciones en grafos'} value={String(nOps)} />
          <Readout label={english ? 'Compilations in sequence' : 'Compilaciones en la secuencia'} value={blocked ? '0' : String(totalC)} emphasis />
          <Readout label={english ? 'Eager calls due to limit' : 'Llamadas en eager por el límite'} value={blocked ? '0' : String(eagerCalls)} />
          {blocked ? (
            <Callout tone="warn">
              <RichText text={english ? `With fullgraph=True the first break is a torch._dynamo.exc.Unsupported error at ${firstBreak[0]}. This turns silent breaks into visible failures.` : `Con \`fullgraph=True\`, la primera ruptura es un error: \`torch._dynamo.exc.Unsupported\` en la línea de ${firstBreak[0] === 'print' ? '`print`' : firstBreak[0] === 'item' ? '`.item()`' : firstBreak[0] === 'if' ? 'el `if`' : 'SciPy'}. Es la forma de convertir las rupturas silenciosas en fallos visibles.`} />
            </Callout>
          ) : nB === 0 ? (
            <Callout tone="good">
              <RichText text={english ? `One graph with ${nOps} operations: Inductor can fuse across the whole function. ${totalC <= 1 ? "The sequence causes no recompilation." : `The sequence causes ${totalC} compilations; see the call row.`}` : `Un solo grafo de ${nOps} operaciones: Inductor puede fusionar a lo largo de toda la función. ${totalC <= 1 ? 'Y la secuencia no provoca ninguna recompilación.' : `Aun así, la secuencia provoca ${totalC} compilaciones: mira la fila de llamadas.`}`} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={english ? `${nB} graph break${nB > 1 ? "s" : ""}: the function runs as ${nG} graphs with Python between them. Breaks cut fusion, and those requiring a tensor value in Python force GPU/CPU synchronization.` : `${nB} ruptura${nB > 1 ? 's' : ''}: la función se ejecuta como ${nG} grafos con Python entre medias. Cada ruptura corta la fusión, y las que necesitan un valor del tensor en Python (\`.item()\`, el \`if\`) obligan, en la GPU, a sincronizar con la CPU.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: '0.75rem', minWidth: 0 }}>
        {/* código */}
        <div style={{ minWidth: 0, background: 'var(--surface-2)', borderRadius: 6, padding: '0.45rem 0.4rem', overflowX: 'auto' }}>
          {lines.map((ln, i) => {
            const gs = blocked ? [] : graphsOf(ln.slot);
            const br = breakAt(ln.slot);
            const removed = ln.text.trim().startsWith('#');
            return (
              <div key={i}>
                <div
                  role={ln.trap ? 'button' : undefined}
                  tabIndex={ln.trap ? 0 : undefined}
                  onClick={ln.trap ? () => cycle(ln.trap!) : undefined}
                  onKeyDown={ln.trap ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), cycle(ln.trap!)) : undefined}
                  title={ln.trap ? (english ? 'Select to change this line' : 'Pulsa para cambiar la versión de esta línea') : english && ln.note ? 'guard, not a break' : ln.note}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '12px 24px max-content',
                    alignItems: 'center',
                    cursor: ln.trap ? 'pointer' : 'default',
                    borderRadius: 4,
                    background: ln.trap ? 'color-mix(in srgb, var(--accent) 9%, transparent)' : undefined,
                    outline: ln.trap ? '1px dashed color-mix(in srgb, var(--accent) 45%, transparent)' : undefined,
                    margin: ln.trap ? '1px 0' : 0,
                  }}
                >
                  <span style={{ display: 'flex', gap: 2, height: '100%', minHeight: 18 }}>
                    {gs.map((g) => (
                      <span key={g} style={{ width: 4, borderRadius: 2, background: GCOL[g % GCOL.length], opacity: g === gSel ? 1 : 0.55 }} />
                    ))}
                  </span>
                  <span style={{ ...mono, color: 'var(--ink-3)', fontSize: '0.66rem', textAlign: 'right', paddingRight: 6, whiteSpace: 'nowrap' }}>{i + 1}</span>
                  <span style={{ ...mono, whiteSpace: 'pre', color: removed ? 'var(--ink-3)' : 'var(--ink)' }}>
                    {english ? ln.text.replace('# print eliminado', '# print removed') : ln.text}
                    {ln.note && !narrow && <span style={{ color: 'var(--ink-3)' }}>{`   # ${english ? 'guard, not a break' : ln.note}`}</span>}
                    {ln.trap && <span style={{ color: 'var(--accent)', fontFamily: 'var(--font-sans)', fontSize: '0.68rem', marginLeft: 8 }}>⟳ {english && ln.trap === 'print' && v[0] === 1 ? 'removed' : TRAP_OPTS[ln.trap][v[['print', 'item', 'if', 'np'].indexOf(ln.trap)]]}</span>}
                  </span>
                </div>
                {br && (
                  <div style={{ borderTop: `1.5px dashed ${C_BREAK}`, margin: '3px 0 3px 30px', paddingTop: 1, color: C_BREAK, fontSize: '0.68rem', fontFamily: 'var(--font-sans)', fontWeight: 600 }}>
                    {english ? (BREAK_TEXT_EN[br[1]] ?? `break: ${br[1]}`) : (BREAK_TEXT[br[1]] ?? `ruptura: ${br[1]}`)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {/* fragmentos y guardas */}
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)' }}>{english ? (blocked ? 'No graphs: compilation fails' : 'Captured graphs (select one)') : (blocked ? 'Sin grafos: la compilación falla' : 'Grafos capturados (pulsa uno)')}</div>
          {!blocked && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
              {d.g.map((g, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSel(i)}
                  aria-pressed={i === gSel}
                  style={{
                    border: `1.5px solid ${GCOL[i % GCOL.length]}`,
                    background: i === gSel ? `color-mix(in srgb, ${GCOL[i % GCOL.length]} 22%, transparent)` : 'transparent',
                    color: 'var(--ink)',
                    borderRadius: 6,
                    padding: '0.2rem 0.45rem',
                    font: '600 0.74rem/1.3 var(--font-sans)',
                    cursor: 'pointer',
                    maxWidth: '100%',
                    textAlign: 'left',
                  }}
                >
                  {`G${i + 1} · ${g[1].length} op${g[1].length > 1 ? 's' : ''}`}
                  <span style={{ display: 'block', fontFamily: 'var(--font-mono)', fontWeight: 400, fontSize: '0.66rem', color: 'var(--ink-2)', whiteSpace: 'normal' }}>{g[1].join(' · ')}</span>
                </button>
              ))}
            </div>
          )}
          {!blocked && (
            <div style={{ background: 'var(--surface-2)', borderRadius: 6, padding: '0.4rem 0.55rem', minWidth: 0 }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--ink-2)', marginBottom: 2 }}>{english ? `Guards of G${gSel + 1} (batch ${sizes[0]})` : `Guardas de G${gSel + 1} (lote ${sizes[0]})`}</div>
              <ul style={{ margin: 0, paddingLeft: '1.05rem', fontSize: '0.74rem', lineHeight: 1.45, color: 'var(--ink)' }}>
                {d.gu[gSel].map((g) => (
                  <li key={g}>
                    <RichText text={guardText(g, sizes[0], english)} />
                  </li>
                ))}
                <li style={{ color: 'var(--ink-3)' }}>{english ? 'global state: gradient mode, default device, deterministic algorithms, autograd hooks' : 'estado global: modo de gradiente, dispositivo por defecto, algoritmos deterministas, ganchos de autograd'}</li>
              </ul>
            </div>
          )}
        </div>
      </div>
      {/* llamadas */}
      <div style={{ marginTop: '0.6rem', minWidth: 0 }}>
        <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', marginBottom: 4 }}>{english ? 'Successive calls to paso(x, w): rows in batch x (select one)' : 'Llamadas sucesivas a paso(x, w): filas del lote x (pulsa una)'}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.28rem' }}>
          {sizes.map((B, i) => {
            const c = blocked ? 0 : run.c[i];
            const lim = !blocked && run.l[i];
            const fall = !blocked && !lim && c === 0 && run.l.slice(0, i).some(Boolean) && !sizes.slice(0, i).includes(B);
            const col = lim || fall ? C_BREAK : c > 0 ? 'var(--viz-2)' : 'var(--viz-3)';
            return (
              <button
                key={i}
                type="button"
                onClick={() => setCall(i)}
                aria-pressed={callIdx === i}
                style={{
                  minWidth: 46,
                  border: `1.5px solid ${col}`,
                  background: callIdx === i ? `color-mix(in srgb, ${col} 24%, transparent)` : `color-mix(in srgb, ${col} 8%, transparent)`,
                  borderRadius: 6,
                  padding: '0.15rem 0.3rem',
                  cursor: 'pointer',
                  color: 'var(--ink)',
                  font: '600 0.74rem/1.25 var(--font-sans)',
                }}
              >
                <span style={{ fontFamily: 'var(--font-mono)' }}>{B}</span>
                <span style={{ display: 'block', fontWeight: 400, fontSize: '0.64rem', color: 'var(--ink-2)' }}>{blocked ? 'error' : lim || fall ? 'eager' : c > 0 ? `${english ? 'compiles' : 'compila'} ${c}` : english ? 'cache' : 'caché'}</span>
              </button>
            );
          })}
        </div>
        {callIdx !== null && !blocked && (
          <p style={{ margin: '0.4rem 0 0', fontSize: '0.78rem', lineHeight: 1.45, color: 'var(--ink-2)' }}>
            <RichText text={reasonText(run.c[callIdx], run.l[callIdx], run.w[callIdx], callIdx, sizes[callIdx], sizes.slice(0, callIdx), dyn, nG, english)} />
          </p>
        )}
        <div style={{ marginTop: '0.4rem' }}>
          <Legend
            items={[
              ...d.g.slice(0, 5).map((_, i) => ({ label: `G${i + 1}`, color: GCOL[i % GCOL.length], kind: 'area' as const })),
              { label: english ? 'break' : 'ruptura', color: C_BREAK, kind: 'dash' },
              { label: english ? 'compiles' : 'compila', color: 'var(--viz-2)', kind: 'area' },
              { label: english ? 'reuses' : 'reutiliza', color: 'var(--viz-3)', kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
