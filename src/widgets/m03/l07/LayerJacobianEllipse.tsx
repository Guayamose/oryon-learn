import { useCallback, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Curve,
  Polygon,
  PointMark,
  Draggable,
  HeatmapImage,
  MatrixInput,
  Select,
  Readout,
  LiveTex,
  Callout,
  Legend,
  RichText,
  ROLE,
  svd2,
  useThemeTokens,
  useNarrow,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { mlpJacobian, mlpLipschitz, spec, mm, mv, det, ellipse, circle, texM, pair, rampColor } from './lib';

/*
  Interactivo 4 de m03-l07: sensibilidad de una red 2 → 2 → 2, y = W₂ tanh(W₁x + b₁) + b₂.
  Pregunta: ¿cuánto puede amplificar la red una perturbación de la entrada, y cuánto exagera la cota ‖W₂‖‖W₁‖?
  Izquierda: el plano de entrada coloreado por ‖J(x)‖₂, con x arrastrable. Derecha: la elipse J(x)·S¹ con su
  semieje mayor, dentro del círculo de radio L (constante de Lipschitz exacta) y del de radio ‖W₂‖‖W₁‖ (la cota).
*/

const B1: Vec2 = [0.4, -0.3];
type Key = 'base' | 'diag' | 'fragil' | 'alineados' | 'custom';
const PRESETS: Record<Exclude<Key, 'custom'>, { label: string; W1: Mat2; W2: Mat2 }> = {
  base: {
    label: 'Pesos de partida',
    W1: [
      [1.2, 1.2],
      [0.8, -0.5],
    ],
    W2: [
      [0.8, -0.5],
      [0.5, -1.5],
    ],
  },
  diag: {
    label: 'Cancelación neurona a neurona',
    W1: [
      [3, 0],
      [0, 0.3],
    ],
    W2: [
      [0.3, 0],
      [0, 3],
    ],
  },
  fragil: {
    label: 'Cancelación frágil (girada)',
    W1: [
      [2.6, -0.15],
      [1.5, 0.26],
    ],
    W2: [
      [0.26, 0.15],
      [-1.5, 2.6],
    ],
  },
  alineados: {
    label: 'Alineados (cota exacta)',
    W1: [
      [1.5, 0.5],
      [0.5, 1],
    ],
    W2: [
      [1.5, 0.5],
      [0.5, 1],
    ],
  },
};
const DX: [number, number] = [-3, 3];
const X0: Vec2 = [0.8, -0.6];
const CE = ROLE.w; // elipse (resultado)
const CL = 'var(--viz-1)'; // constante real
const CB = 'var(--ink-3)'; // cota

export default function LayerJacobianEllipse({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const t = useThemeTokens();
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('base');
  const [W1, setW1] = useState<Mat2>(PRESETS.base.W1);
  const [W2, setW2] = useState<Mat2>(PRESETS.base.W2);
  const [x, setX] = useState<Vec2>(X0);

  const J = mlpJacobian(W1, B1, W2, x);
  const { U, s } = svd2(J);
  const u1: Vec2 = [U[0][0] * s[0], U[1][0] * s[0]];
  const { L, where } = mlpLipschitz(W1, B1, W2);
  const bound = spec(W1) * spec(W2);
  const lin = spec(mm(W2, W1));
  const zstar: Vec2 | null =
    Math.abs(det(W1)) > 1e-9
      ? (() => {
          // x* con W₁x* + b₁ = 0: ahí tanh' = 1 en las dos neuronas
          const d = det(W1);
          const r: Vec2 = [-B1[0], -B1[1]];
          return [(W1[1][1] * r[0] - W1[0][1] * r[1]) / d, (-W1[1][0] * r[0] + W1[0][0] * r[1]) / d];
        })()
      : null;
  const zx = mv(W1, x);
  const z: Vec2 = [zx[0] + B1[0], zx[1] + B1[1]];

  const heat = useCallback((px: number, py: number) => spec(mlpJacobian(W1, B1, W2, [px, py])), [W1, W2]);
  const ramp = useMemo(() => t.seq.slice(0, 6), [t.seq.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const color = useCallback((v: number) => rampColor(ramp, L > 0 ? v / L : 0), [ramp, L]);
  // máximo de ‖J‖ en la vista (muestreo), para compararlo con el supremo
  const viewMax = useMemo(() => {
    let m = 0;
    for (let i = 0; i <= 60; i++) for (let j = 0; j <= 60; j++) m = Math.max(m, heat(DX[0] + (6 * i) / 60, DX[0] + (6 * j) / 60));
    return m;
  }, [heat]);

  const R = Math.max(bound, 0.2) * 1.12;
  const whereText =
    where === 'I'
      ? (en ? 'The supremum is attained where $\\mat{W}_1\\vb{x} + \\vb{b}_1 = \\vb{0}$ (hollow point): both neurons are in their linear region.' : 'El supremo se alcanza donde $\\mat{W}_1\\vb{x} + \\vb{b}_1 = \\vb{0}$ (punto hueco): las dos neuronas en su zona lineal.')
      : where === 'recta'
        ? (en ? '$\\mat{W}_1$ is singular: preactivation follows a line and the supremum is sought along it.' : '$\\mat{W}_1$ es singular: la preactivación recorre una recta y el supremo se busca a lo largo de ella.')
        : (en ? `The supremum is unattained: it is approached along the line where neuron ${where === 'e1' ? '1' : '2'} stays in its linear region ($z_${where === 'e1' ? '1' : '2'} = 0$) while the other saturates. Turning off one neuron breaks cancellation between layers.` : `El supremo no se alcanza en ningún punto: se aproxima al alejarse por la recta en la que la neurona ${where === 'e1' ? '1' : '2'} está en su zona lineal ($z_${where === 'e1' ? '1' : '2'} = 0$) y la otra se satura. Apagar una neurona rompe la cancelación entre capas.`);

  const pick = (k: Key) => {
    setKey(k);
    if (k === 'custom') return;
    setW1(PRESETS[k].W1);
    setW2(PRESETS[k].W2);
  };

  const title = (txt: string) => (
    <div style={{ fontWeight: 650, fontSize: 'var(--text-sm)', padding: '0 0.25rem 0.3rem' }}>
      <RichText text={txt} />
    </div>
  );

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? 'Drag $\\vb{x}$ across the input plane, change weights or choose another example.' : 'Arrastra $\\vb{x}$ por el plano de entrada, cambia los pesos o elige otro ejemplo.'}
      onReset={() => {
        pick('base');
        setX(X0);
      }}
      controls={
        <>
          <Select
            label={en ? 'Example' : 'Ejemplo'}
            value={key}
            onChange={pick}
            options={[
              ...(key === 'custom' ? [{ value: 'custom' as Key, label: en ? 'Custom' : 'Personalizado' }] : []),
              ...(Object.keys(PRESETS) as Exclude<Key, 'custom'>[]).map((k) => ({ value: k as Key, label: en ? PRESETS[k].label.replace('Pesos de partida', 'Initial weights').replace('Cancelación neurona a neurona', 'Neuron-by-neuron cancellation').replace('Cancelación frágil (girada)', 'Fragile cancellation (rotated)').replace('Alineados (cota exacta)', 'Aligned (exact bound)') : PRESETS[k].label })),
            ]}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ color: 'var(--ink-2)', fontWeight: 560, marginBottom: '0.3rem' }}>
              <RichText text={en ? '$\\mat{W}_1$ (first layer)' : '$\\mat{W}_1$ (primera capa)'} />
            </div>
            <MatrixInput
              value={W1}
              onChange={(m) => {
                setW1(m as Mat2);
                setKey('custom');
              }}
              name="W1"
            />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ color: 'var(--ink-2)', fontWeight: 560, marginBottom: '0.3rem' }}>
              <RichText text={en ? '$\\mat{W}_2$ (second layer)' : '$\\mat{W}_2$ (segunda capa)'} />
            </div>
            <MatrixInput
              value={W2}
              onChange={(m) => {
                setW2(m as Mat2);
                setKey('custom');
              }}
              name="W2"
            />
          </div>
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{J}(\\vb{x}) = \\mat{W}_2 \\diag(\\tanh'(\\vb{z}))\\, \\mat{W}_1 = ${texM(J)}`} caption={`$\\vb{z} = \\mat{W}_1\\vb{x} + \\vb{b}_1 = ${pair(z).replace(/−/g, '-')}$, $\\vb{b}_1 = (0.4, -0.3)$`} />
          <Readout label={en ? '$\\norm{\\mat{J}(\\vb{x})}_2$ (major semiaxis)' : '$\\norm{\\mat{J}(\\vb{x})}_2$ (semieje mayor)'} value={s[0].toFixed(3)} color={CE} emphasis />
          <Readout label={en ? 'maximum $\\norm{\\mat{J}}_2$ in view' : 'máximo de $\\norm{\\mat{J}}_2$ en la vista'} value={viewMax.toFixed(3)} />
          <Readout label={en ? 'actual Lipschitz $L = \\sup_{\\vb{x}} \\norm{\\mat{J}(\\vb{x})}_2$' : 'Lipschitz real $L = \\sup_{\\vb{x}} \\norm{\\mat{J}(\\vb{x})}_2$'} value={L.toFixed(3)} color={CL} emphasis />
          <Readout label={en ? 'bound $\\norm{\\mat{W}_2}_2 \\norm{\\mat{W}_1}_2$' : 'cota $\\norm{\\mat{W}_2}_2 \\norm{\\mat{W}_1}_2$'} value={bound.toFixed(3)} color={CB} />
          <Readout label={en ? 'overestimate (bound / $L$)' : 'sobreestimación (cota / $L$)'} value={L > 1e-9 ? `×${(bound / L).toFixed(2)}` : (en ? 'undefined' : 'sin definir')} emphasis />
          <Readout label={en ? '$\\norm{\\mat{W}_2\\mat{W}_1}_2$ (network without activation)' : '$\\norm{\\mat{W}_2\\mat{W}_1}_2$ (red sin activación)'} value={lin.toFixed(3)} />
          <Callout tone="info">
            <RichText text={whereText} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          {title(en ? 'Input $\\vb{x} \\in [-3, 3]^2$, color $= \\norm{\\mat{J}(\\vb{x})}_2 / L$' : 'Entrada $\\vb{x} \\in [-3, 3]^2$, color $= \\norm{\\mat{J}(\\vb{x})}_2 / L$')}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: 'var(--text-xs)', color: 'var(--ink-3)', padding: '0 0.25rem 0.4rem' }}>
            <span>0</span>
            <span style={{ flex: '1 1 auto', minWidth: 0, height: 8, borderRadius: 4, background: 'linear-gradient(to right, var(--seq-100), var(--seq-200), var(--seq-300), var(--seq-400), var(--seq-500), var(--seq-600))' }} />
            <span>1</span>
          </div>
          <Plot x={DX} y={DX} ticks={false} ariaLabel={en ? 'Input plane colored by Jacobian spectral norm' : 'Plano de entrada coloreado por la norma espectral del jacobiano'}>
            <HeatmapImage f={heat} color={color} resolution={narrow ? 90 : 120} />
            {zstar && Math.abs(zstar[0]) < 3 && Math.abs(zstar[1]) < 3 && <PointMark at={zstar} r={5} color="var(--ink)" hollow />}
            <Curve points={circle(0.45, x)} color={CE} width={1.5} dashed />
            <Draggable value={x} onChange={(p) => setX([Math.max(-2.9, Math.min(2.9, Math.round(p[0] * 100) / 100)), Math.max(-2.9, Math.min(2.9, Math.round(p[1] * 100) / 100))])} color={CE} r={6} label="\vb{x}" labelOffset={[10, -18]} name={en ? 'input x' : 'entrada x'} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          {title(en ? 'Image of unit circle under $\\mat{J}(\\vb{x})$' : 'Imagen del círculo unidad por $\\mat{J}(\\vb{x})$')}
          <Plot x={[-R, R]} y={[-R, R]} ticks={!narrow} ariaLabel={en ? 'Ellipse image of unit circle under Jacobian' : 'Elipse imagen del círculo unidad por el jacobiano'}>
            <Curve points={circle(bound)} color={CB} width={1.5} dashed />
            <Curve points={circle(L)} color={CL} width={2} />
            <Curve points={circle(1)} color="var(--ink-3)" width={1} opacity={0.5} />
            <Polygon points={ellipse(J)} fill={CE} fillOpacity={0.22} stroke={CE} width={2} />
            <Arrow to={u1} color={CE} width={2.5} label="\sigma_1\vb{u}_1" labelOffset={[8, -12]} />
          </Plot>
        </div>
      </div>
      <div style={{ padding: '0.5rem 0.25rem 0' }}>
        <Legend
          items={[
            { label: en ? 'perturbations of $\\vb{x}$ (their image under $\\mat{J}$ is the ellipse)' : 'perturbaciones de $\\vb{x}$ (su imagen por $\\mat{J}$ es la elipse)', color: CE, kind: 'dash' },
            { label: '$\\mat{J}(\\vb{x})\\,S^1$', color: CE, kind: 'area' },
            { label: en ? 'radius $L$ (actual)' : 'radio $L$ (real)', color: CL, kind: 'line' },
            { label: en ? 'radius $\\norm{\\mat{W}_2}\\norm{\\mat{W}_1}$ (bound)' : 'radio $\\norm{\\mat{W}_2}\\norm{\\mat{W}_1}$ (cota)', color: CB, kind: 'dash' },
            { label: en ? 'unit circle' : 'círculo unidad', color: 'var(--ink-3)', kind: 'line' },
            ...(zstar ? [{ label: '$\\mat{W}_1\\vb{x} + \\vb{b}_1 = \\vb{0}$', color: 'var(--ink)', kind: 'dot' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
