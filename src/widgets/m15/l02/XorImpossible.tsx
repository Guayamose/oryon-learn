import { useState } from 'react';
import { Callout, InfiniteLine, Legend, Plot, PointMark, Readout, RichText, Slider, Toggle, Widget, num, r2, useThemeTokens, type Vec2, type Vec3 } from '@/widgets/kit';
import { Curve3D, Label3D, Points3D, Scene3D, Surface } from '@/widgets/kit/Scene3D';

type Example = { x: Vec2; label: 0 | 1 };
const EXAMPLES: Example[] = [
  { x: [0, 0], label: 0 }, { x: [1, 0], label: 1 },
  { x: [0, 1], label: 1 }, { x: [1, 1], label: 0 },
];
const POS = 'var(--viz-1)';
const NEG = 'var(--viz-8)';
const plane = (x: number, y: number) => (x + y - 0.5) / 2;
const pos3: Vec3[] = [[0.5, -0.5, -0.5], [-0.5, 0.5, -0.5]];
const neg3: Vec3[] = [[-0.5, -0.5, -0.5], [0.5, 0.5, 0.5]];

/** Una recta no separa XOR; la característica x₁x₂ permite separarlo con un plano. */
export default function XorImpossible() {
  const [w1, setW1] = useState(1);
  const [w2, setW2] = useState(1);
  const [bias, setBias] = useState(-0.5);
  const [lift, setLift] = useState(false);
  const t = useThemeTokens();
  const norm2 = w1 * w1 + w2 * w2;
  const scores = EXAMPLES.map(({ x }) => r2(w1 * x[0] + w2 * x[1] + bias));
  const count = EXAMPLES.filter((e, i) => (scores[i] > 0 ? 1 : 0) === e.label).length;

  return (
    <Widget
      hint={lift ? 'Arrastra para girar la escena. Compara los puntos con el plano: el signo de la puntuación separa las clases.' : 'Mueve los pesos y el sesgo para intentar clasificar los cuatro puntos. Después añade la característica producto.'}
      onReset={() => { setW1(1); setW2(1); setBias(-0.5); setLift(false); }}
      controls={
        <>
          <Toggle label="Añadir $x_1x_2$" checked={lift} onChange={setLift} />
          {!lift && <>
            <Slider label="$w_1$" value={w1} min={-3} max={3} step={0.1} onChange={setW1} />
            <Slider label="$w_2$" value={w2} min={-3} max={3} step={0.1} onChange={setW2} />
            <Slider label="$b$" value={bias} min={-3} max={3} step={0.1} onChange={setBias} />
          </>}
        </>
      }
      readouts={lift ? <Readout label="Aciertos con el plano" value="4 / 4" emphasis /> : <Readout label="Aciertos de la recta" value={`${count} / 4`} emphasis />}
    >
      <div style={{ padding: '0.4rem 0.4rem 0' }}><Legend items={[
        { label: 'XOR = 1', color: POS, kind: 'dot' }, { label: 'XOR = 0', color: NEG, kind: 'dot' },
      ]} /></div>
      {!lift ? <>
        <Plot x={[-0.4, 1.4]} y={[-0.4, 1.4]} height={300} xLabel="x₁" yLabel="x₂" ariaLabel="Cuatro puntos XOR y la frontera lineal seleccionada">
          {norm2 > 1e-12 && <InfiniteLine point={[-bias * w1 / norm2, -bias * w2 / norm2]} direction={[-w2, w1]} color="var(--ink-2)" width={2} />}
          {EXAMPLES.map((e, i) => <PointMark key={i} at={e.x} color={e.label ? POS : NEG} r={7} label={`${e.x[0]},${e.x[1]}`} labelOffset={[10, -12]} />)}
        </Plot>
        <div style={{ padding: '0.25rem 0.6rem 0.6rem' }}>
          <p style={{ margin: '0 0 0.5rem', color: 'var(--ink-2)' }}><RichText text="Predice 1 si $z=w_1x_1+w_2x_2+b>0$ y 0 si $z\le 0$. Para acertar deben cumplirse las cuatro desigualdades:" /></p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 13rem), 1fr))', gap: '0.35rem' }}>
            {EXAMPLES.map((e, i) => {
              const ok = (scores[i] > 0 ? 1 : 0) === e.label;
              const formula = ['b', 'w_1+b', 'w_2+b', 'w_1+w_2+b'][i];
              return <div key={i} style={{ minWidth: 0, border: '1px solid var(--line-strong)', borderRadius: '0.4rem', padding: '0.4rem 0.5rem', color: 'var(--ink)' }}>
                <RichText text={`$(${e.x[0]},${e.x[1]}):\\ ${formula}${e.label ? '>0' : '\\le 0'}$`} />
                <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Puntuación {num(scores[i], 1)}: {ok ? 'se cumple' : 'no se cumple'}</div>
              </div>;
            })}
          </div>
          <p style={{ marginBottom: 0, color: 'var(--ink-2)' }}><RichText text="Al sumar las condiciones de los puntos con XOR = 1 se obtiene $w_1+w_2+2b>0$. Las de XOR = 0 exigen la misma suma $\le 0$. No pueden cumplirse a la vez." /></p>
        </div>
      </> : <>
        <Scene3D height={350} extent={1} camera={[1.9, -2.6, 1.9]} grid={false} axes={false} ariaLabel="Los cuatro puntos elevados por x uno por x dos y un plano que separa las clases">
          <Surface f={plane} x={[-0.7, 0.7]} y={[-0.7, 0.7]} resolution={12} opacity={0.34} />
          <Points3D points={pos3} color={t.viz[0]} size={0.07} />
          <Points3D points={neg3} color={t.viz[7]} size={0.07} />
          <Curve3D points={[[-0.5, -0.5, -0.5], [0.8, -0.5, -0.5]]} color={t.ink2} />
          <Curve3D points={[[-0.5, -0.5, -0.5], [-0.5, 0.8, -0.5]]} color={t.ink2} />
          <Curve3D points={[[-0.5, -0.5, -0.5], [-0.5, -0.5, 0.8]]} color={t.ink2} />
          <Label3D at={[0.9, -0.5, -0.5]} tex="x_1" color={t.ink2} />
          <Label3D at={[-0.5, 1.1, -0.5]} tex="x_2" color={t.ink2} />
          <Label3D at={[-0.5, -0.5, 0.9]} tex="x_1x_2" color={t.ink2} />
          <Label3D at={[-0.85, -0.5, -0.53]} text="(0, 0)" color={t.ink} />
          <Label3D at={[0.5, -0.5, -0.68]} text="(1, 0)" color={t.ink} />
          <Label3D at={[-0.66, 0.5, -0.38]} text="(0, 1)" color={t.ink} />
          <Label3D at={[0.5, 0.5, 0.68]} text="(1, 1)" color={t.ink} />
        </Scene3D>
        <div style={{ padding: '0 0.6rem 0.6rem' }}>
          <Callout tone="info"><RichText text="Con $\phi(x_1,x_2)=(x_1,x_2,x_1x_2)$, el plano $x_1+x_2-2x_1x_2-0.5=0$ separa XOR." /></Callout>
          <p style={{ color: 'var(--ink-2)', marginBottom: 0 }}><RichText text="Las puntuaciones son $-0.5$ en $(0,0)$ y $(1,1)$, y $+0.5$ en $(1,0)$ y $(0,1)$. La nueva coordenada eleva solo el punto $(1,1)$; el plano es lineal en el espacio de características." /></p>
        </div>
      </>}
    </Widget>
  );
}
