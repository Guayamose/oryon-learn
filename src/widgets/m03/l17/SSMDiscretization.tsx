import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Segment,
  Curve,
  FunctionGraph,
  Parametric,
  PointMark,
  Slider,
  Segmented,
  Toggle,
  Readout,
  Callout,
  Legend,
  RichText,
  LineChart,
  useNarrow,
  usePlot,
  rng,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { num, px, PlotText, zohReal } from './lib';

/*
  Interactivo 3 de m03-l17: discretizar un state space model.
  Pregunta: ¿qué recuerda un sistema lineal discretizado y cómo lo controla el paso Δ?
  Modo «Núcleo»: x' = Ax + Bu con polos ajustables (diagonal) se discretiza con retención de orden cero,
    Ā = e^{ΔA}, B̄ = A⁻¹(e^{ΔA} − I)B. Se ve el núcleo K_m = C Ā^m B̄ (normalizado por Δ, la media de la respuesta
    impulsional continua en cada paso) frente a la respuesta continua, los polos discretos en el plano z y,
    opcionalmente, el método bilineal.
  Modo «Selectividad»: un solo polo y una secuencia de entradas con una ficha clave entre ruido; con Δ fijo el
    sistema olvida la clave, con Δ dependiente de la entrada (como en Mamba) la conserva.
*/

type C = [number, number];
const cmul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cdiv = (a: C, b: C): C => {
  const d = b[0] * b[0] + b[1] * b[1] || 1e-300;
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
const cexp = (a: C): C => {
  const e = Math.exp(a[0]);
  return [e * Math.cos(a[1]), e * Math.sin(a[1])];
};
const cpow = (a: C, k: number): C => {
  const r = Math.hypot(a[0], a[1]);
  if (r < 1e-300) return [0, 0];
  const th = Math.atan2(a[1], a[0]);
  const m = r ** k;
  return [m * Math.cos(k * th), m * Math.sin(k * th)];
};

interface Mode {
  lam: C;
  w: number;
}

const T = 12;
const NTOK = 28;
const KEY = 4;

const log10 = (x: number) => Math.log10(x);

export default function SSMDiscretization({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [view, setView] = useState<'kernel' | 'select'>('kernel');
  const [kind, setKind] = useState<'real' | 'complex'>('real');
  const [s1, setS1] = useState(log10(0.3)); // log10 de la tasa de decaimiento del polo 1
  const [s2, setS2] = useState(log10(2));
  const [om, setOm] = useState(2.5);
  const [sd, setSd] = useState(log10(0.4)); // log10 Δ
  const [bil, setBil] = useState(false);
  // selectividad
  const [sdSig, setSdSig] = useState(log10(1));
  const [sdNoise, setSdNoise] = useState(log10(0.05));
  const [sLam, setSLam] = useState(log10(1));

  const a1 = 10 ** s1;
  const a2 = 10 ** s2;
  const dt = 10 ** sd;

  const modes: Mode[] = useMemo(
    () => (kind === 'real' ? [{ lam: [-a1, 0], w: 0.5 }, { lam: [-a2, 0], w: 0.5 }] : [{ lam: [-a1, om], w: 0.5 }, { lam: [-a1, -om], w: 0.5 }]),
    [kind, a1, a2, om],
  );

  const h = (t: number) => modes.reduce((s, m) => s + m.w * cexp([m.lam[0] * t, m.lam[1] * t])[0], 0);

  // núcleos discretos
  const K = useMemo(() => {
    const n = Math.max(1, Math.min(600, Math.floor(T / dt)));
    const zoh: Vec2[] = [];
    const bl: Vec2[] = [];
    const A_z = modes.map((m): C => cexp([m.lam[0] * dt, m.lam[1] * dt]));
    const B_z = modes.map((m, i): C => (kind === 'real' ? [zohReal(m.lam[0], dt)[1], 0] : cdiv([A_z[i][0] - 1, A_z[i][1]], m.lam)));
    const A_b = modes.map((m): C => cdiv([1 + (m.lam[0] * dt) / 2, (m.lam[1] * dt) / 2], [1 - (m.lam[0] * dt) / 2, -(m.lam[1] * dt) / 2]));
    const B_b = modes.map((m): C => cdiv([dt, 0], [1 - (m.lam[0] * dt) / 2, -(m.lam[1] * dt) / 2]));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) * dt;
      let z = 0;
      let b = 0;
      modes.forEach((m, i) => {
        z += m.w * cmul(cpow(A_z[i], k), B_z[i])[0];
        b += m.w * cmul(cpow(A_b[i], k), B_b[i])[0];
      });
      zoh.push([t, z / dt]);
      bl.push([t, b / dt]);
    }
    return { zoh, bl, A_z, A_b, B_z };
  }, [modes, dt, kind]);

  const yLo = kind === 'real' && !bil ? -0.15 : Math.min(-0.3, Math.floor(Math.min(0, ...K.zoh.map((p) => p[1]), ...(bil ? K.bl.map((p) => p[1]) : [])) * 5 - 1) / 5);
  const aSlow = kind === 'real' ? Math.min(a1, a2) : a1;
  const memSteps = 1 / (dt * aSlow);
  const stems = K.zoh.length <= 90;

  /* ---------------- selectividad ---------------- */
  const tokens = useMemo(() => {
    const r = rng(11).uniform;
    return Array.from({ length: NTOK }, (_, k) => (k === KEY ? 1 : (r() < 0.5 ? -1 : 1) * (0.3 + 0.5 * r())));
  }, []);
  const lamS = -(10 ** sLam);
  const dSig = 10 ** sdSig;
  const dNoise = 10 ** sdNoise;
  const sel = useMemo(() => {
    const run = (dts: number[]) => {
      let x = 0;
      let xk = 0; // aporte de la clave
      const traj: [number, number][] = [[0, 0]];
      for (let k = 0; k < NTOK; k++) {
        const [a, b] = zohReal(lamS, dts[k]);
        x = a * x + b * tokens[k];
        xk = a * xk + (k === KEY ? b * tokens[k] : 0);
        traj.push([k + 1, x]);
      }
      return { traj, x, xk, xn: x - xk };
    };
    const fixed = run(Array(NTOK).fill(dSig));
    const selective = run(tokens.map((_, k) => (k === KEY ? dSig : dNoise)));
    return { fixed, selective };
  }, [lamS, dSig, dNoise, tokens]);
  const snr = (r: { xk: number; xn: number }) => (Math.abs(r.xn) < 1e-12 ? Infinity : Math.abs(r.xk / r.xn));
  const fmtSnr = (v: number) => (v === Infinity ? '∞' : v >= 100 ? num(v, 0) : v >= 10 ? num(v, 1) : num(v, 2));

  const reset = () => {
    setView('kernel');
    setKind('real');
    setS1(log10(0.3));
    setS2(log10(2));
    setOm(2.5);
    setSd(log10(0.4));
    setBil(false);
    setSdSig(log10(1));
    setSdNoise(log10(0.05));
    setSLam(log10(1));
  };

  const dFmt = (v: number) => num(10 ** v, 2);

  const controls =
    view === 'kernel' ? (
      <>
        <Segmented label={en ? "View" : "Vista"} value={view} onChange={setView} options={[{ value: 'kernel', label: en ? 'Kernel' : 'Núcleo' }, { value: 'select', label: en ? 'Selectivity' : 'Selectividad' }]} />
        <Segmented
          label={en ? "Poles" : "Polos"}
          value={kind}
          onChange={setKind}
          options={[{ value: 'real', label: en ? 'Two real' : 'Dos reales' }, { value: 'complex', label: en ? 'Complex pair' : 'Par complejo' }]}
        />
        {kind === 'real' ? (
          <>
            <Slider label={en ? "Pole $\\lambda_1 = -a_1$" : "Polo $\\lambda_1 = -a_1$"} value={s1} min={log10(0.05)} max={log10(5)} step={0.01} onChange={setS1} format={(v) => `−${dFmt(v)}`} color={ROLE.e1} />
            <Slider label={en ? "Pole $\\lambda_2 = -a_2$" : "Polo $\\lambda_2 = -a_2$"} value={s2} min={log10(0.05)} max={log10(5)} step={0.01} onChange={setS2} format={(v) => `−${dFmt(v)}`} color={ROLE.e2} />
          </>
        ) : (
          <>
            <Slider label={en ? "Decay $a$ ($\\lambda = -a \\pm i\\omega$)" : "Decaimiento $a$ ($\\lambda = -a \\pm i\\omega$)"} value={s1} min={log10(0.05)} max={log10(5)} step={0.01} onChange={setS1} format={dFmt} color={ROLE.e1} />
            <Slider label={en ? "Frequency $\\omega$" : "Frecuencia $\\omega$"} value={om} min={0.2} max={6} step={0.05} onChange={setOm} format={(v) => num(v, 2)} color={ROLE.e2} />
          </>
        )}
        <Slider label={en ? "Step $\\Delta$" : "Paso $\\Delta$"} value={sd} min={log10(0.05)} max={log10(3)} step={0.01} onChange={setSd} format={dFmt} color={ROLE.w} />
        <Toggle label={en ? "Compare with the bilinear method" : "Comparar con el método bilineal"} checked={bil} onChange={setBil} />
      </>
    ) : (
      <>
        <Segmented label={en ? "View" : "Vista"} value={view} onChange={setView} options={[{ value: 'kernel', label: en ? 'Kernel' : 'Núcleo' }, { value: 'select', label: en ? 'Selectivity' : 'Selectividad' }]} />
        <Slider label={en ? "Pole $\\lambda = -a$" : "Polo $\\lambda = -a$"} value={sLam} min={log10(0.1)} max={log10(3)} step={0.01} onChange={setSLam} format={(v) => `−${dFmt(v)}`} color={ROLE.e1} />
        <Slider label={en ? "$\\Delta$ at the key token" : "$\\Delta$ en la ficha clave"} value={sdSig} min={log10(0.1)} max={log10(3)} step={0.01} onChange={setSdSig} format={dFmt} color={ROLE.w} />
        <Slider label={en ? "$\\Delta$ in the noise (selective)" : "$\\Delta$ en el ruido (selectivo)"} value={sdNoise} min={log10(0.01)} max={log10(3)} step={0.01} onChange={setSdNoise} format={dFmt} color={ROLE.v} />
      </>
    );

  const readouts =
    view === 'kernel' ? (
      <>
        <Readout label={en ? "$\\abs{\\bar a} = e^{-\\Delta a}$ (slow pole)" : "$\\abs{\\bar a} = e^{-\\Delta a}$ (polo lento)"} value={num(Math.exp(-dt * aSlow), 4)} />
        <Readout label={en ? "Memory in steps $1/(\\Delta a)$" : "Memoria en pasos $1/(\\Delta a)$"} value={num(memSteps, 1)} emphasis />
        <Readout label={en ? "Memory in time $1/a$" : "Memoria en tiempo $1/a$"} value={num(1 / aSlow, 1)} />
        <Readout label={en ? "Steps in window $[0, 12]$" : "Pasos en la ventana $[0, 12]$"} value={String(Math.floor(T / dt))} />
        {bil && kind === 'real' && K.A_b.some((z) => z[0] < 0) && (
          <Callout tone="warn">
            <RichText text={en ? "With $\\Delta\\abs{\\lambda} > 2$ the bilinear method yields a negative discrete pole: that mode’s kernel contribution alternates sign, unlike continuous dynamics. Increase both poles to see it in the total kernel." : "Con $\\Delta\\abs{\\lambda} > 2$ el bilineal da un polo discreto negativo: la contribución de ese modo al núcleo alterna de signo, cosa que la dinámica continua no hace. Sube los dos polos para verlo en el núcleo total."} />
          </Callout>
        )}
        {memSteps < 1.5 && (
          <Callout tone="info">
            <RichText text={en ? "Memory under two steps: $\\Delta$ is so large that each token erases almost everything before it." : "Memoria de menos de dos pasos: $\\Delta$ es tan grande que cada token borra casi todo lo anterior."} />
          </Callout>
        )}
      </>
    ) : (
      <>
        <Readout label={en ? "Surviving key, fixed $\\Delta$" : "Clave que sobrevive, $\\Delta$ fijo"} value={num(sel.fixed.xk, 4)} />
        <Readout label={en ? "Surviving key, selective" : "Clave que sobrevive, selectivo"} value={num(sel.selective.xk, 4)} emphasis />
        <Readout label={en ? "Signal / noise, fixed $\\Delta$" : "Señal / ruido, $\\Delta$ fijo"} value={fmtSnr(snr(sel.fixed))} />
        <Readout label={en ? "Signal / noise, selective" : "Señal / ruido, selectivo"} value={fmtSnr(snr(sel.selective))} emphasis />
        <Callout tone="info">
          <RichText text={en ? "Small $\\Delta$ at a token makes $\\bar a \\approx 1$ and $\\bar b \\approx 0$: the state is preserved and little input enters." : "$\\Delta$ pequeño en un token hace $\\bar a \\approx 1$ y $\\bar b \\approx 0$: el estado se conserva y la entrada casi no entra."} />
        </Callout>
      </>
    );

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={
        view === 'kernel'
          ? (en ? 'Lower $\\Delta$: discrete points approach the continuous curve. Increase it: memory measured in steps shortens.' : 'Baja $\\Delta$: los puntos discretos se pegan a la curva continua. Súbelo: la memoria, medida en pasos, se acorta.')
          : (en ? 'With the same pole, input-dependent $\\Delta$ preserves the key token among noise.' : 'Con el mismo polo, $\\Delta$ dependiente de la entrada conserva la ficha clave entre el ruido.')
      }
      controls={controls}
      readouts={readouts}
    >
      {view === 'kernel' ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.3fr) minmax(0, 0.9fr)', gap: '0.75rem', alignItems: 'start' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
                <RichText text={en ? "Impulse response: continuous versus discrete" : "Respuesta a un impulso: continua frente a discreta"} />
              </div>
              <Plot x={[0, T]} y={[yLo, 1.2]} equal={false} height={narrow ? 250 : 320} grid="major" xStep={2} yStep={0.5} ticks ariaLabel={en ? "Continuous impulse response and discrete kernel" : "Respuesta impulsional continua y núcleo discreto"} margin={{ left: 34, bottom: 22, top: 8, right: 12 }}>
                <Segment from={[0, 0]} to={[T, 0]} color="var(--viz-axis)" width={1.25} />
                {bil && (stems ? K.bl.map(([t, v], i) => <Dot key={`b${i}`} at={[t, v]} color={ROLE.u} hollow />) : <Curve points={K.bl} color={ROLE.u} width={1.5} dashed />)}
                {stems ? <Stems pts={K.zoh} color={ROLE.w} /> : <Curve points={K.zoh} color={ROLE.w} width={2} />}
                <FunctionGraph f={h} domain={[0, T]} color="var(--ink-2)" width={2} samples={500} />
                <PlotText at={[T - 0.15, 1.08]} anchor="end" style={{ fontSize: 11 }}>t (tiempo continuo)</PlotText>
              </Plot>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
                <RichText text={bil ? (en ? 'Discrete poles in the $z$ plane (filled: ZOH; hollow: bilinear)' : 'Polos discretos en el plano $z$ (llenos: ZOH; huecos: bilineal)') : (en ? 'Discrete poles $e^{\\Delta\\lambda}$ in the $z$ plane' : 'Polos discretos $e^{\\Delta\\lambda}$ en el plano $z$')} />
              </div>
              <Plot x={[-1.35, 1.35]} y={[-1.35, 1.35]} height={narrow ? 250 : 260} grid={false} ticks={false} ariaLabel={en ? "Discrete poles in the z-plane with the unit circle" : "Polos discretos en el plano z con la circunferencia unidad"}>
                <Segment from={[-1.35, 0]} to={[1.35, 0]} color="var(--viz-axis)" width={1} />
                <Segment from={[0, -1.35]} to={[0, 1.35]} color="var(--viz-axis)" width={1} />
                <Parametric f={(t) => [Math.cos(t), Math.sin(t)]} t={[0, 2 * Math.PI]} color="var(--ink-3)" width={1.5} dashed />
                {bil && K.A_b.map((z, i) => <PointMark key={`pb${i}`} at={[z[0], z[1]]} color={kind === 'real' && i === 1 ? ROLE.e2 : ROLE.e1} r={7} hollow />)}
                {K.A_z.map((z, i) => <PointMark key={`pz${i}`} at={[z[0], z[1]]} color={kind === 'real' && i === 1 ? ROLE.e2 : ROLE.e1} r={5.5} />)}
                <PlotText at={[-1.3, -1.2]} anchor="start" style={{ fontSize: 11 }}>|z| = 1</PlotText>
              </Plot>
            </div>
          </div>
          <div style={{ marginTop: '0.4rem' }}>
            <Legend
              items={[
                { label: en ? 'continuous response $h(t) = C e^{tA} B$' : 'respuesta continua $h(t) = C e^{tA} B$', color: 'var(--ink-2)', kind: 'line' },
                { label: en ? 'exact discrete (zero-order hold), $K_m / \\Delta$' : 'discreta exacta (retención de orden cero), $K_m / \\Delta$', color: ROLE.w, kind: 'dot' },
                ...(bil ? [{ label: en ? 'bilinear discrete, $K_m / \\Delta$ (hollow circles)' : 'discreta bilineal, $K_m / \\Delta$ (círculos huecos)', color: ROLE.u, kind: stems ? ('dot' as const) : ('dash' as const) }] : []),
              ]}
            />
          </div>
        </>
      ) : (
        <>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
            <RichText text={en ? "Input sequence: one key token (the fifth) among noise" : "Secuencia de entrada: una ficha clave (la quinta) entre ruido"} />
          </div>
          <Plot x={[0, NTOK + 1]} y={[-1.25, 1.25]} equal={false} height={narrow ? 130 : 150} grid={false} axes={false} ticks={false} margin={{ left: 10, bottom: 18, top: 6, right: 10 }} ariaLabel={en ? "Input sequence with one key token" : "Secuencia de entradas con una ficha clave"}>
            <Segment from={[0, 0]} to={[NTOK + 1, 0]} color="var(--viz-axis)" width={1} />
            {tokens.map((u, k) => (
              <g key={k}>
                <Segment from={[k + 1, 0]} to={[k + 1, u]} color={k === KEY ? ROLE.w : 'var(--ink-3)'} width={k === KEY ? 3 : 2} />
                <Dot at={[k + 1, u]} color={k === KEY ? ROLE.w : 'var(--ink-3)'} />
              </g>
            ))}
            <PlotText at={[KEY + 1.6, 1.1]} anchor="start" style={{ fontSize: 11 }}>clave</PlotText>
          </Plot>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.35rem 0 0.1rem 0.25rem' }}>
            <RichText text={en ? "State $x_k$ of the discretized system" : "Estado $x_k$ del sistema discretizado"} />
          </div>
          <LineChart
            height={narrow ? 210 : 240}
            series={[
              { name: en ? 'fixed $\\Delta$ (same for all tokens)' : '$\\Delta$ fijo (igual en todos los tokens)', points: sel.fixed.traj, color: 'var(--ink-3)', dashed: true },
              { name: en ? 'selective $\\Delta$ (small in noise)' : '$\\Delta$ selectivo (pequeño en el ruido)', points: sel.selective.traj, color: ROLE.w },
            ]}
            x={{ label: en ? 'step k' : 'paso k', domain: [0, NTOK] }}
            y={{ label: en ? 'state xₖ' : 'estado xₖ' }}
            marker={KEY + 1}
          />
        </>
      )}
    </Widget>
  );
}

/** Punto pequeño en coordenadas matemáticas con redondeo de píxeles. */
function Dot({ at, color, hollow = false }: { at: Vec2; color: string; hollow?: boolean }) {
  const { sx, sy } = usePlot();
  return <circle cx={px(sx(at[0]))} cy={px(sy(at[1]))} r={hollow ? 3.6 : 3.4} fill={hollow ? 'var(--viz-surface)' : color} stroke={color} strokeWidth={1.5} />;
}

function Stems({ pts, color }: { pts: Vec2[]; color: string }) {
  return (
    <g>
      {pts.map(([t, v], i) => (
        <g key={i}>
          <Segment from={[t, 0]} to={[t, v]} color={color} width={1.5} opacity={0.55} />
          <Dot at={[t, v]} color={color} />
        </g>
      ))}
    </g>
  );
}
