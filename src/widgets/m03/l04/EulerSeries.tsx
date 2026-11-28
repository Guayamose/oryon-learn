import { useEffect, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Parametric,
  PointMark,
  Draggable,
  Slider,
  Toggle,
  Readout,
  LiveTex,
  Legend,
  Callout,
  RichText,
  Player,
  useStepper,
  num,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { sci, PlotText } from './lib';

/*
  Interactivo 2 de m03-l04: la serie de la exponencial en el plano complejo.
  Pregunta: ¿por qué Σ (iθ)ᵏ/k! cae exactamente en el punto (cos θ, sen θ) del círculo unidad?
  Cada término es el anterior multiplicado por z/k: gira arg z y se escala por |z|/k. Con z = iθ el giro es de 90°,
  así que los términos alternan horizontal (k par, parte real: la serie del coseno) y vertical (k impar, parte
  imaginaria: la del seno), y la poligonal de sumas parciales se enrolla hasta e^{iθ}. Con z general llega a
  e^z = e^{Re z}(cos Im z + i sen Im z).
*/

const NMAX = 30;
const EVEN = ROLE.e1;
const ODD = ROLE.e2;
const TARGET = ROLE.w;
const X: [number, number] = [-5.8, 2.2];
const Y: [number, number] = [-4.4, 3.9];

type Cx = [number, number];
const cmul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cfmt = (z: Cx, d = 3) => {
  const im = Math.abs(z[1]) < 0.5 * 10 ** -d ? 0 : z[1];
  return im === 0 ? num(z[0], d) : `${num(z[0], d)} ${im < 0 ? '−' : '+'} ${num(Math.abs(im), d)}i`;
};

export default function EulerSeries({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [z, setZ] = useState<Vec2>([0, Math.PI]);
  const [pure, setPure] = useState(true);
  const stepper = useStepper(NMAX + 1, { interval: 520 });
  const N = stepper.step;
  useEffect(() => stepper.setStep(12), []); // eslint-disable-line react-hooks/exhaustive-deps

  const { terms, sums } = useMemo(() => {
    const terms: Cx[] = [[1, 0]];
    for (let k = 1; k <= NMAX; k++) terms.push(cmul(terms[k - 1], [z[0] / k, z[1] / k]));
    const sums: Cx[] = [[0, 0]];
    for (let k = 0; k <= NMAX; k++) sums.push([sums[k][0] + terms[k][0], sums[k][1] + terms[k][1]]);
    return { terms, sums };
  }, [z]);

  const ez: Cx = [Math.exp(z[0]) * Math.cos(z[1]), Math.exp(z[0]) * Math.sin(z[1])];
  const SN = sums[N + 1];
  const err = Math.hypot(SN[0] - ez[0], SN[1] - ez[1]);
  const mod = Math.hypot(z[0], z[1]);
  const arg = (Math.atan2(z[1], z[0]) * 180) / Math.PI;
  const isEulerId = pure && Math.abs(z[1] - Math.PI) < 0.02;

  const constrain = (p: Vec2): Vec2 => {
    const y = Math.max(-3.6, Math.min(3.6, p[1]));
    const x = pure ? 0 : Math.max(-2, Math.min(1.2, p[0]));
    return [x, y];
  };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setZ([0, Math.PI]);
        setPure(true);
        stepper.setPlaying(false);
        stepper.setStep(12);
      }}
      hint={en ? 'Press play to add terms one by one. Drag $z$ (the gray point) along the imaginary axis or, without the restriction, around the plane.' : 'Pulsa reproducir para añadir términos uno a uno. Arrastra $z$ (el punto gris) por el eje imaginario o, sin la restricción, por el plano.'}
      controls={
        <>
          <Slider label={en ? 'Terms $N$' : 'Términos $N$'} value={N} min={0} max={NMAX} step={1} onChange={(v) => { stepper.setPlaying(false); stepper.setStep(v); }} format={(v) => String(v)} />
          <Player locale={locale} stepper={stepper} label={(s) => `N = ${s}`} />
          <Slider label="$\operatorname{Im} z = \theta$" value={z[1]} min={-3.6} max={3.6} step={0.01} onChange={(v) => setZ([z[0], v])} format={(v) => num(v, 2)} />
          <Toggle
            label={en ? 'Purely imaginary $z$ ($z = i\\theta$)' : '$z$ imaginario puro ($z = i\\theta$)'}
            checked={pure}
            onChange={(v) => {
              setPure(v);
              if (v) setZ([0, z[1]]);
            }}
          />
          {!pure && <Slider label="$\operatorname{Re} z$" value={z[0]} min={-2} max={1.2} step={0.01} onChange={(v) => setZ([v, z[1]])} format={(v) => num(v, 2)} />}
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\frac{z^k}{k!} = \\frac{z^{k-1}}{(k-1)!}\\cdot\\frac{z}{k}`} />
          <Readout label="$z$" value={cfmt([z[0], z[1]], 3)} />
          <Readout label={en ? 'Each step rotates by $\\arg z$' : 'Cada paso gira $\\arg z$'} value={`${num(arg, 1)}°`} />
          <Readout label={en ? 'and scales by $|z|/k$' : 'y escala por $|z|/k$'} value={`${num(mod, 2)}/k`} />
          <Readout label={`${en ? 'Partial sum' : 'Suma parcial'} $S_{${N}}$`} value={cfmt(SN, 4)} />
          <Readout label={en ? 'Target $e^z$' : 'Destino $e^z$'} value={cfmt(ez, 4)} color={TARGET} emphasis />
          <Readout label={`$|S_{${N}} - e^z|$`} value={sci(err)} />
          <Readout label={`${en ? 'Last term' : 'Último término'} $|z|^{${N}}/${N}!$`} value={sci(Math.hypot(...terms[N]))} />
          {pure && (
            <Callout tone={isEulerId ? 'good' : 'info'}>
              <RichText
                text={
                  isEulerId
                    ? (en ? '$\\theta = \\pi$: the spiral ends at $-1$. This is $e^{i\\pi} + 1 = 0$.' : '$\\theta = \\pi$: la espiral acaba en $-1$. Es $e^{i\\pi} + 1 = 0$.')
                    : (en ? 'Orange horizontal segments sum to $\\cos\\theta$; aqua vertical segments sum to $\\sin\\theta$.' : 'Los tramos naranjas (horizontales) suman $\\cos\\theta$; los aguamarina (verticales), $\\sin\\theta$.')
                }
              />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={X} y={Y} height={500} grid="major" ariaLabel={en ? 'Partial sums of the exponential series in the complex plane' : 'Sumas parciales de la serie exponencial en el plano complejo'}>
        <Parametric f={(t) => [Math.cos(t), Math.sin(t)]} t={[0, 2 * Math.PI]} color="var(--ink-3)" width={1.25} dashed />
        {sums.slice(1, N + 2).map((s, k) => {
          const from = sums[k];
          const len = Math.hypot(terms[k][0], terms[k][1]);
          if (len < 1e-3) return null;
          return <Arrow key={k} from={from as Vec2} to={s as Vec2} color={k % 2 === 0 ? EVEN : ODD} width={2.25} headSize={len > 0.25 ? 9 : 5} opacity={Math.max(0.45, 1 - 0.03 * (N - k))} />;
        })}
        <PointMark at={ez as Vec2} color={TARGET} r={6} />
        <PointMark at={SN as Vec2} color="var(--ink)" r={3.5} />
        <PlotText at={ez as Vec2} anchor="end" offset={[-9, -12]} style={{ fill: TARGET, fontWeight: 600 }}>
          eᶻ
        </PlotText>
        <PlotText at={[X[1], 0]} anchor="end" offset={[-6, -10]}>
          Re
        </PlotText>
        <PlotText at={[0, Y[1]]} anchor="start" offset={[8, 10]}>
          Im
        </PlotText>
        <Draggable value={z} onChange={(p) => setZ(constrain(p))} constrain={constrain} color="var(--ink-3)" r={6.5} label="z" labelOffset={[10, -6]} name={en ? 'exponent z' : 'exponente z'} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'terms with even $k$' : 'términos con $k$ par', color: EVEN, kind: 'line' },
            { label: en ? 'terms with odd $k$' : 'términos con $k$ impar', color: ODD, kind: 'line' },
            { label: '$e^z$', color: TARGET, kind: 'dot' },
            { label: en ? 'unit circle' : 'círculo unidad', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
