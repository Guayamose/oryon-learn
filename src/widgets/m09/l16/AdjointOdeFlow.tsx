import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, PointMark, Select, Slider, Segmented, Readout, LiveTex, Callout, RichText, ControlGroup, Legend, Player, useStepper, useNarrow, num, VIZ, type Vec2 } from '@/widgets/kit';
import { ODES, forward, discreteAdjoint, continuousAdjoint, fdProgram, type OdeKey } from './lib';

/*
  Interactivo 3 de m09-l16: el adjunto viaja hacia atrás.
  Pregunta: ¿qué falla cuando el adjunto continuo reconstruye el estado integrando la EDO hacia atrás, y por qué el
  adjunto discreto da siempre el gradiente exacto del programa?
  Arriba, la trayectoria z(t) calculada hacia delante con RK4 (trazo continuo) y, en modo «reconstruida», el estado que
  el adjunto continuo obtiene integrando z' = f hacia atrás (discontinuo). Abajo, el adjunto a(t) = ∂L/∂z(t) del modo
  elegido y, en gris, el adjunto discreto. El reproductor recorre la pasada hacia atrás de T a 0. Todo se calcula en
  vivo con los modelos de lib.ts; L = ½‖z(T) − z̄‖².
*/

type Mode = 'disc' | 'stored' | 'rec';
const COLS = [VIZ(1), VIZ(2), VIZ(7)];

/** separa una polilínea en tramos finitos y dentro de una ventana vertical */
function segments(pts: Vec2[], lo: number, hi: number) {
  const out: Vec2[][] = [];
  let cur: Vec2[] = [];
  for (const p of pts) {
    if (Number.isFinite(p[1]) && p[1] >= lo && p[1] <= hi) cur.push(p);
    else {
      if (cur.length > 1) out.push(cur);
      cur = [];
    }
  }
  if (cur.length > 1) out.push(cur);
  return out;
}
const range = (vals: number[]) => {
  let lo = Infinity, hi = -Infinity;
  for (const v of vals) if (Number.isFinite(v)) {
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  const pad = 0.08 * (hi - lo || 1);
  return [lo - pad, hi + pad] as [number, number];
};

export default function AdjointOdeFlow() {
  const narrow = useNarrow();
  const [key, setKey] = useState<OdeKey>('rigido');
  const o = ODES[key];
  const [N, setN] = useState(o.Ndefault);
  const [T, setT] = useState(o.T);
  const [mode, setMode] = useState<Mode>('rec');

  const data = useMemo(() => {
    const zs = forward(o, o.theta, T, N);
    const disc = discreteAdjoint(o, o.theta, T, N);
    const rec = continuousAdjoint(o, o.theta, T, N, false);
    const sto = continuousAdjoint(o, o.theta, T, N, true);
    const fd = fdProgram(o, o.theta, T, N);
    return { zs, disc, rec, sto, fd };
  }, [key, N, T]); // eslint-disable-line react-hooks/exhaustive-deps

  const stepper = useStepper(N + 1, { interval: Math.max(12, Math.round(4000 / N)), startAtEnd: true });
  const nStop = N - Math.min(stepper.step, N); // la pasada hacia atrás ha llegado al índice nStop
  const h = T / N;
  const t = (n: number) => n * h;

  const zr = useMemo(() => range(data.zs.flat()), [data]);
  const ar = useMemo(() => range(data.disc.as.flat()), [data]);
  const span = zr[1] - zr[0];
  const zWin: [number, number] = [zr[0] - 0.6 * span, zr[1] + 0.6 * span];
  const aSpan = ar[1] - ar[0];
  const aWin: [number, number] = [ar[0] - 0.6 * aSpan, ar[1] + 0.6 * aSpan];

  const sel = mode === 'disc' ? data.disc : mode === 'stored' ? data.sto : data.rec;
  const g = sel.g;
  const gDisc = data.disc.g;
  const relErr = (x: number) => Math.abs(x - gDisc) / Math.max(1e-300, Math.abs(gDisc));
  let recErr = 0;
  for (let n = nStop; n <= N; n++) {
    const d = Math.hypot(...data.rec.zr[n].map((v, i) => v - data.zs[n][i]));
    recErr = Number.isFinite(d) ? Math.max(recErr, d) : Infinity;
  }

  const setSystem = (k: OdeKey) => {
    setKey(k);
    setN(ODES[k].Ndefault);
    setT(ODES[k].T);
    stepper.setPlaying(false);
    stepper.setStep(ODES[k].Ndefault);
  };

  const idx = Array.from({ length: N - nStop + 1 }, (_, i) => nStop + i);
  const ph = narrow ? 170 : 200;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setSystem('rigido');
        setMode('rec');
      }}
      hint="Elige el sistema y el modo, y reproduce la pasada hacia atrás. Compara los gradientes de las lecturas: el discreto coincide con las diferencias del programa; el continuo, solo si el estado reconstruido sigue a la trayectoria."
      controls={
        <>
          <ControlGroup title="Sistema">
            <Select label="EDO" value={key} options={(Object.keys(ODES) as OdeKey[]).map((k) => ({ value: k, label: ODES[k].label }))} onChange={setSystem} />
            <Slider
              label={`pasos de RK4 $N$ ($h = ${num(h, 4)}$)`}
              value={N}
              min={o.Nrange[0]}
              max={o.Nrange[1]}
              step={10}
              onChange={(v) => {
                setN(v);
                stepper.setPlaying(false);
                stepper.setStep(v);
              }}
              format={(x) => String(x)}
            />
            {key === 'lorenz' && <Slider label="horizonte $T$" value={T} min={0.25} max={3} step={0.25} onChange={setT} />}
          </ControlGroup>
          <ControlGroup title="Gradiente">
            <Segmented
              value={mode}
              onChange={setMode}
              options={[
                { value: 'rec', label: 'continuo, z reconstruida' },
                { value: 'stored', label: 'continuo, z guardada' },
                { value: 'disc', label: 'discreto' },
              ]}
            />
          </ControlGroup>
          <Player stepper={stepper} label={(s) => `t = ${num(t(N - Math.min(s, N)), 2)}`} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={o.tex} />
          <LiveTex tex={o.thetaTex} caption="el parámetro respecto al que se deriva" />
          <Readout label="$dL/d\theta$ adjunto discreto" value={num(gDisc, 6)} color="var(--ink-2)" />
          <Readout label="diferencia central del programa" value={`${num(data.fd, 6)}  (error rel. ${relErr(data.fd).toExponential(1)})`} />
          <Readout label="continuo, $z$ guardada" value={`${num(data.sto.g, 6)}  (${relErr(data.sto.g).toExponential(1)})`} />
          <Readout label="continuo, $z$ reconstruida" value={Number.isFinite(data.rec.g) ? `${num(data.rec.g, 6)}  (${relErr(data.rec.g).toExponential(1)})` : 'NaN: la reconstrucción desbordó'} emphasis={mode === 'rec'} />
          <Readout label={`$\\max\\norm{z_{\\mathrm{rec}} - z}$ en $[${num(t(nStop), 2)}, T]$`} value={Number.isFinite(recErr) ? recErr.toExponential(1) : 'desbordado'} />
          {mode === 'rec' && (!Number.isFinite(data.rec.g) || relErr(data.rec.g) > 1e-2) && (
            <Callout tone="warn">
              <RichText text="La reconstrucción hacia atrás se separa de la trayectoria: hacia atrás, los modos que hacia delante se amortiguan crecen exponencialmente, y el adjunto se evalúa en estados equivocados." />
            </Callout>
          )}
          {mode === 'disc' && (
            <Callout tone="good">
              <RichText text="El adjunto discreto es la retropropagación del propio RK4: coincide con las diferencias del programa hasta el error de estas, sea cual sea el sistema." />
            </Callout>
          )}
        </>
      }
    >
      <Caption text="Estado: trayectoria hacia delante (continua) y estado reconstruido hacia atrás (discontinua)" />
      <Plot x={[0, T]} y={zWin} equal={false} height={ph} grid ticks margin={{ left: 40 }} ariaLabel="Trayectoria del estado hacia delante y reconstrucción hacia atrás">
        <Segment from={[t(nStop), zWin[0]]} to={[t(nStop), zWin[1]]} color="var(--ink-3)" width={1} dashed />
        {Array.from({ length: o.dim }, (_, i) => (
          <Curve key={`f${i}`} points={data.zs.map((z, n) => [t(n), z[i]] as Vec2)} color={COLS[i]} width={1.75} opacity={0.85} />
        ))}
        {mode === 'rec' &&
          Array.from({ length: o.dim }, (_, i) =>
            segments(idx.map((n) => [t(n), data.rec.zr[n][i]] as Vec2), zWin[0], zWin[1]).map((seg, j) => <Curve key={`r${i}-${j}`} points={seg} color={COLS[i]} width={2.5} dashed />),
          )}
        {mode === 'rec' && Array.from({ length: o.dim }, (_, i) => Number.isFinite(data.rec.zr[nStop][i]) && data.rec.zr[nStop][i] >= zWin[0] && data.rec.zr[nStop][i] <= zWin[1] && <PointMark key={`p${i}`} at={[t(nStop), data.rec.zr[nStop][i]]} color={COLS[i]} r={4} />)}
      </Plot>
      <Caption text="Adjunto $a(t) = \partial L/\partial z(t)$ del modo elegido (color) y adjunto discreto (gris)" />
      <Plot x={[0, T]} y={aWin} equal={false} height={ph} grid ticks margin={{ left: 40 }} ariaLabel="Adjunto integrado hacia atrás">
        {Array.from({ length: o.dim }, (_, i) => (
          <Curve key={`d${i}`} points={data.disc.as.map((a, n) => [t(n), a[i]] as Vec2)} color="var(--ink-3)" width={3} opacity={0.45} />
        ))}
        {Array.from({ length: o.dim }, (_, i) =>
          segments(idx.map((n) => [t(n), sel.as[n][i]] as Vec2), aWin[0], aWin[1]).map((seg, j) => <Curve key={`a${i}-${j}`} points={seg} color={COLS[i]} width={1.75} />),
        )}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            ...o.names.map((nm, i) => ({ label: `componente $${nm}$`, color: COLS[i], kind: 'line' as const })),
            { label: 'reconstrucción hacia atrás', color: 'var(--ink-2)', kind: 'dash' },
            { label: 'adjunto discreto (referencia)', color: 'var(--ink-3)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}

function Caption({ text }: { text: string }) {
  return (
    <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.3rem 0 0.15rem 0.2rem' }}>
      <RichText text={text} />
    </div>
  );
}
