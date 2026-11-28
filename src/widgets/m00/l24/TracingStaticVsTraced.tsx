import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, Legend, Player, useStepper, useNarrow } from '@/widgets/kit';

/*
  Interactivo 2 de m00-l24: qué ve jit al trazar.
  Pregunta: ¿qué valores ve una función de Python cuando jit la traza, por qué un if sobre un argumento trazado falla,
  cómo lo resuelven static_argnums, lax.cond y jnp.where, y cuántas veces se compila en una secuencia de llamadas?
  El lector elige la variante y una llamada; la animación recorre la función línea a línea mostrando el entorno
  (tracers o valores concretos), lo que imprime print y las ecuaciones del jaxpr que se van añadiendo.
  Todo sale de JAX 0.12: los jaxprs con la línea de Python que generó cada ecuación (source_info), lo que imprime print,
  el mensaje de error y el número de compilaciones de cada llamada (jit._cache_size()).
*/

type Variant = 'if' | 'static' | 'cond' | 'where';
interface Jx {
  h: string;
  q: [number, string][];
  t: string;
}
interface TraceData {
  tj: Record<'static' | 'cond' | 'where', Jx[]>;
  counts: Record<Variant, number[]>;
  prints: Record<Variant, string[]>;
  ys: Record<Variant, (number | null)[]>;
  ifErr: string;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const D: TraceData = {"tj":{"static":[{"h":"{ lambda ; a:f32[3]. let","q":[[2,"b:f32[3] = mul 2.0:f32[] a"],[4,"c:f32[3] = add b 1.0:f32[]"],[5,"d:f32[3] = sin c"],[5,"e:f32[] = reduce_sum[axes=(0,)] d"]],"t":"  in (e,) }"},{"h":"{ lambda ; a:f32[3]. let","q":[[2,"b:f32[3] = mul 2.0:f32[] a"],[4,"c:f32[3] = add b 1.0:f32[]"],[5,"d:f32[3] = sin c"],[5,"e:f32[] = reduce_sum[axes=(0,)] d"]],"t":"  in (e,) }"},{"h":"{ lambda ; a:f32[3]. let","q":[[2,"b:f32[3] = mul 2.0:f32[] a"],[4,"c:f32[3] = add b 1.0:f32[]"],[5,"d:f32[3] = sin c"],[5,"e:f32[] = reduce_sum[axes=(0,)] d"]],"t":"  in (e,) }"},{"h":"{ lambda ; a:f32[5]. let","q":[[2,"b:f32[5] = mul 2.0:f32[] a"],[4,"c:f32[5] = add b 1.0:f32[]"],[5,"d:f32[5] = sin c"],[5,"e:f32[] = reduce_sum[axes=(0,)] d"]],"t":"  in (e,) }"},{"h":"{ lambda ; a:f32[3]. let","q":[[2,"b:f32[3] = mul 2.0:f32[] a"],[5,"c:f32[3] = sin b"],[5,"d:f32[] = reduce_sum[axes=(0,)] c"]],"t":"  in (d,) }"},{"h":"{ lambda ; a:f32[3]. let","q":[[2,"b:f32[3] = mul 2.0:f32[] a"],[4,"c:f32[3] = add b 1.0:f32[]"],[5,"d:f32[3] = sin c"],[5,"e:f32[] = reduce_sum[axes=(0,)] d"]],"t":"  in (e,) }"},{"h":"{ lambda ; a:i32[3]. let","q":[[2,"b:i32[3] = mul 2:i32[] a"],[4,"c:i32[3] = add b 1:i32[]"],[5,"d:f32[3] = convert_element_type[float32] c"],[5,"e:f32[3] = sin d"],[5,"f:f32[] = reduce_sum[axes=(0,)] e"]],"t":"  in (f,) }"}],"cond":[{"h":"{ lambda ; a:f32[3] b:i32[]. let","q":[[2,"c:f32[3] = mul 2.0:f32[] a"],[3,"d:bool[] = gt b 0:i32[]"],[3,"e:i32[] = convert_element_type[int32] d"],[3,"f:f32[3] = cond[\n  branches=(\n    { lambda ; g:f32[3]. let  in (g,) }\n    { lambda ; h:f32[3]. let i:f32[3] = add h 1.0:f32[] in (i,) }\n  )\n] e c"],[4,"j:f32[3] = sin f"],[4,"k:f32[] = reduce_sum[axes=(0,)] j"]],"t":"  in (k,) }"},{"h":"{ lambda ; a:f32[3] b:i32[]. let","q":[[2,"c:f32[3] = mul 2.0:f32[] a"],[3,"d:bool[] = gt b 0:i32[]"],[3,"e:i32[] = convert_element_type[int32] d"],[3,"f:f32[3] = cond[\n  branches=(\n    { lambda ; g:f32[3]. let  in (g,) }\n    { lambda ; h:f32[3]. let i:f32[3] = add h 1.0:f32[] in (i,) }\n  )\n] e c"],[4,"j:f32[3] = sin f"],[4,"k:f32[] = reduce_sum[axes=(0,)] j"]],"t":"  in (k,) }"},{"h":"{ lambda ; a:f32[3] b:i32[]. let","q":[[2,"c:f32[3] = mul 2.0:f32[] a"],[3,"d:bool[] = gt b 0:i32[]"],[3,"e:i32[] = convert_element_type[int32] d"],[3,"f:f32[3] = cond[\n  branches=(\n    { lambda ; g:f32[3]. let  in (g,) }\n    { lambda ; h:f32[3]. let i:f32[3] = add h 1.0:f32[] in (i,) }\n  )\n] e c"],[4,"j:f32[3] = sin f"],[4,"k:f32[] = reduce_sum[axes=(0,)] j"]],"t":"  in (k,) }"},{"h":"{ lambda ; a:f32[5] b:i32[]. let","q":[[2,"c:f32[5] = mul 2.0:f32[] a"],[3,"d:bool[] = gt b 0:i32[]"],[3,"e:i32[] = convert_element_type[int32] d"],[3,"f:f32[5] = cond[\n  branches=(\n    { lambda ; g:f32[5]. let  in (g,) }\n    { lambda ; h:f32[5]. let i:f32[5] = add h 1.0:f32[] in (i,) }\n  )\n] e c"],[4,"j:f32[5] = sin f"],[4,"k:f32[] = reduce_sum[axes=(0,)] j"]],"t":"  in (k,) }"},{"h":"{ lambda ; a:f32[3] b:i32[]. let","q":[[2,"c:f32[3] = mul 2.0:f32[] a"],[3,"d:bool[] = gt b 0:i32[]"],[3,"e:i32[] = convert_element_type[int32] d"],[3,"f:f32[3] = cond[\n  branches=(\n    { lambda ; g:f32[3]. let  in (g,) }\n    { lambda ; h:f32[3]. let i:f32[3] = add h 1.0:f32[] in (i,) }\n  )\n] e c"],[4,"j:f32[3] = sin f"],[4,"k:f32[] = reduce_sum[axes=(0,)] j"]],"t":"  in (k,) }"},{"h":"{ lambda ; a:f32[3] b:f32[]. let","q":[[2,"c:f32[3] = mul 2.0:f32[] a"],[3,"d:bool[] = gt b 0.0:f32[]"],[3,"e:i32[] = convert_element_type[int32] d"],[3,"f:f32[3] = cond[\n  branches=(\n    { lambda ; g:f32[3]. let  in (g,) }\n    { lambda ; h:f32[3]. let i:f32[3] = add h 1.0:f32[] in (i,) }\n  )\n] e c"],[4,"j:f32[3] = sin f"],[4,"k:f32[] = reduce_sum[axes=(0,)] j"]],"t":"  in (k,) }"},{"h":"{ lambda ; a:i32[3] b:i32[]. let","q":[[2,"c:i32[3] = mul 2:i32[] a"],[3,"d:bool[] = gt b 0:i32[]"],[3,"e:i32[] = convert_element_type[int32] d"],[3,"f:i32[3] = cond[\n  branches=(\n    { lambda ; g:i32[3]. let  in (g,) }\n    { lambda ; h:i32[3]. let i:i32[3] = add h 1:i32[] in (i,) }\n  )\n] e c"],[4,"j:f32[3] = convert_element_type[float32] f"],[4,"k:f32[3] = sin j"],[4,"l:f32[] = reduce_sum[axes=(0,)] k"]],"t":"  in (l,) }"}],"where":[{"h":"{ lambda ; a:f32[3] b:i32[]. let","q":[[2,"c:f32[3] = mul 2.0:f32[] a"],[3,"d:bool[] = gt b 0:i32[]"],[3,"e:f32[3] = add c 1.0:f32[]"],[3,"f:f32[3] = jit[\n  name=_where\n  jaxpr={ lambda ; d:bool[] e:f32[3] c:f32[3]. let\n      f:f32[3] = select_n d c e\n    in (f,) }\n] d e c"],[4,"g:f32[3] = sin f"],[4,"h:f32[] = reduce_sum[axes=(0,)] g"]],"t":"  in (h,) }"},{"h":"{ lambda ; a:f32[3] b:i32[]. let","q":[[2,"c:f32[3] = mul 2.0:f32[] a"],[3,"d:bool[] = gt b 0:i32[]"],[3,"e:f32[3] = add c 1.0:f32[]"],[3,"f:f32[3] = jit[\n  name=_where\n  jaxpr={ lambda ; d:bool[] e:f32[3] c:f32[3]. let\n      f:f32[3] = select_n d c e\n    in (f,) }\n] d e c"],[4,"g:f32[3] = sin f"],[4,"h:f32[] = reduce_sum[axes=(0,)] g"]],"t":"  in (h,) }"},{"h":"{ lambda ; a:f32[3] b:i32[]. let","q":[[2,"c:f32[3] = mul 2.0:f32[] a"],[3,"d:bool[] = gt b 0:i32[]"],[3,"e:f32[3] = add c 1.0:f32[]"],[3,"f:f32[3] = jit[\n  name=_where\n  jaxpr={ lambda ; d:bool[] e:f32[3] c:f32[3]. let\n      f:f32[3] = select_n d c e\n    in (f,) }\n] d e c"],[4,"g:f32[3] = sin f"],[4,"h:f32[] = reduce_sum[axes=(0,)] g"]],"t":"  in (h,) }"},{"h":"{ lambda ; a:f32[5] b:i32[]. let","q":[[2,"c:f32[5] = mul 2.0:f32[] a"],[3,"d:bool[] = gt b 0:i32[]"],[3,"e:f32[5] = add c 1.0:f32[]"],[3,"f:f32[5] = jit[\n  name=_where\n  jaxpr={ lambda ; d:bool[] e:f32[5] c:f32[5]. let\n      f:f32[5] = select_n d c e\n    in (f,) }\n] d e c"],[4,"g:f32[5] = sin f"],[4,"h:f32[] = reduce_sum[axes=(0,)] g"]],"t":"  in (h,) }"},{"h":"{ lambda ; a:f32[3] b:i32[]. let","q":[[2,"c:f32[3] = mul 2.0:f32[] a"],[3,"d:bool[] = gt b 0:i32[]"],[3,"e:f32[3] = add c 1.0:f32[]"],[3,"f:f32[3] = jit[\n  name=_where\n  jaxpr={ lambda ; d:bool[] e:f32[3] c:f32[3]. let\n      f:f32[3] = select_n d c e\n    in (f,) }\n] d e c"],[4,"g:f32[3] = sin f"],[4,"h:f32[] = reduce_sum[axes=(0,)] g"]],"t":"  in (h,) }"},{"h":"{ lambda ; a:f32[3] b:f32[]. let","q":[[2,"c:f32[3] = mul 2.0:f32[] a"],[3,"d:bool[] = gt b 0.0:f32[]"],[3,"e:f32[3] = add c 1.0:f32[]"],[3,"f:f32[3] = jit[\n  name=_where\n  jaxpr={ lambda ; d:bool[] e:f32[3] c:f32[3]. let\n      f:f32[3] = select_n d c e\n    in (f,) }\n] d e c"],[4,"g:f32[3] = sin f"],[4,"h:f32[] = reduce_sum[axes=(0,)] g"]],"t":"  in (h,) }"},{"h":"{ lambda ; a:i32[3] b:i32[]. let","q":[[2,"c:i32[3] = mul 2:i32[] a"],[3,"d:bool[] = gt b 0:i32[]"],[3,"e:i32[3] = add c 1:i32[]"],[3,"f:i32[3] = jit[\n  name=_where\n  jaxpr={ lambda ; d:bool[] e:i32[3] c:i32[3]. let\n      f:i32[3] = select_n d c e\n    in (f,) }\n] d e c"],[4,"g:f32[3] = convert_element_type[float32] f"],[4,"h:f32[3] = sin g"],[4,"i:f32[] = reduce_sum[axes=(0,)] h"]],"t":"  in (i,) }"}]},"counts":{"if":[1,0,0,1,0,1,1],"static":[1,0,1,1,1,1,1],"cond":[1,0,0,1,0,1,1],"where":[1,0,0,1,0,1,1]},"prints":{"if":["trazando con JitTracer(float32[3]) JitTracer(~int32[])","trazando con JitTracer(float32[3]) JitTracer(~int32[])","trazando con JitTracer(float32[3]) JitTracer(~int32[])","trazando con JitTracer(float32[5]) JitTracer(~int32[])","trazando con JitTracer(float32[3]) JitTracer(~int32[])","trazando con JitTracer(float32[3]) JitTracer(~float32[])","trazando con JitTracer(int32[3]) JitTracer(~int32[])"],"static":["trazando con JitTracer(float32[3]) 1","","trazando con JitTracer(float32[3]) 2","trazando con JitTracer(float32[5]) 2","trazando con JitTracer(float32[3]) -1","trazando con JitTracer(float32[3]) 1.0","trazando con JitTracer(int32[3]) 1"],"cond":["trazando con JitTracer(float32[3]) JitTracer(~int32[])","","","trazando con JitTracer(float32[5]) JitTracer(~int32[])","","trazando con JitTracer(float32[3]) JitTracer(~float32[])","trazando con JitTracer(int32[3]) JitTracer(~int32[])"],"where":["trazando con JitTracer(float32[3]) JitTracer(~int32[])","","","trazando con JitTracer(float32[5]) JitTracer(~int32[])","","trazando con JitTracer(float32[3]) JitTracer(~float32[])","trazando con JitTracer(int32[3]) JitTracer(~int32[])"]},"ys":{"if":[null,null,null,null,null,null,null],"static":[1.8919,1.8919,1.8919,0.1762,1.7508,1.8919,0.0237],"cond":[1.8919,1.8919,1.8919,0.1762,1.7508,1.8919,0.0237],"where":[1.8919,1.8919,1.8919,0.1762,1.7508,1.8919,0.0237]},"ifErr":"TracerBoolConversionError: Attempted boolean conversion of traced array with shape bool[]."} as any;

const CALLS: { shape: string; dtype: 'float32' | 'int32'; n: number; nText: string }[] = [
  { shape: '3', dtype: 'float32', n: 1, nText: '1' },
  { shape: '3', dtype: 'float32', n: 1, nText: '1' },
  { shape: '3', dtype: 'float32', n: 2, nText: '2' },
  { shape: '5', dtype: 'float32', n: 2, nText: '2' },
  { shape: '3', dtype: 'float32', n: -1, nText: '-1' },
  { shape: '3', dtype: 'float32', n: 1, nText: '1.0' },
  { shape: '3', dtype: 'int32', n: 1, nText: '1' },
];
const short = (dt: string) => (dt === 'float32' ? 'f32' : 'i32');
const argX = (i: number) => `x: ${short(CALLS[i].dtype)}[${CALLS[i].shape}]`;
const argN = (i: number) => `n = ${CALLS[i].nText.replace('-', '−')}`;

const HEAD: Record<Variant, string> = {
  if: '@jax.jit',
  static: '@partial(jax.jit, static_argnums=1)',
  cond: '@jax.jit',
  where: '@jax.jit',
};
const BODY: Record<Variant, string[]> = {
  if: ['def f(x, n):', '    print("trazando con", x, n)', '    y = 2 * x', '    if n > 0:', '        y = y + 1', '    return jnp.sin(y).sum()'],
  static: ['def f(x, n):', '    print("trazando con", x, n)', '    y = 2 * x', '    if n > 0:', '        y = y + 1', '    return jnp.sin(y).sum()'],
  cond: ['def f(x, n):', '    print("trazando con", x, n)', '    y = 2 * x', '    y = lax.cond(n > 0, lambda y: y + 1, lambda y: y, y)', '    return jnp.sin(y).sum()'],
  where: ['def f(x, n):', '    print("trazando con", x, n)', '    y = 2 * x', '    y = jnp.where(n > 0, y + 1, y)', '    return jnp.sin(y).sum()'],
};
const C_TRACER = 'var(--viz-1)';
const C_STATIC = 'var(--viz-7)';
const C_ERR = 'var(--viz-8)';

const LONG: Record<string, string> = { f32: 'float32', i32: 'int32', bool: 'bool' };
const tracer = (aval: string, weak = false) => {
  const m = aval.match(/^(\w+)\[(.*)\]$/);
  return m ? `JitTracer(${weak ? '~' : ''}${LONG[m[1]] ?? m[1]}[${m[2]}])` : aval;
};
const outAval = (eqn: string) => eqn.match(/^[a-z_]+:(\S+) =/)?.[1] ?? '';

interface Step {
  line: number; // índice en BODY
  env: [string, string, 'tracer' | 'static'][];
  eqs: string[]; // ecuaciones acumuladas
  out: string[]; // líneas impresas
  error?: string;
  note: string;
  done?: boolean;
}

function buildSteps(v: Variant, i: number): Step[] {
  const call = CALLS[i];
  const xT = tracer(`${short(call.dtype)}[${call.shape}]`);
  const isStatic = v === 'static';
  const nVal = isStatic ? `${call.nText} (int de Python, estático)` : tracer(call.nText.includes('.') ? 'f32[]' : 'i32[]', true);
  const nShow = isStatic && call.nText.includes('.') ? `${call.nText} (float de Python, estático)` : nVal;
  const src = v === 'if' ? D.tj.cond[i] : D.tj[v][i];
  const eqsAt = (l: number) => src.q.filter((q) => q[0] === l).map((q) => q[1]);
  const steps: Step[] = [];
  let env: Step['env'] = [
    ['x', xT, 'tracer'],
    ['n', nShow, isStatic ? 'static' : 'tracer'],
  ];
  let eqs: string[] = [];
  let out: string[] = [];
  steps.push({ line: 0, env, eqs, out, note: isStatic ? 'jit sustituye x por un tracer: solo se conocen su forma y su dtype. n es estático y llega como el valor de Python.' : 'jit sustituye cada argumento por un tracer: un objeto que solo conoce la forma y el dtype, no los valores. La tilde de ~int32 indica tipo débil (viene de un int de Python).' });
  out = [D.prints[v][i]];
  steps.push({ line: 1, env, eqs, out, note: 'print es Python normal: se ejecuta ahora, al trazar, e imprime tracers. No deja nada en el jaxpr, así que no se volverá a ejecutar al llamar al binario compilado.' });
  eqs = [...eqs, ...eqsAt(2)];
  env = [...env, ['y', tracer(outAval(eqs[eqs.length - 1])), 'tracer']];
  steps.push({ line: 2, env, eqs, out, note: 'Cada operación de jax.numpy sobre un tracer no calcula nada: añade una ecuación al jaxpr y devuelve otro tracer.' });
  if (v === 'if') {
    eqs = [...eqs, eqsAt(3)[0]];
    steps.push({ line: 3, env, eqs, out, error: D.ifErr, note: 'n > 0 es otro tracer de tipo bool[]. El if de Python necesita un True o un False ahora, durante la traza, y el tracer no lo tiene: error de concretización.' });
    return steps;
  }
  if (isStatic) {
    const taken = call.n > 0;
    steps.push({ line: 3, env, eqs, out, note: `n vale ${call.nText.replace('-', '−')}: Python evalúa el if al trazar ${taken ? 'y entra en la rama' : 'y se la salta'}. El jaxpr solo contendrá el camino tomado.` });
    if (taken) {
      eqs = [...eqs, ...eqsAt(4)];
      env = env.map((e) => (e[0] === 'y' ? ['y', tracer(outAval(eqs[eqs.length - 1])), 'tracer'] : e));
      steps.push({ line: 4, env, eqs, out, note: 'La suma entra en el jaxpr. La rama no tomada no existe para XLA: con otro valor de n hay que trazar y compilar otra vez.' });
    }
    eqs = [...eqs, ...eqsAt(5)];
    steps.push({ line: 5, env, eqs, out, done: true, note: 'Fin de la traza: el jaxpr pasa a XLA, que lo compila. El ejecutable se guarda en la caché con la clave (forma y dtype de x, valor de n).' });
    return steps;
  }
  eqs = [...eqs, ...eqsAt(3)];
  env = env.map((e) => (e[0] === 'y' ? ['y', tracer(outAval(eqs[eqs.length - 1])), 'tracer'] : e));
  steps.push({
    line: 3,
    env,
    eqs,
    out,
    note:
      v === 'cond'
        ? 'lax.cond traza las dos ramas como subprogramas y deja la elección para la ejecución: una primitiva cond que recibe el índice de rama. Solo se ejecuta una.'
        : 'jnp.where calcula las dos alternativas y elige elemento a elemento (select_n). Sin saltos: también funciona dentro de vmap, pero paga las dos ramas.',
  });
  eqs = [...eqs, ...eqsAt(4)];
  steps.push({ line: 4, env, eqs, out, done: true, note: 'Fin de la traza: un solo jaxpr sirve para cualquier valor de n. La caché se indexa por forma y dtype de x y de n, no por sus valores.' });
  return steps;
}

function englishStep(s: Step, v: Variant, i: number): Step {
  const call = CALLS[i];
  const notes: Record<number, string> = {
    0: v === 'static' ? 'jit replaces x with a tracer: only its shape and dtype are known. n is static and arrives as a Python value.' : 'jit replaces each argument with a tracer: an object that knows only the shape and dtype, not the values. The tilde in ~int32 indicates a weak type (from a Python int).',
    1: 'print is ordinary Python: it runs now, during tracing, and prints tracers. It leaves nothing in the jaxpr, so it will not run again when the compiled binary is called.',
    2: 'Each jax.numpy operation on a tracer computes nothing: it adds an equation to the jaxpr and returns another tracer.',
    3: v === 'if' ? 'n > 0 is another tracer of type bool[]. Python if needs True or False now, during tracing, but the tracer does not have that value: a concretization error.' : v === 'static' ? 'Python evaluates the if while tracing. The jaxpr contains only the path taken for n = ' + call.nText + '.' : v === 'cond' ? 'lax.cond traces both branches as subprograms and defers the choice until execution: a cond primitive receives the branch index. Only one branch runs.' : 'jnp.where computes both alternatives and selects element by element (select_n). There are no jumps: it also works inside vmap, but pays for both branches.',
    4: v === 'static' ? 'The addition enters the jaxpr. The branch not taken does not exist for XLA: another n value requires tracing and compiling again.' : 'Tracing ends: a single jaxpr works for any n value. The cache is indexed by the shape and dtype of x and n, not their values.',
    5: 'Tracing ends: the jaxpr goes to XLA for compilation. The executable is cached under the key (shape and dtype of x, value of n).',
  };
  return { ...s, note: notes[s.line], env: s.env.map(([name, value, kind]) => [name, value.replace('int de Python, estático', 'static Python int').replace('float de Python, estático', 'static Python float'), kind]) };
}

export default function TracingStaticVsTraced({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [v, setV] = useState<Variant>('if');
  const [call, setCall] = useState(0);
  const narrow = useNarrow();
  const compiled = v === 'if' ? true : D.counts[v][call] > 0;
  const steps = useMemo(() => (compiled ? buildSteps(v, call).map((step) => english ? englishStep(step, v, call) : step) : []), [v, call, compiled, english]);
  const stepper = useStepper(Math.max(1, steps.length), { interval: 1500, startAtEnd: true });
  useEffect(() => {
    stepper.setStep(Math.max(0, steps.length - 1));
    stepper.setPlaying(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, call]);
  const s = steps[Math.min(stepper.step, steps.length - 1)];

  const nComp = v === 'if' ? 0 : D.counts[v].slice(0, call + 1).reduce((a, b) => a + b, 0);
  const nTotal = v === 'if' ? 0 : D.counts[v].reduce((a, b) => a + b, 0);
  const cacheKey = (i: number) => {
    const c = CALLS[i];
    const x = `${short(c.dtype)}[${c.shape}]`;
    if (v === 'static') return `x: ${x}, n = ${c.nText.replace('-', '−')}`;
    return `x: ${x}, n: ~${c.nText.includes('.') ? 'f32' : 'i32'}[]`;
  };
  const firstCompile = (i: number) => {
    for (let j = 0; j <= i; j++) if (cacheKey(j) === cacheKey(i)) return j;
    return i;
  };
  const entries = v === 'if' ? [] : CALLS.map((_, i) => i).filter((i) => i <= call && D.counts[v][i] > 0);

  const mono: CSSProperties = { fontFamily: 'var(--font-mono)', fontSize: narrow ? '0.68rem' : '0.76rem', lineHeight: 1.55 };
  const panel: CSSProperties = { background: 'var(--surface-2)', borderRadius: 6, padding: '0.45rem 0.55rem', minWidth: 0 };
  const title = (t: ReactNode) => <div style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--ink-2)', marginBottom: 3 }}>{t}</div>;
  const lastEq = s?.eqs.length ?? 0;
  const prevEq = stepper.step > 0 && steps[stepper.step - 1] ? steps[stepper.step - 1].eqs.length : 0;

  return (
    <Widget
      layout="bottom"
      hint={english ? 'Choose a variant and a call; play the trace step by step. Notice which calls compile and when print produces output.' : 'Elige una variante y una llamada; reproduce la traza paso a paso. Fíjate en qué llamadas compilan y en cuáles imprime print.'}
      onReset={() => {
        setV('if');
        setCall(0);
      }}
      controls={
        <>
          <Segmented
            label={english ? 'How the condition is written' : 'Cómo se escribe la condición'}
            value={v}
            onChange={setV}
            options={[
              { value: 'if', label: english ? 'Python if' : 'if de Python' },
              { value: 'static', label: 'static_argnums' },
              { value: 'cond', label: 'lax.cond' },
              { value: 'where', label: 'jnp.where' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={english ? `Compilations through call ${call + 1}` : `Compilaciones hasta la llamada ${call + 1}`} value={String(nComp)} emphasis />
          <Readout label={english ? 'Compilations across 7 calls' : 'Compilaciones en las 7 llamadas'} value={String(nTotal)} />
          <Readout label={english ? 'Result of this call' : 'Resultado de esta llamada'} value={v === 'if' ? 'error' : (D.ys[v][call] ?? 0).toFixed(4).replace('-', '−')} />
          {v === 'if' ? (
            <Callout tone="warn">
              <RichText text={english ? 'No call compiles: they all fail while tracing the `if`. The other three variants are the alternatives.' : 'Ninguna llamada llega a compilar: todas fallan al trazar en el `if`. Las otras tres variantes son las salidas.'} />
            </Callout>
          ) : v === 'static' ? (
            <Callout tone="info">
              <RichText text={english ? `One executable for each distinct combination of shape, dtype and n value: ${nTotal} compilations in 7 calls. Even n=1.0 compiles separately from n=1.` : `Un ejecutable por cada combinación distinta de forma, dtype y valor de n: ${nTotal} compilaciones en 7 llamadas. Incluso \`n=1.0\` compila aparte de \`n=1\`.`} />
            </Callout>
          ) : (
            <Callout tone="good">
              <RichText text={english ? `n is just another input: ${nTotal} compilations, only when the shape or dtype changes (including n: 1.0 is a float).` : `n es un dato más: ${nTotal} compilaciones, solo cuando cambian la forma o el dtype (también el de n: \`1.0\` es un float).`} />
            </Callout>
          )}
        </>
      }
    >
      {/* llamadas */}
      <div style={{ minWidth: 0, marginBottom: '0.6rem' }}>
        {title(english ? 'Successive calls to f (select one)' : 'Llamadas sucesivas a f (pulsa una)')}
        <div style={{ fontSize: '0.7rem', color: 'var(--ink-2)', marginBottom: 4 }}>
          <RichText text={english ? 'With `x = 0.5 * jnp.arange(k)` in float32 and `x = jnp.arange(3)` in int32.' : 'Con `x = 0.5 * jnp.arange(k)` en float32 y `x = jnp.arange(3)` en int32.'} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(2, minmax(0, 1fr))' : 'repeat(7, minmax(0, 1fr))', gap: '0.28rem' }}>
          {CALLS.map((_, i) => {
            const c = v === 'if' ? -1 : D.counts[v][i];
            const col = c < 0 ? C_ERR : c > 0 ? 'var(--viz-2)' : 'var(--viz-3)';
            return (
              <button
                key={i}
                type="button"
                onClick={() => setCall(i)}
                aria-pressed={call === i}
                style={{
                  border: `1.5px solid ${col}`,
                  background: call === i ? `color-mix(in srgb, ${col} 24%, transparent)` : `color-mix(in srgb, ${col} 7%, transparent)`,
                  borderRadius: 6,
                  padding: '0.2rem 0.3rem',
                  cursor: 'pointer',
                  color: 'var(--ink)',
                  font: '600 0.7rem/1.3 var(--font-sans)',
                  textAlign: 'left',
                  minWidth: 0,
                }}
              >
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 500, fontSize: '0.66rem', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{`${i + 1}. ${argX(i)}`}</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: '0.7rem', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{argN(i)}</span>
                <span style={{ display: 'block', fontWeight: 400, fontSize: '0.64rem', color: 'var(--ink-2)' }}>
                  {c < 0 ? (english ? 'tracing error' : 'error al trazar') : c > 0 ? (english ? 'traces and compiles' : 'traza y compila') : (english ? `cache (from call ${firstCompile(i) + 1})` : `caché (de la ${firstCompile(i) + 1})`)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.7rem', minWidth: 0 }}>
        {/* código y entorno */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', minWidth: 0 }}>
          <div style={{ ...panel, overflowX: 'auto' }}>
            <div style={{ ...mono, color: 'var(--ink-3)', whiteSpace: 'pre' }}>{HEAD[v]}</div>
            {BODY[v].map((ln, li) => {
              const active = s && s.line === li;
              const err = active && s.error;
              return (
                <div
                  key={li}
                  style={{
                    ...mono,
                    whiteSpace: 'pre',
                    color: 'var(--ink)',
                    borderRadius: 4,
                    background: err ? `color-mix(in srgb, ${C_ERR} 18%, transparent)` : active ? 'color-mix(in srgb, var(--accent) 16%, transparent)' : undefined,
                    boxShadow: active ? `inset 3px 0 0 ${err ? C_ERR : 'var(--accent)'}` : undefined,
                    paddingLeft: 6,
                  }}
                >
                  {ln}
                </div>
              );
            })}
          </div>
          {compiled && s ? (
            <>
              <div style={panel}>
                {title(english ? 'Environment during tracing' : 'Entorno durante la traza')}
                {s.env.map(([name, val, kind]) => (
                  <div key={name} style={{ ...mono, display: 'flex', gap: 8, alignItems: 'baseline', minWidth: 0 }}>
                    <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: kind === 'tracer' ? 4 : 1, background: kind === 'tracer' ? C_TRACER : C_STATIC, flex: 'none' }} />
                    <span style={{ fontWeight: 600 }}>{name}</span>
                    <span style={{ color: 'var(--ink-2)', minWidth: 0, overflowWrap: 'anywhere' }}>{val}</span>
                  </div>
                ))}
              </div>
              <div style={panel}>
                {title(english ? 'print output' : 'Salida de print')}
                <div style={{ ...mono, color: s.out.length ? 'var(--ink)' : 'var(--ink-3)', overflowWrap: 'anywhere' }}>{s.out.length ? s.out[0] : (english ? '(nothing yet)' : '(todavía nada)')}</div>
              </div>
            </>
          ) : (
            <div style={panel}>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink)', lineHeight: 1.5 }}>
                <RichText text={english ? `This call does not trace: its key (${cacheKey(call)}) has been cached since call ${firstCompile(call) + 1}. The XLA binary runs directly, without Python: **print produces no output**.` : `Esta llamada no traza: su clave (\`${cacheKey(call)}\`) ya está en la caché desde la llamada ${firstCompile(call) + 1}. Se ejecuta directamente el binario de XLA, sin pasar por Python: **print no imprime nada**.`} />
              </div>
            </div>
          )}
        </div>

        {/* jaxpr y caché */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', minWidth: 0 }}>
          {compiled && s && (
            <>
              <Player stepper={stepper} label={(k) => english ? `Step ${k + 1} of ${steps.length}` : `Paso ${k + 1} de ${steps.length}`} />
              <div style={{ fontSize: '0.8rem', color: 'var(--ink)', lineHeight: 1.5, minHeight: narrow ? undefined : '4.4em' }}>
                <RichText text={s.note} />
              </div>
              <div style={{ ...panel, overflowX: 'auto' }}>
                {title(s.error ? (english ? 'jaxpr: trace interrupted' : 'jaxpr: la traza se interrumpe') : s.done ? (english ? 'complete jaxpr' : 'jaxpr completo') : (english ? 'jaxpr under construction' : 'jaxpr en construcción'))}
                <div style={{ ...mono, fontSize: narrow ? '0.64rem' : '0.7rem', color: 'var(--ink)' }}>
                  <div style={{ whiteSpace: 'pre', color: 'var(--ink-2)' }}>{v === 'if' ? D.tj.cond[call].h : D.tj[v][call].h}</div>
                  {s.eqs.map((q, k) => (
                    <div key={k} style={{ whiteSpace: 'pre', paddingLeft: '2ch', background: k >= prevEq && k < lastEq && stepper.step > 0 ? 'color-mix(in srgb, var(--viz-3) 16%, transparent)' : undefined }}>
                      {q}
                    </div>
                  ))}
                  {s.error ? (
                    <div style={{ whiteSpace: 'normal', color: 'var(--ink)', marginTop: 4, padding: '0.3rem 0.4rem', borderLeft: `3px solid ${C_ERR}`, background: `color-mix(in srgb, ${C_ERR} 10%, transparent)` }}>{s.error}</div>
                  ) : s.done ? (
                    <div style={{ whiteSpace: 'pre', color: 'var(--ink-2)' }}>{(D.tj as Record<string, Jx[]>)[v][call].t}</div>
                  ) : (
                    <div style={{ color: 'var(--ink-3)', paddingLeft: '2ch' }}>…</div>
                  )}
                </div>
              </div>
            </>
          )}
          <div style={panel}>
            {title(english ? 'Executable cache for f' : 'Caché de ejecutables de f')}
            {entries.length === 0 ? (
              <div style={{ fontSize: '0.76rem', color: 'var(--ink-3)' }}>{english ? 'empty' : 'vacía'}</div>
            ) : (
              entries.map((i) => (
                <div key={i} style={{ ...mono, display: 'flex', justifyContent: 'space-between', gap: 8, minWidth: 0 }}>
                  <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{`(${cacheKey(i)})`}</span>
                  <span style={{ color: 'var(--ink-3)', flex: 'none' }}>{english ? `call ${i + 1}` : `llamada ${i + 1}`}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: english ? 'tracer (shape and dtype)' : 'tracer (forma y dtype)', color: C_TRACER, kind: 'dot' },
            { label: english ? 'static value' : 'valor estático', color: C_STATIC, kind: 'dot' },
            { label: english ? 'traces and compiles' : 'traza y compila', color: 'var(--viz-2)', kind: 'area' },
            { label: english ? 'reuses' : 'reutiliza', color: 'var(--viz-3)', kind: 'area' },
            { label: 'error', color: C_ERR, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
