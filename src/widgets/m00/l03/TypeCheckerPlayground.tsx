import type { Locale } from '@/lib/i18n';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Widget, Select, Segmented, RichText } from '@/widgets/kit';
import { CodeView, Pill, useWidth, type CodeLine } from './lib';

type Bug = 0 | 1 | 2 | 3 | 4 | 5 | 6;
type Sizes = 'rect' | 'square';

const GOOD = 'var(--status-good)';
const BAD = 'var(--status-critical)';
const WARN = 'var(--status-warning)';
const NONE = 'var(--ink-3)';

const BUGS: { label: string; labelEn: string; short: string; what: string; whatEn: string }[] = [
  { label: 'Sin errores', labelEn: "No errors", short: '', what: 'El código está bien: `mypy` no protesta y los decoradores no saltan.', whatEn: "The code checks out. `mypy` reports no issues and the runtime decorators accept the calls." },
  { label: '1. Una lista en vez de un array', labelEn: "1. List passed as an array", short: 'lista', what: 'Se llama a `normalize` con una lista de listas, no con un `ndarray`.', whatEn: "`normalize` receives a nested list where its signature expects an `ndarray`." },
  { label: '2. Devolver None anotando int', labelEn: "2. Return None from an int annotation", short: 'None', what: '`best_match` se anota `-> int` aunque puede devolver `None`, y quien la llama se fía de la anotación.', whatEn: "`best_match` is annotated `-> int` but can return `None`, and callers rely on the annotation." },
  { label: '3. Optional sin comprobar', labelEn: "3. Unchecked Optional", short: 'Optional', what: 'La anotación es correcta (`int | None`), pero quien la llama indexa sin comprobar `None`.', whatEn: "The annotation `int | None` is correct. The caller indexes without checking for `None`." },
  { label: '4. Errata en un Literal', labelEn: "4. Typo in a Literal", short: 'Literal', what: 'Se pide la reducción `"avg"`, que no existe: solo hay `"mean"` y `"sum"`.', whatEn: "The call requests `\"avg\"`. The supported reductions are `\"mean\"` and `\"sum\"`." },
  { label: '5. Ejes intercambiados', labelEn: "5. Swapped axes", short: 'ejes', what: 'Se pasa `y.T`, de forma `(D, B)`, donde se espera `(batch, dim)`.', whatEn: "The call passes `y.T` with shape `(D, B)` where `(batch, dim)` is expected." },
  { label: '6. Norma por el eje equivocado', labelEn: "6. Norm along the wrong axis", short: 'eje', what: 'Dentro de `normalize`, la norma se calcula con `axis=0` (por columnas) en lugar de `axis=1` (por filas).', whatEn: "`normalize` computes column norms with `axis=0`. The intended computation is row norms with `axis=1`." },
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
function verdicts(bug: Bug, sizes: Sizes, en: boolean): [Verdict, Verdict, Verdict] {
  const sq = sizes === 'square';
  const n = sq ? '64' : '32';
  switch (bug) {
    case 0:
      return [
        { tag: (en ? "no warnings" : "sin avisos"), color: GOOD, msg: mono('Success: no issues found in 1 source file') },
        { tag: (en ? "no warnings" : "sin avisos"), color: GOOD, msg: (en ? "Every decorated call checks types and shapes, and all pass." : "Cada llamada decorada comprueba tipos y formas, y todas cuadran.") },
        { tag: (en ? "correct" : "correcto"), color: GOOD, msg: <RichText text={en ? "The first row of scores stays below the threshold. `best_match` returns `None`, and `label` is `'?'`." : "La primera fila de puntuaciones no supera el umbral, así que `best_match` devuelve `None` y `label` vale `'?'`."} /> },
      ];
    case 1:
      return [
        { tag: (en ? "detected" : "detecta"), color: GOOD, msg: mono('error: Argument 1 to "normalize" has incompatible type "list[Any]"; expected "ndarray[tuple[Any, ...], dtype[Any]]"  [arg-type]') },
        { tag: (en ? "detected" : "detecta"), color: GOOD, msg: mono("TypeCheckError: Type-check error whilst checking the parameters of normalize. The problem arose whilst typechecking parameter 'x'. Actual value: [array([...]), ...]") },
        { tag: (en ? "runs" : "funciona"), color: NONE, msg: <RichText text={en ? "NumPy converts the list on the fly and gets the same result. The input still violates the signature. A stricter function, such as one in PyTorch, could fail." : "Ningún error: NumPy convierte la lista sobre la marcha y el resultado es idéntico. Aquí el desliz es inocuo, pero la función ha recibido algo que su firma no admite, y otra función menos tolerante (una de PyTorch, por ejemplo) fallaría."} /> },
      ];
    case 2:
      return [
        { tag: (en ? "detected" : "detecta"), color: GOOD, msg: mono('error: Incompatible return value type (got "None", expected "int")  [return-value]') },
        { tag: (en ? "detected" : "detecta"), color: GOOD, msg: mono('BeartypeCallHintReturnViolation: Function best_match() return "None" violates type hint <class \'int\'>') },
        { tag: (en ? "downstream error" : "error lejos"), color: WARN, msg: <RichText text={en ? "`TypeError: list indices must be integers or slices, not NoneType` appears at `labels[i]`, several lines from the origin, and only when no score passes the threshold." : "`TypeError: list indices must be integers or slices, not NoneType` en `labels[i]`, a varias líneas del origen, y solo cuando ninguna puntuación supera el umbral."} /> },
      ];
    case 3:
      return [
        { tag: (en ? "detected" : "detecta"), color: GOOD, msg: mono('error: Invalid index type "int | None" for "list[str]"; expected type "SupportsIndex"  [index]') },
        { tag: (en ? "misses it" : "no lo ve"), color: NONE, msg: <RichText text={en ? "The decorated functions are correct. The error is in top-level code outside the runtime checks." : "Las funciones decoradas son correctas; el fallo está en código de nivel superior, que nadie comprueba en ejecución."} /> },
        { tag: (en ? "downstream error" : "error lejos"), color: WARN, msg: <RichText text={en ? "The same `TypeError` appears at `labels[i]` only in the rare branch. A test that misses that branch can pass." : "El mismo `TypeError` en `labels[i]`, y solo en la rama rara: el test que no la recorra pasará."} /> },
      ];
    case 4:
      return [
        { tag: (en ? "detected" : "detecta"), color: GOOD, msg: mono('error: Argument "how" to "reduce" has incompatible type "Literal[\'avg\']"; expected "Literal[\'mean\', \'sum\']"  [arg-type]') },
        { tag: (en ? "detected" : "detecta"), color: GOOD, msg: mono("BeartypeCallHintParamViolation: Function reduce() parameter how='avg' violates type hint typing.Literal['mean', 'sum']") },
        { tag: (en ? "silent" : "silencio"), color: BAD, msg: <RichText text={(en ? `The code returns the sum because \`how == "mean"\` is false. The loss is ${n} times larger and execution continues.` : `Ningún error: \`how == "mean"\` es falso y se devuelve la suma. La pérdida sale ${n} veces mayor y el experimento sigue como si nada.`)} /> },
      ];
    case 5:
      return sq
        ? [
            { tag: (en ? "misses it" : "no lo ve"), color: NONE, msg: <RichText text={en ? 'For `mypy`, `Float[Array, ...]` is just `ndarray`. The static type omits shape.' : 'Para `mypy`, `Float[Array, ...]` es solo `ndarray`: las formas no forman parte del tipo estático.'} /> },
            { tag: (en ? "misses it" : "no lo ve"), color: NONE, msg: <RichText text={en ? "With $B = D = 64$, `y.T` has shape `(64, 64)`, binding `batch=64` and `dim=64` just like `y`. The shape check passes." : "Con $B = D = 64$, `y.T` tiene forma `(64, 64)`: liga `batch=64` y `dim=64`, igual que `y`. Todo cuadra."} /> },
            { tag: (en ? "silent" : "silencio"), color: BAD, msg: <RichText text={en ? "`(64, 64) @ (64, 10)` is valid and `s` has the expected shape. Each row now corresponds to a dimension instead of an example." : "`(64, 64) @ (64, 10)` encaja y `s` sale con la forma esperada, pero cada fila corresponde a una dimensión, no a un ejemplo."} /> },
          ]
        : [
            { tag: (en ? "misses it" : "no lo ve"), color: NONE, msg: <RichText text={en ? 'For `mypy`, `Float[Array, ...]` is just `ndarray`. The static type omits shape.' : 'Para `mypy`, `Float[Array, ...]` es solo `ndarray`: las formas no forman parte del tipo estático.'} /> },
            { tag: (en ? "detected" : "detecta"), color: GOOD, msg: mono("TypeCheckError: ... parameters of scores. The problem arose whilst typechecking parameter 'keys'. Actual value: f64[10,64](numpy) ... batch=64  dim=32  n=10") },
            { tag: (en ? "cryptic error" : "error críptico"), color: WARN, msg: mono('ValueError: matmul: Input operand 1 has a mismatch in its core dimension 0, with gufunc signature (n?,k),(k,m?)->(n?,m?) (size 64 is different from 32)') },
          ];
    case 6:
      return [
        { tag: (en ? "misses it" : "no lo ve"), color: NONE, msg: <RichText text={en ? "The types are identical. Both `axis=0` and `axis=1` supply integers." : "Los tipos son idénticos: `axis=0` y `axis=1` son dos enteros."} /> },
        { tag: (en ? "misses it" : "no lo ve"), color: NONE, msg: <RichText text={en ? "`norms` has shape `(1, dim)`, and broadcasting in the division preserves the `(batch, dim)` output shape." : "`norms` tiene forma `(1, dim)` y la división hace broadcasting: la salida sigue siendo `(batch, dim)`."} /> },
        { tag: (en ? "silent" : "silencio"), color: BAD, msg: <RichText text={en ? "The code runs and the loss changes from 0.22 to 0.80 on these data. A property test catches the error, for example `assert np.allclose(np.linalg.norm(y, axis=1), 1)`." : "Ningún error, y la pérdida cambia (de 0.22 a 0.80 con estos datos). Solo lo atrapa un test de la propiedad: `assert np.allclose(np.linalg.norm(y, axis=1), 1)`."} /> },
      ];
  }
}

const TOOLS = [
  { name: 'mypy', nameEn: 'mypy', when: 'antes de ejecutar', whenEn: 'before execution' },
  { name: 'jaxtyping + beartype', nameEn: 'jaxtyping + beartype', when: 'al ejecutar, en cada llamada', whenEn: 'on each call at runtime' },
  { name: 'Python sin herramientas', nameEn: 'Plain Python', when: 'qué pasa de verdad', whenEn: 'actual behavior' },
];

function Card({ tool, v, locale }: { tool: (typeof TOOLS)[number]; v: Verdict; locale: Locale }) {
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
          {locale === 'en' ? tool.nameEn : tool.name} <span style={{ color: 'var(--ink-3)', fontWeight: 400, fontSize: '0.88em' }}>· {locale === 'en' ? tool.whenEn : tool.when}</span>
        </span>
        <Pill color={v.color}>{v.tag}</Pill>
      </div>
      <div style={{ fontSize: '0.84rem', color: 'var(--ink-2)', lineHeight: 1.45 }}>{v.msg}</div>
    </div>
  );
}

const cellStyle: CSSProperties = { padding: '0.22rem 0.15rem', textAlign: 'center', borderTop: '1px solid var(--line)', whiteSpace: 'nowrap', background: 'none' };
const headStyle: CSSProperties = { padding: '0 0.15rem 0.2rem', textAlign: 'center', fontWeight: 500, whiteSpace: 'nowrap', background: 'none', border: 0 };

/**
 * Interactivo 2 de m00-l03: el verificador de tipos como compañero.
 * El lector introduce uno de seis errores típicos en un módulo numérico anotado con jaxtyping y beartype, y ve qué
 * dice cada herramienta: mypy (estático), la comprobación de tipos y formas en ejecución, y Python sin ayuda.
 * Con B = D la comprobación de formas pierde el error de ejes intercambiados; el eje equivocado no lo ve nadie.
 * La tabla del panel se rellena con los errores ya probados.
 */
export default function TypeCheckerPlayground({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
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
  const v = verdicts(bug, sizes, en);

  const short = (x: Verdict, k: number) => {
    const sym = k === 2 ? (x.color === WARN ? 'error' : x.color === BAD ? (en ? "silent" : "silencio") : 'ok') : x.color === GOOD ? (en ? "yes" : "sí") : 'no';
    return <span style={{ color: x.color, fontWeight: 600 }}>{sym}</span>;
  };
  const rows: { key: string; label: string; b: Bug; s: Sizes }[] = [
    { key: '1', label: (en ? "1 list" : "1 lista"), b: 1, s: 'rect' },
    { key: '2', label: '2 None', b: 2, s: 'rect' },
    { key: '3', label: '3 Optional', b: 3, s: 'rect' },
    { key: '4', label: '4 Literal', b: 4, s: 'rect' },
    { key: '5rect', label: (en ? "5 axes, B≠D" : "5 ejes, B≠D"), b: 5, s: 'rect' },
    { key: '5square', label: (en ? "5 axes, B=D" : "5 ejes, B=D"), b: 5, s: 'square' },
    { key: '6', label: (en ? "6 axis" : "6 eje"), b: 6, s: 'rect' },
  ];

  return (
    <Widget locale={locale}
      hint={en ? "Introduce each error and compare the three columns. For case 5, also try $B = D$." : "Introduce cada error y lee las tres columnas. En el 5, prueba también con $B = D$."}
      onReset={() => {
        setBug(5);
        setSizes('rect');
        setSeen({ '5rect': true });
      }}
      controls={
        <>
          <Select label={en ? "Introduced error" : "Error introducido"} value={String(bug)} onChange={(s) => choose(Number(s) as Bug, sizes)} options={BUGS.map((b, i) => ({ value: String(i), label: en ? b.labelEn : b.label }))} />
          <Segmented
            label={en ? "Shape of x, (B, D)" : "Forma de x, (B, D)"}
            value={sizes}
            onChange={(s) => choose(bug, s)}
            options={[
              { value: 'rect', label: '(32, 64)' },
              { value: 'square', label: '(64, 64)' },
            ]}
          />
        </>
      }
      readouts={
        <div style={{ fontSize: '0.8rem', minWidth: 0, maxWidth: '100%' }}>
          <div style={{ fontWeight: 600, color: 'var(--ink-2)', marginBottom: '0.3rem' }}>{en ? 'What you found' : 'Lo que has descubierto'}</div>
          <table style={{ display: 'table', width: '100%', minWidth: 0, margin: 0, borderCollapse: 'collapse', fontSize: '0.78rem' }}>
            <thead>
              <tr style={{ color: 'var(--ink-3)' }}>
                <th style={{ ...headStyle, textAlign: 'left' }}>error</th>
                <th style={headStyle}>mypy</th>
                <th style={headStyle}>{en ? 'shapes' : 'formas'}</th>
                <th style={headStyle}>Python</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const vv = verdicts(r.b, r.s, en);
                const shown = seen[r.key];
                const active = r.b === bug && (r.b !== 5 || r.s === sizes);
                return (
                  <tr key={r.key} style={{ background: active ? 'var(--accent-softer)' : undefined, cursor: 'pointer' }} onClick={() => choose(r.b, r.s)}>
                    <td style={{ ...cellStyle, textAlign: 'left', whiteSpace: 'normal' }}>{r.label}</td>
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
          <RichText text={en ? BUGS[bug].whatEn : BUGS[bug].what} />
        </div>
        <CodeView lines={code(bug)} fontSize={narrow ? '0.68rem' : '0.76rem'} />
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.45rem' }}>
          {TOOLS.map((t, k) => (
            <Card key={t.name} tool={t} v={v[k]} locale={locale} />
          ))}
        </div>
      </div>
    </Widget>
  );
}
