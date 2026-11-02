import { useMemo, useState } from 'react';
import { Widget, Select, Toggle, Readout, Callout, RichText, Legend, num, r2, useNarrow, useWidth } from '@/widgets/kit';
import { AsmView, CodeView, Pill, asmKind, ASM_COLOR } from './lib';
import data from './explorer-data.json';

/*
  Interactivo 2 de m09-l21: qué hace el compilador con tu bucle.
  Pregunta: ¿qué cambia en el código máquina, en el tiempo y en el resultado al pasar de -O0 a -O3, -march=native
  y -ffast-math? Los datos (ensamblador, informe -fopt-info-vec, tiempos y errores) salen de la celda
  «Qué hace el compilador con cada flag» del laboratorio 1, ejecutada con g++ 13.3 en un i9-14900HX (WSL 2).
  No hay ningún número elegido a mano: todo se lee de explorer-data.json.
*/

type FuncKey = 'suma' | 'kahan' | 'saxpy' | 'saxpy_restrict' | 'leaky_relu';
interface FuncData {
  asm: string[][];
  loop: ([number, number] | null)[];
  vec: string[][];
  t_l1: number[];
  t_ram: number[];
  err: number[];
}
const D = data as unknown as { cpu: string; compilador: string; flags: string[]; funcs: Record<FuncKey, FuncData> };

const SRC: Record<FuncKey, { label: string; code: string[] }> = {
  suma: {
    label: 'suma',
    code: ['float suma(const float* x, std::size_t n) {', '    float s = 0.0f;', '    for (std::size_t i = 0; i < n; ++i) s += x[i];', '    return s;', '}'],
  },
  kahan: {
    label: 'suma de Kahan',
    code: [
      'float kahan(const float* x, std::size_t n) {',
      '    float s = 0.0f, c = 0.0f;',
      '    for (std::size_t i = 0; i < n; ++i) {',
      '        float y = x[i] - c;',
      '        float t = s + y;',
      '        c = (t - s) - y;   // lo que se perdió al redondear s + y',
      '        s = t;',
      '    }',
      '    return s;',
      '}',
    ],
  },
  saxpy: {
    label: 'saxpy',
    code: ['void saxpy(float a, const float* x, float* y, std::size_t n) {', '    for (std::size_t i = 0; i < n; ++i) y[i] = a * x[i] + y[i];', '}'],
  },
  saxpy_restrict: {
    label: 'saxpy con __restrict',
    code: [
      'void saxpy_restrict(float a, const float* __restrict x,',
      '                    float* __restrict y, std::size_t n) {',
      '    for (std::size_t i = 0; i < n; ++i) y[i] = a * x[i] + y[i];',
      '}',
    ],
  },
  leaky_relu: {
    label: 'bucle con rama (leaky ReLU)',
    code: [
      'void leaky_relu(const float* x, float* y, std::size_t n) {',
      '    for (std::size_t i = 0; i < n; ++i) {',
      '        if (x[i] > 0.0f) y[i] = x[i];',
      '        else             y[i] = 0.01f * x[i];',
      '    }',
      '}',
    ],
  },
};
const FUNCS = Object.keys(SRC) as FuncKey[];
const FLAG_KEYS = ['0', '1', '2', '3', '4'] as const;
type FlagKey = (typeof FLAG_KEYS)[number];
const SHORT = ['-O0', '-O2', '-O3', '-O3 native', 'native + fast-math'];

function glosa(msg: string): string {
  const m = msg.match(/vectorized using (\d+) byte vectors/);
  if (m) return `vectorizado con vectores de ${m[1]} bytes (${Number(m[1]) / 4} float)`;
  if (msg.includes('versioned') && msg.includes('aliasing')) return 'versionado: comprueba en ejecución si x e y se solapan';
  if (msg.includes("couldn't vectorize")) return 'no se pudo vectorizar';
  if (msg.includes('unsupported use in stmt')) return 's se usa fuera de la suma acumulada: no es una reducción simple';
  if (msg.includes('control flow in loop')) return 'hay una rama que no ha podido convertir en selección';
  return '';
}

export default function CompilerExplorer() {
  const narrow = useNarrow();
  const [fn, setFn] = useState<FuncKey>('saxpy');
  const [fl, setFl] = useState<FlagKey>('3');
  const [onlyLoop, setOnlyLoop] = useState(true);
  const [ref, width] = useWidth<HTMLDivElement>(640);
  const k = Number(fl);
  const f = D.funcs[fn];
  const asm = f.asm[k];
  const loop = f.loop[k];

  const stats = useMemo(() => {
    const body = loop ? asm.slice(loop[0] + 1, loop[1] + 1) : [];
    const kinds = body.map(asmKind);
    const ymm = kinds.filter((x) => x === 'ymm').length;
    const xmm = kinds.filter((x) => x === 'xmmPacked').length;
    const sc = kinds.filter((x) => x === 'scalarFp').length;
    const fma = body.some((l) => /vf\w*madd/.test(l));
    return { n: body.length, ymm, xmm, sc, fma };
  }, [asm, loop]);

  const vec = f.vec[k];
  const saysVectorized = vec.some((m) => m.includes('loop vectorized'));
  const reallyPacked = stats.ymm + stats.xmm > 0;
  const lanes = stats.ymm > 0 ? '8 float (ymm, 256 bits)' : stats.xmm > 0 ? '4 float (xmm, 128 bits)' : '1 (escalar)';

  const callout = (() => {
    if (saysVectorized && !reallyPacked)
      return {
        tone: 'warn' as const,
        text: 'El informe dice «vectorizado», pero el bucle caliente solo tiene sumas escalares encadenadas en orden: gcc ha hecho una reducción en orden (respeta el orden del fuente, porque la suma en coma flotante no es asociativa) y no gana nada. Fíate del ensamblador, no del informe.',
      };
    if (fn === 'kahan' && k === 4)
      return {
        tone: 'warn' as const,
        text: 'Con -ffast-math el bucle de Kahan es idéntico al de suma: la compensación $c$ ha desaparecido y el error vuelve a ser el de una suma ingenua (repartida en 8 carriles).',
      };
    if (fn === 'leaky_relu' && k === 4)
      return {
        tone: 'good' as const,
        text: 'Sin -ffast-math gcc no vectoriza la rama porque calcular 0.01·x también cuando x > 0 podría lanzar una excepción de coma flotante que el original no lanza (-ftrapping-math). Con -fno-trapping-math basta.',
      };
    if (fn === 'saxpy' && k >= 2)
      return { tone: 'info' as const, text: 'Antes de este bucle hay una comprobación de solapamiento: si y empieza a menos de un vector de distancia de x, se usa una versión escalar. Compara con la versión __restrict.' };
    if (stats.fma && fn.startsWith('saxpy'))
      return { tone: 'info' as const, text: 'Con -march=native gcc contrae $a x_i + y_i$ en una FMA (un solo redondeo): el resultado puede diferir en el último bit del de -O3.' };
    return null;
  })();

  // gráfico de barras: ns por elemento de las cinco variantes, en escala logarítmica
  const W = Math.max(260, width);
  const rowH = 30;
  const left = narrow ? 96 : 120;
  const right = 12;
  const H = rowH * 5 + 30;
  const lo = Math.log10(0.03);
  const hi = Math.log10(10);
  const xs = (v: number) => r2(left + ((Math.log10(Math.max(v, 0.03)) - lo) / (hi - lo)) * (W - left - right));
  const ticks = [0.03, 0.1, 0.3, 1, 3, 10];

  const kernelOptions = FUNCS.map((v) => ({ value: v, label: SRC[v].label }));
  const flagOptions = FLAG_KEYS.map((v, i) => ({ value: v, label: D.flags[i] }));

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setFn('saxpy');
        setFl('3');
        setOnlyLoop(true);
      }}
      hint="Elige un kernel y unos flags. Busca las instrucciones sobre registros ymm (azul), las empaquetadas de 128 bits (aguamarina) y las escalares (naranja)."
      controls={
        <>
          <Select label="Kernel" value={fn} options={kernelOptions} onChange={setFn} />
          <Select label="Flags" value={fl} options={flagOptions} onChange={setFl} />
          <Toggle label="Solo el bucle caliente" checked={onlyLoop} onChange={setOnlyLoop} />
        </>
      }
      readouts={
        <>
          <Readout label="Tiempo por elemento, n = 4096 (en L1)" value={`${num(f.t_l1[k], 3)} ns`} emphasis />
          <Readout label="Tiempo por elemento, n = 16 M (en RAM)" value={`${num(f.t_ram[k], 3)} ns`} />
          <Readout label="Aceleración frente a -O0 (L1)" value={`${num(f.t_l1[0] / f.t_l1[k], 1)}×`} />
          <Readout label="Elementos por instrucción en el bucle" value={lanes} />
          <Readout label="Instrucciones del bucle caliente" value={loop ? `${stats.n} (${stats.ymm + stats.xmm} empaquetadas)` : 'sin bucle'} />
          {f.err.length > 0 && <Readout label="Error relativo, n = 16 M" value={f.err[k].toExponential(1)} emphasis={Math.abs(f.err[k]) > 1e-6} />}
          {callout && (
            <Callout tone={callout.tone}>
              <RichText text={callout.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 5fr) minmax(0, 6fr)', gap: '0.75rem', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.3rem' }}>Fuente C++ ({SRC[fn].label})</div>
          <CodeView lines={SRC[fn].code} numbers={false} />
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.75rem 0 0.3rem' }}>Informe -fopt-info-vec</div>
          <div style={{ display: 'grid', gap: '0.3rem' }}>
            {vec.length === 0 && (
              <div style={{ font: '0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
                {k <= 1
                  ? 'Sin mensajes: a este nivel gcc no intenta vectorizar bucles con número de iteraciones desconocido.'
                  : 'El informe no cita estas líneas: gcc ha reconocido que, simplificada, la función es idéntica a suma y atribuye sus bucles a la línea de suma (con -fno-ipa-icf aparecen aquí).'}
              </div>
            )}
            {vec.map((m, i) => (
              <div key={i} style={{ minWidth: 0 }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: m.startsWith('missed') ? 'var(--danger-ink)' : 'var(--success-ink)', overflowWrap: 'anywhere' }}>{m.replace(/\s+/g, ' ')}</div>
                {glosa(m) && <div style={{ font: '0.74rem var(--font-sans)', color: 'var(--ink-2)' }}>{glosa(m)}</div>}
              </div>
            ))}
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', marginBottom: '0.3rem' }}>
            <span style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
              Ensamblador ({D.flags[k]}){onlyLoop ? ': bucle caliente' : `: ${asm.length} instrucciones y etiquetas`}
            </span>
            {stats.ymm > 0 && <Pill color={ASM_COLOR.ymm}>AVX2, 256 bits</Pill>}
            {stats.ymm === 0 && stats.xmm > 0 && <Pill color={ASM_COLOR.xmmPacked}>SSE, 128 bits</Pill>}
            {!reallyPacked && <Pill color={ASM_COLOR.scalarFp}>escalar</Pill>}
            {stats.fma && <Pill color="var(--viz-5)">FMA</Pill>}
          </div>
          <AsmView lines={asm} loop={loop} onlyLoop={onlyLoop} maxHeight={onlyLoop ? 300 : 340} />
          <div style={{ marginTop: '0.4rem' }}>
            <Legend
              items={[
                { label: 'vectorial ymm', color: ASM_COLOR.ymm, kind: 'area' },
                { label: 'empaquetada xmm', color: ASM_COLOR.xmmPacked, kind: 'area' },
                { label: 'escalar en coma flotante', color: ASM_COLOR.scalarFp, kind: 'area' },
              ]}
            />
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.75rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.2rem' }}>
          ns por elemento de {SRC[fn].label} con cada juego de flags (escala logarítmica; pulsa una fila para elegirla)
        </div>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Tiempo por elemento según los flags" style={{ display: 'block', maxWidth: '100%' }}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={xs(t)} x2={xs(t)} y1={4} y2={H - 22} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={xs(t)} y={H - 8} textAnchor="middle" fontSize={10.5} fill="var(--viz-text)">
                {String(t)}
              </text>
            </g>
          ))}
          {FLAG_KEYS.map((key, i) => {
            const y0 = 6 + i * rowH;
            const sel = i === k;
            return (
              <g key={key} style={{ cursor: 'pointer' }} onClick={() => setFl(key)}>
                <rect x={0} y={y0 - 2} width={W} height={rowH - 2} fill={sel ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : 'transparent'} rx={4} />
                <text x={left - 8} y={y0 + 15} textAnchor="end" fontSize={narrow ? 10 : 11} fontWeight={sel ? 700 : 400} fill="var(--ink-2)">
                  {SHORT[i]}
                </text>
                <rect x={left} y={y0 + 2} width={Math.max(1, xs(f.t_l1[i]) - left)} height={10} fill="var(--viz-1)" opacity={sel ? 1 : 0.55} rx={2} />
                <rect x={left} y={y0 + 14} width={Math.max(1, xs(f.t_ram[i]) - left)} height={10} fill="var(--viz-4)" opacity={sel ? 1 : 0.55} rx={2} />
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: 'n = 4096: los datos caben en L1', color: 'var(--viz-1)', kind: 'area' },
            { label: 'n = 16 M: los datos vienen de la RAM', color: 'var(--viz-4)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
