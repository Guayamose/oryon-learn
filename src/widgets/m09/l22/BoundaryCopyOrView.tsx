import { useState } from 'react';
import { Widget, Segmented, Select, Readout, Callout, RichText, Player, useStepper, useWidth, useNarrow, r2, num } from '@/widgets/kit';
import { REF, SIGNATURES, INPUTS, type SigKey, type InputKey } from './lib';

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

export default function BoundaryCopyOrView() {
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
    { label: `tipo ${I.dtype}${S.needs.dtype ? ' (pide float64)' : ''}`, ok: !S.needs.dtype || dtypeOk || sig === 'vector' },
    { label: `contigüidad ${I.cContig ? 'C' : I.fContig ? 'Fortran' : 'ninguna'}${S.needs.contig ? ' (pide C)' : ''}`, ok: !S.needs.contig || contigOk },
  ];
  if (sig === 'array_t_noconvert')
    checks.push({ label: inp === 'torch_f64' ? 'objeto: tensor, no ndarray' : 'objeto: ndarray de NumPy', ok: inp !== 'torch_f64' });
  if (sig === 'vector')
    checks.push({ label: inp === 'torch_f64' ? 'tensor: no es secuencia convertible' : 'secuencia: copia elemento a elemento', ok: inp !== 'torch_f64' });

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

  return (
    <Widget
      onReset={reset}
      hint="Elige una firma de C++ y una entrada; reproduce la llamada paso a paso. Fíjate en si el −1 que escribe C++ aparece en el array de Python."
      controls={
        <>
          <Select label="Firma en C++" value={sig} options={SIGNATURES.map((s) => ({ value: s.key, label: s.short }))} onChange={(v) => { setSig(v); stepper.setStep(0); stepper.setPlaying(true); }} />
          <Segmented label="Entrada" value={inp} options={INPUTS.map((x) => ({ value: x.key, label: x.short }))} onChange={(v) => { setInp(v); stepper.setStep(0); stepper.setPlaying(true); }} />
          <Player stepper={stepper} label={(s) => ['1. Llamada', '2. Conversor', '3. Resultado', '4. C++ escribe −1'][s]} />
        </>
      }
      readouts={
        <>
          <Readout label="Resultado medido" value={outcome} emphasis color={outcome === 'vista' ? 'var(--viz-3)' : outcome === 'copia' ? 'var(--viz-2)' : 'var(--viz-8)'} />
          <Readout label="Bytes copiados en este ejemplo" value={outcome === 'copia' ? `${nPassed * 8} B` : '0 B'} />
          <Readout label="Con 10⁶ elementos" value={outcome === 'copia' ? `${num(8, 0)} MB por llamada` : outcome === 'vista' ? '0 B' : 'no llega a C++'} />
          <Readout label="¿Ve Python el −1?" value={outcome === 'vista' ? 'sí' : 'no'} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--ink)', background: 'var(--surface-2, var(--accent-softer))', borderRadius: 6, padding: '6px 8px', marginBottom: 6, overflowWrap: 'anywhere' }}>
          {S.code}
        </div>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label="El array de Python, su buffer en memoria y lo que recibe la función de C++" style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          <text x={8} y={14} fontSize={12} fontWeight={700} fill="var(--ink)">
            Python: {I.label}
            {sig === 'vector' ? ' (se pasa x[0], su primera fila)' : ''}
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
          <text x={8 + gridCols * gc + 10} y={yPyGrid + 12} fontSize={11} fill="var(--ink-2)">{`forma ${I.shape}, strides ${I.strides}`}</text>
          <text x={8 + gridCols * gc + 10} y={yPyGrid + 28} fontSize={11} fill="var(--ink-2)">{`${I.dtype}, ${I.itemsize} B por elemento`}</text>
          <text x={8} y={yBuf - 8} fontSize={11} fill="var(--ink-2)">buffer en memoria (orden real de los bytes)</text>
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
            <tspan fontWeight={700}>{step >= 2 && outcome !== 'error' ? '↑ C++ recibe' : 'C++ recibe'}</tspan>
            {step < 2
              ? ': …'
              : outcome === 'vista'
                ? ': el mismo buffer (una vista)'
                : outcome === 'copia'
                  ? `: una copia, ${nPassed} float64 contiguos${sig === 'vector' && !narrow ? ' (std::vector)' : ''}`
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
              <text x={r2(bufX(passed[0]) + unit / 2 + 6)} y={r2((yCpp + yBuf + 22) / 2 + 4)} fontSize={11} fill="var(--ink-2)">{step >= 3 ? 'mismo puntero: el −1 está en el buffer de Python' : 'mismo puntero'}</text>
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
          <RichText text={`${result} ${outcome === 'copia' ? 'Si la función escribe su resultado en el argumento, Python no lo verá: el error es silencioso.' : ''} ${S.note}`} />
        </Callout>
      </div>
    </Widget>
  );
}
