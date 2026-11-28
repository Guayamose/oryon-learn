import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Polygon,
  Curve,
  Legend,
  Select,
  Slider,
  ControlGroup,
  Readout,
  Callout,
  Player,
  useStepper,
  Tex,
  RichText,
  ROLE,
  useThemeName,
  matMul2,
  det2,
  fmt,
  type Mat2,
} from '@/widgets/kit';
import { F_SHAPE, KINDS, KIND_ORDER, applyPts, col, sub2m, fro2, tr2, texM, pairOffsets, LinearGrid, type Kind } from './lib';

// 121 fotogramas cada 28 ms (unos 3.4 s): primera transformación, una pausa en el estado intermedio y la segunda
const FRAMES = 121;
const INTERVAL = 28;
/** instante t ∈ [0, 2] del fotograma: t ∈ [0, 1] primera fase, meseta en t = 1, t ∈ [1, 2] segunda fase */
const timeOf = (step: number) => {
  const raw = (2 * step) / (FRAMES - 1);
  return raw < 0.9 ? raw / 0.9 : raw < 1.1 ? 1 : 1 + (raw - 1.1) / 0.9;
};
// A en amarillo y B en rojo: ninguno comparte color con la cuadrícula azul, que es la composición acumulada
const COLOR_A = 'var(--viz-4)';
const COLOR_B = 'var(--viz-8)';

interface Tf {
  kind: Kind;
  p: number;
}

/** Matriz acumulada en el instante t ∈ [0, 2] cuando se aplica primero `first` y después `second`. */
function composite(first: Tf, second: Tf, t: number): Mat2 {
  const F = KINDS[first.kind];
  const S = KINDS[second.kind];
  if (t <= 1) return F.path(first.p, t);
  return matMul2(S.path(second.p, t - 1), F.mat(first.p));
}

function Panel({ first, second, t, firstName, secondName, firstColor, secondColor, theme, locale }: { first: Tf; second: Tf; t: number; firstName: 'A' | 'B'; secondName: 'A' | 'B'; firstColor: string; secondColor: string; theme: string; locale: 'es' | 'en' }) {
  const M = composite(first, second, t);
  const Mfirst = KINDS[first.kind].mat(first.p);
  const final = matMul2(KINDS[second.kind].mat(second.p), Mfirst);
  const c1 = col(M, 0);
  const c2 = col(M, 1);
  const phase = t < 1e-6 ? 0 : t <= 1 ? 1 : 2;
  // etiqueta de las columnas: e_j al principio; (1.ª) e_j durante la primera fase; (2.ª)(1.ª) e_j en la segunda
  const prefix = phase === 0 ? '' : phase === 1 ? `\\mat{${firstName}}` : `\\mat{${secondName}}\\mat{${firstName}}`;
  const ghost = applyPts(Mfirst, F_SHAPE);
  const [off1, off2] = pairOffsets(c1, c2, phase === 2 ? 28 : phase === 1 ? 22 : 16);
  const chip = (name: string, color: string, active: boolean, order: string) => (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.35rem',
        padding: '0.1rem 0.5rem',
        borderRadius: 999,
        border: `1.5px solid ${active ? color : 'var(--line)'}`,
        background: active ? `color-mix(in srgb, ${color} 12%, transparent)` : 'transparent',
        color: 'var(--ink)',
        fontSize: 'var(--text-xs)',
        fontWeight: 600,
        transition: 'all var(--dur-2) var(--ease-out)',
      }}
    >
      <span style={{ width: 8, height: 8, borderRadius: 2, background: color }} aria-hidden="true" />
      {order} <Tex>{`\\mat{${name}}`}</Tex>
    </span>
  );
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.35rem', padding: '0 0.25rem' }}>
        {chip(firstName, firstColor, phase === 1, locale === 'en' ? '1st' : '1.º')}
        <span style={{ color: 'var(--ink-3)' }} aria-hidden="true">→</span>
        {chip(secondName, secondColor, phase === 2, locale === 'en' ? '2nd' : '2.º')}
      </div>
      <Plot x={[-3.2, 3.2]} y={[-2.6, 3.4]} ariaLabel={(locale === 'en' ? `First ${firstName}, then ${secondName}` : `Primero ${firstName}, después ${secondName}`)}>
        <LinearGrid matrix={M} color="var(--viz-1)" opacity={theme === 'dark' ? 0.42 : 0.24} />
        <Polygon points={F_SHAPE} fill="none" fillOpacity={0} stroke="var(--ink-3)" width={1.1} />
        {phase === 2 && <Curve points={[...ghost, ghost[0]]} color="var(--ink-2)" width={1.4} dashed opacity={0.9} />}
        <Polygon points={applyPts(M, F_SHAPE)} fill="var(--viz-7)" fillOpacity={0.22} stroke="var(--viz-7)" width={1.75} />
        <Arrow to={c1} color={ROLE.e1} width={2.5} label={`${prefix}\\vb{e}_1`} labelOffset={off1} />
        <Arrow to={c2} color={ROLE.e2} width={2.5} label={`${prefix}\\vb{e}_2`} labelOffset={off2} />
      </Plot>
      <div style={{ textAlign: 'center', padding: '0.45rem 0 0.1rem', overflowX: 'auto', overflowY: 'hidden' }}>
        <Tex>{`\\displaystyle \\mat{${secondName}}\\mat{${firstName}} = ${texM(final)}`}</Tex>
      </div>
    </div>
  );
}

/**
 * Interactivo 2 de m02-l03: la composición no conmuta.
 * Dos paneles aplican las mismas dos transformaciones en órdenes opuestos, animadas por fases.
 * La matriz del resultado es el producto con la primera transformación a la DERECHA.
 */
export default function CompositionOrder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [a, setA] = useState<Tf>({ kind: 'rotation', p: 30 });
  const [b, setB] = useState<Tf>({ kind: 'shear', p: 1 });
  const stepper = useStepper(FRAMES, { interval: INTERVAL, startAtEnd: true });
  const t = timeOf(stepper.step);
  const theme = useThemeName();

  const MA = KINDS[a.kind].mat(a.p);
  const MB = KINDS[b.kind].mat(b.p);
  const AB = matMul2(MA, MB);
  const BA = matMul2(MB, MA);
  const gap = fro2(sub2m(AB, BA));
  const commute = gap < 1e-9;

  const kindOptions = useMemo(() => KIND_ORDER.map((k) => ({ value: k, label: en ? ({ rotation: 'Rotation', shear: 'Horizontal shear', shearV: 'Vertical shear', scale: 'Horizontal scaling', uniform: 'Uniform scaling', reflection: 'Reflection', projection: 'Projection' } as const)[k] : KINDS[k].label })), [en]);
  const restart = () => {
    stepper.setStep(0);
    stepper.setPlaying(true);
  };

  const tfControls = (name: 'A' | 'B', tf: Tf, set: (v: Tf) => void, color: string) => (
    <ControlGroup title={(en ? `Transformation ${name}` : `Transformación ${name}`)}>
      <Select
        label={en ? "Type" : "Tipo"}
        value={tf.kind}
        onChange={(k) => {
          set({ kind: k, p: KINDS[k].def });
          restart();
        }}
        options={kindOptions}
      />
      <Slider
        label={(en ? `Parameter $${KINDS[tf.kind].param}$` : `Parámetro $${KINDS[tf.kind].param}$`)}
        value={tf.p}
        min={KINDS[tf.kind].min}
        max={KINDS[tf.kind].max}
        step={KINDS[tf.kind].step}
        format={KINDS[tf.kind].fmt}
        color={color}
        onChange={(p) => {
          set({ ...tf, p });
          stepper.setPlaying(false);
          stepper.setStep(FRAMES - 1);
        }}
      />
      <div style={{ textAlign: 'center' }}>
        <Tex>{`\\mat{${name}} = ${texM(name === 'A' ? MA : MB)}`}</Tex>
      </div>
    </ControlGroup>
  );

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Press play to see both phases. Change the types and find pairs that commute." : "Pulsa reproducir para ver las dos fases. Cambia los tipos y busca parejas que sí conmuten."}
      onReset={() => {
        setA({ kind: 'rotation', p: 30 });
        setB({ kind: 'shear', p: 1 });
        stepper.setPlaying(false);
        stepper.setStep(FRAMES - 1);
      }}
      controls={
        <>
          {tfControls('A', a, setA, COLOR_A)}
          {tfControls('B', b, setB, COLOR_B)}
        </>
      }
      readouts={
        <>
          <Readout label="$\norm{\mat{A}\mat{B} - \mat{B}\mat{A}}_F$" value={gap < 5e-3 ? '0.000' : gap.toFixed(3)} emphasis />
          <Readout label={en ? "$\\tr(\\mat{A}\\mat{B})$ and $\\tr(\\mat{B}\\mat{A})$" : "$\\tr(\\mat{A}\\mat{B})$ y $\\tr(\\mat{B}\\mat{A})$"} value={`${fmt(tr2(AB), 3)} = ${fmt(tr2(BA), 3)}`} />
          <Readout label={en ? "$\\det(\\mat{A}\\mat{B})$ and $\\det(\\mat{B}\\mat{A})$" : "$\\det(\\mat{A}\\mat{B})$ y $\\det(\\mat{B}\\mat{A})$"} value={`${fmt(det2(AB), 3)} = ${fmt(det2(BA), 3)}`} />
          {commute ? (
            <Callout tone="good">
              <RichText text={en ? "These commute: $\\mat{A}\\mat{B} = \\mat{B}\\mat{A}$ and both panels finish identically." : "Estas dos conmutan: $\\mat{A}\\mat{B} = \\mat{B}\\mat{A}$ y los dos paneles acaban igual."} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={en ? "$\\mat{A}\\mat{B} \\neq \\mat{B}\\mat{A}$: the same pair of transformations in another order gives a different map." : "$\\mat{A}\\mat{B} \\neq \\mat{B}\\mat{A}$: el mismo par de transformaciones, en otro orden, da otra aplicación."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ padding: '0 0.25rem 0.5rem' }}>
        <Legend
          items={[
            { label: 'F original', color: 'var(--ink-3)', kind: 'line' },
            { label: (en ? 'F after the first transformation' : 'F tras la 1.ª transformación'), color: 'var(--ink-2)', kind: 'dash' },
            { label: (en ? 'F at the end' : 'F al final'), color: 'var(--viz-7)', kind: 'area' },
          ]}
        />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '0.75rem 1.25rem' }}>
        <Panel first={b} second={a} t={t} firstName="B" secondName="A" firstColor={COLOR_B} secondColor={COLOR_A} theme={theme} locale={locale} />
        <Panel first={a} second={b} t={t} firstName="A" secondName="B" firstColor={COLOR_A} secondColor={COLOR_B} theme={theme} locale={locale} />
      </div>
      <div style={{ marginTop: '0.6rem', padding: '0 0.25rem' }}>
        <Player
          locale={locale}
          stepper={stepper}
          label={(s) => {
            const ts = timeOf(s);
            return s === 0 ? (en ? 'start' : 'inicio') : s === FRAMES - 1 ? 'final' : ts < 1 ? (en ? 'first phase' : '1.ª fase') : ts === 1 ? (en ? 'middle' : 'intermedio') : (en ? 'second phase' : '2.ª fase');
          }}
        />
      </div>
    </Widget>
  );
}
