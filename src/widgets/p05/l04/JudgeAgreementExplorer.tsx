import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, Legend, num, pct, r2 } from '@/widgets/kit';

const INITIAL = { yesYes: 40, yesNo: 5, noYes: 5, noNo: 0 };

/** Calcula el acuerdo observado y kappa para una tabla hipotética de juez y persona. */
export default function JudgeAgreementExplorer({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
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
    hint={en ? "Increase matching decisions and vary the class balance. Compare observed agreement with the expected agreement under independence using the marginal totals." : "Aumenta los acuerdos y cambia el equilibrio de clases. Compara el acuerdo observado con el esperado bajo independencia de los marginales."}
    controls={<>
      <Slider label={en ? "Human yes, judge yes" : "Humano sí, juez sí"} value={yesYes} min={0} max={100} step={1} onChange={setYesYes} format={(v) => String(v)} />
      <Slider label={en ? "Human yes, judge no" : "Humano sí, juez no"} value={yesNo} min={0} max={100} step={1} onChange={setYesNo} format={(v) => String(v)} />
      <Slider label={en ? "Human no, judge yes" : "Humano no, juez sí"} value={noYes} min={0} max={100} step={1} onChange={setNoYes} format={(v) => String(v)} />
      <Slider label={en ? "Human no, judge no" : "Humano no, juez no"} value={noNo} min={0} max={100} step={1} onChange={setNoNo} format={(v) => String(v)} />
    </>}
    readouts={<>
      <Readout label={en ? "Hypothetical responses" : "Respuestas hipotéticas"} value={String(n)} />
      <Readout label={en ? "Observed agreement" : "Acuerdo observado"} value={observed === null ? (en ? "undefined" : "no definido") : pct(observed)} color="var(--viz-1)" />
      <Readout label={en ? "Expected agreement from marginals" : "Acuerdo esperado por marginales"} value={expected === null ? (en ? "undefined" : "no definido") : pct(expected)} color="var(--viz-2)" />
      <Readout label={en ? "Cohen's kappa" : "Kappa de Cohen"} value={kappa === null ? (en ? "undefined" : "no definida") : num(kappa, 3)} emphasis />
    </>}
  >
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0 0 0.5rem' }}>
      {en ? "In this hypothetical table, “yes” means the context supports the claim." : "Tabla hipotética: «sí» significa que la afirmación está respaldada por el contexto. No representa anotaciones del laboratorio."}
    </p>
    <table aria-label={en ? "Table of hypothetical human and judge labels" : "Tabla de etiquetas hipotéticas de humano y juez"} style={{ width: '100%', tableLayout: 'fixed', borderSpacing: 2, minWidth: 0 }}>
      <thead><tr>
        <th scope="col" style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', padding: '0.3rem', textAlign: 'left' }}>{en ? "Human ↓" : "Humano ↓"}</th>
        <th scope="col" style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', padding: '0.3rem', textAlign: 'center' }}>{en ? "Judge yes" : "Juez sí"}</th>
        <th scope="col" style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', padding: '0.3rem', textAlign: 'center' }}>{en ? "Judge no" : "Juez no"}</th>
      </tr></thead>
      <tbody>
        <tr><th scope="row" style={{ color: 'var(--ink)', fontSize: 'var(--text-xs)', padding: '0.3rem', textAlign: 'left' }}>{en ? "Human yes" : "Humano sí"}</th>{cell(yesYes, true)}{cell(yesNo, false)}</tr>
        <tr><th scope="row" style={{ color: 'var(--ink)', fontSize: 'var(--text-xs)', padding: '0.3rem', textAlign: 'left' }}>{en ? "Human no" : "Humano no"}</th>{cell(noYes, false)}{cell(noNo, true)}</tr>
      </tbody>
    </table>
    <div style={{ marginTop: '0.65rem' }}><Legend items={[
      { label: (en ? "Matching labels" : "Etiquetas iguales"), color: 'var(--viz-3)', kind: 'area' },
      { label: (en ? "Different labels" : "Etiquetas distintas"), color: 'var(--viz-2)', kind: 'area' },
    ]} /></div>
    {n > 0 && <div style={{ marginTop: '0.7rem' }}>
      {[
        { label: (en ? "Observed" : "Observado"), value: observed!, color: 'var(--viz-1)' },
        { label: (en ? "Expected from marginals" : "Esperado por marginales"), value: expected!, color: 'var(--viz-2)' },
      ].map((bar) => <div key={bar.label} style={{ marginBottom: '0.45rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.25rem', color: 'var(--ink)', fontSize: 'var(--text-xs)' }}><span>{bar.label}</span><span>{pct(bar.value)}</span></div>
        <div style={{ width: '100%', height: 10, background: 'var(--surface-3)' }}><div style={{ height: '100%', width: `${r2(bar.value * 100)}%`, background: bar.color }} /></div>
      </div>)}
    </div>}
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
      {en ? "Let a, b, c, and d be the cells in row order and n = a + b + c + d. Observed agreement is (a + d)/n. Expected agreement is [(a + b)(a + c) + (c + d)(b + d)]/n², assuming independent labels with the observed marginal totals. Kappa is (observed − expected)/(1 − expected)." : "Con celdas a, b, c, d por filas, n = a + b + c + d; el acuerdo observado es (a + d)/n. El esperado es [(a + b)(a + c) + (c + d)(b + d)]/n², calculado suponiendo independientes las etiquetas con los marginales observados. Kappa es (observado − esperado)/(1 − esperado)."}
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.35rem 0 0' }}>
      {n === 0 ? (en ? "Proportions and kappa are undefined for an empty table." : "Con la tabla vacía no hay proporciones ni kappa.") : denominator === 0 ? (en ? "With 100% expected agreement, the denominator is zero and kappa is undefined." : "El acuerdo esperado es 100 %; el denominador se anula y kappa no está definida.") : (en ? "Highly unequal marginal totals can lead to low or negative kappa even with high observed agreement. Correctness requires separate evidence." : "Kappa puede ser baja o negativa incluso con acuerdo observado alto si los marginales son muy desiguales. Acuerdo no demuestra que alguna etiqueta sea correcta.")}
    </p>
  </Widget>;
}
