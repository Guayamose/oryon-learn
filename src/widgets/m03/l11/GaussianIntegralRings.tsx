import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Polygon,
  Curve,
  Segment,
  FunctionGraph,
  Parametric,
  Slider,
  Button,
  Readout,
  Callout,
  Legend,
  RichText,
  useAnimationFrame,
  useNarrow,
  num,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { erf, PlotText } from './lib';

/*
  Interactivo 3 de m03-l11: el truco de Poisson.
  Pregunta: ¿por qué el cuadrado de la integral gaussiana se calcula en polares y de dónde sale el factor r?
  A la izquierda, el disco de radio R cortado en anillos de grosor dr (opacidad según e^{−r²}). Con «Desenrollar»
  cada anillo se abre en una tira de longitud proporcional a r: la tira del radio r mide 2πr, y ese es el factor
  jacobiano. A la derecha, el volumen de cada anillo, e^{−r²}·2πr·dr, como barra bajo la curva 2πr e^{−r²}: la
  suma de barras es una suma de Riemann de π(1 − e^{−R²}). Las lecturas comparan los discos y el cuadrado: por
  la inclusión disco ⊂ cuadrado ⊂ disco circunscrito, π erf(R)² queda entre π(1 − e^{−R²}) y π(1 − e^{−2R²}).
*/

const RMAX = 2.4;
const VIEW = 3.6;
const NTH = 56;

export default function GaussianIntegralRings({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [R, setR] = useState(1.8);
  const [n, setN] = useState(14);
  const [m, setM] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [playing, setPlaying] = useState(false);
  const [frac, setFrac] = useState(0.45);
  const narrow = useNarrow();

  useAnimationFrame((_t, dt) => {
    setM((v) => {
      const nv = v + dir * dt * 0.45;
      if (nv >= 1) {
        setPlaying(false);
        return 1;
      }
      if (nv <= 0) {
        setPlaying(false);
        return 0;
      }
      return nv;
    });
  }, playing);

  const dr = R / n;
  const ks = Math.min(n - 1, Math.floor(frac * n));
  const rm = (ks + 0.5) * dr;
  const ringArea = 2 * Math.PI * rm * dr;
  const ringVol = Math.exp(-rm * rm) * ringArea;
  const g = (r: number) => 2 * Math.PI * r * Math.exp(-r * r);

  const sums = useMemo(() => {
    let s = 0;
    for (let k = 0; k < n; k++) s += g((k + 0.5) * dr) * dr;
    return s;
  }, [n, dr]);
  const disc = Math.PI * (1 - Math.exp(-R * R));
  const square = Math.PI * erf(R) ** 2;
  const outer = Math.PI * (1 - Math.exp(-2 * R * R));

  // anillos como polígonos en el estado intermedio del desenrollado
  const rings = useMemo(() => {
    const pos = (r: number, th: number): Vec2 => [(1 - m) * r * Math.cos(th) + m * (-R + 2 * r), (1 - m) * r * Math.sin(th) + m * ((r * th) / Math.PI)];
    return Array.from({ length: n }, (_, k) => {
      const r0 = k * dr;
      const r1 = (k + 1) * dr;
      const pts: Vec2[] = [];
      for (let i = 0; i <= NTH; i++) pts.push(pos(r1, -Math.PI + (2 * Math.PI * i) / NTH));
      for (let i = NTH; i >= 0; i--) pts.push(pos(r0, -Math.PI + (2 * Math.PI * i) / NTH));
      const rmid = (r0 + r1) / 2;
      return { pts, op: 0.12 + 0.72 * Math.exp(-rmid * rmid) };
    });
  }, [n, dr, m, R]);

  const reset = () => {
    setR(1.8);
    setN(14);
    setM(0);
    setDir(1);
    setPlaying(false);
    setFrac(0.45);
  };

  const play = () => {
    if (playing) return setPlaying(false);
    const d: 1 | -1 = m >= 0.999 ? -1 : 1;
    setDir(m <= 0.001 ? 1 : d);
    setPlaying(true);
  };

  const heading = { fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' } as const;
  const gx = (r: number): Vec2 => [r, g(r)];
  const showSquare = m < 0.05;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Press Unroll and pause anywhere: each ring opens into a strip whose length grows with $r$. Move the chosen ring and inspect its volume." : "Pulsa Desenrollar y pausa donde quieras: cada anillo se abre en una tira cuya longitud crece con $r$. Mueve el anillo elegido y mira su volumen."}
      controls={
        <>
          <Slider label={en ? "Disk radius $R$" : "Radio del disco $R$"} value={R} min={0.3} max={RMAX} step={0.05} onChange={setR} />
          <Slider label={en ? "Number of rings" : "Número de anillos"} value={n} min={4} max={40} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Slider label={en ? "Chosen ring" : "Anillo elegido"} value={frac} min={0} max={0.999} step={0.01} onChange={setFrac} color={ROLE.e1} format={() => `r ≈ ${num(rm, 2)}`} />
          <Slider label={en ? "Unrolling" : "Desenrollado"} value={m} min={0} max={1} step={0.01} onChange={(v) => { setM(v); setPlaying(false); }} />
          <Button variant="primary" onClick={play}>
            {playing ? (en ? 'Pause' : 'Pausar') : m >= 0.999 ? (en ? 'Roll up' : 'Enrollar') : (en ? 'Unroll' : 'Desenrollar')}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Ring area, $2\\pi r\\,\\dd r$" : "Área del anillo, $2\\pi r\\,\\dd r$"} value={num(ringArea, 4)} color={ROLE.e1} />
          <Readout label={en ? "Ring volume, $e^{-r^2}\\,2\\pi r\\,\\dd r$" : "Volumen del anillo, $e^{-r^2}\\,2\\pi r\\,\\dd r$"} value={num(ringVol, 4)} color={ROLE.e1} emphasis />
          <Readout label={en ? "Sum of the rings" : "Suma de los anillos"} value={num(sums, 5)} />
          <Readout label={en ? "$\\pi\\,(1 - e^{-R^2})$, the disk" : "$\\pi\\,(1 - e^{-R^2})$, el disco"} value={num(disc, 5)} emphasis />
          <Readout label={en ? "$\\pi\\,\\mathrm{erf}(R)^2$, the square $[-R, R]^2$" : "$\\pi\\,\\mathrm{erf}(R)^2$, el cuadrado $[-R, R]^2$"} value={num(square, 5)} />
          <Readout label={en ? "$\\pi\\,(1 - e^{-2R^2})$, the circumscribed disk" : "$\\pi\\,(1 - e^{-2R^2})$, el disco circunscrito"} value={num(outer, 5)} />
          <Readout label={en ? "Limit $R \\to \\infty$" : "Límite $R \\to \\infty$"} value={num(Math.PI, 5)} />
          <Callout tone="info">
            <RichText text={en ? "The square lies between two disks, and both disks tend to $\\pi$: therefore $\\left(\\int e^{-x^2}\\dd x\\right)^2 = \\pi$." : "El cuadrado queda entre dos discos, y los dos discos tienden a $\\pi$: por eso $\\left(\\int e^{-x^2}\\dd x\\right)^2 = \\pi$."} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: narrow ? '0.5rem' : '1rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={heading}>
            <RichText text={en ? "The rings of $e^{-(x^2 + y^2)}$ and their unrolling" : "Los anillos de $e^{-(x^2 + y^2)}$ y su desenrollado"} />
          </div>
          <Plot x={[-VIEW, VIEW]} y={[-VIEW, VIEW]} grid={false} axes={m < 0.5} ticks={false} ariaLabel={en ? "Disk cut into rings that unroll into strips" : "Disco cortado en anillos que se desenrollan en tiras"}>
            {showSquare && <Polygon points={[[-R, -R], [R, -R], [R, R], [-R, R]]} fill="none" fillOpacity={0} stroke="var(--ink-2)" width={1.4} />}
            {showSquare && <Parametric f={(t) => [R * Math.SQRT2 * Math.cos(t), R * Math.SQRT2 * Math.sin(t)]} t={[0, 2 * Math.PI]} color="var(--ink-3)" width={1.2} dashed samples={120} />}
            {rings.map((p, k) => (
              <Polygon key={k} points={p.pts} fill={k === ks ? ROLE.e1 : ROLE.u} fillOpacity={k === ks ? 0.9 : p.op} stroke={k === ks ? ROLE.e1 : 'var(--viz-surface)'} width={k === ks ? 1.6 : 0.8} />
            ))}
            {showSquare && (
              <>
                <PlotText at={[R * 0.72, R * 0.72 + 0.28]} anchor="middle" offset={[0, -4]}>
                  cuadrado
                </PlotText>
                {/* en la franja entre el lado superior del cuadrado y el disco circunscrito: no se sale del gráfico en móvil */}
                <PlotText at={[0, R * (1 + Math.SQRT2) * 0.5]} anchor="middle">
                  disco circunscrito
                </PlotText>
              </>
            )}
            {m > 0.85 && (
              <>
                <Segment from={[-R + 2 * rm, -rm]} to={[-R + 2 * rm, rm]} color="var(--ink)" width={1.4} />
                <PlotText at={[-R + 2 * rm, rm]} offset={[0, -11]} style={{ opacity: Math.min(1, (m - 0.85) * 7) }}>
                  longitud real 2πr
                </PlotText>
              </>
            )}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={heading}>
            <RichText text={en ? "Volume of each ring: bars below $2\\pi r\\,e^{-r^2}$" : "Volumen de cada anillo: barras bajo $2\\pi r\\,e^{-r^2}$"} />
          </div>
          <Plot x={[0, VIEW - 0.2]} y={[-0.2, 3]} equal={false} aspect={narrow ? 0.8 : 1} xStep={0.5} yStep={1} xLabel="r" ariaLabel={en ? "Volume of each ring as bars under the curve 2π r e^(−r²)" : "Volumen de cada anillo como barras bajo la curva 2π r e^(−r²)"}>
            {Array.from({ length: n }, (_, k) => {
              const r0 = k * dr;
              const r1 = (k + 1) * dr;
              const h = g((r0 + r1) / 2);
              return <Polygon key={k} points={[[r0, 0], [r1, 0], [r1, h], [r0, h]]} fill={k === ks ? ROLE.e1 : ROLE.u} fillOpacity={k === ks ? 0.85 : 0.3} stroke={k === ks ? ROLE.e1 : ROLE.u} width={0.8} />;
            })}
            <FunctionGraph f={g} domain={[0, VIEW - 0.2]} color="var(--ink)" width={2} samples={200} />
            <Curve points={[gx(R), [R, 0]]} color="var(--ink-2)" width={1.4} dashed />
            <PlotText at={[R, -0.12]} offset={[0, 0]}>
              R
            </PlotText>
            <PlotText at={[2.5, 1.0]} anchor="start" offset={[0, -18]}>
              2πr e^(−r²)
            </PlotText>
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'rings (darker where $e^{-r^2}$ is greater)' : 'anillos (más intensos donde $e^{-r^2}$ es mayor)', color: ROLE.u, kind: 'area' },
            { label: en ? 'chosen ring' : 'anillo elegido', color: ROLE.e1, kind: 'area' },
            { label: '$2\\pi r\\,e^{-r^2}$', color: 'var(--ink)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
