import { useState, type ReactNode } from 'react';
import { Widget, Select, Segmented, Readout, Callout, RichText, Button, useNarrow } from '@/widgets/kit';
import { CodeView, Pill } from './lib';
import data from './ub-data.json';

/*
  Interactivo 3 de m09-l21: galería de comportamiento indefinido.
  Cuatro programas breves con UB. El lector ve la salida con -O0, predice la de -O2 y después ve lo que produjo
  de verdad el binario optimizado y el informe de ASan + UBSan. Las salidas y los informes salen de la celda
  «Galería de comportamiento indefinido» del laboratorio 2 (g++ 13.3, WSL 2): están en ub-data.json.
*/

type CaseKey = 'desbordamiento' | 'fuera_de_rango' | 'uso_tras_liberar' | 'aliasing';
interface Salida {
  flags: string;
  stdout: string;
  exit: number;
  colgado: boolean;
  avisos: string[];
  informe: string[];
}
const G = data as unknown as Record<CaseKey, { codigo: string; salidas: Salida[] }>;

interface CaseInfo {
  label: string;
  short: string;
  /** línea (desde 0) donde está el comportamiento indefinido */
  ubLine: number;
  options: string[];
  answer: number;
  notes: string[];
  why: string;
  fix: string;
}

const CASES: Record<CaseKey, CaseInfo> = {
  desbordamiento: {
    label: 'Desbordamiento con signo',
    short: 'Desbordamiento',
    ubLine: 3,
    options: [
      'Imprime n = 31, igual que con -O0.',
      'Imprime n = 32.',
      'No termina nunca.',
      'Aborta con un error de desbordamiento.',
    ],
    answer: 2,
    notes: [
      'Solo si el optimizador respetara lo que la máquina hace al desbordar. Pero desbordar un int con signo no es «dar la vuelta»: es comportamiento indefinido, y el compilador razona como si nunca ocurriera.',
      'i toma los valores 1, 2, 4, ..., 2³⁰: son 31 iteraciones. El 32 sale de contar también 2³¹, que no cabe en un int.',
      'Correcto. Si i > 0 y nunca hay desbordamiento, i *= 2 sigue siendo positivo, así que gcc concluye que la condición i > 0 es siempre cierta y la elimina: el bucle se vuelve infinito.',
      'Nada comprueba el desbordamiento en un binario normal: ni el hardware ni el lenguaje. Solo UBSan (o -ftrapv) lo detecta.',
    ],
    why: 'Para un int con signo, el estándar declara indefinido el desbordamiento. El optimizador usa esa promesa: si $i > 0$ y no hay desbordamiento, $2i > 0$, luego $i > 0$ es un invariante del bucle y la comprobación sobra. Con -O0 nadie razona así y la máquina da la vuelta a $-2^{31}$.',
    fix: 'Usa un tipo sin signo (su aritmética es módulo $2^{32}$ por definición) o comprueba antes de operar: `if (i > INT_MAX / 2) break;`.',
  },
  fuera_de_rango: {
    label: 'Lectura fuera de rango',
    short: 'Fuera de rango',
    ubLine: 4,
    options: [
      'Imprime 0, igual que con -O0: 42 no está en la tabla.',
      'Imprime 1: dice que 42 está en la tabla.',
      'Falla con segmentation fault al leer tabla[4].',
      'Imprime un valor distinto en cada ejecución.',
    ],
    answer: 1,
    notes: [
      'Es lo que hace -O0, que traduce el bucle tal cual y lee lo que haya después de la tabla. -O2 ya no lo traduce tal cual.',
      'Correcto. Leer tabla[4] es indefinido, así que el compilador supone que el bucle nunca llega a i = 4: alguna iteración anterior tiene que salir por return true. Toda la función se reduce a return true.',
      'tabla[4] cae en memoria del propio programa (la sección de datos), no en una página sin permiso: el hardware no protesta.',
      'El binario es determinista: la función compilada ya no lee la tabla.',
    ],
    why: 'Como un programa correcto no lee `tabla[4]`, el optimizador supone que el bucle sale antes por `return true`. La única forma de que eso sea cierto para todo `v` es devolver `true` siempre, y eso genera. Un acceso fuera de rango no «lee basura»: invalida el razonamiento sobre todo el programa.',
    fix: 'La condición correcta es `i < 4`, y mejor aún no escribir el tamaño a mano: `for (int t : tabla)` o `std::ranges::find`. En depuración, `std::span` y `.at(i)` comprueban los límites.',
  },
  uso_tras_liberar: {
    label: 'Uso tras liberar',
    short: 'Uso tras liberar',
    ubLine: 6,
    options: [
      'primero = 10, v[0] = 1, igual que con -O0.',
      'primero = 10, v[0] = 10.',
      'Segmentation fault al escribir en primero.',
      'primero = 1, v[0] = 1.',
    ],
    answer: 0,
    notes: [
      'Correcto, y eso es lo peligroso: el programa «funciona» con cualquier nivel de optimización. La escritura va a un bloque que el asignador ya ha recuperado, así que v[0] no cambia y nada falla, hasta que ese bloque se reutiliza para otra cosa.',
      'Eso pasaría si la referencia siguiera apuntando a los datos de v. Pero push_back ha llevado los elementos a un bloque nuevo y primero se ha quedado en el viejo.',
      'El bloque liberado sigue en una página del montón de tu proceso: el hardware no ve nada raro. Por eso estos errores sobreviven años.',
      'primero se leyó después de escribir 10 en el mismo sitio: la escritura sí ocurrió, pero en memoria liberada.',
    ],
    why: '`v` tenía capacidad 3. Al añadir el cuarto elemento, `push_back` reserva un bloque mayor, mueve los elementos y libera el viejo: todas las referencias, punteros e iteradores a los elementos quedan colgando. Escribir por `primero` es escribir en memoria del asignador. Ni -O0 ni -O2 lo delatan; ASan sí, con la pila de quién liberó el bloque.',
    fix: 'Toma la referencia después de terminar de modificar el tamaño, guarda un índice en lugar de una referencia, o reserva antes la capacidad (`v.reserve(4)`) si sabes cuántos elementos habrá.',
  },
  aliasing: {
    label: 'Aliasing estricto',
    short: 'Aliasing',
    ubLine: 3,
    options: [
      'Imprime f = 0, igual que con -O0: el float 0.0 sobrescribe los bits del int.',
      'Imprime f = 1.',
      'No compila: no se puede convertir int* en float*.',
      'Imprime un valor indeterminado distinto en cada ejecución.',
    ],
    answer: 1,
    notes: [
      'Así es la memoria, pero no el modelo del compilador: según la regla de aliasing estricto, un float* y un int* nunca apuntan al mismo objeto, así que escribir por x no puede cambiar *i.',
      'Correcto. gcc supone que *x = 0.0f no toca *i y devuelve directamente la constante 1 que acaba de guardar, sin volver a leer la memoria.',
      'reinterpret_cast compila sin problemas: lo indefinido es acceder a un int a través de un float*, no convertir el puntero.',
      'El binario es determinista: o relee la memoria (0) o usa la constante (1). Con -O2 hace lo segundo.',
    ],
    why: 'La regla de aliasing estricto dice que solo se puede acceder a un objeto a través de su propio tipo (o `char`, `unsigned char`, `std::byte`). El compilador la usa para no releer memoria: tras `*x = 0.0f`, `*i` sigue valiendo 1. Ningún sanitizer de gcc lo detecta: el binario con ASan y UBSan imprime 0 y no informa de nada.',
    fix: 'Para ver los bits de un float como entero usa `std::bit_cast<std::uint32_t>(x)` (C++20) o `std::memcpy`. Si mantienes código antiguo que hace estos trucos, compílalo con `-fno-strict-aliasing`.',
  },
};
const KEYS = Object.keys(CASES) as CaseKey[];

function salidaTexto(s: Salida) {
  if (s.colgado) return 'no termina (cortado a los 2 s)';
  return s.stdout || '(sin salida)';
}

function OutCard({ title, s, color, children }: { title: string; s?: Salida; color: string; children?: ReactNode }) {
  return (
    <div style={{ border: `1px solid ${color}`, borderRadius: 'var(--r-md)', padding: '0.45rem 0.6rem', minWidth: 0, background: `color-mix(in srgb, ${color} 6%, transparent)` }}>
      <div style={{ font: '600 0.74rem var(--font-sans)', color, marginBottom: '0.2rem' }}>{title}</div>
      {s && (
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--ink)', overflowWrap: 'anywhere' }}>
          {salidaTexto(s)}
          {s.exit !== 0 && !s.colgado && <span style={{ color: 'var(--ink-3)' }}>{`  (código de salida ${s.exit})`}</span>}
        </div>
      )}
      {children}
    </div>
  );
}

export default function UBGallery() {
  const narrow = useNarrow();
  const [key, setKey] = useState<CaseKey>('desbordamiento');
  const [picks, setPicks] = useState<Partial<Record<CaseKey, number>>>({});
  const c = CASES[key];
  const g = G[key];
  const pick = picks[key];
  const revealed = pick !== undefined;
  const [o0, o2, san] = g.salidas;
  const aciertos = KEYS.filter((k) => picks[k] === CASES[k].answer).length;
  const hechos = KEYS.filter((k) => (picks[k] ?? -1) >= 0).length;
  const code = g.codigo.replace(/\n$/, '').split('\n');

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setPicks({});
        setKey('desbordamiento');
      }}
      hint="Lee el programa y la salida con -O0. Predice qué hace el binario con -O2 y después mira la salida real y el informe de los sanitizers."
      controls={
        narrow ? (
          <Select label="Caso" value={key} options={KEYS.map((k) => ({ value: k, label: CASES[k].label }))} onChange={setKey} />
        ) : (
          <Segmented label="Caso" value={key} options={KEYS.map((k) => ({ value: k, label: CASES[k].short }))} onChange={setKey} />
        )
      }
      readouts={
        <>
          <Readout label="Predicciones acertadas" value={`${aciertos} de ${hechos}`} />
          <Readout label="Avisos de g++ -Wall -Wextra (con -O0 y con -O2)" value={o0.avisos.length + o2.avisos.length === 0 ? 'ninguno' : String(o0.avisos.length + o2.avisos.length)} />
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.85rem', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.3rem', flexWrap: 'wrap' }}>
            <span style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)' }}>{c.label}</span>
            {revealed && <Pill color="var(--status-critical)">{`UB en la línea ${c.ubLine + 1}`}</Pill>}
          </div>
          <CodeView lines={code} marked={revealed ? [c.ubLine] : []} />
          <div style={{ marginTop: '0.6rem' }}>
            <OutCard title="g++ -O0" s={o0} color="var(--viz-3)" />
          </div>
        </div>
        <div style={{ minWidth: 0, display: 'grid', gap: '0.6rem', alignContent: 'start' }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink)' }}>¿Qué hace el mismo programa compilado con -O2?</div>
          <div role="radiogroup" aria-label="Predicción" style={{ display: 'grid', gap: '0.35rem' }}>
            {c.options.map((op, i) => {
              const chosen = pick === i;
              const correct = i === c.answer;
              const border = !revealed ? 'var(--line-strong)' : correct ? 'var(--success-ink)' : chosen ? 'var(--danger-ink)' : 'var(--line)';
              return (
                <button
                  key={i}
                  type="button"
                  role="radio"
                  aria-checked={chosen}
                  disabled={revealed}
                  onClick={() => setPicks((p) => ({ ...p, [key]: i }))}
                  style={{
                    textAlign: 'left',
                    font: '0.8rem var(--font-sans)',
                    color: 'var(--ink)',
                    background: revealed && (correct || chosen) ? `color-mix(in srgb, ${border} 10%, var(--surface))` : 'var(--surface)',
                    border: `1px solid ${border}`,
                    borderRadius: 'var(--r-md)',
                    padding: '0.4rem 0.6rem',
                    cursor: revealed ? 'default' : 'pointer',
                    opacity: revealed && !correct && !chosen ? 0.65 : 1,
                  }}
                >
                  {op}
                  {revealed && (chosen || correct) && (
                    <div style={{ marginTop: '0.25rem', fontSize: '0.75rem', color: 'var(--ink-2)' }}>{c.notes[i]}</div>
                  )}
                </button>
              );
            })}
          </div>
          {revealed ? (
            <>
              <OutCard title="g++ -O2: lo que hizo de verdad" s={o2} color="var(--viz-2)" />
              <OutCard title="g++ -O1 -g -fsanitize=address,undefined" s={san} color="var(--viz-5)">
                {san.informe.length > 0 ? (
                  <div style={{ marginTop: '0.3rem', fontFamily: 'var(--font-mono)', fontSize: '0.66rem', lineHeight: 1.45, color: 'var(--danger-ink)', overflowX: 'auto', whiteSpace: 'pre' }}>
                    {san.informe.join('\n')}
                  </div>
                ) : (
                  <div style={{ marginTop: '0.25rem', font: '0.75rem var(--font-sans)', color: 'var(--ink-2)' }}>Ningún informe: ni ASan ni UBSan comprueban el aliasing estricto.</div>
                )}
              </OutCard>
            </>
          ) : (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button onClick={() => setPicks((p) => ({ ...p, [key]: -1 }))}>Mostrar sin predecir</Button>
            </div>
          )}
        </div>
      </div>
      {revealed && (
        <div style={{ marginTop: '0.75rem', display: 'grid', gap: '0.5rem' }}>
          <Callout tone="warn">
            <RichText text={`**Por qué.** ${c.why}`} />
          </Callout>
          <Callout tone="good">
            <RichText text={`**Cómo se arregla.** ${c.fix}`} />
          </Callout>
        </div>
      )}
    </Widget>
  );
}
