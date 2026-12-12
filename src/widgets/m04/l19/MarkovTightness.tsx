import { useEffect, useState } from 'react';
import { Widget, Plot, Draggable, Segment, Label, Slider, Select, Button, Readout, Callout, RichText, Legend, useNarrow } from '@/widgets/kit';
import { COL, panelTitle } from './lib';

/*
  Interactivo 3 de m04-l19: intenta batir a Markov.
  Pregunta: ¿se puede conseguir que P(X ≥ t) supere E[X]/t? Y, si no, ¿cuándo se alcanza?
  Cuatro átomos en [0, 8] que el lector arrastra: horizontalmente cambia la posición y verticalmente la masa (las otras
  masas se reescalan para que la suma sea 1). La media no está fija: la cota E[X]/t se recalcula con ella. La razón
  P(X ≥ t) / (E[X]/t) nunca pasa de 1 y vale 1 exactamente cuando toda la masa está en {0, t}. Se muestran también la
  cota de Cantelli (que usa la varianza) y la de Markov aplicada a X², para ver que mejorar exige más momentos.
*/

interface Atom {
  x: number;
  p: number;
}

const XMAX = 8;
const snapX = (x: number) => Math.round(Math.min(XMAX, Math.max(0, x)) / 0.05) * 0.05;
const snapP = (p: number) => Math.round(Math.min(0.97, Math.max(0, p)) / 0.01) * 0.01;
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;

// For nonnegative means and positive thresholds, 0/0 has no ratio.
export const markovRatio = (mu: number, t: number, tail: number): number | null =>
  mu > 0 ? tail / (mu / t) : null;

const PRESETS = {
  start: 'Un reparto cualquiera',
  two: 'Dos puntos: 0 y t',
  mean: 'Pegada a la media',
  spread: 'Muy dispersa',
} as const;
type PresetKey = keyof typeof PRESETS;

const presetAtoms = (k: PresetKey, t: number): Atom[] => {
  if (k === 'two')
    return [
      { x: 0, p: 0.7 },
      { x: snapX(t), p: 0.3 },
      { x: 5.5, p: 0 },
      { x: 7, p: 0 },
    ];
  if (k === 'mean')
    return [
      { x: 0.8, p: 0.25 },
      { x: 1, p: 0.3 },
      { x: 1.2, p: 0.3 },
      { x: 1.4, p: 0.15 },
    ];
  if (k === 'spread')
    return [
      { x: 0, p: 0.55 },
      { x: 1, p: 0.2 },
      { x: 3, p: 0.15 },
      { x: 7, p: 0.1 },
    ];
  return [
    { x: 0, p: 0.35 },
    { x: 1, p: 0.3 },
    { x: 2, p: 0.25 },
    { x: 4, p: 0.1 },
  ];
};

export default function MarkovTightness({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"Un reparto cualquiera":"An arbitrary distribution","Dos puntos: 0 y t":"Two points: 0 and t","Pegada a la media":"Near the mean","Muy dispersa":"Very spread out"};
  const narrow = useNarrow();
  const [t, setT] = useState(3);
  const [atoms, setAtoms] = useState<Atom[]>(() => presetAtoms('start', 3));
  const [preset, setPreset] = useState<PresetKey>('start');
  const [best, setBest] = useState<number | null>(null);

  const mu = atoms.reduce((s, a) => s + a.p * a.x, 0);
  const m2 = atoms.reduce((s, a) => s + a.p * a.x * a.x, 0);
  const v = Math.max(0, m2 - mu * mu);
  const tail = atoms.reduce((s, a) => s + (a.x >= t - 1e-9 ? a.p : 0), 0);
  const markov = mu / t;
  const markov2 = m2 / (t * t);
  const cantelli = t > mu ? v / (v + (t - mu) ** 2) : 1;
  const ratio = markovRatio(mu, t, tail);
  const tight = ratio !== null && ratio > 0.985 && markov > 0.02;

  useEffect(() => {
    if (ratio !== null) setBest((b) => b === null ? ratio : Math.max(b, ratio));
  }, [ratio]);

  const setPresetAndAtoms = (k: PresetKey) => {
    setPreset(k);
    setAtoms(presetAtoms(k, t));
    setBest(null);
  };

  const move = (i: number, pos: [number, number]) => {
    setAtoms((prev) => {
      const next = prev.map((a) => ({ ...a }));
      const np = snapP(pos[1]);
      const old = next[i].p;
      next[i].x = snapX(pos[0]);
      if (Math.abs(np - old) > 1e-9) {
        const others = 1 - old;
        next[i].p = np;
        if (others > 1e-9) {
          const f = (1 - np) / others;
          next.forEach((a, j) => {
            if (j !== i) a.p = r4(a.p * f);
          });
        } else {
          next.forEach((a, j) => {
            if (j !== i) a.p = r4((1 - np) / 3);
          });
        }
      }
      return next;
    });
  };

  const onT = (nt: number) => {
    setT(nt);
    setBest(null);
  };

  const near = Math.abs(t - mu) < 1.7;
  const muRight = !(near && t > mu);
  const tRight = !(near && mu > t);
  // colores de los átomos por debajo de t: ninguno coincide con los de la barra (naranja, amarillo, azul)
  const colors = ['var(--viz-6)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)'];
  const gaugeW = (x: number) => `${Math.min(100, Math.max(0, x * 100))}%`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setT(3);
        setPreset('start');
        setAtoms(presetAtoms('start', 3));
        setBest(null);
      }}
      hint={tr("Arrastra cada punto: en horizontal cambia la posición del átomo y en vertical su masa. Objetivo: acercar la barra naranja (la cola $\\Pr(X \\ge t)$) al marcador amarillo, $\\E[X]/t$. ¿Puedes pasarlo?", "Drag each point: horizontally changes atom position, vertically its mass. Aim to bring the orange bar (tail $\\Pr(X \\ge t)$) close to the yellow marker $\\E[X]/t$. Can you pass it?")}
      controls={
        <>
          <Slider label={tr("Umbral $t$", "Threshold $t$")} value={t} min={1} max={6} step={0.05} onChange={onT} format={(x) => x.toFixed(2)} color={COL.cheb} />
          <Select label={tr("Ejemplos", "Examples")} value={preset} options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: tr(PRESETS[k], globalsEn[PRESETS[k]] ?? PRESETS[k]) }))} onChange={setPresetAndAtoms} />
          <Button onClick={() => setBest(ratio)}>{tr("Borrar récord", "Reset record")}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Media $\\E[X]$", "Mean $\\E[X]$")} value={mu.toFixed(3)} />
          <Readout label={tr("Varianza $\\Var(X)$", "Variance $\\Var(X)$")} value={v.toFixed(3)} />
          <Readout label={tr("Cola $\\Pr(X \\ge t)$", "Tail $\\Pr(X \\ge t)$")} value={tail.toFixed(3)} color={COL.cheb} emphasis />
          <Readout label="Markov $\E[X]/t$" value={markov.toFixed(3)} color={COL.markov} emphasis />
          <Readout label={tr("Razón cola / Markov", "Tail / Markov ratio")} value={ratio === null ? tr("indefinida (0/0)", "undefined (0/0)") : ratio.toFixed(3)} emphasis={tight} />
          <Readout label={tr("Récord de la razón con este $t$", "Best ratio at this $t$")} value={best === null ? tr("sin valor", "no value") : best.toFixed(3)} />
          <Readout label={tr("Markov sobre $X^2$: $\\E[X^2]/t^2$", "Markov on $X^2$: $\\E[X^2]/t^2$")} value={markov2.toFixed(3)} color={COL.markov} />
          <Readout label={tr("Cantelli (usa la varianza)", "Cantelli (uses variance)")} value={cantelli.toFixed(3)} color={COL.chernoff} />
          {tight && (
            <Callout tone="good">
              <RichText text={tr("Casi toda la masa está en $0$ o en $t$: ahí Markov es una igualdad. Cualquier otra forma deja hueco.", "Almost all mass lies at $0$ or $t$: there Markov is an equality. Any other shape leaves a gap.")} />
            </Callout>
          )}
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={tr("Ley de $X \\ge 0$ con cuatro átomos (altura = masa; la suma siempre es 1)", "Law of $X \\ge 0$ with four atoms (height = mass; the sum is always 1)")} />
      </div>
      <Plot x={[-0.4, XMAX + 0.2]} y={[0, 1]} equal={false} height={narrow ? 250 : 300} grid="major" xStep={1} yStep={0.25} ariaLabel={tr("Cuatro átomos de masa sobre la semirrecta positiva", "Four probability atoms on the positive half-line")} margin={{ left: 34, bottom: 28, top: 10, right: 12 }}>
        <Segment from={[t, 0]} to={[t, 1]} color={COL.cheb} width={2} dashed />
        <Label at={[t, 1]} text={`t = ${t.toFixed(2)}`} offset={[tRight ? 34 : -34, 14]} color={COL.cheb} />
        <Segment from={[mu, 0]} to={[mu, 1]} color="var(--ink)" width={1.6} />
        <Label at={[mu, 1]} text={`μ = ${mu.toFixed(2)}`} offset={[muRight ? 34 : -34, 28]} color="var(--ink)" />
        {atoms.map((a, i) => (
          <Segment key={`s${i}`} from={[a.x, 0]} to={[a.x, a.p]} color={a.x >= t - 1e-9 ? 'var(--viz-2)' : colors[i]} width={4} />
        ))}
        {atoms.map((a, i) => (
          <Draggable
            key={`d${i}`}
            value={[a.x, a.p]}
            onChange={(pos) => move(i, pos)}
            color={a.x >= t - 1e-9 ? 'var(--viz-2)' : colors[i]}
            r={7}
            name={(locale === 'en' ? `atom ${i + 1}` : `átomo ${i + 1}`)}
            constrain={(pt) => [snapX(pt[0]), snapP(pt[1])]}
            snap={0.01}
          />
        ))}
      </Plot>
      <div style={{ margin: '0.5rem 0.25rem 0.2rem' }}>
        <div style={{ ...panelTitle, margin: '0 0 0.3rem 0' }}>
          <RichText text={tr("Probabilidad: la cola frente a las cotas (marcador de Markov limitado visualmente a 1)", "Probability: tail versus bounds (Markov marker visually capped at 1)")} />
        </div>
        <div style={{ position: 'relative', height: 22, borderRadius: 6, background: 'var(--surface-2, color-mix(in srgb, var(--ink) 7%, transparent))', border: '1px solid var(--border, var(--viz-grid))' }}>
          <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: gaugeW(tail), background: COL.cheb, borderRadius: 5, opacity: 0.9 }} />
          <div title="Markov" style={{ position: 'absolute', top: -4, bottom: -4, left: gaugeW(markov), width: 4, marginLeft: -2, background: COL.markov, borderRadius: 2, boxShadow: '0 0 0 1.5px var(--viz-surface)' }} />
          <div title="Cantelli" style={{ position: 'absolute', top: -4, bottom: -4, left: gaugeW(cantelli), width: 4, marginLeft: -2, background: COL.chernoff, borderRadius: 2, boxShadow: '0 0 0 1.5px var(--viz-surface)' }} />
        </div>
        <div style={{ marginTop: '0.4rem' }}>
          <Legend
            items={[
              { label: tr("cola $\\Pr(X \\ge t)$", "tail $\\Pr(X \\ge t)$"), color: COL.cheb, kind: 'area' },
              { label: 'Markov $\\E[X]/t$', color: COL.markov, kind: 'dot' },
              { label: 'Cantelli', color: COL.chernoff, kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
