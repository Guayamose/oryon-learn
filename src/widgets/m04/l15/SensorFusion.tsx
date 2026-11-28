import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Segment, PointMark, Select, Segmented, Toggle, Button, Readout, LiveTex, Legend, RichText, clamp, rng, texNum, type Vec2 } from '@/widgets/kit';
import { Region2, Path2, PlotText, useNarrow, num, sciTex, chol2, ellipsePoints, bmat2, mdet, minv2, mapply, type M2 } from './lib';

/*
  Interactivo 3 de m04-l15: fusión de sensores.
  Pregunta: ¿cómo se combina una creencia previa gaussiana sobre una posición con mediciones lineales ruidosas?
  Cada sensor k mide y_k = h_kᵀx + ruido N(0, σ_k²): una proyección de la posición real. Su verosimilitud es una
  franja perpendicular a h_k (anchura ±2σ_k). El lector arrastra la posición real y la punta de la flecha de cada
  sensor (dirección h_k y longitud 2σ_k).
  Descubre: el posterior es la previa multiplicada por las franjas; en precisión, cada sensor suma h hᵀ/σ²;
  un sensor de x con previa redonda solo reduce la incertidumbre en x, pero con previa correlada también en y;
  la actualización secuencial (un sensor tras otro) coincide con la conjunta hasta el redondeo.
*/

const SENS_COLORS = ['var(--viz-2)', 'var(--viz-3)', 'var(--viz-4)'];
const POST = 'var(--viz-5)';
const PRIOR = 'var(--ink-2)';
const XL = 4.2;
const YL = 3.2;

interface Sensor {
  on: boolean;
  theta: number;
  sigma: number;
}
const M0: Vec2 = [-0.4, -0.2];
const PRIORS: Record<'round' | 'corr', M2> = {
  round: [1.2, 0, 0, 1.2],
  corr: [1.5, 0.9, 0.9, 1.0],
};
const deg = (d: number) => (d * Math.PI) / 180;
const PRESETS: Record<string, { label: string; prior: 'round' | 'corr'; sensors: Sensor[] }> = {
  xround: {
    label: 'Solo mide x₁, previa redonda',
    prior: 'round',
    sensors: [
      { on: true, theta: 0, sigma: 0.3 },
      { on: false, theta: deg(90), sigma: 0.5 },
      { on: false, theta: deg(40), sigma: 0.45 },
    ],
  },
  xcorr: {
    label: 'Solo mide x₁, previa correlada',
    prior: 'corr',
    sensors: [
      { on: true, theta: 0, sigma: 0.3 },
      { on: false, theta: deg(90), sigma: 0.5 },
      { on: false, theta: deg(40), sigma: 0.45 },
    ],
  },
  ortho: {
    label: 'Dos sensores ortogonales',
    prior: 'corr',
    sensors: [
      { on: true, theta: 0, sigma: 0.45 },
      { on: true, theta: deg(90), sigma: 0.45 },
      { on: false, theta: deg(40), sigma: 0.45 },
    ],
  },
  nearpar: {
    label: 'Dos sensores casi paralelos',
    prior: 'round',
    sensors: [
      { on: true, theta: deg(15), sigma: 0.25 },
      { on: true, theta: deg(32), sigma: 0.25 },
      { on: false, theta: deg(40), sigma: 0.45 },
    ],
  },
  three: {
    label: 'Tres sensores',
    prior: 'corr',
    sensors: [
      { on: true, theta: 0, sigma: 0.4 },
      { on: true, theta: deg(90), sigma: 0.6 },
      { on: true, theta: deg(135), sigma: 0.35 },
    ],
  },
};

type Upd = { m: Vec2; P: M2 };

/** Actualización escalar en forma de momentos con la forma de Joseph. */
function updateMoment({ m, P }: Upd, h: Vec2, r: number, y: number): Upd {
  const Ph: Vec2 = [P[0] * h[0] + P[1] * h[1], P[2] * h[0] + P[3] * h[1]];
  const s = h[0] * Ph[0] + h[1] * Ph[1] + r;
  const K: Vec2 = [Ph[0] / s, Ph[1] / s];
  const innov = y - (h[0] * m[0] + h[1] * m[1]);
  const A: M2 = [1 - K[0] * h[0], -K[0] * h[1], -K[1] * h[0], 1 - K[1] * h[1]];
  const AP: M2 = [A[0] * P[0] + A[1] * P[2], A[0] * P[1] + A[1] * P[3], A[2] * P[0] + A[3] * P[2], A[2] * P[1] + A[3] * P[3]];
  const APAt: M2 = [AP[0] * A[0] + AP[1] * A[1], AP[0] * A[2] + AP[1] * A[3], AP[2] * A[0] + AP[3] * A[1], AP[2] * A[2] + AP[3] * A[3]];
  const Pn: M2 = [APAt[0] + r * K[0] * K[0], APAt[1] + r * K[0] * K[1], APAt[2] + r * K[1] * K[0], APAt[3] + r * K[1] * K[1]];
  return { m: [m[0] + K[0] * innov, m[1] + K[1] * innov], P: Pn };
}

export default function SensorFusion({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [preset, setPreset] = useState('xround');
  const [prior, setPrior] = useState<'round' | 'corr'>('round');
  const [sensors, setSensors] = useState<Sensor[]>(PRESETS.xround.sensors);
  const [truth, setTruth] = useState<Vec2>([1.1, 0.8]);
  const [seed, setSeed] = useState(0);
  const [showSeq, setShowSeq] = useState(false);

  const noise = useMemo(() => {
    if (seed === 0) return [0.55, -0.7, 0.35];
    const g = rng(1000 + seed);
    return [g.normal(), g.normal(), g.normal()];
  }, [seed]);

  const P0 = PRIORS[prior];
  const hs = sensors.map((s) => [Math.cos(s.theta), Math.sin(s.theta)] as Vec2);
  const ys = sensors.map((s, k) => hs[k][0] * truth[0] + hs[k][1] * truth[1] + s.sigma * noise[k]);
  const active = sensors.map((s, k) => k).filter((k) => sensors[k].on);

  // secuencial, forma de momentos
  const steps: Upd[] = [{ m: M0, P: P0 }];
  active.forEach((k) => steps.push(updateMoment(steps[steps.length - 1], hs[k], sensors[k].sigma ** 2, ys[k])));
  const post = steps[steps.length - 1];

  // conjunta, forma de información
  const L0 = minv2(P0);
  const info: M2 = [0, 0, 0, 0];
  const eta: Vec2 = [L0[0] * M0[0] + L0[1] * M0[1], L0[2] * M0[0] + L0[3] * M0[1]];
  active.forEach((k) => {
    const r = sensors[k].sigma ** 2;
    const h = hs[k];
    info[0] += (h[0] * h[0]) / r;
    info[1] += (h[0] * h[1]) / r;
    info[2] += (h[1] * h[0]) / r;
    info[3] += (h[1] * h[1]) / r;
    eta[0] += (h[0] * ys[k]) / r;
    eta[1] += (h[1] * ys[k]) / r;
  });
  const Lpost: M2 = [L0[0] + info[0], L0[1] + info[1], L0[2] + info[2], L0[3] + info[3]];
  const Pb = minv2(Lpost);
  const mb = mapply(Pb, eta);
  const diff = Math.max(...post.P.map((v, i) => Math.abs(v - Pb[i])), Math.abs(post.m[0] - mb[0]), Math.abs(post.m[1] - mb[1]));

  const C0 = chol2(P0);
  const Cp = chol2(post.P);
  const areaRatio = Math.sqrt(mdet(post.P) / mdet(P0));

  const load = (p: string) => {
    setPreset(p);
    setPrior(PRESETS[p].prior);
    setSensors(PRESETS[p].sensors.map((s) => ({ ...s })));
  };
  const setSensor = (k: number, patch: Partial<Sensor>) => {
    setSensors((old) => old.map((s, i) => (i === k ? { ...s, ...patch } : s)));
    setPreset('custom');
  };

  const strip = (k: number): Vec2[] => {
    const h = hs[k];
    const t: Vec2 = [-h[1], h[0]];
    const c: Vec2 = [ys[k] * h[0], ys[k] * h[1]];
    const w = 2 * sensors[k].sigma;
    const Lg = 14;
    return [
      [c[0] + w * h[0] + Lg * t[0], c[1] + w * h[1] + Lg * t[1]],
      [c[0] + w * h[0] - Lg * t[0], c[1] + w * h[1] - Lg * t[1]],
      [c[0] - w * h[0] - Lg * t[0], c[1] - w * h[1] - Lg * t[1]],
      [c[0] - w * h[0] + Lg * t[0], c[1] - w * h[1] + Lg * t[1]],
    ];
  };
  const centerLine = (k: number): Vec2[] => {
    const h = hs[k];
    const c: Vec2 = [ys[k] * h[0], ys[k] * h[1]];
    return [
      [c[0] - 14 * h[1], c[1] + 14 * h[0]],
      [c[0] + 14 * h[1], c[1] - 14 * h[0]],
    ];
  };

  return (
    <Widget locale={localeOverride}
      layout={narrow ? 'bottom' : 'side'}
      onReset={() => {
        load('xround');
        setTruth([1.1, 0.8]);
        setSeed(0);
        setShowSeq(false);
      }}
      hint={en ? "Drag each arrow's tip: its direction is what the sensor measures and its length is $2\\sigma$ of its noise. Also drag the true position (the point where arrows originate)." : "Arrastra la punta de cada flecha: su dirección es lo que mide el sensor y su longitud, $2\\sigma$ de su ruido. Arrastra también la posición real (el punto del que salen las flechas)."}
      controls={
        <>
          <Select label={en ? "Scenario" : "Escenario"} value={preset} options={[...Object.entries(PRESETS).map(([v, p]) => ({ value: v, label: en ? ({ xround: "Only x₁ measured, round prior", xcorr: "Only x₁ measured, correlated prior", ortho: "Two orthogonal sensors", nearpar: "Two nearly parallel sensors", three: "Three sensors" } as Record<string, string>)[v] : p.label })), ...(preset === 'custom' ? [{ value: 'custom', label: (en ? "Custom" : 'Personalizado') }] : [])]} onChange={(v) => PRESETS[v] && load(v)} />
          <Segmented
            label={en ? "Prior" : "Previa"}
            value={prior}
            options={[
              { value: 'round', label: (en ? "Round" : 'Redonda') },
              { value: 'corr', label: (en ? "Correlated" : 'Correlada') },
            ]}
            onChange={(v) => {
              setPrior(v);
              setPreset('custom');
            }}
          />
          {sensors.map((s, k) => (
            <Toggle key={k} label={`Sensor ${k + 1}`} checked={s.on} onChange={(v) => setSensor(k, { on: v })} />
          ))}
          <Toggle label={en ? "Sequential steps" : "Pasos secuenciales"} checked={showSeq} onChange={setShowSeq} />
          <Button onClick={() => setSeed((v) => v + 1)}>{en ? "New measurements" : "Nuevas mediciones"}</Button>
        </>
      }
      readouts={
        <>
          <LiveTex tex={String.raw`\mat{P}_{\text{post}} = ${bmat2(post.P, 2)}`} />
          <Readout label="$\Var(x_1)$" value={`${num(P0[0], 2)} → ${num(post.P[0], 3)}`} color="var(--viz-2)" />
          <Readout label="$\Var(x_2)$" value={`${num(P0[3], 2)} → ${num(post.P[3], 3)}`} color="var(--viz-3)" />
          <Readout label={en ? "Posterior / prior area" : "Área posterior / previa"} value={num(areaRatio, 3)} />
          <LiveTex tex={String.raw`\textstyle\sum_k \vb{h}_k\vb{h}_k^{\mathsf{T}}/\sigma_k^2 = ${bmat2(info, 2)}`} />
          <Readout label={en ? "Sequential − joint, max $|\\Delta|$" : "Secuencial − conjunta, máx $|\\Delta|$"} value={diff === 0 ? '0' : sciTex(diff)} tex emphasis />
        </>
      }
    >
      <Plot x={[-XL, XL]} y={[-YL, YL]} height={narrow ? 300 : 380} grid="major" xStep={1} yStep={1} ticks={false} ariaLabel={en ? "Prior ellipse, sensor likelihood bands and posterior ellipse" : "Elipse previa, franjas de verosimilitud de los sensores y elipse posterior"}>
        {active.map((k) => (
          <g key={`s${k}`}>
            <Region2 points={strip(k)} fill={SENS_COLORS[k]} fillOpacity={0.13} />
            <Path2 points={centerLine(k)} color={SENS_COLORS[k]} width={1.25} dashed opacity={0.85} />
          </g>
        ))}
        <Region2 points={ellipsePoints(C0, 2, 96, M0)} fill={PRIOR} fillOpacity={0.06} stroke={PRIOR} width={1.5} dashed />
        <Region2 points={ellipsePoints(C0, 1, 96, M0)} fill="none" stroke={PRIOR} width={1} dashed />
        {showSeq &&
          steps.slice(1, -1).map((st, i) => <Region2 key={`q${i}`} points={ellipsePoints(chol2(st.P), 2, 96, st.m)} fill="none" stroke="var(--viz-7)" width={1.5} dashed />)}
        <Region2 points={ellipsePoints(Cp, 2, 96, post.m)} fill={POST} fillOpacity={0.16} stroke={POST} width={2.25} />
        <Region2 points={ellipsePoints(Cp, 1, 96, post.m)} fill={POST} fillOpacity={0.12} stroke={POST} width={1.25} />
        <PointMark at={M0} color={PRIOR} r={4} hollow />
        <PointMark at={post.m} color={POST} r={4.5} />
        {sensors.map((s, k) => {
          const tip: Vec2 = [truth[0] + 2 * s.sigma * hs[k][0], truth[1] + 2 * s.sigma * hs[k][1]];
          return (
            <g key={`a${k}`} opacity={s.on ? 1 : 0.35}>
              <Segment from={truth} to={tip} color={SENS_COLORS[k]} width={2.5} />
              <PlotText at={tip} offset={[12 * hs[k][0], -12 * hs[k][1]]} style={{ fill: SENS_COLORS[k], fontSize: 11 }}>
                {`S${k + 1}`}
              </PlotText>
              <Draggable
                value={tip}
                onChange={(p) => {
                  const v: Vec2 = [p[0] - truth[0], p[1] - truth[1]];
                  setSensor(k, { theta: Math.atan2(v[1], v[0]), sigma: clamp(Math.hypot(v[0], v[1]) / 2, 0.08, 1.2) });
                }}
                color={SENS_COLORS[k]}
                r={5.5}
                name={`sensor ${k + 1}: ${en ? "direction and noise" : "dirección y ruido"}`}
              />
            </g>
          );
        })}
        <Draggable value={truth} onChange={(p) => setTruth([clamp(p[0], -XL + 0.3, XL - 0.3), clamp(p[1], -YL + 0.3, YL - 0.3)])} color="var(--ink)" r={6} name={en ? "true position" : "posición real"} />
      </Plot>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: (en ? "prior (radii 1 and 2)" : 'previa (radios 1 y 2)'), color: PRIOR, kind: 'dash' },
            { label: (en ? "±2σ band of each measurement" : 'franja ±2σ de cada medición'), color: SENS_COLORS[0], kind: 'area' },
            { label: (en ? "posterior" : 'posterior'), color: POST, kind: 'area' },
            ...(showSeq ? [{ label: (en ? "intermediate posteriors" : 'posteriores intermedios'), color: 'var(--viz-7)', kind: 'dash' as const }] : []),
          ]}
        />
      </div>
      <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.74rem', color: 'var(--ink-3)', marginTop: '0.2rem' }}>
        <RichText text={`${en ? "Measurements" : "Mediciones"}: ${active.length ? active.map((k) => `$y_${k + 1} = ${texNum(ys[k], 2)}$`).join(', ') : (en ? 'none (the posterior is the prior)' : 'ninguna (el posterior es la previa)')}.`} />
      </div>
    </Widget>
  );
}
