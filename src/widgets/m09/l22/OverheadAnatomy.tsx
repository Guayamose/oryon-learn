import { useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Legend, Callout, RichText, Player, useStepper, useWidth, useNarrow, r2, num, pct } from '@/widgets/kit';
import { REF, fmtNs } from './lib';

/*
  Interactivo 1 de m09-l22: anatomía del sobrecoste.
  Pregunta: ¿en qué se va el tiempo de un `a + b` en Python, y a partir de qué n deja de importar el coste fijo?
  Datos: la celda local «Anatomía del sobrecoste en tu máquina» de la ejecución de referencia (REF.anat).
  Cada segmento es una diferencia entre dos medidas que difieren en una sola etapa:
    despacho de bytecode = t(z = x) − t(bucle vacío)   (cargar x y guardar z)
    cargar y, comprobar tipos y sumar = t(z = x + y, enteros pequeños) − t(z = x)
    crear el objeto = t(enteros grandes) − t(enteros pequeños)   (los enteros de −5 a 256 están precreados)
    float y escalar de NumPy: t(z = x + y) − t(z = x), sin poder separar operación y creación
    array: t0 del ajuste t(n) = t0 + c·n de np.add(a, b, c) con n ≤ 1e5 (el tercer argumento posicional es out);
           bucle = t(np.add(a, b, c)) − t0; reservar = t(np.add(a, b)) − t(np.add(a, b, c)), que solo difieren en
           la reserva del resultado. Entre las n medidas (1, 10, ..., 1e6) se interpola en escala log-log.
*/

type Mode = 'int_peq' | 'int_grande' | 'float' | 'np_escalar' | 'array';
interface Seg {
  key: string;
  label: string;
  ns: number;
  color: string;
  what: string;
}

const LOGN_MAX = 6;
const NS = Object.keys(REF.anat.arr).map(Number).sort((a, b) => a - b);
/** t(n) medido, interpolado en log-log entre las n medidas; idx 0: np.add(a, b, c), 1: np.add(a, b). */
const tArr = (n: number, idx: 0 | 1) => {
  const L = Math.log10(n);
  let k = NS.findIndex((m) => m >= n);
  if (k <= 0) k = 1;
  const a = NS[k - 1], b = NS[k];
  const s = (L - Math.log10(a)) / (Math.log10(b) - Math.log10(a));
  return 10 ** ((1 - s) * Math.log10(REF.anat.arr[a][idx]) + s * Math.log10(REF.anat.arr[b][idx]));
};
const pos = (x: number) => Math.max(0, x);

function segments(mode: Mode, n: number, nuevo: boolean): Seg[] {
  const a = REF.anat;
  const disp: Seg = {
    key: 'disp',
    label: 'Despacho de bytecode',
    ns: pos(a.carga - a.bucle),
    color: 'var(--viz-1)',
    what: 'LOAD_FAST x y STORE_FAST z: por cada instrucción el intérprete lee el código, salta a su manejador y mueve punteros a objetos por la pila, ajustando contadores de referencias.',
  };
  if (mode === 'array') {
    const segs: Seg[] = [
      {
        key: 'call',
        label: 'Llamada a la ufunc',
        ns: a.t0,
        color: 'var(--viz-1)',
        what: 'Bytecode de la llamada, análisis de argumentos, comprobación de __array_ufunc__, resolución de tipos (float64, float64 → float64), búsqueda del bucle en C y preparación del iterador. No depende de n.',
      },
    ];
    const loop = pos(tArr(n, 0) - a.t0);
    if (nuevo)
      segs.push({
        key: 'alloc',
        label: 'Reservar el resultado',
        ns: pos(tArr(n, 1) - tArr(n, 0)),
        color: 'var(--viz-5)',
        what: `np.add(a, b) crea un ndarray nuevo: cabecera del objeto, buffer y su contabilidad. Con el tercer argumento (out) se reutiliza un array existente y esta parte desaparece.${n >= 1e5 ? ' Con arrays grandes cuesta más: la memoria recién pedida al sistema hay que tocarla por primera vez.' : ''}`,
      });
    segs.push({
      key: 'loop',
      label: 'Bucle compilado',
      ns: loop,
      color: 'var(--viz-3)',
      what: `El único trabajo útil: un bucle en C, vectorizado con SIMD, que suma ${num(n, 0)} pares de float64 a unos ${num(loop / n, 2)} ns por elemento${n > 1e5 ? ' (los tres arrays ya no caben en la L2: limitado por la memoria)' : ''}.`,
    });
    return segs;
  }
  if (mode === 'int_peq' || mode === 'int_grande') {
    const segs: Seg[] = [
      disp,
      {
        key: 'op',
        label: 'Cargar y, comprobar tipos y sumar',
        ns: pos(a.int_peq - a.carga),
        color: 'var(--viz-2)',
        what: 'LOAD_FAST y y BINARY_OP especializado para int (el intérprete adaptativo lo reescribe tras unas ejecuciones): comprueba que los dos operandos siguen siendo int pequeños y suma sus dígitos.',
      },
    ];
    segs.push({
      key: 'alloc',
      label: 'Crear el objeto resultado',
      ns: mode === 'int_grande' ? pos(a.int_grande - a.int_peq) : 0,
      color: 'var(--viz-5)',
      what:
        mode === 'int_grande'
          ? '3000000 no está precreado: hay que reservar en el montón un objeto int nuevo (cabecera, contador de referencias, dígitos) y liberar el anterior al reasignar z.'
          : '7 está entre los enteros precreados (de −5 a 256): no se reserva nada. Con 3000000 + 2000000 sí habría que crear un objeto.',
    });
    return segs;
  }
  return [
    disp,
    mode === 'float'
      ? {
          key: 'op',
          label: 'Tipos, suma y float nuevo',
          ns: pos(a.float - a.carga),
          color: 'var(--viz-2)',
          what: 'Comprueba que los dos operandos son float, desempaqueta los dos double, suma y empaqueta el resultado en un objeto float nuevo (de una lista de objetos libres, sin llamar a malloc). Estas medidas no permiten separar las dos cosas.',
        }
      : {
          key: 'op',
          label: 'Maquinaria de NumPy',
          ns: pos(a.np_escalar - a.carga),
          color: 'var(--viz-2)',
          what: 'np.float64 + np.float64 pasa por la aritmética de escalares de NumPy: averigua el tipo común, comprueba subclases y crea un objeto np.float64 nuevo. Más del doble que un float de Python para la misma suma de 8 bytes.',
        },
  ];
}

const MODES: { value: Mode; label: string }[] = [
  { value: 'int_peq', label: 'int 3 + 4' },
  { value: 'int_grande', label: 'int grande' },
  { value: 'float', label: 'float' },
  { value: 'np_escalar', label: 'np.float64' },
  { value: 'array', label: 'array de n' },
];

export default function OverheadAnatomy() {
  const [mode, setMode] = useState<Mode>('array');
  const [logn, setLogn] = useState(3);
  const [nuevo, setNuevo] = useState(true);
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);
  const n = Math.round(10 ** logn);
  const segs = segments(mode, n, nuevo);
  const stepper = useStepper(segs.length, { interval: 1300, startAtEnd: true });
  const step = Math.min(stepper.step, segs.length - 1);
  const total = segs.reduce((s, x) => s + x.ns, 0);
  const a = REF.anat;
  const fixed = mode === 'array' ? a.t0 : total;
  const n10 = (9 * a.t0) / a.c;

  // --- barra apilada ---
  const barH = 34;
  const barY = 26;
  let acc = 0;
  const xs = segs.map((s) => {
    const x0 = (acc / total) * w;
    acc += s.ns;
    return { x0: r2(x0), x1: r2((acc / total) * w) };
  });

  // --- coste por elemento frente a n (log-log) ---
  const H = narrow ? 210 : 240;
  const m = { l: narrow ? 44 : 54, r: 12, t: 12, b: 34 };
  const Y0 = -1, Y1 = 4; // log10 ns por elemento
  const X = (nn: number) => r2(m.l + (Math.log10(nn) / LOGN_MAX) * (w - m.l - m.r));
  const Yv = (v: number) => r2(m.t + ((Y1 - Math.log10(Math.min(Math.max(v, 10 ** Y0), 10 ** Y1))) / (Y1 - Y0)) * (H - m.t - m.b));
  const perElem = (nn: number) => tArr(nn, nuevo ? 1 : 0) / nn;
  const pts = Array.from({ length: 141 }, (_, i) => 10 ** ((i / 140) * LOGN_MAX));
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p)},${Yv(perElem(p))}`).join(' ');
  // cruce con el bucle de Python con floats: t0' / (pyFloat − c) aproximado buscando en la malla
  const pyFloat = a.float;
  const cruce = pts.find((p) => perElem(p) < pyFloat);

  return (
    <Widget
      onReset={() => {
        setMode('array');
        setLogn(3);
        setNuevo(true);
        stepper.setStep(segs.length - 1);
      }}
      hint="Elige la operación y reproduce la animación etapa a etapa. En «array de n», mueve n y mira cuándo deja de importar el coste fijo."
      controls={
        <>
          <Segmented label="Operación" value={mode} options={MODES} onChange={(v) => { setMode(v); stepper.setStep(0); stepper.setPlaying(true); }} />
          {mode === 'array' && (
            <>
              <Slider label="Elementos $n$" value={logn} min={0} max={LOGN_MAX} step={0.05} onChange={setLogn} format={(x) => num(Math.round(10 ** x), 0)} color="var(--viz-3)" />
              <Toggle label="Resultado nuevo: np.add(a, b) en vez de np.add(a, b, c)" checked={nuevo} onChange={setNuevo} />
            </>
          )}
          <Player stepper={stepper} label={(s) => `Etapa ${Math.min(s, segs.length - 1) + 1} de ${segs.length}`} />
        </>
      }
      readouts={
        <>
          <Readout label="Tiempo de la operación" value={fmtNs(total)} emphasis />
          {mode === 'array' ? (
            <Readout label="Llamada (no depende de n)" value={pct(fixed / total)} color="var(--viz-1)" />
          ) : (
            <Readout label="Trabajo útil (sumar 8 bytes)" value="menos de 1 ns" />
          )}
          {mode === 'array' && <Readout label="Por elemento" value={fmtNs(total / n)} />}
          {mode === 'array' && <Readout label="Sobrecoste del 10 % en" value={`n ≈ ${num(Math.round(n10 / 100) * 100, 0)}`} />}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={w} height={barY + barH + 34} viewBox={`0 0 ${w} ${barY + barH + 34}`} role="img" aria-label="Barra apilada con el tiempo de cada etapa de la operación" style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          <text x={0} y={16} fontSize={12} fill="var(--ink-2)">
            {mode === 'array' ? `${nuevo ? 'np.add(a, b)' : 'np.add(a, b, c)'} con n = ${num(n, 0)}` : 'z = x + y'}
            {`: ${fmtNs(total)}`}
          </text>
          {segs.map((s, i) => {
            const on = i <= step;
            const cur = i === step;
            const wd = xs[i].x1 - xs[i].x0;
            return (
              <g key={s.key}>
                <rect x={xs[i].x0} y={barY} width={Math.max(0, wd)} height={barH} fill={s.color} opacity={on ? (cur ? 1 : 0.75) : 0.12} stroke={cur ? 'var(--ink)' : 'var(--surface)'} strokeWidth={cur ? 2 : 1} />
                {wd > 44 && on && (
                  <text x={r2(xs[i].x0 + wd / 2)} y={barY + barH / 2 + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill="var(--surface)">
                    {pct(s.ns / total, 0)}
                  </text>
                )}
              </g>
            );
          })}
          {segs.map((s, i) => (
            <text key={`l${s.key}`} x={r2(narrow ? 0 : xs[i].x0)} y={barY + barH + 16 + (narrow ? 0 : 0)} fontSize={10.5} fill={i === step ? 'var(--ink)' : 'var(--ink-3)'} display={i === step || !narrow ? undefined : 'none'} textAnchor="start">
              {i === step || (!narrow && xs[i].x1 - xs[i].x0 > 110) ? `${s.label}: ${fmtNs(s.ns)}` : ''}
            </text>
          ))}
        </svg>
        <Callout tone="info">
          <RichText text={`**${segs[step].label}** (${fmtNs(segs[step].ns)}). ${segs[step].what}`} />
        </Callout>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label="Coste por elemento frente al número de elementos, en escala logarítmica" style={{ display: 'block', fontFamily: 'var(--font-sans)', marginTop: '0.5rem' }}>
          {[0, 1, 2, 3, 4, 5, 6].map((e) => (
            <g key={`x${e}`}>
              <line x1={X(10 ** e)} x2={X(10 ** e)} y1={m.t} y2={H - m.b} stroke="var(--viz-grid)" />
              {(!narrow || e % 2 === 0) && (
                <text x={X(10 ** e)} y={H - m.b + 14} textAnchor="middle" fontSize={10.5} fill="var(--viz-text)">{e === 0 ? '1' : `10${'⁰¹²³⁴⁵⁶⁷'[e]}`}</text>
              )}
            </g>
          ))}
          {[-1, 0, 1, 2, 3, 4].map((e) => (
            <g key={`y${e}`}>
              <line x1={m.l} x2={w - m.r} y1={Yv(10 ** e)} y2={Yv(10 ** e)} stroke="var(--viz-grid)" />
              <text x={m.l - 5} y={Yv(10 ** e) + 3.5} textAnchor="end" fontSize={10.5} fill="var(--viz-text)">{fmtNs(10 ** e)}</text>
            </g>
          ))}
          <text x={r2((m.l + w - m.r) / 2)} y={H - 4} textAnchor="middle" fontSize={11} fill="var(--viz-text)">elementos n del array</text>
          <line x1={m.l} x2={w - m.r} y1={Yv(pyFloat)} y2={Yv(pyFloat)} stroke="var(--viz-2)" strokeWidth={2} strokeDasharray="6 4" />
          <line x1={m.l} x2={w - m.r} y1={Yv(a.np_escalar)} y2={Yv(a.np_escalar)} stroke="var(--viz-8)" strokeWidth={1.5} strokeDasharray="2 3" />
          <line x1={X(n10)} x2={X(n10)} y1={m.t} y2={H - m.b} stroke="var(--ink-3)" strokeDasharray="4 4" />
          <text x={X(n10) + 4} y={m.t + 11} fontSize={10.5} fill="var(--ink-2)">fijo = 10 %</text>
          <path d={path} fill="none" stroke="var(--viz-3)" strokeWidth={2.5} />
          {mode === 'array' && <circle cx={X(n)} cy={Yv(perElem(n))} r={6} fill="var(--viz-3)" stroke="var(--surface)" strokeWidth={2} />}
          {/* fondo de las etiquetas: que la línea del 10 % no las atraviese entre letras */}
          <rect x={r2(w - m.r - 4 - 26 * 5.4 - 3)} y={r2(Yv(pyFloat) + 3)} width={r2(26 * 5.4 + 6)} height={13} rx={2} fill="var(--surface)" opacity={0.9} />
          <rect x={r2(w - m.r - 4 - 20 * 5.4 - 3)} y={r2(Yv(a.np_escalar) - 15)} width={r2(20 * 5.4 + 6)} height={13} rx={2} fill="var(--surface)" opacity={0.9} />
          <text x={w - m.r - 4} y={Yv(pyFloat) + 13} textAnchor="end" fontSize={10.5} fill="var(--viz-2)" stroke="var(--surface)" strokeWidth={3} paintOrder="stroke">bucle de Python con floats</text>
          <text x={w - m.r - 4} y={Yv(a.np_escalar) - 5} textAnchor="end" fontSize={10.5} fill="var(--viz-8)" stroke="var(--surface)" strokeWidth={3} paintOrder="stroke">bucle con np.float64</text>
        </svg>
        <Legend
          items={[
            { label: 'NumPy: tiempo medido / n', color: 'var(--viz-3)', kind: 'line' },
            { label: 'un z = x + y de Python por elemento', color: 'var(--viz-2)', kind: 'line' },
            { label: 'lo mismo con np.float64', color: 'var(--viz-8)', kind: 'line' },
          ]}
        />
        <Callout tone={mode === 'array' && fixed / total < 0.1 ? 'good' : 'warn'}>
          <RichText
            text={
              mode === 'array'
                ? `Con n = ${num(n, 0)} el coste fijo es el ${pct(fixed / total, 0)} del total. ${cruce ? `Por elemento, NumPy ya es más barato que un bucle de Python desde n ≈ ${num(cruce, 0)}; con` : 'Con'} n = 1 una operación de NumPy cuesta lo que ${num(perElem(1) / pyFloat, 0)} sumas de floats en un bucle de Python.`
                : `Para sumar 8 bytes, el intérprete gasta ${fmtNs(total)}: a unos 5 GHz son del orden de ${num(total * 5, 0)} ciclos. Un bucle compilado hace esa suma en una fracción de ciclo.`
            }
          />
        </Callout>
      </div>
    </Widget>
  );
}
