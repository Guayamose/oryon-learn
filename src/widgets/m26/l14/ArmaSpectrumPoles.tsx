import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Draggable, Legend, Plot, PointMark, Readout, Slider, Widget, num, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

const N = 180;
const BURN = 600;
const MAX_RADIUS = 1.1;
const INITIAL_SEED = 2614;
const FREQUENCIES = 512;

type Coefficients = { ar1: number; ar2: number; ma1: number; ma2: number };

/** Raíces inversas conjugadas: φ(B)=1−2r cos(θ)B+r²B², y análogo para MA. */
function coefficients(poleRadius: number, poleAngle: number, zeroRadius: number, zeroAngle: number): Coefficients {
  return {
    ar1: 2 * poleRadius * Math.cos(poleAngle),
    ar2: -(poleRadius * poleRadius),
    ma1: -2 * zeroRadius * Math.cos(zeroAngle),
    ma2: zeroRadius * zeroRadius,
  };
}

/** Densidad bilateral en radianes, con σ²=1 y convención γ(h)=∫e^{iωh}f(ω)dω. */
function spectrum(w: number, c: Coefficients): number {
  const cos1 = Math.cos(w), sin1 = Math.sin(w);
  const cos2 = Math.cos(2 * w), sin2 = Math.sin(2 * w);
  const denominatorReal = 1 - c.ar1 * cos1 - c.ar2 * cos2;
  const denominatorImag = c.ar1 * sin1 + c.ar2 * sin2;
  const numeratorReal = 1 + c.ma1 * cos1 + c.ma2 * cos2;
  const numeratorImag = -c.ma1 * sin1 - c.ma2 * sin2;
  return (numeratorReal ** 2 + numeratorImag ** 2) /
    (2 * Math.PI * (denominatorReal ** 2 + denominatorImag ** 2));
}

/** Un filtro ARMA(2,2), con entrada normal reproducible y quemado finito si es estable. */
function simulate(c: Coefficients, stable: boolean, seed: number): number[] {
  const random = rng(seed);
  const burn = stable ? BURN : 0;
  let x1 = 0, x2 = 0, e1 = 0, e2 = 0;
  const values: number[] = [];
  for (let i = 0; i < burn + N; i++) {
    const e = random.normal();
    const x = c.ar1 * x1 + c.ar2 * x2 + e + c.ma1 * e1 + c.ma2 * e2;
    x2 = x1; x1 = x; e2 = e1; e1 = e;
    if (i >= burn) values.push(x);
  }
  return values;
}

function Labels({ xTicks, yTicks, xAt, labelY, xDigits = 0, yDigits = 1 }: { xTicks: number[]; yTicks: number[]; xAt: number; labelY: number; xDigits?: number; yDigits?: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {xTicks.map((x) => <text key={`x${x}`} x={r2(sx(x))} y={r2(sy(labelY))} textAnchor="middle">{num(x, xDigits)}</text>)}
    {yTicks.filter((value, i, a) => a.indexOf(value) === i).map((y) => <text key={`y${y}`} x={r2(sx(xAt) - 6)} y={r2(sy(y) + 3)} textAnchor="end">{num(y, yDigits)}</text>)}
  </g>;
}

const circle: Vec2[] = Array.from({ length: 101 }, (_, i) => {
  const angle = 2 * Math.PI * i / 100;
  return [Math.cos(angle), Math.sin(angle)];
});

/** Polos y ceros se muestran en el plano z del filtro, como inversos de las raíces en B. */
export default function ArmaSpectrumPoles({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [poleRadius, setPoleRadius] = useState(0.92);
  const [poleAngle, setPoleAngle] = useState(0.8);
  const [zeroRadius, setZeroRadius] = useState(0.55);
  const [zeroAngle, setZeroAngle] = useState(2.1);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const c = useMemo(() => coefficients(poleRadius, poleAngle, zeroRadius, zeroAngle), [poleRadius, poleAngle, zeroRadius, zeroAngle]);
  const stable = poleRadius < 1 - 1e-9;
  const invertible = zeroRadius < 1 - 1e-9;
  const poleTop: Vec2 = [poleRadius * Math.cos(poleAngle), poleRadius * Math.sin(poleAngle)];
  const zeroTop: Vec2 = [zeroRadius * Math.cos(zeroAngle), zeroRadius * Math.sin(zeroAngle)];
  const setPolar = (point: Vec2, setRadius: (v: number) => void, setAngle: (v: number) => void) => {
    const y = Math.max(0, point[1]);
    const r = Math.hypot(point[0], y);
    setRadius(Math.min(MAX_RADIUS, r));
    if (r > 1e-9) setAngle(Math.atan2(y, point[0]));
  };
  const path = useMemo(() => simulate(c, stable, seed), [c, stable, seed]);
  const spectral = useMemo(() => {
    if (!stable) return null;
    const points: Vec2[] = Array.from({ length: FREQUENCIES + 1 }, (_, i) => {
      const w = Math.PI * i / FREQUENCIES;
      return [w, spectrum(w, c)];
    });
    let best = points[0];
    for (const point of points) if (point[1] > best[1]) best = point;
    return { points, best };
  }, [c, stable]);
  const pathMagnitude = Math.max(...path.map(Math.abs));
  const pathPower = pathMagnitude >= 1000 ? Math.floor(Math.log10(pathMagnitude)) : 0;
  const shownPath = path.map((value) => value / 10 ** pathPower);
  const pathMin = Math.min(...shownPath), pathMax = Math.max(...shownPath);
  const pathPadding = Math.max(0.1, (pathMax - pathMin) * 0.12);
  const spectrumMax = spectral?.best[1] ?? 1;
  const spectrumPower = spectrumMax >= 1000 ? Math.floor(Math.log10(spectrumMax)) : 0;
  const spectrumScale = 10 ** spectrumPower;
  const shownSpectrum = spectral?.points.map(([w, value]): Vec2 => [w, value / spectrumScale]) ?? [];
  const topSpectrum = spectrumMax / spectrumScale;
  return <Widget locale={locale} layout="bottom" onReset={() => { setPoleRadius(0.92); setPoleAngle(0.8); setZeroRadius(0.55); setZeroAngle(2.1); setSeed(INITIAL_SEED); }}
    hint={tr("Arrastra el polo o el cero superior y observa la curva. Compara su ángulo con la frecuencia del máximo de la malla.")}
    controls={<>
      <Slider label={tr("Módulo del polo")} value={poleRadius} min={0} max={MAX_RADIUS} step={0.01} onChange={setPoleRadius} />
      <Slider label={tr("Ángulo del polo (rad)")} value={poleAngle} min={0} max={Math.PI} step={0.01} onChange={setPoleAngle} />
      <Slider label={tr("Módulo del cero")} value={zeroRadius} min={0} max={MAX_RADIUS} step={0.01} onChange={setZeroRadius} />
      <Slider label={tr("Ángulo del cero (rad)")} value={zeroAngle} min={0} max={Math.PI} step={0.01} onChange={setZeroAngle} />
      <Button onClick={() => setSeed((old) => old + 1)}>{""}{tr("Nuevas innovaciones")}{""}</Button>
    </>}
    readouts={<>
      <Readout label={tr("Representación AR")} value={stable ? tr("Causal estable") : poleRadius <= 1 + 1e-9 ? tr("Frontera") : tr("No estable")} />
      <Readout label={tr("Representación MA")} value={invertible ? 'Invertible' : zeroRadius <= 1 + 1e-9 ? tr("Frontera") : tr("No invertible")} />
      <Readout label={tr("Máximo en malla: ω")} value={spectral ? `${num(spectral.best[0], 3)} rad` : tr("No disponible")} />
      <Readout label={tr("Máximo en malla: ciclos/muestra")} value={spectral ? num(spectral.best[0] / (2 * Math.PI), 4) : tr("No disponible")} />
      <Readout label={tr("Semilla")} value={String(seed)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("Cada punto superior tiene su conjugado inferior. En el plano z, los polos y ceros son inversos de las raíces de los polinomios en el operador de retardo B. Para p=reⁱᶿ y q=seⁱᵞ, usa φ(B)=(1−pB)(1−p̄B) y θ(B)=(1−qB)(1−q̄B), con innovaciones de varianza uno.")}{"\n    "}</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 310px), 1fr))', gap: '0.8rem' }}>
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: '0.4rem 0', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{""}{tr("Plano de polos y ceros")}{""}</p>
        <Plot x={[-1.3, 1.3]} y={[-1.3, 1.3]} equal height={240} grid="major" xStep={1} yStep={1} ariaLabel={tr("Polos y ceros conjugados frente al círculo unidad")}>
          <Curve points={circle} color="var(--ink-2)" width={1.4} dashed />
          <PointMark at={[poleTop[0], -poleTop[1]]} color="var(--viz-1)" r={5} />
          <PointMark at={[zeroTop[0], -zeroTop[1]]} color="var(--viz-2)" r={5} hollow />
          <Draggable value={poleTop} onChange={(p) => setPolar(p, setPoleRadius, setPoleAngle)} color="var(--viz-1)" name={tr("Polo superior")} />
          <Draggable value={zeroTop} onChange={(p) => setPolar(p, setZeroRadius, setZeroAngle)} color="var(--viz-2)" name={tr("Cero superior")} />
        </Plot>
        <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Parte real horizontal; parte imaginaria vertical")}{""}</div>
      </div>
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: '0.4rem 0', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{""}{tr("Densidad espectral teórica")}{""}</p>
        {spectral ? <>
          <Plot x={[-0.65, Math.PI + 0.16]} y={[-0.25 * topSpectrum, 1.1 * topSpectrum]} axes={false} equal={false} height={240} grid="major" margin={{ left: 8, right: 12, top: 10, bottom: 8 }} ariaLabel={tr("Densidad espectral bilateral mostrada entre cero y pi")}>
            <Labels xTicks={[0, Math.PI / 4, Math.PI / 2, 3 * Math.PI / 4, Math.PI]} yTicks={[0, topSpectrum / 2, topSpectrum]} xAt={0} labelY={-0.15 * topSpectrum} xDigits={1} />
            <Curve points={shownSpectrum} color="var(--viz-3)" width={2} />
          </Plot>
          <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
            {"\n            "}{tr("Frecuencia angular ω, radianes por muestra")}{""}{ spectrumPower ? `${en ? "; density divided by 10^" : "; densidad dividida por 10^"}${spectrumPower}` : '' }
          </div>
        </> : <p style={{ padding: '1rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("No se representa la densidad estacionaria causal: el polo alcanza o supera el círculo unidad.")}{""}</p>}
      </div>
    </div>
    <Legend items={[
      { label: tr("Polos conjugados"), color: 'var(--viz-1)', kind: 'dot' },
      { label: tr("Ceros conjugados"), color: 'var(--viz-2)', kind: 'dot' },
      { label: tr("Densidad teórica"), color: 'var(--viz-3)', kind: 'line' },
    ]} />
    <p style={{ margin: '0.7rem 0.4rem 0.3rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Trayectoria simulada con estas mismas raíces")}{""}</p>
    <Plot x={[-35, N + 5]} y={[pathMin - 2.5 * pathPadding, pathMax + pathPadding]} axes={false} grid="major" xStep={50} equal={false} height={210} margin={{ left: 8, right: 12, top: 10, bottom: 8 }} ariaLabel={tr("Trayectoria simulada del filtro ARMA")}>
      <Labels xTicks={[0, 50, 100, 150]} yTicks={[pathMin, (pathMin + pathMax) / 2, pathMax]} xAt={0} labelY={pathMin - 1.5 * pathPadding} />
      <Curve points={shownPath.map((value, i): Vec2 => [i + 1, value])} color="var(--viz-1)" width={1.5} />
    </Plot>
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
      {"\n      "}{tr("Tiempo de la trayectoria")}{""}{pathPower ? `${en ? "; values divided by 10^" : "; valores divididos por 10^"}${pathPower}` : ''}
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.4rem' }}>
      {"\n      "}{tr("Para la representación causal estable, f(ω)=|θ(e⁻ⁱω)/φ(e⁻ⁱω)|²/(2π), con ω entre −π y π. Se muestra solo 0≤ω≤π porque la densidad es par; integrar ambas mitades da la varianza. La cuadrícula del gráfico tiene")}{" "}{FREQUENCIES + 1} {" "}{tr("frecuencias y el máximo indicado es discreto. Una frecuencia ν en ciclos por muestra equivale a ω/(2π), y su periodo es 1/ν si ν>0.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("Un polo cerca del círculo puede acentuar frecuencias próximas a su ángulo y un cero puede atenuarlas; el máximo depende de todos los factores y no coincide necesariamente con el ángulo del polo. El filtro causal es estable si el módulo del polo es menor que uno; la representación MA es invertible si el módulo del cero es menor que uno. Si hay factores comunes pueden cancelarse; aquí se clasifica la representación mostrada antes de cancelarlos.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("La simulación usa innovaciones normales con semilla, arranque en cero y, para polos estables, descarta")}{" "}{BURN} {" "}{tr("pasos. Cerca de la frontera ese quemado puede no eliminar el transitorio. Fuera de la región estable se muestra solo la trayectoria desde cero y no se atribuye una densidad estacionaria causal a esa representación.")}{"\n    "}</p>
  </Widget>;
}
