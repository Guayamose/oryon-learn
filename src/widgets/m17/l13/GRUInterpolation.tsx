import { useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, r2 } from '@/widgets/kit';

type Reset = 'before' | 'after';
type Meaning = 'keep' | 'write';
const H = [.8, -.5], A = [.1, -.15], B = [.2, -.1];
const U = [[1, .6], [-.4, .9]];

export default function GRUInterpolation({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [z1, setZ1] = useState(.7), [z2, setZ2] = useState(.3), [r1, setR1] = useState(.2), [rSecond, setR2] = useState(.8);
  const [resetPosition, setResetPosition] = useState<Reset>('before'), [meaning, setMeaning] = useState<Meaning>('keep');
  const z = [z1, z2], r = [r1, rSecond];
  const candidate = H.map((_, i) => {
    const recurrent = resetPosition === 'before'
      ? U[i].reduce((sum, weight, j) => sum + weight * r[j] * H[j], 0) + B[i]
      : r[i] * (U[i].reduce((sum, weight, j) => sum + weight * H[j], 0) + B[i]);
    return Math.tanh(A[i] + recurrent);
  });
  const next = H.map((previous, i) => meaning === 'keep'
    ? z[i] * previous + (1 - z[i]) * candidate[i]
    : (1 - z[i]) * previous + z[i] * candidate[i]);
  const reset = () => { setZ1(.7); setZ2(.3); setR1(.2); setR2(.8); setResetPosition('before'); setMeaning('keep'); };
  return <Widget layout="bottom" ariaLabel={en?"GRU interpolation and reset":"Interpolación y reinicio en una GRU"} onReset={reset}
    hint={en?"Change gates per component and compare reset position and both z conventions.":"Cambia las puertas por componente y compara la posición del reinicio y las dos convenciones de z."}
    controls={<>
      <Slider label={en?"First component z gate":"Puerta z de la primera componente"} min={0} max={1} step={.05} value={z1} onChange={setZ1} format={v => num(v, 2)} />
      <Slider label={en?"Second component z gate":"Puerta z de la segunda componente"} min={0} max={1} step={.05} value={z2} onChange={setZ2} format={v => num(v, 2)} />
      <Slider label={en?"First component reset r":"Reinicio r de la primera componente"} min={0} max={1} step={.05} value={r1} onChange={setR1} format={v => num(v, 2)} />
      <Slider label={en?"Second component reset r":"Reinicio r de la segunda componente"} min={0} max={1} step={.05} value={rSecond} onChange={setR2} format={v => num(v, 2)} />
      <Segmented<Meaning> label={en?"Interpretation of z":"Interpretación de z"} value={meaning} onChange={setMeaning} options={[{ value: 'keep', label: (en?"Keep past":"Retener pasado") }, { value: 'write', label: (en?"Write candidate":"Escribir candidato") }]} />
      <Segmented<Reset> label={en?"Reset position":"Ubicación del reinicio"} value={resetPosition} onChange={setResetPosition} options={[{ value: 'before', label: (en?"Before U":"Antes de U") }, { value: 'after', label: (en?"After U":"Después de U") }]} />
    </>}
    readouts={<><Readout label={en?"Candidate 1":"Candidato 1"} value={num(candidate[0], 4)} /><Readout label={en?"Candidate 2":"Candidato 2"} value={num(candidate[1], 4)} /><Readout label={en?"New state 1":"Nuevo estado 1"} value={num(next[0], 4)} /><Readout label={en?"New state 2":"Nuevo estado 2"} value={num(next[1], 4)} /></>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{en ? <>Explicit two-dimensional model: previous h=(0.8; −0.5), input contribution a=(0.1; −0.15), U=[[1; 0.6]; [−0.4; 0.9]] and recurrent bias=(0.2; −0.1). Gates are set directly to isolate their effect: this is not a trained model.</> : <>Modelo bidimensional explícito: h previo=(0,8; −0,5), contribución de entrada a=(0,1; −0,15), U=[[1; 0,6]; [−0,4; 0,9]] y sesgo recurrente=(0,2; −0,1). Las puertas se fijan directamente para aislar su efecto: no se trata de un modelo entrenado.</>}</p>
    <div style={{ display: 'grid', gap: 10 }}>{next.map((value, i) => <div key={i} style={{ border: '1px solid var(--line)', borderRadius: 5, padding: 9 }}>
      <strong>{en ? "Component " : "Componente "}{i + 1}</strong>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, fontSize: 'var(--text-sm)', marginTop: 4 }}><span>{en ? "Previous: " : "Anterior: "}{num(H[i], 3)}</span><span>{en ? "Candidate: " : "Candidato: "}{num(candidate[i], 3)}</span><span>{en ? "New: " : "Nuevo: "}{num(value, 3)}</span></div>
      <div style={{ display: 'flex', alignItems: 'center', marginTop: 6, height: 16, borderRadius: 4, overflow: 'hidden' }} aria-label={en ? `Previous-state fraction ${num(meaning === "keep" ? z[i] : 1 - z[i], 2)} and candidate fraction ${num(meaning === "keep" ? 1 - z[i] : z[i], 2)}.` : `Fracción de estado anterior ${num(meaning === 'keep' ? z[i] : 1 - z[i], 2)} y de candidato ${num(meaning === 'keep' ? 1 - z[i] : z[i], 2)}.`}>
        <span style={{ width: `${r2(100 * (meaning === 'keep' ? z[i] : 1 - z[i]))}%`, height: '100%', background: 'var(--viz-1)' }} />
        <span style={{ flex: 1, height: '100%', background: 'var(--viz-2)' }} />
      </div>
    </div>)}</div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{en ? <><span style={{color:"var(--viz-1)"}}>●</span> Previous-state weight · <span style={{color:"var(--viz-2)"}}>●</span> candidate weight. Under the other convention, z is replaced by 1−z to preserve the same mixture.</> : <><span style={{ color: 'var(--viz-1)' }}>●</span> Peso del estado anterior · <span style={{ color: 'var(--viz-2)' }}>●</span> peso del candidato. Con la otra convención, z se sustituye por 1−z para conservar la misma mezcla.</>}</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{en ? <>Before: tanh(a+U(r⊙h)+b). After: tanh(a+r⊙(Uh+b)), as in PyTorch. The matrix is not diagonal and the two operations generally differ. If every component of r is zero, the candidate stops depending on h in both cases, though biases may produce different candidates.</> : <>Antes: tanh(a+U(r⊙h)+b). Después: tanh(a+r⊙(Uh+b)), como en PyTorch. La matriz no es diagonal y las dos operaciones no suelen coincidir. Si todas las componentes de r son cero, el candidato deja de depender de h en ambos casos, aunque los sesgos pueden dar candidatos distintos.</>}</p>
  </Widget>;
}
