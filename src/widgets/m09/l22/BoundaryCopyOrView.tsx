import { useState } from 'react';
import { Widget, Segmented, Select, Readout, Callout, RichText, Player, useStepper, useWidth, useNarrow, r2, num } from '@/widgets/kit';
import { REF, SIGNATURES, INPUTS, type SigKey, type InputKey } from './lib';
import type { Locale } from '@/lib/i18n';

/*
  Interactivo 3 de m09-l22: ¿copia o vista en la frontera?
  Pregunta: cuando un array cruza de Python a C++ con una firma concreta, ¿C++ trabaja sobre el mismo buffer, sobre
  una copia o rechaza la llamada? ¿Y qué ve Python si C++ escribe en él?
  Datos: el resultado (vista, copia, error) de cada par firma × entrada sale de la celda local «¿Copia o vista? Firmas y
  entradas, comprobadas» de la ejecución de referencia (REF.frontera), que compara punteros y comprueba que lo que C++
  escribe aparece en Python solo cuando es una vista. Las comprobaciones que se dibujan (tipo, contigüidad) se deducen
  de los metadatos de cada entrada; el resultado mostrado es siempre el medido.
*/

const CELL_MAX = 34;

export default function BoundaryCopyOrView({ locale = 'es' }: { locale?: Locale }) {
  const t = (es: string, en: string) => locale === 'en' ? en : es;
  const [sig, setSig] = useState<SigKey>('array_t_c');
  const [inp, setInp] = useState<InputKey>('f64_t');
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);
  const stepper = useStepper(4, { interval: 1400, startAtEnd: true });
  const step = stepper.step;

  const S = SIGNATURES.find((s) => s.key === sig)!;
  const I = INPUTS.find((x) => x.key === inp)!;
  const outcome = REF.frontera[sig]?.[inp] ?? 'error';
  // lo que se pasa: el array entero o, para std::vector, su primera fila
  const passed = sig === 'vector' ? I.rows[0] : I.rows.flat();
  const nPassed = passed.length;
  const dtypeOk = I.dtype === 'float64';
  const contigOk = I.cContig;

  const cw = Math.min(CELL_MAX, (w - 16) / 12);
  const unit = (I.itemsize / 8) * cw; // ancho de cada elemento del buffer de Python
  const bufX = (k: number) => r2(8 + k * unit);
  const outX = (k: number) => r2(8 + k * cw);
  const yPyGrid = 22;
  const gridRows = I.rows.length, gridCols = I.rows[0].length;
  const gc = Math.min(30, narrow ? 26 : 30);
  const yBuf = yPyGrid + gridRows * gc + 34;
  const yCpp = yBuf + 74;
  const H = yCpp + 70;
  const written = step >= 3;
  const shownVal = (cell: number) => (written && outcome === 'vista' && cell === passed[0] ? -1 : I.values[cell]);
  const colorPy = 'var(--viz-1)';
  const colorCpp = outcome === 'vista' ? 'var(--viz-1)' : 'var(--viz-2)';

  const checks = [
    { label: t(`tipo ${I.dtype}${S.needs.dtype ? ' (pide float64)' : ''}`, `type ${I.dtype}${S.needs.dtype ? ' (requires float64)' : ''}`), ok: !S.needs.dtype || dtypeOk || sig === 'vector' },
    { label: t(`contigüidad ${I.cContig ? 'C' : I.fContig ? 'Fortran' : 'ninguna'}${S.needs.contig ? ' (pide C)' : ''}`, `contiguity ${I.cContig ? 'C' : I.fContig ? 'Fortran' : 'none'}${S.needs.contig ? ' (requires C)' : ''}`), ok: !S.needs.contig || contigOk },
  ];
  if (sig === 'array_t_noconvert')
    checks.push({ label: inp === 'torch_f64' ? t('objeto: tensor, no ndarray', 'object: tensor, not ndarray') : t('objeto: ndarray de NumPy', 'object: NumPy ndarray'), ok: inp !== 'torch_f64' });
  if (sig === 'vector')
    checks.push({ label: inp === 'torch_f64' ? t('tensor: no es secuencia convertible', 'tensor: not a convertible sequence') : t('secuencia: copia elemento a elemento', 'sequence: element-by-element copy'), ok: inp !== 'torch_f64' });

  const result =
    outcome === 'vista'
      ? `Vista: C++ recibe el puntero al mismo buffer de ${I.itemsize * 12} bytes y lo recorre con los strides ${I.strides}. No se copia nada.`
      : outcome === 'copia'
        ? sig === 'vector'
          ? `Copia elemento a elemento: pybind11 trata la fila como una secuencia, pide cada elemento como objeto de Python, lo convierte a double y lo mete en un std::vector nuevo.`
          : `Copia: el conversor crea un array nuevo, float64 y contiguo, y copia (y convierte) los ${nPassed} elementos. C++ trabaja sobre esa copia.`
        : `Error: la firma no acepta esta entrada${S.lib === 'pybind11' ? ' y pybind11' : ' y nanobind'} lanza TypeError (incompatible function arguments) en lugar de convertir en silencio.`;

  const reset = () => {
    setSig('array_t_c');
    setInp('f64_t');
    stepper.setStep(3);
  };
  const resultEn = outcome === 'vista' ? `View: C++ receives the pointer to the same ${I.itemsize * 12}-byte buffer and traverses it with strides ${I.strides}. Nothing is copied.` : outcome === 'copia' ? sig === 'vector' ? 'Element-by-element copy: pybind11 treats the row as a sequence, requests each item as a Python object, converts it to double and stores it in a new std::vector.' : `Copy: the converter creates a new contiguous float64 array and copies (and converts) the ${nPassed} elements. C++ works on that copy.` : `Error: the signature does not accept this input and ${S.lib} raises TypeError (incompatible function arguments) instead of silently converting.`;
  const notesEn: Record<SigKey, string> = {
    vector: 'Always copies element by element through Python objects: the most expensive signature.',
    array_t: 'Accepts any stride: C++ must traverse the buffer using a.strides() or a.unchecked(), not assume contiguity.',
    array_t_c: 'The usual kernel signature: guarantees a contiguous float64 buffer, copying if needed.',
    array_t_sin_forcecast: 'Without forcecast, only NumPy-safe conversions are allowed (float32 and int64 to float64); a lossy conversion fails.',
    array_t_noconvert: 'noconvert() forbids conversion: the type must be exactly float64 or the call fails. A hidden copy cannot occur.',
    ndarray_c: 'nanobind accepts NumPy, PyTorch, JAX or CuPy through DLPack or the buffer protocol; unmet constraints cause conversion (a copy).',
    ndarray_c_noconvert: 'To require zero copies: if input is not already contiguous CPU float64, raise TypeError.',
    ndarray_strides: 'Without a contiguity constraint nanobind passes the view unchanged: C++ must use a.stride(i).',
  };

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={t('Elige una firma de C++ y una entrada; reproduce la llamada paso a paso. Fíjate en si el −1 que escribe C++ aparece en el array de Python.', 'Choose a C++ signature and input; replay the call step by step. Check whether the −1 written by C++ appears in the Python array.')}
      controls={
        <>
          <Select label={t('Firma en C++', 'C++ signature')} value={sig} options={SIGNATURES.map((s) => ({ value: s.key, label: locale === 'en' ? s.short.replace('sin c_contig', 'without c_contig') : s.short }))} onChange={(v) => { setSig(v); stepper.setStep(0); stepper.setPlaying(true); }} />
          <Segmented label={t('Entrada', 'Input')} value={inp} options={INPUTS.map((x) => ({ value: x.key, label: x.short }))} onChange={(v) => { setInp(v); stepper.setStep(0); stepper.setPlaying(true); }} />
          <Player stepper={stepper} label={(s) => (locale === 'en' ? ['1. Call', '2. Converter', '3. Result', '4. C++ writes −1'] : ['1. Llamada', '2. Conversor', '3. Resultado', '4. C++ escribe −1'])[s]} />
        </>
      }
      readouts={
        <>
          <Readout label={t('Resultado medido', 'Measured result')} value={locale === 'en' ? ({vista:'view', copia:'copy', error:'error'} as const)[outcome] : outcome} emphasis color={outcome === 'vista' ? 'var(--viz-3)' : outcome === 'copia' ? 'var(--viz-2)' : 'var(--viz-8)'} />
          <Readout label={t('Bytes copiados en este ejemplo', 'Bytes copied in this example')} value={outcome === 'copia' ? `${nPassed * 8} B` : '0 B'} />
          <Readout label={t('Con 10⁶ elementos', 'With 10⁶ elements')} value={outcome === 'copia' ? `${num(8, 0)} MB ${t('por llamada', 'per call')}` : outcome === 'vista' ? '0 B' : t('no llega a C++', 'does not reach C++')} />
          <Readout label={t('¿Ve Python el −1?', 'Does Python see −1?')} value={outcome === 'vista' ? t('sí', 'yes') : 'no'} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--ink)', background: 'var(--surface-2, var(--accent-softer))', borderRadius: 6, padding: '6px 8px', marginBottom: 6, overflowWrap: 'anywhere' }}>
          {S.code}
        </div>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={t('El array de Python, su buffer en memoria y lo que recibe la función de C++', 'The Python array, its memory buffer and what the C++ function receives')} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          <text x={8} y={14} fontSize={12} fontWeight={700} fill="var(--ink)">
            Python: {locale === 'en' ? I.label.replace('traspuesta, una vista', 'transpose, a view').replace('columnas alternas', 'alternate columns') : I.label}
            {sig === 'vector' ? t(' (se pasa x[0], su primera fila)', ' (passes x[0], its first row)') : ''}
          </text>
          {I.rows.map((row, i) =>
            row.map((cell, j) => {
              const isPassed = sig !== 'vector' || i === 0;
              const isFirst = cell === passed[0];
              return (
                <g key={`g${i}-${j}`}>
                  <rect x={8 + j * gc} y={yPyGrid + i * gc} width={gc - 3} height={gc - 3} rx={3} fill={isPassed ? colorPy : 'var(--ink-3)'} opacity={isPassed ? 0.18 : 0.08} stroke={written && isFirst && outcome === 'vista' ? 'var(--viz-5)' : colorPy} strokeWidth={written && isFirst && outcome === 'vista' ? 2.5 : 1} />
                  <text x={r2(8 + j * gc + (gc - 3) / 2)} y={r2(yPyGrid + i * gc + gc / 2 + 2)} textAnchor="middle" fontSize={11} fill="var(--ink)">{shownVal(cell)}</text>
                </g>
              );
            }),
          )}
          <text x={8 + gridCols * gc + 10} y={yPyGrid + 12} fontSize={11} fill="var(--ink-2)">{`${t('forma', 'shape')} ${I.shape}, strides ${locale === 'en' ? I.strides.replace('en bytes', 'in bytes') : I.strides}`}</text>
          <text x={8 + gridCols * gc + 10} y={yPyGrid + 28} fontSize={11} fill="var(--ink-2)">{`${I.dtype}, ${I.itemsize} B ${t('por elemento', 'per element')}`}</text>
          <text x={8} y={yBuf - 8} fontSize={11} fill="var(--ink-2)">{t('buffer en memoria (orden real de los bytes)', 'memory buffer (actual byte order)')}</text>
          {Array.from({ length: 12 }, (_, k) => {
            const used = passed.includes(k);
            return (
              <g key={`b${k}`}>
                <rect x={bufX(k)} y={yBuf} width={Math.max(1, unit - 2)} height={22} rx={2} fill={used ? colorPy : 'var(--ink-3)'} opacity={used ? 0.45 : 0.12} stroke={written && k === passed[0] && outcome === 'vista' ? 'var(--viz-5)' : 'none'} strokeWidth={2.5} />
                {unit > 16 && <text x={r2(bufX(k) + unit / 2 - 1)} y={yBuf + 15} textAnchor="middle" fontSize={10} fill="var(--ink)">{shownVal(k)}</text>}
              </g>
            );
          })}
          {step >= 1 &&
            checks.map((c, i) => (
              <text key={c.label} x={8 + gridCols * gc + 10} y={yPyGrid + 50 + i * 16} fontSize={11.5} fill={c.ok ? 'var(--viz-3)' : 'var(--viz-8)'} fontWeight={600}>
                {c.ok ? '✓ ' : '✗ '}
                {c.label}
              </text>
            ))}
          <text x={8} y={step >= 2 && outcome === 'error' ? yCpp - 8 : yCpp + 40} fontSize={12} fill="var(--ink)">
            <tspan fontWeight={700}>{step >= 2 && outcome !== 'error' ? t('↑ C++ recibe', '↑ C++ receives') : t('C++ recibe', 'C++ receives')}</tspan>
            {step < 2
              ? ': …'
              : outcome === 'vista'
                ? t(': el mismo buffer (una vista)', ': the same buffer (a view)')
                : outcome === 'copia'
                  ? t(`: una copia, ${nPassed} float64 contiguos${sig === 'vector' && !narrow ? ' (std::vector)' : ''}`, `: a copy, ${nPassed} contiguous float64 values${sig === 'vector' && !narrow ? ' (std::vector)' : ''}`)
                  : ''}
          </text>
          {step >= 2 && outcome === 'error' && (
            <g>
              <rect x={8} y={yCpp} width={Math.min(w - 16, 360)} height={30} rx={5} fill="var(--viz-8)" opacity={0.12} stroke="var(--viz-8)" />
              <text x={16} y={yCpp + 19} fontSize={12} fill="var(--viz-8)" fontWeight={600}>TypeError: incompatible function arguments</text>
            </g>
          )}
          {step >= 2 && outcome === 'vista' &&
            Array.from({ length: 12 }, (_, k) => (
              <rect key={`v${k}`} x={bufX(k)} y={yCpp} width={Math.max(1, unit - 2)} height={22} rx={2} fill="none" stroke={colorCpp} strokeDasharray="3 2" opacity={passed.includes(k) ? 1 : 0.3} />
            ))}
          {step >= 2 && outcome === 'vista' && (
            <g>
              <line x1={r2(bufX(passed[0]) + unit / 2)} x2={r2(bufX(passed[0]) + unit / 2)} y1={yCpp - 2} y2={yBuf + 24} stroke={colorCpp} strokeWidth={2} markerEnd="url(#flecha)" />
              <text x={r2(bufX(passed[0]) + unit / 2 + 6)} y={r2((yCpp + yBuf + 22) / 2 + 4)} fontSize={11} fill="var(--ink-2)">{step >= 3 ? t('mismo puntero: el −1 está en el buffer de Python', 'same pointer: −1 is in the Python buffer') : t('mismo puntero', 'same pointer')}</text>
            </g>
          )}
          {step >= 2 && outcome === 'copia' && (
            <g>
              {passed.map((src, k) => (
                <g key={`c${k}`}>
                  <line x1={r2(bufX(src) + unit / 2)} y1={yBuf + 23} x2={r2(outX(k) + cw / 2)} y2={yCpp - 1} stroke={colorCpp} strokeWidth={1} opacity={0.5} />
                  <rect x={outX(k)} y={yCpp} width={cw - 2} height={22} rx={2} fill={colorCpp} opacity={0.4} stroke={step >= 3 && k === 0 ? 'var(--viz-5)' : 'none'} strokeWidth={2.5} />
                  {cw > 16 && <text x={r2(outX(k) + cw / 2 - 1)} y={yCpp + 15} textAnchor="middle" fontSize={10} fill="var(--ink)">{step >= 3 && k === 0 ? -1 : I.values[src]}</text>}
                </g>
              ))}
            </g>
          )}
          <defs>
            <marker id="flecha" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={colorCpp} />
            </marker>
          </defs>
        </svg>
        <Callout tone={outcome === 'vista' ? 'good' : outcome === 'copia' ? 'warn' : 'info'}>
          <RichText text={`${locale === 'en' ? resultEn : result} ${outcome === 'copia' ? t('Si la función escribe su resultado en el argumento, Python no lo verá: el error es silencioso.', 'If the function writes its result to the argument, Python will not see it: the error is silent.') : ''} ${locale === 'en' ? notesEn[sig] : S.note}`} />
        </Callout>
      </div>
    </Widget>
  );
}
