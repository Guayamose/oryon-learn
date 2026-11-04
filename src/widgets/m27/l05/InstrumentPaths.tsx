import { useId, useMemo, useState } from 'react';
import { Button, Legend, Readout, Toggle, Widget, num, r2, rng } from '@/widgets/kit';

const N = 3000, BETA = 1, FIRST_STAGE = .8, CONFOUNDING_X = .8, CONFOUNDING_Y = 1;
type Sample = { z: number; x: number; y: number };

export function instrumentPaths(seed: number, direct: boolean, confounded: boolean) {
  const random = rng(seed), kappa = confounded ? .6 : 0, delta = direct ? .6 : 0;
  const sample: Sample[] = [];
  for (let i = 0; i < N; i++) {
    const z0 = random.normal(), u = random.normal(), v = random.normal(), eps = random.normal();
    const z = z0 + kappa * u;
    const x = FIRST_STAGE * z + CONFOUNDING_X * u + v;
    const y = BETA * x + CONFOUNDING_Y * u + delta * z + eps;
    sample.push({ z, x, y });
  }
  const mean = (key: keyof Sample) => sample.reduce((s, row) => s + row[key], 0) / N;
  const mx = mean('x'), my = mean('y'), mz = mean('z');
  const sxx = sample.reduce((s, row) => s + (row.x - mx) ** 2, 0);
  const sxz = sample.reduce((s, row) => s + (row.x - mx) * (row.z - mz), 0);
  const sxy = sample.reduce((s, row) => s + (row.x - mx) * (row.y - my), 0);
  const szy = sample.reduce((s, row) => s + (row.z - mz) * (row.y - my), 0);
  const vx = FIRST_STAGE ** 2 * (1 + kappa ** 2) + CONFOUNDING_X ** 2 + 2 * FIRST_STAGE * CONFOUNDING_X * kappa + 1;
  const xz = FIRST_STAGE * (1 + kappa ** 2) + CONFOUNDING_X * kappa;
  const xu = FIRST_STAGE * kappa + CONFOUNDING_X;
  const olsLimit = BETA + (CONFOUNDING_Y * xu + delta * xz) / vx;
  const ivLimit = BETA + (delta * (1 + kappa ** 2) + CONFOUNDING_Y * kappa) / xz;
  return { ols: sxy / sxx, iv: szy / sxz, olsLimit, ivLimit, firstStage: sxz / sample.reduce((s, row) => s + (row.z - mz) ** 2, 0), xz: sxz / N, kappa, delta };
}

const text = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.55rem 0' };
function Diagram({ direct, confounded }: { direct: boolean; confounded: boolean }) {
  const id = useId().replace(/:/g, '');
  const base = `base${id}`, forbidden = `forbidden${id}`;
  return <svg viewBox="0 0 360 250" role="img" aria-label={`Diagrama causal: Z causa X, X causa Y y U causa X e Y. Vía directa Z a Y ${direct ? 'activa' : 'desactivada'}; vía U a Z ${confounded ? 'activa' : 'desactivada'}.`} style={{ width: '100%', maxWidth: 430, height: 'auto', display: 'block', margin: '0 auto' }}>
    <defs>
      <marker id={base} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0 L7 3.5 L0 7 Z" fill="var(--ink-2)" /></marker>
      <marker id={forbidden} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0 L7 3.5 L0 7 Z" fill="var(--viz-2)" /></marker>
    </defs>
    <g stroke="var(--ink-2)" strokeWidth="2" fill="none" markerEnd={`url(#${base})`}>
      <line x1="70" y1="130" x2="155" y2="130" />
      <line x1="205" y1="130" x2="289" y2="130" />
      <line x1="180" y1="58" x2="180" y2="105" />
      <line x1="199" y1="51" x2="293" y2="114" />
    </g>
    {confounded && <line x1="161" y1="51" x2="66" y2="114" stroke="var(--viz-2)" strokeWidth="2.7" markerEnd={`url(#${forbidden})`} />}
    {direct && <path d="M 48 155 Q 180 260 312 155" fill="none" stroke="var(--viz-2)" strokeWidth="2.7" markerEnd={`url(#${forbidden})`} />}
    {[{ x: 48, y: 130, label: 'Z' }, { x: 180, y: 130, label: 'X' }, { x: 312, y: 130, label: 'Y' }, { x: 180, y: 35, label: 'U' }].map(node => <g key={node.label}>
      <circle cx={node.x} cy={node.y} r="22" fill="var(--surface-2)" stroke="var(--ink-2)" strokeWidth="1.5" />
      <text x={node.x} y={node.y + 5} textAnchor="middle" fontSize="15" fontWeight="600" fill="var(--ink)">{node.label}</text>
    </g>)}
    <text x="180" y="12" textAnchor="middle" fontSize="11" fill="var(--ink-2)">confusor no observado</text>
    {direct && <text x="180" y="226" textAnchor="middle" fontSize="11" fill="var(--ink-2)">efecto directo</text>}
  </svg>;
}

function EstimateBars({ data }: { data: ReturnType<typeof instrumentPaths> }) {
  const rows = [
    { label: 'OLS muestral', value: data.ols, color: 'var(--viz-1)' },
    { label: 'OLS poblacional', value: data.olsLimit, color: 'var(--viz-1)' },
    { label: 'IV muestral', value: data.iv, color: 'var(--viz-3)' },
    { label: 'IV poblacional', value: data.ivLimit, color: 'var(--viz-3)' },
  ];
  const max = Math.max(2.3, ...rows.map(row => row.value)) * 1.08;
  return <div role="img" aria-label={`Estimaciones y límites: ${rows.map(row => `${row.label} ${num(row.value, 3)}`).join(', ')}. Efecto estructural ${BETA}.`}>
    {rows.map((row, i) => <div key={row.label} style={{ display: 'grid', gridTemplateColumns: '7.5rem minmax(0,1fr) 3.5rem', alignItems: 'center', gap: 6, margin: '8px 0', fontSize: 'var(--text-sm)' }}>
      <span>{row.label}</span>
      <div style={{ height: 18, position: 'relative', background: 'var(--surface-2)', borderRadius: 3 }}>
        <div style={{ width: `${r2(Math.max(0, row.value) / max * 100)}%`, height: '100%', background: row.color, opacity: i % 2 ? .55 : 1, borderRadius: 3 }} />
        <div style={{ position: 'absolute', left: `${r2(BETA / max * 100)}%`, top: -3, bottom: -3, width: 2, background: 'var(--ink)' }} />
      </div>
      <span>{num(row.value, 3)}</span>
    </div>)}
  </div>;
}

export default function InstrumentPaths() {
  const [direct, setDirect] = useState(false);
  const [confounded, setConfounded] = useState(false);
  const [seed, setSeed] = useState(270501);
  const data = useMemo(() => instrumentPaths(seed, direct, confounded), [seed, direct, confounded]);
  return <Widget layout="bottom" hint="Activa las vías adicionales y compara IV y OLS con el efecto estructural."
    onReset={() => { setDirect(false); setConfounded(false); setSeed(270501); }}
    controls={<>
      <Toggle label="Activar efecto directo Z → Y" checked={direct} onChange={setDirect} />
      <Toggle label="Activar causa común U → Z" checked={confounded} onChange={setConfounded} />
      <Button onClick={() => setSeed(s => s + 1)}>Nueva muestra</Button>
    </>}
    readouts={<>
      <Readout label="Efecto estructural β" value={num(BETA, 2)} />
      <Readout label="OLS muestral" value={num(data.ols, 3)} />
      <Readout label="IV muestral" value={num(data.iv, 3)} emphasis />
      <Readout label="Primera etapa muestral" value={num(data.firstStage, 3)} />
      <Readout label="Observaciones" value={String(N)} />
      <Readout label="Semilla" value={String(seed)} />
    </>}>
    <p style={text}>U afecta tanto a X como a Y y sesga OLS. Con los interruptores puedes añadir una vía directa de Z a Y y una causa común de Z e Y. Las flechas añadidas aparecen en naranja.</p>
    <Diagram direct={direct} confounded={confounded} />
    <p style={text}>La marca vertical señala el efecto estructural β = 1. Las barras de tono intenso usan la muestra; las barras más suaves son los límites de población del mismo generador.</p>
    <EstimateBars data={data} />
    <Legend items={[{ label: 'OLS', color: 'var(--viz-1)' }, { label: 'IV', color: 'var(--viz-3)' }]} />
    <p style={text}>Generador reproducible de {N} observaciones: Z₀, U, V y ε son normales estándar independientes; Z = Z₀ + κU, X = 0,8Z + 0,8U + V, Y = X + U + δZ + ε. Los interruptores fijan κ y δ en 0 o 0,6. El botón cambia la semilla; sin cambiarla, los cuatro estados comparten los mismos shocks subyacentes.</p>
    <p style={text}>IV calcula Covₙ(Z,Y)/Covₙ(Z,X) con intercepto. En población, Cov(Z,X) = 0,8(1+κ²)+0,8κ, positiva en estos estados; por tanto la primera etapa existe. El límite IV es 1 + [δ(1+κ²)+κ]/Cov(Z,X). En este ejemplo una vía directa rompe la exclusión y U → Z rompe la independencia del instrumento respecto al confusor.</p>
    <p style={text}>El diagrama y las ecuaciones definen un experimento simulado, no prueban que un instrumento real cumpla exclusión o exogeneidad. La diferencia entre una estimación muestral y su límite cambia con la semilla; incluso un instrumento válido puede dar una cifra distinta de 1 en una muestra finita.</p>
  </Widget>;
}
