import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  VectorField,
  Slider,
  Segmented,
  Toggle,
  Readout,
  Legend,
  Callout,
  RichText,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  Polygon,
  Segment,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { rk4Path, rk4Step, Dots, Dot, PlotText, makeRng, sci, fixed, type Field2 } from './lib';

/*
  Interactivo 1 de m03-l20: de ResNet a Neural ODE.
  Pregunta: ¿qué es una ResNet cuando el número de bloques crece, y qué no puede hacer su límite continuo?
  Modo «Profundidad»: L bloques residuales z ← z + h f(z) con h = T/L. Las trayectorias por capas (polilíneas)
  convergen a las curvas integrales del campo; el error final decrece como 1/L (Euler es de orden 1).
  Modo «Anillos»: un disco y un anillo concéntricos transportados por el flujo de varios campos. El borde del anillo
  sigue rodeando al disco en todo instante (el flujo es un homeomorfismo), así que nunca son separables por una recta.
  Con una dimensión más (Augmented Neural ODE), el flujo levanta el disco por encima del plano y lo separa.
*/

const T = 2;
const LS = [1, 2, 3, 4, 6, 8, 12, 16, 32, 64];
const fDepth: Field2 = ([x, y]) => [-1.2 * y + 0.35 * Math.sin(1.6 * x), 1.0 * x + 0.3 * Math.cos(1.3 * y) - 0.3];
const STARTS: Vec2[] = [
  [1.6, 0.2],
  [1.1, -0.9],
  [0.6, 0.9],
  [1.9, 1.1],
  [0.4, -0.3],
  [2.1, -0.6],
  [1.3, 1.6],
  [-0.2, -1.3],
];

type Mode = 'depth' | 'rings';
type FieldKey = 'radial' | 'push' | 'twist';
const FIELDS: Record<FieldKey, { label: string; f: Field2 }> = {
  radial: { label: 'Radial', f: ([x, y]) => { const s = 0.9 * (1.96 - x * x - y * y); return [s * x, s * y]; } },
  push: { label: 'Empujar el disco', f: ([x, y]) => [2.4 * Math.exp(-(x * x + y * y) / 0.9), 0.25 * Math.exp(-(x * x + y * y) / 0.9) * y] },
  twist: { label: 'Torsión', f: ([x, y]) => { const w = 3 * Math.exp(-(x * x + y * y) / 1.2); return [-w * y, w * x]; } },
};
const TR = 3;
const FRAMES = 31;
const R_DISK = 0.7;
const R_IN = 1.3;
const R_OUT = 1.9;

/** datos: disco (clase A) y anillo (clase B) */
const DATA = (() => {
  const g = makeRng(7);
  const disk: Vec2[] = [];
  const ring: Vec2[] = [];
  while (disk.length < 46) {
    const r = R_DISK * Math.sqrt(g.u());
    const a = 2 * Math.PI * g.u();
    disk.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  while (ring.length < 84) {
    const r = Math.sqrt(R_IN * R_IN + (R_OUT * R_OUT - R_IN * R_IN) * g.u());
    const a = 2 * Math.PI * g.u();
    ring.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  return { disk, ring };
})();
const circle = (r: number, n = 120): Vec2[] => Array.from({ length: n + 1 }, (_, i) => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)] as Vec2);

/** transporta una lista de puntos por el flujo y devuelve sus posiciones en cada fotograma */
function transport(f: Field2, pts: Vec2[]): Vec2[][] {
  const out: Vec2[][] = [pts];
  let cur = pts;
  const sub = 4;
  const h = TR / (FRAMES - 1) / sub;
  for (let k = 1; k < FRAMES; k++) {
    cur = cur.map((p) => {
      let z = p;
      for (let s = 0; s < sub; s++) z = rk4Step(f, z, 0, h);
      return z;
    });
    out.push(cur);
  }
  return out;
}

/** índice de giro de una curva cerrada alrededor de un punto */
function winding(curve: Vec2[], c: Vec2): number {
  let tot = 0;
  for (let i = 0; i < curve.length - 1; i++) {
    const a = Math.atan2(curve[i][1] - c[1], curve[i][0] - c[0]);
    const b = Math.atan2(curve[i + 1][1] - c[1], curve[i + 1][0] - c[0]);
    let d = b - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    tot += d;
  }
  return Math.round(tot / (2 * Math.PI));
}

/** mejor margen de separación lineal entre dos nubes, probando 360 direcciones (positivo: separables) */
function bestMargin(A: number[][], B: number[][]): number {
  let best = -Infinity;
  const dim = A[0].length;
  const dirs: number[][] = [];
  if (dim === 2) for (let i = 0; i < 360; i++) dirs.push([Math.cos((Math.PI * i) / 180), Math.sin((Math.PI * i) / 180)]);
  else for (let i = 0; i < 72; i++) for (let j = 0; j <= 18; j++) {
    const th = (Math.PI * i) / 36, ph = (Math.PI * j) / 18 - Math.PI / 2;
    dirs.push([Math.cos(ph) * Math.cos(th), Math.cos(ph) * Math.sin(th), Math.sin(ph)]);
  }
  for (const d of dirs) {
    const pa = A.map((p) => p.reduce((s, v, i) => s + v * d[i], 0));
    const pb = B.map((p) => p.reduce((s, v, i) => s + v * d[i], 0));
    best = Math.max(best, Math.min(...pa) - Math.max(...pb));
  }
  return best / 2;
}

// vista oblicua para el modo aumentado
const PHI = (32 * Math.PI) / 180;
const EPS = (24 * Math.PI) / 180;
const proj = (x: number, y: number, a: number): Vec2 => [x * Math.cos(PHI) - y * Math.sin(PHI), (x * Math.sin(PHI) + y * Math.cos(PHI)) * Math.sin(EPS) + a * Math.cos(EPS)];
const LIFT = 0.55;
const liftRate = (x: number, y: number) => LIFT * Math.tanh(1.2 * (1 - x * x - y * y));

export default function ResNetToODE({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('depth');
  const [li, setLi] = useState(5);
  const [field, setField] = useState<FieldKey>('push');
  const [aug, setAug] = useState(false);
  const stepper = useStepper(FRAMES, { interval: 110, startAtEnd: true });
  const narrow = useNarrow();
  const L = LS[li];
  const h = T / L;

  // ---------- modo profundidad
  const exact = useMemo(() => STARTS.map((z) => rk4Path(fDepth, z, 0, T, 200)), []);
  const resnet = useMemo(
    () =>
      STARTS.map((z0) => {
        const out: Vec2[] = [z0];
        let z = z0;
        for (let l = 0; l < L; l++) {
          const v = fDepth(z, 0);
          z = [z[0] + h * v[0], z[1] + h * v[1]];
          out.push(z);
        }
        return out;
      }),
    [L, h],
  );
  const errOf = (Lv: number) => {
    let m = 0;
    STARTS.forEach((z0, i) => {
      let z = z0;
      const hh = T / Lv;
      for (let l = 0; l < Lv; l++) {
        const v = fDepth(z, 0);
        z = [z[0] + hh * v[0], z[1] + hh * v[1]];
      }
      const e = exact[i][exact[i].length - 1];
      m = Math.max(m, Math.hypot(z[0] - e[0], z[1] - e[1]));
    });
    return m;
  };
  const errCurve = useMemo(() => LS.map((Lv) => [Lv, errOf(Lv)] as [number, number]), [exact]); // eslint-disable-line react-hooks/exhaustive-deps
  const err = errCurve[li][1];

  // ---------- modo anillos
  const flows = useMemo(() => {
    const f = FIELDS[field].f;
    return {
      disk: transport(f, DATA.disk),
      ring: transport(f, DATA.ring),
      bDisk: transport(f, circle(R_DISK)),
      bIn: transport(f, circle(R_IN)),
      bOut: transport(f, circle(R_OUT)),
    };
  }, [field]);
  const k = stepper.step;
  const t = (TR * k) / (FRAMES - 1);
  const diskK = flows.disk[k];
  const ringK = flows.ring[k];
  const centroid: Vec2 = [diskK.reduce((s, p) => s + p[0], 0) / diskK.length, diskK.reduce((s, p) => s + p[1], 0) / diskK.length];
  const wind = winding(flows.bIn[k], centroid);
  // modo aumentado: (x, y) quietos y la tercera coordenada a' = LIFT tanh(1.2 (1 − r²)), resuelta en forma cerrada
  const lifted = (pts: Vec2[]) => pts.map(([x, y]) => [x, y, liftRate(x, y) * t]);
  const disk3 = lifted(DATA.disk);
  const ring3 = lifted(DATA.ring);
  const margin = mode === 'rings' ? (aug ? bestMargin(disk3, ring3) : bestMargin(diskK, ringK)) : 0;

  const reset = () => {
    setMode('depth');
    setLi(5);
    setField('push');
    setAug(false);
    stepper.setPlaying(false);
    stepper.setStep(FRAMES - 1);
  };

  const cA = ROLE.u;
  const cB = ROLE.e1;
  const R = 2.6;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={mode === 'depth' ? (en ? 'Increase the number of blocks $L$: each layer is an Euler step and layer trajectories approach the field curves.' : 'Sube el número de bloques $L$: cada capa es un paso de Euler y las trayectorias por capas se pegan a las curvas del campo.') : (en ? 'Play the flow and change the field: the ring always surrounds the disk. Then add a dimension.' : 'Reproduce el flujo y cambia de campo: el anillo siempre rodea al disco. Después añade una dimensión.')}
      controls={
        <>
          <Segmented
            label={en ? "Experiment" : "Experimento"}
            value={mode}
            options={[
              { value: 'depth', label: en ? 'Depth' : 'Profundidad' },
              { value: 'rings', label: en ? 'Rings' : 'Anillos' },
            ]}
            onChange={(m) => {
              setMode(m);
              stepper.setPlaying(false);
              stepper.setStep(FRAMES - 1);
            }}
          />
          {mode === 'depth' ? (
            <Slider label={`${en ? 'Residual blocks' : 'Bloques residuales'} $L = ${L}$`} value={li} min={0} max={LS.length - 1} step={1} onChange={(v) => setLi(Math.round(v))} format={() => `h = ${fixed(h, 3)}`} color={ROLE.u} />
          ) : (
            <>
              {!aug && <Segmented label={en ? "Field $f$ in the plane" : "Campo $f$ en el plano"} value={field} options={(Object.keys(FIELDS) as FieldKey[]).map((key) => ({ value: key, label: en ? ({ radial: 'Radial', push: 'Push the disk', twist: 'Twist' } as const)[key] : FIELDS[key].label }))} onChange={(v) => { setField(v); stepper.setStep(FRAMES - 1); }} />}
              <Toggle label={en ? "Add a dimension (ANODE)" : "Añadir una dimensión (ANODE)"} checked={aug} onChange={setAug} />
              <Player locale={locale} stepper={stepper} label={() => `t = ${fixed(t, 1)}`} />
            </>
          )}
        </>
      }
      readouts={
        mode === 'depth' ? (
          <>
            <Readout label={en ? "Step per block $h = T/L$" : "Paso por bloque $h = T/L$"} value={fixed(h, 4)} />
            <Readout label={en ? "Maximum final error versus exact flow" : "Error final máximo frente al flujo exacto"} value={sci(err, 2)} emphasis />
            <Readout label={en ? "$L \\times$ error (nearly constant: order 1)" : "$L \\times$ error (casi constante: orden 1)"} value={fixed(L * err, 3)} />
            <Callout tone="info">
              <RichText text={en ? `A residual block is an Euler step: $\\vb{z}_{\\ell+1} = \\vb{z}_\\ell + h\\,f(\\vb{z}_\\ell)$. With $L = ${L}$ blocks, ${L === 1 ? 'the network takes one jump' : `the network traverses ${L} segments`}.` : `Un bloque residual es un paso de Euler: $\\vb{z}_{\\ell+1} = \\vb{z}_\\ell + h\\,f(\\vb{z}_\\ell)$. Con $L = ${L}$ bloques, ${L === 1 ? 'la red da un único salto' : `la red recorre ${L} segmentos`}.`} />
            </Callout>
          </>
        ) : (
          <>
            <Readout label={en ? "Time $t$" : "Tiempo $t$"} value={fixed(t, 2)} />
            {!aug && <Readout label={en ? "Turns of the ring boundary around the disk" : "Vueltas del borde del anillo alrededor del disco"} value={String(wind)} emphasis />}
            <Readout label={aug ? (en ? 'Linear margin in $\\R^3$' : 'Margen lineal en $\\R^3$') : (en ? 'Linear margin in $\\R^2$' : 'Margen lineal en $\\R^2$')} value={margin > 0 ? fixed(margin, 3) : (en ? 'not separable' : 'no separables')} emphasis={aug} />
            <Callout tone={aug ? (margin > 0 ? 'good' : 'info') : 'warn'}>
              <RichText
                text={
                  aug
                    ? margin > 0
                      ? (en ? 'With one extra coordinate, the flow lifts the disk above the $a = 0$ plane and lowers the ring: a plane now separates them.' : 'Con una coordenada más, el flujo levanta el disco por encima del plano $a = 0$ y baja el anillo: ahora un plano los separa.')
                      : (en ? 'The flow in $\\R^3$ separates their heights; no plane divides them yet.' : 'El flujo en $\\R^3$ va separando las alturas; aún no hay plano que los divida.')
                    : (en ? 'An ODE flow is a homeomorphism: the ring boundary is always a closed curve surrounding the disk. No line can separate them for any field.' : 'El flujo de una EDO es un homeomorfismo: el borde del anillo es siempre una curva cerrada que rodea al disco. Ninguna recta puede separarlos, para ningún campo.')
                }
              />
            </Callout>
          </>
        )
      }
    >
      {mode === 'depth' ? (
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'center' }}>
          <div style={{ minWidth: 0 }}>
            <Plot x={[-2.5, 2.8]} y={[-2.3, 2.9]} height={narrow ? 330 : 400} grid={false} ticks={false} ariaLabel={en ? "ResNet layer trajectories and integral curves of the field" : "Trayectorias por capas de una ResNet y curvas integrales del campo"}>
              <VectorField f={(p) => fDepth(p, 0)} step={0.5} scale={0.28} color="var(--viz-grid)" />
              {exact.map((p, i) => (
                <Curve key={`e${i}`} points={p} color="var(--ink-3)" width={1.5} />
              ))}
              {resnet.map((p, i) => (
                <Curve key={`r${i}`} points={p} color={ROLE.u} width={2} opacity={0.9} />
              ))}
              {resnet.map((p, i) => (
                <Dots key={`d${i}`} points={p.slice(1, -1)} color={ROLE.u} r={L > 16 ? 1.6 : 2.6} opacity={0.75} stroke={false} />
              ))}
              {STARTS.map((z, i) => (
                <Dot key={`s${i}`} at={z} color="var(--ink-2)" r={3.5} />
              ))}
              {exact.map((p, i) => (
                <Dot key={`x${i}`} at={p[p.length - 1]} color="var(--ink-2)" r={5} hollow />
              ))}
              {resnet.map((p, i) => (
                <Dot key={`f${i}`} at={p[p.length - 1]} color={ROLE.u} r={4.5} />
              ))}
            </Plot>
            <Legend
              items={[
                { label: en ? `ResNet: outputs of ${L} blocks` : `ResNet: salidas de los ${L} bloques`, color: ROLE.u, kind: 'line' },
                { label: en ? 'exact integral curve and endpoint' : 'curva integral exacta y su punto final', color: 'var(--ink-3)', kind: 'line' },
              ]}
            />
          </div>
          <div style={{ minWidth: 0 }}>
            <LineChart
              height={narrow ? 210 : 260}
              marker={L}
              series={[
                { name: en ? 'maximum final error' : 'error final máximo', points: errCurve, color: ROLE.u },
                { name: en ? 'slope −1 (reference)' : 'pendiente −1 (referencia)', points: LS.map((Lv) => [Lv, (errCurve[3][1] * 4) / Lv] as [number, number]), color: 'var(--ink-2)', dashed: true },
              ]}
              x={{ label: en ? 'blocks L' : 'bloques L', log: true, domain: [1, 64] }}
              y={{ label: 'error', log: true }}
            />
          </div>
        </div>
      ) : !aug ? (
        <div>
          <Plot x={[-R, R + 0.6]} y={[-R, R]} height={narrow ? 340 : 420} grid={false} ticks={false} ariaLabel={en ? "Disk and ring transported by the flow" : "Disco y anillo transportados por el flujo"}>
            <VectorField f={(p) => FIELDS[field].f(p, 0)} step={0.5} scale={0.22} color="var(--viz-grid)" normalize />
            <Curve points={flows.bOut[k]} color={cB} width={1.25} opacity={0.6} dashed />
            <Curve points={flows.bIn[k]} color={cB} width={2.25} />
            <Curve points={flows.bDisk[k]} color={cA} width={2.25} />
            <Dots points={ringK} color={cB} r={3} />
            <Dots points={diskK} color={cA} r={3} />
          </Plot>
          <Legend
            items={[
              { label: en ? 'disk (class A) and boundary' : 'disco (clase A) y su borde', color: cA, kind: 'dot' },
              { label: en ? 'ring (class B) and inner boundary' : 'anillo (clase B) y su borde interior', color: cB, kind: 'dot' },
            ]}
          />
        </div>
      ) : (
        <div>
          <Plot x={[-3, 3]} y={[-2.3, 2.6]} height={narrow ? 340 : 420} grid={false} axes={false} ticks={false} ariaLabel={en ? "Disk and ring in three dimensions after augmented flow" : "Disco y anillo en tres dimensiones tras el flujo aumentado"}>
            <Polygon points={[proj(-2.2, -2.2, 0), proj(2.2, -2.2, 0), proj(2.2, 2.2, 0), proj(-2.2, 2.2, 0)]} fill={margin > 0 ? 'var(--viz-3)' : 'var(--ink-3)'} fillOpacity={margin > 0 ? 0.16 : 0.08} stroke={margin > 0 ? 'var(--viz-3)' : 'var(--ink-3)'} width={1.25} />
            <Segment from={proj(0, 0, 0)} to={proj(0, 0, 2.2)} color="var(--viz-axis)" width={1.25} />
            {ring3.map((p, i) => (
              <Segment key={`rs${i}`} from={proj(p[0], p[1], 0)} to={proj(p[0], p[1], p[2])} color={cB} width={0.75} opacity={0.35} />
            ))}
            {disk3.map((p, i) => (
              <Segment key={`ds${i}`} from={proj(p[0], p[1], 0)} to={proj(p[0], p[1], p[2])} color={cA} width={0.75} opacity={0.35} />
            ))}
            <Dots points={ring3.map((p) => proj(p[0], p[1], p[2]))} color={cB} r={3} />
            <Dots points={disk3.map((p) => proj(p[0], p[1], p[2]))} color={cA} r={3} />
            <PlotText at={proj(0, 0, 2.2)} offset={[14, 0]} anchor="start">
              a
            </PlotText>
            <PlotText at={proj(2.2, -2.2, 0)} offset={[0, 14]}>
              plano a = 0
            </PlotText>
          </Plot>
          <Legend
            items={[
              { label: en ? 'disk: $a\' = 0.55\\tanh(1.2\\,(1 - r^2)) > 0$' : 'disco: $a\' = 0.55\\tanh(1.2\\,(1 - r^2)) > 0$', color: cA, kind: 'dot' },
              { label: en ? 'ring: $a\' < 0$' : 'anillo: $a\' < 0$', color: cB, kind: 'dot' },
              { label: margin > 0 ? (en ? 'plane a = 0: separates classes' : 'plano a = 0: separa las clases') : (en ? 'plane a = 0: does not yet separate' : 'plano a = 0: aún no separa'), color: margin > 0 ? 'var(--viz-3)' : 'var(--ink-3)', kind: 'area' },
            ]}
          />
        </div>
      )}
    </Widget>
  );
}
