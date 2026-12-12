import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, num } from '@/widgets/kit';
import data from './rollouts.json';

/** Compara un desenrollado latente real con las posiciones realmente ejecutadas. */
export default function LatenteMuZero({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [example, setExample] = useState<'0' | '1' | '2'>('0');
  const [step, setStep] = useState(0);
  const episode = data.episodes[Number(example)], frame = episode.frames[step];
  const maskCorrect = frame.learned_legal.filter((x, i) => x === frame.actual_legal[i]).length;
  return <Widget
    hint={en ? 'Change the starting position and advance. Both policies use the actual legal mask for comparison.' : 'Cambia la posición inicial y avanza. Ambas políticas usan la máscara legal real para poder compararlas.'}
    onReset={() => { setExample('0'); setStep(0); }}
    controls={<>
      <Segmented label={en ? 'Evaluation position' : 'Posición de evaluación'} value={example} onChange={v => { setExample(v); setStep(0); }} options={[
        { value: '0', label: en ? 'Early' : 'Temprana' }, { value: '1', label: en ? 'Middle' : 'Media' }, { value: '2', label: en ? 'Late' : 'Final' },
      ]} />
      <Slider label={en ? 'Imagined moves' : 'Jugadas imaginadas'} min={0} max={5} step={1} value={step} onChange={setStep} />
    </>}
    readouts={<>
      <Readout label={en ? 'Latent value' : 'Valor latente'} value={num(frame.latent_value, 3)} />
      <Readout label={en ? 'Value from real position' : 'Valor desde posición real'} value={num(frame.real_value, 3)} />
      <Readout label={en ? 'Solver value' : 'Valor del solucionador'} value={String(frame.exact_value)} />
      <Readout label={en ? 'Correct legality predictions' : 'Legalidades acertadas'} value={`${maskCorrect} / 7`} />
      <Readout label={en ? 'Predicted terminal probability' : 'Probabilidad de terminal predicha'} value={`${num(100 * frame.terminal_probability, 1)} %`} />
    </>}
  >
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: '3px', maxWidth: '25rem', margin: '0 auto 1rem' }}>
      {Array.from({ length: 42 }, (_, index) => {
        const row = 5 - Math.floor(index / 7), col = index % 7;
        const own = frame.board[0][row][col] === 1, rival = frame.board[1][row][col] === 1;
        return <div key={index} style={{ aspectRatio: '1 / 1', display: 'grid', placeItems: 'center', background: 'var(--surface-2)', border: '1px solid var(--line)', minWidth: 0 }}>
          {(own || rival) && <span style={{ width: '65%', height: '65%', borderRadius: '50%', background: own ? 'var(--viz-1)' : 'var(--viz-2)' }} />}
        </div>;
      })}
    </div>
    <Legend items={[
      { label: en ? 'Latent policy' : 'Política latente', color: 'var(--viz-1)', kind: 'area' },
      { label: en ? 'Policy from real position' : 'Política desde posición real', color: 'var(--viz-2)', kind: 'area' },
    ]} />
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: '0.25rem', padding: '0.5rem' }}>
      {frame.latent_policy.map((p, i) => <div key={i} style={{ minWidth: 0, textAlign: 'center', color: 'var(--ink-2)', fontSize: '0.75rem' }}>
        <div style={{ height: '4rem', display: 'flex', gap: '2px', justifyContent: 'center', alignItems: 'end' }}>
          <div style={{ width: '35%', height: `${p * 100}%`, background: 'var(--viz-1)' }} />
          <div style={{ width: '35%', height: `${frame.real_policy[i] * 100}%`, background: 'var(--viz-2)' }} />
        </div>
        <div>{i + 1}</div>
      </div>)}
    </div>
    <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem', padding: '0.3rem 0.5rem' }}>
      {en ? `Pieces: blue, player to move; orange, opponent. Bars show probability by column. Generation ${data.generation}, ${data.games} self-play games.` : `Fichas: azul, jugador que mueve; naranja, rival. Las barras muestran probabilidad por columna. Generación ${data.generation}, ${data.games} partidas de autojuego.`}
    </div>
  </Widget>;
}
