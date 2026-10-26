import { useState, type CSSProperties, type ReactNode } from 'react';
import { Widget, Select, Segmented, RichText } from '@/widgets/kit';
import { CodeView, Pill, useWidth, type CodeLine } from './lib';

type Bug = 0 | 1 | 2 | 3 | 4 | 5 | 6;
type Sizes = 'rect' | 'square';

const GOOD = 'var(--status-good)';
const BAD = 'var(--status-critical)';
const WARN = 'var(--status-warning)';
const NONE = 'var(--ink-3)';

const BUGS: { label: string; short: string; what: string }[] = [
  { label: 'Sin errores', short: '', what: 'El código está bien: `mypy` no protesta y los decoradores no saltan.' },
  { label: '1. Una lista en vez de un array', short: 'lista', what: 'Se llama a `normalize` con una lista de listas, no con un `ndarray`.' },
  { label: '2. Devolver None anotando int', short: 'None', what: '`best_match` se anota `-> int` aunque puede devolver `None`, y quien la llama se fía de la anotación.' },
  { label: '3. Optional sin comprobar', short: 'Optional', what: 'La anotación es correcta (`int | None`), pero quien la llama indexa sin comprobar `None`.' },
  { label: '4. Errata en un Literal', short: 'Literal', what: 'Se pide la reducción `"avg"`, que no existe: solo hay `"mean"` y `"sum"`.' },
  { label: '5. Ejes intercambiados', short: 'ejes', what: 'Se pasa `y.T`, de forma `(D, B)`, donde se espera `(batch, dim)`.' },
  { label: '6. Norma por el eje equivocado', short: 'eje', what: 'Dentro de `normalize`, la norma se calcula con `axis=0` (por columnas) en lugar de `axis=1` (por filas).' },
];

function code(bug: Bug): CodeLine[] {
  const L = (text: string, on = false): CodeLine => (on ? { text, tint: BAD, bar: BAD } : { text });
  return [
    L('@jaxtyped(typechecker=beartype)'),
    L('def normalize(x: Float[Array, "batch dim"]) -> Float[Array, "batch dim"]:'),
    L(`    norms = np.linalg.norm(x, axis=${bug === 6 ? 0 : 1}, keepdims=True)`, bug === 6),
    L('    return x / norms'),
    L(''),
    L('@jaxtyped(typechecker=beartype)'),
    L('def scores(q: Float[Array, "batch dim"],'),
    L('           keys: Float[Array, "n dim"]) -> Float[Array, "batch n"]:'),
    L('    return q @ keys.T'),
    L(''),
    L('@beartype'),
    L(`def best_match(s: Float[Array, "n"], threshold: float) -> ${bug === 2 ? 'int' : 'int | None'}:`, bug === 2),
    L('    i = int(np.argmax(s))'),
    L('    if s[i] < threshold:'),
    L('        return None'),
    L('    return i'),
    L(''),
    L('@beartype'),
    L('def reduce(losses: Float[Array, "batch"], how: Literal["mean", "sum"]) -> float:'),
    L('    return float(losses.mean() if how == "mean" else losses.sum())'),
    L(''),
    L(bug === 1 ? 'y = normalize(list(x))           # lista de B filas' : 'y = normalize(x)                 # x: (B, D)', bug === 1),
    L(bug === 5 ? 's = scores(y.T, keys)            # keys: (N, D)' : 's = scores(y, keys)              # keys: (N, D)', bug === 5),
    L('i = best_match(s[0], threshold=0.9)'),
    L(bug === 2 || bug === 3 ? 'label = labels[i]' : 'label = labels[i] if i is not None else "?"', bug === 2 || bug === 3),
    L(`loss = reduce(s.max(axis=1), how=${bug === 4 ? '"avg"' : '"mean"'})`, bug === 4),
  ];
}

type Verdict = { tag: string; color: string; msg: ReactNode };
const mono = (s: string) => <code style={{ fontFamily: 'var(--font-mono)', fontVariantLigatures: 'none', fontSize: '0.92em', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{s}</code>;

/** diagnóstico de cada herramienta, con los mensajes reales de mypy 2.4, jaxtyping 0.3 y beartype 0.23 (abreviados) */
function verdicts(bug: Bug, sizes: Sizes): [Verdict, Verdict, Verdict] {
  const sq = sizes === 'square';
  const n = sq ? '64' : '32';
  switch (bug) {
    case 0:
      return [
        { tag: 'sin avisos', color: GOOD, msg: mono('Success: no issues found in 1 source file') },
        { tag: 'sin avisos', color: GOOD, msg: 'Cada llamada decorada comprueba tipos y formas, y todas cuadran.' },
        { tag: 'correcto', color: GOOD, msg: <RichText text="La primera fila de puntuaciones no supera el umbral, así que `best_match` devuelve `None` y `label` vale `'?'`." /> },
      ];
    case 1:
      return [
        { tag: 'detecta', color: GOOD, msg: mono('error: Argument 1 to "normalize" has incompatible type "list[Any]"; expected "ndarray[tuple[Any, ...], dtype[Any]]"  [arg-type]') },
        { tag: 'detecta', color: GOOD, msg: mono("TypeCheckError: Type-check error whilst checking the parameters of normalize. The problem arose whilst typechecking parameter 'x'. Actual value: [array([...]), ...]") },
        { tag: 'funciona', color: NONE, msg: <RichText text="Ningún error: NumPy convierte la lista sobre la marcha y el resultado es idéntico. Aquí el desliz es inocuo, pero la función ha recibido algo que su firma no admite, y otra función menos tolerante (una de PyTorch, por ejemplo) fallaría." /> },
      ];
    case 2:
      return [
        { tag: 'detecta', color: GOOD, msg: mono('error: Incompatible return value type (got "None", expected "int")  [return-value]') },
        { tag: 'detecta', color: GOOD, msg: mono('BeartypeCallHintReturnViolation: Function best_match() return "None" violates type hint <class \'int\'>') },
        { tag: 'error lejos', color: WARN, msg: <RichText text="`TypeError: list indices must be integers or slices, not NoneType` en `labels[i]`, a varias líneas del origen, y solo cuando ninguna puntuación supera el umbral." /> },
      ];
    case 3:
      return [
        { tag: 'detecta', color: GOOD, msg: mono('error: Invalid index type "int | None" for "list[str]"; expected type "SupportsIndex"  [index]') },
        { tag: 'no lo ve', color: NONE, msg: <RichText text="Las funciones decoradas son correctas; el fallo está en código de nivel superior, que nadie comprueba en ejecución." /> },
        { tag: 'error lejos', color: WARN, msg: <RichText text="El mismo `TypeError` en `labels[i]`, y solo en la rama rara: el test que no la recorra pasará." /> },
      ];
    case 4:
      return [
        { tag: 'detecta', color: GOOD, msg: mono('error: Argument "how" to "reduce" has incompatible type "Literal[\'avg\']"; expected "Literal[\'mean\', \'sum\']"  [arg-type]') },
        { tag: 'detecta', color: GOOD, msg: mono("BeartypeCallHintParamViolation: Function reduce() parameter how='avg' violates type hint typing.Literal['mean', 'sum']") },
        { tag: 'silencio', color: BAD, msg: <RichText text={`Ningún error: \`how == "mean"\` es falso y se devuelve la suma. La pérdida sale ${n} veces mayor y el experimento sigue como si nada.`} /> },
      ];
    case 5:
      return sq
        ? [
            { tag: 'no lo ve', color: NONE, msg: <RichText text="Para `mypy`, `Float[Array, ...]` es solo `ndarray`: las formas no forman parte del tipo estático." /> },
            { tag: 'no lo ve', color: NONE, msg: <RichText text="Con $B = D = 64$, `y.T` tiene forma `(64, 64)`: liga `batch=64` y `dim=64`, igual que `y`. Todo cuadra." /> },
            { tag: 'silencio', color: BAD, msg: <RichText text="`(64, 64) @ (64, 10)` encaja y `s` sale con la forma esperada, pero cada fila corresponde a una dimensión, no a un ejemplo." /> },
          ]
        : [
            { tag: 'no lo ve', color: NONE, msg: <RichText text="Para `mypy`, `Float[Array, ...]` es solo `ndarray`: las formas no forman parte del tipo estático." /> },
            { tag: 'detecta', color: GOOD, msg: mono("TypeCheckError: ... parameters of scores. The problem arose whilst typechecking parameter 'keys'. Actual value: f64[10,64](numpy) ... batch=64  dim=32  n=10") },
            { tag: 'error críptico', color: WARN, msg: mono('ValueError: matmul: Input operand 1 has a mismatch in its core dimension 0, with gufunc signature (n?,k),(k,m?)->(n?,m?) (size 64 is different from 32)') },
          ];
    case 6:
      return [
        { tag: 'no lo ve', color: NONE, msg: <RichText text="Los tipos son idénticos: `axis=0` y `axis=1` son dos enteros." /> },
        { tag: 'no lo ve', color: NONE, msg: <RichText text="`norms` tiene forma `(1, dim)` y la división hace broadcasting: la salida sigue siendo `(batch, dim)`." /> },
        { tag: 'silencio', color: BAD, msg: <RichText text="Ningún error, y la pérdida cambia (de 0.22 a 0.80 con estos datos). Solo lo atrapa un test de la propiedad: `assert np.allclose(np.linalg.norm(y, axis=1), 1)`." /> },
      ];
  }
}

const TOOLS = [
  { name: 'mypy', when: 'antes de ejecutar' },
  { name: 'jaxtyping + beartype', when: 'al ejecutar, en cada llamada' },
  { name: 'Python sin herramientas', when: 'qué pasa de verdad' },
];

function Card({ tool, v }: { tool: (typeof TOOLS)[number]; v: Verdict }) {
  return (
    <div
      style={{
        minWidth: 0,
        border: '1px solid var(--line)',
        borderLeft: `3px solid ${v.color}`,
        borderRadius: 'var(--r-md)',
        padding: '0.5rem 0.65rem',
        background: 'var(--surface)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.3rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 650 }}>
          {tool.name} <span style={{ color: 'var(--ink-3)', fontWeight: 400, fontSize: '0.88em' }}>· {tool.when}</span>
        </span>
        <Pill color={v.color}>{v.tag}</Pill>
      </div>
      <div style={{ fontSize: '0.84rem', color: 'var(--ink-2)', lineHeight: 1.45 }}>{v.msg}</div>
    </div>
  );
}

const cellStyle: CSSProperties = { padding: '0.22rem 0.15rem', textAlign: 'center', borderTop: '1px solid var(--line)', whiteSpace: 'nowrap' };

/**
 * Interactivo 2 de m00-l03: el verificador de tipos como compañero.
 * El lector introduce uno de seis errores típicos en un módulo numérico anotado con jaxtyping y beartype, y ve qué
 * dice cada herramienta: mypy (estático), la comprobación de tipos y formas en ejecución, y Python sin ayuda.
 * Con B = D la comprobación de formas pierde el error de ejes intercambiados; el eje equivocado no lo ve nadie.
 * La tabla del panel se rellena con los errores ya probados.
 */
export default function TypeCheckerPlayground() {
  const [bug, setBug] = useState<Bug>(5);
  const [sizes, setSizes] = useState<Sizes>('rect');
  const [seen, setSeen] = useState<Record<string, boolean>>({ '5rect': true });
  const [ref, width] = useWidth();
  const narrow = width < 520;

  const choose = (b: Bug, s: Sizes) => {
    setBug(b);
    setSizes(s);
    setSeen((m) => ({ ...m, [`${b}${b === 5 ? s : ''}`]: true }));
  };
  const v = verdicts(bug, sizes);

  const short = (x: Verdict, k: number) => {
    const sym = k === 2 ? (x.color === WARN ? 'error' : x.color === BAD ? 'silencio' : 'ok') : x.color === GOOD ? 'sí' : 'no';
    return <span style={{ color: x.color, fontWeight: 600 }}>{sym}</span>;
  };
  const rows: { key: string; label: string; b: Bug; s: Sizes }[] = [
    { key: '1', label: '1 lista', b: 1, s: 'rect' },
    { key: '2', label: '2 None', b: 2, s: 'rect' },
    { key: '3', label: '3 Optional', b: 3, s: 'rect' },
    { key: '4', label: '4 Literal', b: 4, s: 'rect' },
    { key: '5rect', label: '5 ejes, B≠D', b: 5, s: 'rect' },
    { key: '5square', label: '5 ejes, B=D', b: 5, s: 'square' },
    { key: '6', label: '6 eje', b: 6, s: 'rect' },
  ];

  return (
    <Widget
      hint="Introduce cada error y lee las tres columnas. En el 5, prueba también con $B = D$."
      onReset={() => {
        setBug(5);
        setSizes('rect');
        setSeen({ '5rect': true });
      }}
      controls={
        <>
          <Select label="Error introducido" value={String(bug)} onChange={(s) => choose(Number(s) as Bug, sizes)} options={BUGS.map((b, i) => ({ value: String(i), label: b.label }))} />
          <Segmented
            label="Tamaños de los datos"
            value={sizes}
            onChange={(s) => choose(bug, s)}
            options={[
              { value: 'rect', label: '$B = 32,\\ D = 64$' },
              { value: 'square', label: '$B = D = 64$' },
            ]}
          />
        </>
      }
      readouts={
        <div style={{ fontSize: '0.8rem' }}>
          <div style={{ fontWeight: 600, color: 'var(--ink-2)', marginBottom: '0.3rem' }}>Lo que has descubierto</div>
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', fontSize: '0.78rem' }}>
            <colgroup>
              <col style={{ width: '40%' }} />
              <col style={{ width: '17%' }} />
              <col style={{ width: '19%' }} />
              <col style={{ width: '24%' }} />
            </colgroup>
            <thead>
              <tr style={{ color: 'var(--ink-3)' }}>
                <th style={{ textAlign: 'left', fontWeight: 500 }}>error</th>
                <th style={{ fontWeight: 500 }}>mypy</th>
                <th style={{ fontWeight: 500 }}>formas</th>
                <th style={{ fontWeight: 500 }}>Python</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const vv = verdicts(r.b, r.s);
                const shown = seen[r.key];
                const active = r.b === bug && (r.b !== 5 || r.s === sizes);
                return (
                  <tr key={r.key} style={{ background: active ? 'var(--accent-softer)' : undefined, cursor: 'pointer' }} onClick={() => choose(r.b, r.s)}>
                    <td style={{ ...cellStyle, textAlign: 'left', whiteSpace: 'nowrap' }}>{r.label}</td>
                    {[0, 1, 2].map((k) => (
                      <td key={k} style={cellStyle}>
                        {shown ? short(vv[k], k) : <span style={{ color: 'var(--ink-3)' }}>?</span>}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      }
    >
      <div ref={ref} style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        <div style={{ fontSize: '0.86rem', color: 'var(--ink-2)', minHeight: '2.6em' }}>
          <RichText text={BUGS[bug].what} />
        </div>
        <CodeView lines={code(bug)} fontSize={narrow ? '0.68rem' : '0.76rem'} />
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.45rem' }}>
          {TOOLS.map((t, k) => (
            <Card key={t.name} tool={t} v={v[k]} />
          ))}
        </div>
      </div>
    </Widget>
  );
}
