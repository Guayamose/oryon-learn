import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Widget, ControlGroup, Segmented, Toggle, Readout, Callout, Legend, RichText } from '@/widgets/kit';
import { highlightPy, int, useWidth } from './lib';

/**
 * Interactivo 1 de m00-l14: el árbol de un nn.Module y quién ve cada tensor.
 * Modelo: Net con una Linear de entrada, dos bloques residuales (LayerNorm + Linear), BatchNorm1d, una cabeza
 * y un tensor `scale`. El lector cambia cómo se guardan los bloques (ModuleList o lista de Python, instancias
 * distintas o la misma dos veces), cómo se registra `scale` y si reemplaza la cabeza después de crear el
 * optimizador. Cada fila dice si el tensor aparece en parameters(), en el optimizador, en state_dict() y si
 * .to() lo mueve, con la semántica de PyTorch 2.11 (deduplicación de parámetros compartidos en parameters()
 * y named_modules(), pero no en state_dict()).
 */

type Blocks = 'modulelist' | 'list';
type ScaleKind = 'param' | 'buffer' | 'buffer-np' | 'tensor';
/** yes: lo ve; no: no lo ve y es lo esperado; lost: no lo ve y es un error; alias: lo ve una sola vez, como el original; stale: tensor huérfano */
type Status = 'yes' | 'no' | 'lost' | 'alias' | 'stale';

interface Row {
  key: string;
  depth: number;
  label: string;
  module?: string; // clase si es un módulo
  shape?: string;
  numel?: number;
  tag?: 'P' | 'B' | 'b' | 'T';
  st?: [Status, Status, Status, Status]; // parameters(), optimizador, state_dict(), .to()
  dim?: boolean;
  note?: string;
}

const D_IN = 8;
const D = 16;
const D_OUT = 3;

const P_OK: [Status, Status, Status, Status] = ['yes', 'yes', 'yes', 'yes'];
const BUF: [Status, Status, Status, Status] = ['no', 'no', 'yes', 'yes'];
const LOST: [Status, Status, Status, Status] = ['lost', 'lost', 'lost', 'lost'];
const ALIAS: [Status, Status, Status, Status] = ['alias', 'alias', 'yes', 'alias'];

function linearRows(prefix: string, depth: number, din: number, dout: number, st: [Status, Status, Status, Status]): Row[] {
  return [
    { key: `${prefix}.weight`, depth, label: 'weight', shape: `(${dout}, ${din})`, numel: dout * din, tag: 'P', st },
    { key: `${prefix}.bias`, depth, label: 'bias', shape: `(${dout},)`, numel: dout, tag: 'P', st },
  ];
}

function blockRows(prefix: string, depth: number, st: [Status, Status, Status, Status], dim: boolean): Row[] {
  return [
    { key: `${prefix}.norm`, depth, label: 'norm', module: `LayerNorm(${D})`, dim },
    { key: `${prefix}.norm.weight`, depth: depth + 1, label: 'weight', shape: `(${D},)`, numel: D, tag: 'P', st, dim },
    { key: `${prefix}.norm.bias`, depth: depth + 1, label: 'bias', shape: `(${D},)`, numel: D, tag: 'P', st, dim },
    { key: `${prefix}.fc`, depth, label: 'fc', module: `Linear(${D}, ${D})`, dim },
    ...linearRows(`${prefix}.fc`, depth + 1, D, D, st).map((r) => ({ ...r, dim })),
  ];
}

function buildRows(blocks: Blocks, shared: boolean, scale: ScaleKind, replaceHead: boolean, en: boolean): Row[] {
  const rows: Row[] = [{ key: 'root', depth: 0, label: 'model', module: 'Net' }];
  const scaleSt: Record<ScaleKind, [Status, Status, Status, Status]> = {
    param: P_OK,
    buffer: BUF,
    'buffer-np': ['no', 'no', 'no', 'yes'],
    tensor: ['no', 'no', 'no', 'lost'],
  };
  const scaleTag: Record<ScaleKind, Row['tag']> = { param: 'P', buffer: 'B', 'buffer-np': 'b', tensor: 'T' };
  rows.push({ key: 'scale', depth: 1, label: 'scale', shape: '(1,)', numel: 1, tag: scaleTag[scale], st: scaleSt[scale] });
  rows.push({ key: 'inp', depth: 1, label: 'inp', module: `Linear(${D_IN}, ${D})` });
  rows.push(...linearRows('inp', 2, D_IN, D, P_OK));
  const isList = blocks === 'list';
  rows.push({ key: 'blocks', depth: 1, label: 'blocks', module: isList ? (en ? 'list (ordinary attribute)' : 'list (atributo normal)') : 'ModuleList', dim: isList, note: isList ? (en ? 'invisible to nn.Module' : 'invisible para nn.Module') : undefined });
  rows.push({ key: 'blocks.0', depth: 2, label: '0', module: 'Block', dim: isList });
  rows.push(...blockRows('blocks.0', 3, isList ? LOST : P_OK, isList));
  rows.push({ key: 'blocks.1', depth: 2, label: '1', module: 'Block', dim: isList, note: shared ? (en ? 'same instance as 0' : 'misma instancia que 0') : undefined });
  rows.push(...blockRows('blocks.1', 3, isList ? LOST : shared ? ALIAS : P_OK, isList));
  rows.push({ key: 'bn', depth: 1, label: 'bn', module: `BatchNorm1d(${D})` });
  rows.push(
    { key: 'bn.weight', depth: 2, label: 'weight', shape: `(${D},)`, numel: D, tag: 'P', st: P_OK },
    { key: 'bn.bias', depth: 2, label: 'bias', shape: `(${D},)`, numel: D, tag: 'P', st: P_OK },
    { key: 'bn.running_mean', depth: 2, label: 'running_mean', shape: `(${D},)`, numel: D, tag: 'B', st: BUF },
    { key: 'bn.running_var', depth: 2, label: 'running_var', shape: `(${D},)`, numel: D, tag: 'B', st: BUF },
    { key: 'bn.num_batches_tracked', depth: 2, label: 'num_batches_tracked', shape: '()', numel: 1, tag: 'B', st: BUF },
  );
  rows.push({ key: 'head', depth: 1, label: 'head', module: `Linear(${D}, ${D_OUT})`, note: replaceHead ? (en ? 'new, created after the optimizer' : 'nueva, creada después del optimizador') : undefined });
  rows.push(...linearRows('head', 2, D, D_OUT, replaceHead ? ['yes', 'lost', 'yes', 'yes'] : P_OK));
  if (replaceHead) {
    rows.push({ key: 'old', depth: 1, label: en ? 'old head' : 'cabeza antigua', module: en ? '(no longer in the model)' : '(ya no está en el modelo)', dim: true });
    rows.push(...linearRows('old', 2, D, D_OUT, ['no', 'stale', 'no', 'no']).map((r) => ({ ...r, dim: true })));
  }
  return rows;
}

/* ------------------------------------------------------------------ */

const STATUS_STYLE: Record<Status, { sym: string; color: string; title: string }> = {
  yes: { sym: '✓', color: 'var(--viz-3)', title: 'lo ve' },
  no: { sym: '·', color: 'var(--ink-muted)', title: 'no lo ve, y es lo esperado' },
  lost: { sym: '✗', color: 'var(--viz-8)', title: 'no lo ve, y es un error' },
  alias: { sym: '≡', color: 'var(--viz-7)', title: 'mismo tensor que blocks.0: se cuenta una vez' },
  stale: { sym: '!', color: 'var(--viz-2)', title: 'actualiza un tensor que ya no usa el modelo' },
};

const TAG_STYLE: Record<NonNullable<Row['tag']>, { text: string; color: string; title: string }> = {
  P: { text: 'P', color: 'var(--viz-1)', title: 'nn.Parameter' },
  B: { text: 'B', color: 'var(--viz-2)', title: 'buffer persistente' },
  b: { text: 'b', color: 'var(--viz-6)', title: 'buffer no persistente' },
  T: { text: 'T', color: 'var(--ink-3)', title: 'tensor normal (atributo de Python)' },
};

const COLS = ['parameters()', 'optimizador', 'state_dict()', '.to()'];
const COLS_SHORT = ['params', 'optim', 'state', '.to()'];
const COLS_MID = ['params()', 'optim', 'state_dict', '.to()'];

function codeLines(blocks: Blocks, shared: boolean, scale: ScaleKind, replaceHead: boolean) {
  const L: { text: string; changed?: boolean }[] = [
    { text: 'class Net(nn.Module):' },
    { text: '    def __init__(self, d_in=8, d=16, d_out=3):' },
    { text: '        super().__init__()' },
  ];
  const scaleLine: Record<ScaleKind, string> = {
    param: '        self.scale = nn.Parameter(torch.ones(1))',
    buffer: '        self.register_buffer("scale", torch.ones(1))',
    'buffer-np': '        self.register_buffer("scale", torch.ones(1), persistent=False)',
    tensor: '        self.scale = torch.ones(1)',
  };
  L.push({ text: scaleLine[scale], changed: scale !== 'param' });
  L.push({ text: '        self.inp = nn.Linear(d_in, d)' });
  if (shared) L.push({ text: '        b = Block(d)', changed: true });
  const items = shared ? '[b, b]' : '[Block(d), Block(d)]';
  L.push({ text: blocks === 'list' ? `        self.blocks = ${items}` : `        self.blocks = nn.ModuleList(${items})`, changed: blocks === 'list' || shared });
  L.push({ text: '        self.bn = nn.BatchNorm1d(d)' });
  L.push({ text: '        self.head = nn.Linear(d, d_out)' });
  L.push({ text: '' });
  L.push({ text: 'model = Net().to("cuda")' });
  L.push({ text: 'opt = torch.optim.AdamW(model.parameters(), lr=1e-3)' });
  if (replaceHead) L.push({ text: 'model.head = nn.Linear(16, 3).to("cuda")', changed: true });
  return L;
}

export default function ModuleTreeExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const statusEn: Record<Status, string> = { yes: 'visible', no: 'not visible, as expected', lost: 'not visible, which is an error', alias: 'same tensor as blocks.0: counted once', stale: 'updates a tensor no longer used by the model' };
  const tagEn: Record<NonNullable<Row['tag']>, string> = { P: 'nn.Parameter', B: 'persistent buffer', b: 'non-persistent buffer', T: 'ordinary tensor (Python attribute)' };
  const columns = en ? ['parameters()', 'optimizer', 'state_dict()', '.to()'] : COLS;
  const [blocks, setBlocks] = useState<Blocks>('modulelist');
  const [shared, setShared] = useState(false);
  const [scale, setScale] = useState<ScaleKind>('param');
  const [replaceHead, setReplaceHead] = useState(false);
  const [wrapRef, width] = useWidth<HTMLDivElement>(720);
  const wide = width >= 760;
  const narrow = width < 460;

  const rows = useMemo(() => buildRows(blocks, shared, scale, replaceHead, en), [blocks, shared, scale, replaceHead, en]);
  const code = codeLines(blocks, shared, scale, replaceHead);

  const tensors = rows.filter((r) => r.st && r.numel !== undefined);
  const sumWhere = (col: number, ok: Status[]) => tensors.filter((r) => ok.includes(r.st![col])).reduce((s, r) => s + r.numel!, 0);
  const countWhere = (col: number, ok: Status[]) => tensors.filter((r) => ok.includes(r.st![col])).length;
  const nParams = sumWhere(0, ['yes']);
  const nParamTensors = countWhere(0, ['yes']);
  const nOpt = sumWhere(1, ['yes', 'stale']);
  const nOptLive = sumWhere(1, ['yes']);
  const nKeys = countWhere(2, ['yes']);
  const notMoved = tensors.filter((r) => r.st![3] === 'lost').length;

  const issues: { tone: 'warn' | 'info' | 'good'; text: string }[] = [];
  if (blocks === 'list')
    issues.push({
      tone: 'warn',
      text: en ? 'Both blocks are in a Python list: `__setattr__` does not register them. Neither `parameters()`, the optimizer nor `state_dict()` sees them; `.to("cuda")` leaves them on the CPU (the forward pass will fail due to the device mismatch), and `eval()` does not reach them.' : `Los dos bloques están en una lista de Python: \`__setattr__\` no los registra. Ni \`parameters()\` ni el optimizador ni \`state_dict()\` los ven, \`.to("cuda")\` los deja en la CPU (el forward fallará por dispositivo) y \`eval()\` no les llega.`,
    });
  if (shared && blocks !== 'list')
    issues.push({
      tone: 'info',
      text: en ? 'One block registered twice: `parameters()` and `named_modules()` deduplicate by identity and count it once, but `state_dict()` saves both paths, which point to the same storage. This is how tied weights work.' : 'Un solo bloque registrado dos veces: `parameters()` y `named_modules()` deduplican por identidad y lo cuentan una vez, pero `state_dict()` guarda las dos rutas, que apuntan al mismo storage. Así funcionan los pesos atados.',
    });
  if (scale === 'tensor') issues.push({ tone: 'warn', text: en ? '`scale` is an ordinary attribute: it is not saved in the `state_dict` and `.to("cuda")` does not move it. If it must travel with the model, register it as a buffer.' : '`scale` es un atributo normal: no se guarda en el `state_dict` y `.to("cuda")` no lo mueve. Si debe viajar con el modelo, regístralo como buffer.' });
  if (scale === 'buffer') issues.push({ tone: 'good', text: en ? '`scale` is a buffer: model state that is not trained. It is saved and moved with the model, but the optimizer does not see it.' : '`scale` es un buffer: estado del modelo que no entrena. Se guarda y se mueve con él, pero el optimizador no lo ve.' });
  if (scale === 'buffer-np') issues.push({ tone: 'info', text: en ? 'Non-persistent buffer: moved by `.to()`, but not saved. Useful for tables that can be recomputed, such as a causal mask.' : 'Buffer no persistente: se mueve con `.to()`, pero no se guarda. Útil para tablas que se recalculan, como una máscara causal.' });
  if (replaceHead)
    issues.push({
      tone: 'warn',
      text: en ? `The optimizer retained references to the old head's tensors: it updates ${int(D * D_OUT + D_OUT)} numbers no longer involved in the forward pass, and the new head is never trained. Create the optimizer after assembling the model.` : `El optimizador guardó referencias a los tensores de la cabeza antigua: actualiza ${int(D * D_OUT + D_OUT)} números que ya no intervienen en el forward, y la cabeza nueva no se entrena nunca. Crea el optimizador después de montar el modelo.`,
    });

  const cellStyle: CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: 0 };
  const colW = narrow ? '2.55rem' : wide ? '4.1rem' : '5.6rem';

  const table = (
    <div role="table" aria-label={en ? 'Model tensors and what sees them' : 'Tensores del modelo y quién los ve'} style={{ minWidth: 0, fontSize: narrow ? '0.72rem' : '0.78rem' }}>
      <div
        role="row"
        style={{
          display: 'grid',
          gridTemplateColumns: `minmax(0, 1fr) repeat(4, ${colW})`,
          alignItems: 'end',
          padding: '0 0 0.3rem',
          borderBottom: '1px solid var(--line-strong)',
          color: 'var(--ink-3)',
          fontFamily: 'var(--font-mono)',
          fontSize: narrow ? '0.62rem' : '0.68rem',
        }}
      >
        <span role="columnheader">{en ? 'module / tensor' : 'módulo / tensor'}</span>
        {(narrow ? COLS_SHORT : wide ? COLS_MID : columns).map((c) => (
          <span key={c} role="columnheader" style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
            {c}
          </span>
        ))}
      </div>
      {rows.map((r) => {
        const isMod = !!r.module;
        return (
          <div
            key={r.key}
            role="row"
            style={{
              display: 'grid',
              gridTemplateColumns: `minmax(0, 1fr) repeat(4, ${colW})`,
              alignItems: 'center',
              minHeight: '1.45rem',
              borderBottom: '1px solid var(--line)',
              opacity: r.dim ? 0.62 : 1,
              background: isMod && r.depth <= 1 ? 'var(--surface-2)' : undefined,
            }}
          >
            <span role="cell" style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', minWidth: 0, paddingLeft: `${r.depth * (narrow ? 0.55 : 0.85)}rem`, overflow: 'hidden' }}>
              {r.tag && (
                <span
                  title={en ? tagEn[r.tag] : TAG_STYLE[r.tag].title}
                  style={{
                    flex: 'none',
                    width: '1.05rem',
                    height: '1.05rem',
                    borderRadius: '4px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.64rem',
                    fontWeight: 700,
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--viz-surface)',
                    background: TAG_STYLE[r.tag].color,
                  }}
                >
                  {TAG_STYLE[r.tag].text}
                </span>
              )}
              <code style={{ fontWeight: isMod ? 650 : 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0, textDecoration: r.dim && r.st ? 'line-through' : undefined }}>
                {r.label}
              </code>
              {isMod && (
                <span style={{ color: 'var(--ink-3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0, fontSize: '0.92em' }}>
                  {r.module}
                  {r.note ? ` · ${r.note}` : ''}
                </span>
              )}
              {!isMod && !narrow && r.shape && (
                <span style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap', fontSize: '0.9em' }}>
                  {r.shape}
                </span>
              )}
            </span>
            {r.st
              ? r.st.map((s, i) => (
                  <span key={i} role="cell" title={`${columns[i]}: ${en ? statusEn[s] : STATUS_STYLE[s].title}`} style={{ ...cellStyle, color: STATUS_STYLE[s].color, fontWeight: 700, fontSize: s === 'no' ? '1.1rem' : '0.95rem' }}>
                    {STATUS_STYLE[s].sym}
                  </span>
                ))
              : [0, 1, 2, 3].map((i) => <span key={i} role="cell" />)}
          </div>
        );
      })}
    </div>
  );

  const codePanel = (
    <pre
      aria-label={en ? 'Model code' : 'Código del modelo'}
      style={{
        margin: 0,
        padding: '0.6rem 0',
        borderRadius: 'var(--r-md, 8px)',
        background: 'var(--surface-2)',
        border: '1px solid var(--line)',
        fontFamily: 'var(--font-mono)',
        fontSize: narrow ? '0.66rem' : wide ? '0.69rem' : '0.74rem',
        lineHeight: 1.6,
        overflowX: 'auto',
        minWidth: 0,
      }}
    >
      {code.map((l, i) => (
        <div
          key={i}
          style={{
            padding: '0 0.7rem',
            whiteSpace: 'pre',
            background: l.changed ? 'color-mix(in srgb, var(--viz-2) 14%, transparent)' : undefined,
            boxShadow: l.changed ? 'inset 3px 0 0 var(--viz-2)' : undefined,
            minHeight: '1.2em',
          }}
        >
          {highlightPy(l.text)}
        </div>
      ))}
    </pre>
  );

  const legend = (
    <Legend
      items={[
        { label: 'P: `nn.Parameter`', color: TAG_STYLE.P.color, kind: 'area' },
        { label: 'B: buffer', color: TAG_STYLE.B.color, kind: 'area' },
        { label: en ? 'b: non-persistent buffer' : 'b: buffer no persistente', color: TAG_STYLE.b.color, kind: 'area' },
        { label: en ? 'T: ordinary tensor' : 'T: tensor normal', color: TAG_STYLE.T.color, kind: 'area' },
      ]}
    />
  );
  const symLegend: ReactNode = (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.2rem 0.9rem', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
      {(['yes', 'no', 'lost', 'alias', 'stale'] as Status[]).map((s) => (
        <span key={s} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
          <span style={{ color: STATUS_STYLE[s].color, fontWeight: 700, width: '0.8rem', textAlign: 'center' }}>{STATUS_STYLE[s].sym}</span>
          {en ? statusEn[s] : STATUS_STYLE[s].title}
        </span>
      ))}
    </div>
  );

  const legends = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
      {legend}
      {symLegend}
    </div>
  );
  const callouts = issues.length ? (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      {issues.map((m, i) => (
        <Callout key={i} tone={m.tone}>
          <RichText text={m.text} />
        </Callout>
      ))}
    </div>
  ) : null;

  return (
    <Widget
      layout="bottom"
      hint={en ? 'Change one thing at a time and see which columns turn red.' : 'Cambia una sola cosa cada vez y mira qué columnas se ponen en rojo.'}
      onReset={() => {
        setBlocks('modulelist');
        setShared(false);
        setScale('param');
        setReplaceHead(false);
      }}
      controls={
        <>
          <ControlGroup title={en ? 'Blocks' : 'Bloques'}>
            <Segmented
              label={en ? '`blocks` container' : 'Contenedor de `blocks`'}
              value={blocks}
              onChange={setBlocks}
              options={[
                { value: 'modulelist', label: '`nn.ModuleList`' },
                { value: 'list', label: en ? 'Python list' : 'lista de Python' },
              ]}
            />
            <Toggle label={en ? 'The same instance twice' : 'La misma instancia dos veces'} checked={shared} onChange={setShared} color="var(--viz-7)" />
          </ControlGroup>
          <ControlGroup title={en ? 'How `scale` is registered' : 'Cómo se registra `scale`'}>
            <Segmented
              value={scale}
              onChange={setScale}
              options={[
                { value: 'param', label: 'Parameter' },
                { value: 'buffer', label: 'buffer' },
                { value: 'buffer-np', label: en ? 'non-persistent' : 'no persistente' },
                { value: 'tensor', label: 'tensor' },
              ]}
            />
          </ControlGroup>
          <ControlGroup title={en ? 'After the optimizer' : 'Después del optimizador'}>
            <Toggle label={en ? 'Replace `model.head`' : 'Reemplazar `model.head`'} checked={replaceHead} onChange={setReplaceHead} color="var(--viz-2)" />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="`parameters()`" value={`${int(nParams)} (${nParamTensors} ${en ? 'tensors' : 'tensores'})`} />
          <Readout label={en ? 'updated by optimizer' : 'actualiza el optimizador'} value={nOpt === nOptLive ? int(nOpt) : en ? `${int(nOptLive)} live + ${int(nOpt - nOptLive)} orphaned` : `${int(nOptLive)} vivos + ${int(nOpt - nOptLive)} huérfanos`} emphasis />
          <Readout label={en ? '`state_dict()` keys' : 'claves de `state_dict()`'} value={String(nKeys)} />
          <Readout label={en ? 'not moved by `.to()`' : 'no los mueve `.to()`'} value={notMoved ? `${notMoved} ${en ? 'tensors' : 'tensores'}` : en ? 'none' : 'ninguno'} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: wide ? 'minmax(0, 0.92fr) minmax(0, 1.08fr)' : 'minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start', minWidth: 0 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem', minWidth: 0 }}>
            {codePanel}
            {wide && legends}
            {wide && callouts}
          </div>
          {table}
        </div>
        {!wide && callouts}
        {!wide && legends}
      </div>
    </Widget>
  );
}

