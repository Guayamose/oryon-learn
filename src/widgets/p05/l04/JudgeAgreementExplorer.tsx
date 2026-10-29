import { useState } from 'react';
import { Widget, Slider, Readout, Legend, num, pct, r2 } from '@/widgets/kit';

const INITIAL = { yesYes: 40, yesNo: 5, noYes: 5, noNo: 0 };

/** Calcula el acuerdo observado y kappa para una tabla hipotética de juez y persona. */
export default function JudgeAgreementExplorer() {
  const [yesYes, setYesYes] = useState(INITIAL.yesYes);
  const [yesNo, setYesNo] = useState(INITIAL.yesNo);
  const [noYes, setNoYes] = useState(INITIAL.noYes);
  const [noNo, setNoNo] = useState(INITIAL.noNo);
  const n = yesYes + yesNo + noYes + noNo;
  const observed = n ? (yesYes + noNo) / n : null;
  const expectedNumerator = (yesYes + yesNo) * (yesYes + noYes) + (noYes + noNo) * (yesNo + noNo);
  const expected = n ? expectedNumerator / (n * n) : null;
  const denominator = n * n - expectedNumerator;
  const kappa = n && denominator !== 0 ? ((yesYes + noNo) * n - expectedNumerator) / denominator : null;
  const reset = () => { setYesYes(INITIAL.yesYes); setYesNo(INITIAL.yesNo); setNoYes(INITIAL.noYes); setNoNo(INITIAL.noNo); };
  const cell = (value: number, agreed: boolean) => <td style={{ minWidth: 0, textAlign: 'center', padding: '0.55rem 0.25rem', border: '1px solid var(--line)',
    background: `color-mix(in srgb, ${agreed ? 'var(--viz-3)' : 'var(--viz-2)'} 15%, var(--viz-surface))`, color: 'var(--ink)', fontWeight: 650 }}>{value}</td>;

  return <Widget layout="bottom" onReset={reset}
    hint="Aumenta los acuerdos y cambia el equilibrio de clases. Compara el acuerdo observado con el esperado bajo independencia de los marginales."
    controls={<>
      <Slider label="Humano sí, juez sí" value={yesYes} min={0} max={100} step={1} onChange={setYesYes} format={(v) => String(v)} />
      <Slider label="Humano sí, juez no" value={yesNo} min={0} max={100} step={1} onChange={setYesNo} format={(v) => String(v)} />
      <Slider label="Humano no, juez sí" value={noYes} min={0} max={100} step={1} onChange={setNoYes} format={(v) => String(v)} />
      <Slider label="Humano no, juez no" value={noNo} min={0} max={100} step={1} onChange={setNoNo} format={(v) => String(v)} />
    </>}
    readouts={<>
      <Readout label="Respuestas hipotéticas" value={String(n)} />
      <Readout label="Acuerdo observado" value={observed === null ? 'no definido' : pct(observed)} color="var(--viz-1)" />
      <Readout label="Acuerdo esperado por marginales" value={expected === null ? 'no definido' : pct(expected)} color="var(--viz-2)" />
      <Readout label="Kappa de Cohen" value={kappa === null ? 'no definida' : num(kappa, 3)} emphasis />
    </>}
  >
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0 0 0.5rem' }}>
      Tabla hipotética: «sí» significa que la afirmación está respaldada por el contexto. No representa anotaciones del laboratorio.
    </p>
    <table aria-label="Tabla de etiquetas hipotéticas de humano y juez" style={{ width: '100%', tableLayout: 'fixed', borderSpacing: 2, minWidth: 0 }}>
      <thead><tr>
        <th scope="col" style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', padding: '0.3rem', textAlign: 'left' }}>Humano ↓</th>
        <th scope="col" style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', padding: '0.3rem', textAlign: 'center' }}>Juez sí</th>
        <th scope="col" style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', padding: '0.3rem', textAlign: 'center' }}>Juez no</th>
      </tr></thead>
      <tbody>
        <tr><th scope="row" style={{ color: 'var(--ink)', fontSize: 'var(--text-xs)', padding: '0.3rem', textAlign: 'left' }}>Humano sí</th>{cell(yesYes, true)}{cell(yesNo, false)}</tr>
        <tr><th scope="row" style={{ color: 'var(--ink)', fontSize: 'var(--text-xs)', padding: '0.3rem', textAlign: 'left' }}>Humano no</th>{cell(noYes, false)}{cell(noNo, true)}</tr>
      </tbody>
    </table>
    <div style={{ marginTop: '0.65rem' }}><Legend items={[
      { label: 'Etiquetas iguales', color: 'var(--viz-3)', kind: 'area' },
      { label: 'Etiquetas distintas', color: 'var(--viz-2)', kind: 'area' },
    ]} /></div>
    {n > 0 && <div style={{ marginTop: '0.7rem' }}>
      {[
        { label: 'Observado', value: observed!, color: 'var(--viz-1)' },
        { label: 'Esperado por marginales', value: expected!, color: 'var(--viz-2)' },
      ].map((bar) => <div key={bar.label} style={{ marginBottom: '0.45rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.25rem', color: 'var(--ink)', fontSize: 'var(--text-xs)' }}><span>{bar.label}</span><span>{pct(bar.value)}</span></div>
        <div style={{ width: '100%', height: 10, background: 'var(--surface-3)' }}><div style={{ height: '100%', width: `${r2(bar.value * 100)}%`, background: bar.color }} /></div>
      </div>)}
    </div>}
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
      Con celdas a, b, c, d por filas, n = a + b + c + d; el acuerdo observado es (a + d)/n. El esperado es [(a + b)(a + c) + (c + d)(b + d)]/n², calculado suponiendo independientes las etiquetas con los marginales observados. Kappa es (observado − esperado)/(1 − esperado).
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.35rem 0 0' }}>
      {n === 0 ? 'Con la tabla vacía no hay proporciones ni kappa.' : denominator === 0 ? 'El acuerdo esperado es 100 %; el denominador se anula y kappa no está definida.' : 'Kappa puede ser baja o negativa incluso con acuerdo observado alto si los marginales son muy desiguales. Acuerdo no demuestra que alguna etiqueta sea correcta.'}
    </p>
  </Widget>;
}
