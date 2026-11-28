import type { Locale } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { Widget, Select, Readout, Callout, RichText, useStepper, Player } from '@/widgets/kit';
import { CodeView, useWidth, type CodeLine } from './lib';

interface TStep {
  /** línea activa en el código fuente y en el equivalente explícito */
  src: number;
  sug: number;
  /** método especial invocado en este paso (si lo hay) */
  call?: string;
  note: string;
  noteEn: string;
  /** estado global relevante (modo de gradiente...) */
  state?: string;
  err?: boolean;
}
interface Construct {
  label: string;
  labelEn?: string;
  source: string[];
  desugared: string[];
  steps: TStep[];
  stateLabel?: string;
}

const CONSTRUCTS: Record<string, Construct> = {
  for: {
    label: 'for sobre un cargador', labelEn: 'for over a loader',
    source: ['for batch in loader:', '    train_step(batch)'],
    desugared: ['_it = iter(loader)', 'while True:', '    try:', '        batch = next(_it)', '    except StopIteration:', '        break', '    train_step(batch)'],
    steps: [
      { src: 0, sug: 0, call: 'Loader.__iter__(loader)', note: '`iter(loader)` busca `__iter__` **en el tipo** y lo llama. Devuelve un iterador **nuevo** cada vez (aquí un generador; en un `DataLoader`, un objeto iterador propio): por eso cada época vuelve a empezar.', noteEn: "`iter(loader)` looks up `__iter__` **on the type** and calls it. It returns a **new** iterator each time, a generator here or a dedicated iterator in a `DataLoader`. That resets iteration each epoch." },
      { src: 0, sug: 3, call: 'generator.__next__(_it)', note: '`next` pide el siguiente elemento: `batch = [0, 1, 2]`.', noteEn: "`next` requests the next item, `batch = [0, 1, 2]`." },
      { src: 1, sug: 6, note: 'El cuerpo del bucle es código normal: ningún método especial.', noteEn: "The loop body runs ordinary code with no special method call." },
      { src: 0, sug: 3, call: 'generator.__next__(_it)', note: 'Siguiente lote: `batch = [3, 4, 5]`.', noteEn: "The next batch is `batch = [3, 4, 5]`." },
      { src: 1, sug: 6, note: 'Segunda iteración del cuerpo.', noteEn: "The body runs a second time." },
      { src: 0, sug: 3, call: 'generator.__next__(_it)', note: 'No quedan datos: `__next__` **lanza** `StopIteration`. Así señala un iterador que se ha agotado.', noteEn: "With no data left, `__next__` **raises** `StopIteration` to signal exhaustion.", err: true },
      { src: 0, sug: 5, note: 'El `for` atrapa `StopIteration` y termina sin error. Un segundo `next(_it)` volvería a lanzarla: el iterador no se reinicia.', noteEn: "The `for` loop catches `StopIteration` and exits normally. Another `next(_it)` raises it again because the iterator stays exhausted." },
    ],
  },
  with: {
    label: 'with torch.no_grad()',
    source: ['with torch.no_grad():', '    logits = model(x)'],
    desugared: [
      'mgr = torch.no_grad()',
      'enter, exit = type(mgr).__enter__, type(mgr).__exit__',
      'enter(mgr)',
      'hit_except = False',
      'try:',
      '    logits = model(x)',
      'except BaseException as e:',
      '    hit_except = True',
      '    if not exit(mgr, type(e), e, e.__traceback__):',
      '        raise',
      'finally:',
      '    if not hit_except:',
      '        exit(mgr, None, None, None)',
    ],
    stateLabel: 'Modo de gradiente',
    steps: [
      { src: 0, sug: 0, call: 'no_grad.__init__(mgr)', note: 'Se evalúa la expresión del `with`: un objeto gestor de contexto.', noteEn: "The `with` expression evaluates to a context manager object.", state: 'activado' },
      { src: 0, sug: 2, call: 'no_grad.__enter__(mgr)', note: '`__enter__` guarda el modo anterior (`prev = True`) y desactiva el registro del grafo de autograd.', noteEn: "`__enter__` saves the previous mode (`prev = True`) and disables autograd graph recording.", state: 'desactivado' },
      { src: 1, sug: 5, note: 'El cuerpo se ejecuta sin construir grafo: menos memoria, nada que retropropagar.', noteEn: "The body builds no graph, using less memory and leaving nothing for backpropagation.", state: 'desactivado' },
      { src: 0, sug: 12, call: 'no_grad.__exit__(mgr, None, None, None)', note: 'Sin excepción, `__exit__` recibe tres `None` y restaura `prev`.', noteEn: "Without an exception, `__exit__` receives three `None` values and restores `prev`.", state: 'activado' },
    ],
  },
  withErr: {
    label: 'with torch.no_grad(), con excepción', labelEn: 'with torch.no_grad(), with an exception',
    source: ['with torch.no_grad():', '    logits = model(x)   # lanza RuntimeError'],
    desugared: [] as string[],
    stateLabel: 'Modo de gradiente',
    steps: [
      { src: 0, sug: 0, call: 'no_grad.__init__(mgr)', note: 'Mismo comienzo.', noteEn: "The sequence begins as before.", state: 'activado' },
      { src: 0, sug: 2, call: 'no_grad.__enter__(mgr)', note: 'Se guarda `prev = True` y se desactiva el gradiente.', noteEn: "It saves `prev = True` and disables gradient recording.", state: 'desactivado' },
      { src: 1, sug: 5, note: 'El cuerpo lanza `RuntimeError` (formas incompatibles, por ejemplo).', noteEn: "The body raises `RuntimeError`, for example because of incompatible shapes.", state: 'desactivado', err: true },
      { src: 0, sug: 8, call: 'no_grad.__exit__(mgr, RuntimeError, e, tb)', note: '`__exit__` se ejecuta **igualmente**, recibe la excepción y restaura el modo. Devuelve un valor falso: no la suprime.', noteEn: "`__exit__` **still runs**, receives the exception, and restores the mode. Returning a false value lets the exception propagate.", state: 'activado' },
      { src: 0, sug: 9, note: 'La excepción se propaga, pero el estado global ya está como estaba. Esa es la garantía que da `with`.', noteEn: "The exception propagates after `with` restores global state.", state: 'activado', err: true },
    ],
  },
  call: {
    label: 'model(x)',
    source: ['y = model(x)'],
    desugared: [
      'y = type(model).__call__(model, x)',
      '# nn.Module.__call__, simplificado:',
      '#   for h in pre_hooks: h(model, (x,))',
      '#   out = model.forward(x)',
      '#   for h in hooks: h(model, (x,), out)',
      '#   return out',
    ],
    steps: [
      { src: 0, sug: 0, call: 'Module.__call__(model, x)', note: 'Llamar a un objeto es llamar a `__call__` de su tipo. Para un `nn.Module` lo define la clase base, no tu modelo.', noteEn: "Calling an object invokes its type's `__call__`. For an `nn.Module`, the base class defines it." },
      { src: 0, sug: 2, note: 'Primero corren los *pre-hooks* registrados (por ejemplo, para inspeccionar o modificar la entrada).', noteEn: "Registered *pre-hooks* run first, for example to inspect or modify the input." },
      { src: 0, sug: 3, call: 'MLP.forward(model, x)', note: 'Después, tu `forward`. Por eso se escribe `model(x)` y no `model.forward(x)`: lo segundo se salta los hooks.', noteEn: "Then your `forward` runs. Calling `model(x)` runs the hooks, which a direct call to `model.forward(x)` bypasses." },
      { src: 0, sug: 4, note: 'Los *forward hooks* ven la salida: así funcionan muchas herramientas de depuración e interpretabilidad.', noteEn: "The *forward hooks* see the output. Many debugging and interpretability tools work this way." },
      { src: 0, sug: 5, note: 'Se devuelve la salida de `forward`.', noteEn: "The result of `forward` is returned." },
    ],
  },
  attr: {
    label: 'model.w = Parameter(...)',
    source: ['model.w = nn.Parameter(torch.randn(3))', 'print(model.w)'],
    desugared: [
      'type(model).__setattr__(model, "w", p)',
      '#   Module.__setattr__: p es un Parameter,',
      '#   lo guarda en model._parameters["w"]',
      'type(model).__getattribute__(model, "w")',
      '#   no está en model.__dict__ ni en la clase',
      'type(model).__getattr__(model, "w")',
      '#   Module.__getattr__ busca en _parameters',
    ],
    steps: [
      { src: 0, sug: 0, call: 'Module.__setattr__(model, "w", p)', note: 'Toda asignación de atributo pasa por `__setattr__`. `nn.Module` la intercepta para **registrar** los parámetros.', noteEn: "Attribute assignments go through `__setattr__`. `nn.Module` intercepts them to **register** parameters." },
      { src: 0, sug: 2, note: 'El parámetro va a `model._parameters`, no a `model.__dict__`. Así `model.parameters()` lo encuentra y el optimizador lo actualizará.', noteEn: "The parameter is registered in `model._parameters`. This lets `model.parameters()` find it so the optimizer can update it." },
      { src: 1, sug: 3, call: 'object.__getattribute__(model, "w")', note: 'Leer un atributo empieza por la búsqueda normal (instancia, clase y sus bases)...', noteEn: "Reading an attribute starts with ordinary lookup on the instance, class, and base classes…" },
      { src: 1, sug: 4, note: '...que falla, porque `w` no está en `__dict__`, y lanza `AttributeError`.', noteEn: "…which raises `AttributeError` because `w` is absent from `__dict__`.", err: true },
      { src: 1, sug: 5, call: 'Module.__getattr__(model, "w")', note: '`__getattr__` solo se llama cuando la búsqueda normal falla. `nn.Module` la usa para devolver el parámetro registrado.', noteEn: "`__getattr__` runs only after ordinary lookup fails. `nn.Module` uses it to return the registered parameter." },
    ],
  },
  matmul: {
    label: 'a @ b',
    source: ['c = a @ b      # a: list, b: ndarray'],
    desugared: ['r = type(a).__matmul__(a, b)     # si existe', 'if r is NotImplemented:', '    r = type(b).__rmatmul__(b, a)', 'if r is NotImplemented:', '    raise TypeError("unsupported operand ...")', 'c = r'],
    steps: [
      { src: 0, sug: 0, note: '`list` no define `__matmul__`: es como si hubiera devuelto `NotImplemented`.', noteEn: "`list` provides no `__matmul__`, which is equivalent to returning `NotImplemented`." },
      { src: 0, sug: 2, call: 'ndarray.__rmatmul__(b, a)', note: 'Python prueba la versión reflejada del operando derecho. NumPy convierte la lista y multiplica.', noteEn: "Python tries the reflected method on the right operand. NumPy converts the list and multiplies." },
      { src: 0, sug: 5, note: 'Si el tipo de `b` fuera subclase del de `a` y redefiniera `__rmatmul__`, se probaría primero el reflejado. El operador `@` existe desde la PEP 465 precisamente para matrices.', noteEn: "If `b` had a subtype of `a`'s type that overrides `__rmatmul__`, Python would try the reflected method first. PEP 465 introduced `@` for matrix multiplication." },
    ],
  },
  dataset: {
    label: 'len(ds) y ds[i]', labelEn: 'len(ds) and ds[i]',
    source: ['n = len(ds)', 'x, y = ds[3]'],
    desugared: ['n = type(ds).__len__(ds)', '_t = type(ds).__getitem__(ds, 3)', '_i = iter(_t)', 'x, y = next(_i), next(_i)'],
    steps: [
      { src: 0, sug: 0, call: 'MyDataset.__len__(ds)', note: '`len` llama a `__len__`. Un `Dataset` de PyTorch «de tipo mapa» es exactamente esto más `__getitem__`.', noteEn: "`len` calls `__len__`. A map-style PyTorch `Dataset` implements this and `__getitem__`." },
      { src: 1, sug: 1, call: 'MyDataset.__getitem__(ds, 3)', note: 'Los corchetes llaman a `__getitem__`: el `DataLoader` lo usa con los índices que le da el sampler.', noteEn: "Indexing calls `__getitem__`. The `DataLoader` uses indices supplied by the sampler." },
      { src: 1, sug: 2, call: 'tuple.__iter__(_t)', note: 'Desempaquetar `x, y = ...` itera la tupla devuelta...', noteEn: "Unpacking with `x, y = ...` iterates the returned tuple…" },
      { src: 1, sug: 3, call: 'tuple_iterator.__next__(_i)', note: '...y pide exactamente dos elementos (y comprueba que no haya un tercero).', noteEn: "…requesting exactly two elements and checking for a third." },
    ],
  },
};
CONSTRUCTS.withErr.desugared = CONSTRUCTS.with.desugared;

const ORDER = ['for', 'with', 'withErr', 'call', 'attr', 'matmul', 'dataset'];

/**
 * Interactivo de m00-l03: qué métodos especiales llama Python por debajo de la sintaxis.
 * Para siete construcciones habituales en código numérico (for sobre un DataLoader, with torch.no_grad(), model(x),
 * asignar un Parameter, a @ b, len(ds) y ds[i]), el lector avanza paso a paso y ve a la vez la línea del código fuente,
 * la del equivalente explícito y el registro de llamadas a métodos especiales.
 */
export default function DataModelTrace({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [key, setKey] = useState('for');
  const c = CONSTRUCTS[key];
  const stepper = useStepper(c.steps.length, { interval: 1400 });
  const s = Math.min(stepper.step, c.steps.length - 1);
  const st = c.steps[s];
  const [ref, width] = useWidth();
  const narrow = width < 560;
  useEffect(() => {
    stepper.reset();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const hl = (i: number, active: number, err?: boolean): Partial<CodeLine> =>
    i === active ? { tint: err ? 'var(--status-critical)' : 'var(--accent)', bar: err ? 'var(--status-critical)' : 'var(--accent)' } : {};
  const src: CodeLine[] = c.source.map((t, i) => ({ text: t, ...hl(i, st.src, st.err) }));
  const sug: CodeLine[] = c.desugared.map((t, i) => ({ text: t, ...hl(i, st.sug, st.err), dim: i !== st.sug && t.startsWith('#') }));
  const calls = c.steps.slice(0, s + 1).filter((x) => x.call);
  const fs = narrow ? '0.7rem' : '0.76rem';
  const label = (t: string) => <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', margin: '0 0 0.25rem 0.1rem', fontWeight: 600, letterSpacing: '0.02em' }}>{t}</div>;

  return (
    <Widget locale={locale}
      hint={en ? "Choose a construct and step through it. Compare what you write with the equivalent operations Python executes." : "Elige una construcción y avanza paso a paso: a la izquierda lo que escribes, a la derecha lo que ejecuta Python."}
      onReset={() => {
        setKey('for');
        stepper.reset();
      }}
      controls={
        <>
          <Select label={en ? "Construct" : "Construcción"} value={key} onChange={setKey} options={ORDER.map((k) => ({ value: k, label: en ? CONSTRUCTS[k].labelEn ?? CONSTRUCTS[k].label : CONSTRUCTS[k].label }))} />
          {c.stateLabel && <Readout label={en ? 'Gradient mode' : c.stateLabel} value={en ? (st.state === 'desactivado' ? 'disabled' : 'enabled') : st.state ?? ''} emphasis color={st.state === 'desactivado' ? 'var(--viz-2)' : 'var(--viz-3)'} />}
          <Readout label={en ? "Special method calls" : "Métodos especiales llamados"} value={String(calls.length)} />
        </>
      }
      readouts={
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', fontWeight: 600 }}>{en ? 'Call log' : 'Registro de llamadas'}</div>
          {calls.length === 0 ? (
            <span style={{ color: 'var(--ink-3)', fontSize: '0.8rem' }}>{en ? '(no calls yet)' : '(ninguna todavía)'}</span>
          ) : (
            calls.map((x, i) => (
              <code key={i} style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: i === calls.length - 1 && x === st ? 'var(--accent)' : 'var(--ink-2)', wordBreak: 'break-all' }}>
                {i + 1}. {x.call}
              </code>
            ))
          )}
        </div>
      }
    >
      <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.8fr) minmax(0, 1.2fr)', gap: '0.6rem', alignItems: 'start' }}>
          <div style={{ minWidth: 0 }}>
            {label((en ? "What you write" : "Lo que escribes"))}
            <CodeView lines={src} fontSize={fs} />
          </div>
          <div style={{ minWidth: 0 }}>
            {label((en ? "What Python executes (equivalent)" : "Lo que ejecuta Python (equivalente)"))}
            <CodeView lines={sug} fontSize={fs} />
          </div>
        </div>
        <div style={{ minHeight: '4.6em' }}>
          <Callout tone={st.err ? 'warn' : 'info'}>
            <RichText text={(st.call ? `\`${st.call}\`: ` : '') + (en ? st.noteEn : st.note)} />
          </Callout>
        </div>
        <Player locale={locale} stepper={stepper} label={(k) => `${en ? 'step' : 'paso'} ${k + 1} / ${c.steps.length}`} />
      </div>
    </Widget>
  );
}
