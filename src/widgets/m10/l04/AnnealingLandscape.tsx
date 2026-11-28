import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Segmented, Slider, Button, Select, Readout, Legend, Callout, RichText, useAnimationFrame, useWidth, useNarrow, r2, num, pct, rng, VIZ } from '@/widgets/kit';
import { NS, landscape, boltzmann, descentTarget, metropolisStep, type Rng } from './lib';

/*
  Interactivo 1 de m10-l04: partículas en un paisaje rugoso.
  Pregunta: ¿qué hace la temperatura? ¿Por qué el recocido a T fija «olvida» dónde empezó y qué distribución alcanza?
  El lector edita la forma global del paisaje (seis asas) y la rugosidad, y elige entre temperatura fija o enfriamiento.
  Sesenta partículas hacen hill climbing (aceptan solo bajadas) y doscientas hacen Metropolis con el mismo vecindario
  simétrico s ± 1..3. Descubre: el hill climbing se queda en el mínimo local más cercano; a T fija la ocupación media
  de las partículas de recocido converge a la distribución de Boltzmann exacta (lectura: distancia de variación total),
  tanto más despacio cuanto más baja es T; con enfriamiento brusco las partículas quedan atrapadas como en hill climbing.
*/

const N_HC = 60;
const N_SA = 200;
const BURN_IN = 300; // pasos descartados antes de acumular la ocupación media (calentamiento)
const T_FIXED0 = Math.log10(0.2);
const SPEED0 = 30;
const BINS = 50;
const PER_BIN = NS / BINS;

const PRESETS: Record<string, { label: string; h: number[] }> = {
  funnel: { label: 'Embudo con rugosidad', h: [0.95, 0.62, 0.3, 0.12, 0.5, 0.9] },
  deceptive: { label: 'Valle ancho engañoso', h: [0.5, 0.28, 0.3, 0.38, 0.35, 0.05] },
  twin: { label: 'Dos valles casi iguales', h: [0.9, 0.18, 0.62, 0.62, 0.15, 0.9] },
};

type Mode = 'fixed' | 'cool';

function initPositions(n: number, r: Rng) {
  return Array.from({ length: n }, () => Math.floor(r.uniform() * NS));
}

export default function AnnealingLandscape({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState('deceptive');
  const [handles, setHandles] = useState<number[]>(PRESETS.deceptive.h);
  const [ripple, setRipple] = useState(0.16);
  const [mode, setMode] = useState<Mode>('fixed');
  const [logT, setLogT] = useState(T_FIXED0);
  const [logT0, setLogT0] = useState(Math.log10(0.5));
  const [logRate, setLogRate] = useState(-2.5); // 1 − α = 10^logRate
  const [speed, setSpeed] = useState(SPEED0);
  const [running, setRunning] = useState(true);
  const [, setTick] = useState(0);
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const narrow = useNarrow();

  const E = useMemo(() => landscape(handles, ripple), [handles, ripple]);
  const basin = useMemo(() => descentTarget(E), [E]);
  const gmin = useMemo(() => E.indexOf(Math.min(...E)), [E]);
  const Emin = Math.min(...E);
  const Emax = Math.max(...E);

  const sim = useRef({ r: rng(7), hc: [] as number[], sa: [] as number[], acc: new Float64Array(NS), total: 0, k: 0 });

  const T0 = 10 ** logT0;
  const alpha = 1 - 10 ** logRate;
  const Tfixed = 10 ** logT;
  const Tnow = mode === 'fixed' ? Tfixed : Math.max(T0 * alpha ** sim.current.k, 0);
  const frozen = mode === 'cool' && Tnow < 1e-3;

  const restart = () => {
    const r = rng(7);
    sim.current = { r, hc: initPositions(N_HC, r), sa: initPositions(N_SA, r), acc: new Float64Array(NS), total: 0, k: 0 };
    setTick((t) => t + 1);
  };

  const advance = (steps: number) => {
    const S = sim.current;
    for (let k = 0; k < steps; k++) {
      const T = mode === 'fixed' ? Tfixed : T0 * alpha ** S.k;
      if (mode === 'cool' && T < 1e-3) break;
      for (let p = 0; p < S.hc.length; p++) S.hc[p] = metropolisStep(S.hc[p], E, 0, S.r);
      for (let p = 0; p < S.sa.length; p++) S.sa[p] = metropolisStep(S.sa[p], E, T, S.r);
      S.k++;
      if (S.k > BURN_IN) {
        for (const s of S.sa) S.acc[s] += 1;
        S.total += S.sa.length;
      }
    }
    setTick((t) => t + 1);
  };

  // reinicia al cambiar el paisaje, el modo o la temperatura; en modo fijo deja ya hechos el calentamiento y 300 pasos más
  useEffect(() => {
    restart();
    if (mode === 'fixed') advance(BURN_IN + 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [E, mode, logT, logT0, logRate]);

  useAnimationFrame(() => advance(speed), running && !frozen);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) setRunning(false);
  }, []);

  const S = sim.current;
  const pi = useMemo(() => boltzmann(E, Math.max(Tnow, 1e-4)), [E, Tnow]);
  // histogramas por intervalos de 4 estados
  const piBin = Array.from({ length: BINS }, (_, b) => pi.slice(b * PER_BIN, (b + 1) * PER_BIN).reduce((a, c) => a + c, 0));
  const empBin = Array.from({ length: BINS }, () => 0);
  if (mode === 'fixed') {
    if (S.total > 0) for (let s = 0; s < NS; s++) empBin[Math.floor(s / PER_BIN)] += S.acc[s] / S.total;
  } else for (const s of S.sa) empBin[Math.floor(s / PER_BIN)] += 1 / Math.max(1, S.sa.length);
  const tv = 0.5 * empBin.reduce((a, e, b) => a + Math.abs(e - piBin[b]), 0);
  const inGlobal = (arr: number[]) => (arr.length ? arr.filter((s) => basin[s] === gmin).length / arr.length : 0);
  const fracSA = inGlobal(S.sa);
  const fracHC = inGlobal(S.hc);
  const piGlobal = pi.reduce((a, p, s) => a + (basin[s] === gmin ? p : 0), 0);

  // geometría
  const W = width;
  const H1 = narrow ? 230 : 320;
  const H2 = narrow ? 110 : 170;
  const padL = 10;
  const padR = 10;
  const ySpan = Emax - Emin;
  const px = (s: number) => r2(padL + (s / (NS - 1)) * (W - padL - padR));
  const py = (e: number) => r2(H1 - 14 - ((e - Emin) / (ySpan + 0.35)) * (H1 - 30));
  const curve = E.map((e, s) => `${px(s)},${py(e)}`).join(' ');
  const handleX = (k: number) => k / (handles.length - 1);
  const handleY = (h: number) => py(h);

  // pilas de partículas por estado
  const stack = new Map<number, number>();
  const dot = (s: number) => {
    const c = stack.get(s) ?? 0;
    stack.set(s, c + 1);
    return { x: px(s), y: r2(py(E[s]) - 5 - c * 4.2) };
  };
  const hcDots = S.hc.map(dot);
  const saDots = S.sa.map(dot);

  const dragging = useRef<number | null>(null);
  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (dragging.current === null) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const yy = ((e.clientY - rect.top) / rect.height) * H1;
    const val = Emin + ((H1 - 14 - yy) / (H1 - 30)) * (ySpan + 0.35);
    const k = dragging.current;
    setHandles((h) => h.map((v, i) => (i === k ? Math.min(1.1, Math.max(0, val)) : v)));
  };

  const hmax = Math.max(...piBin, ...empBin, 1e-6);
  const bw = (W - padL - padR) / BINS;
  const hy = (v: number) => r2(H2 - 18 - (v / hmax) * (H2 - 26));
  const piLine = piBin.map((v, b) => `${r2(padL + b * bw)},${hy(v)} ${r2(padL + (b + 1) * bw)},${hy(v)}`).join(' ');
  const stepsTo = Math.log(0.01 / T0) / Math.log(alpha);

  const callout = (() => {
    if (en) {
      if (mode === 'fixed') {
        if (tv < 0.05) return { tone: 'good' as const, text: `At $T = ${num(Tfixed, 3)}$, mean occupancy now matches Boltzmann (distance ${num(tv, 3)}): particles have forgotten their starting positions. But at this temperature Boltzmann puts only ${pct(piGlobal, 0)} of mass in the global minimum basin. Lower $T$.` };
        if (Tfixed < 0.06) return { tone: 'warn' as const, text: `At $T = ${num(Tfixed, 3)}$, Boltzmann puts ${pct(piGlobal, 0)} of mass in the global minimum basin, but crossing barriers is so unlikely that occupancy still reflects the starting point: Boltzmann is stationary but takes a very long time to reach.` };
        return { tone: 'info' as const, text: 'The time average approaches Boltzmann, more slowly as $T$ decreases: compare the distance with that at $T = 0.2$.' };
      }
      if (frozen) return { tone: fracSA > fracHC + 0.15 ? ('good' as const) : ('warn' as const), text: `Frozen after ${S.k} steps: ${pct(fracSA, 0)} of annealing particles and ${pct(fracHC, 0)} of hill-climbing particles end in the global minimum basin.` };
      return null;
    }
    if (mode === 'fixed') {
      if (tv < 0.05)
        return { tone: 'good' as const, text: `A $T = ${num(Tfixed, 3)}$ la ocupación media ya coincide con Boltzmann (distancia ${num(tv, 3)}): las partículas han olvidado dónde empezaron. Pero a esta temperatura Boltzmann solo pone un ${pct(piGlobal, 0)} de la masa en la cuenca del mínimo global. Baja $T$.` };
      if (Tfixed < 0.06)
        return { tone: 'warn' as const, text: `A $T = ${num(Tfixed, 3)}$ Boltzmann pone un ${pct(piGlobal, 0)} de la masa en la cuenca del mínimo global, pero cruzar las barreras es tan improbable que la ocupación sigue reflejando el punto de partida: la cadena tiene a Boltzmann como estacionaria y tarda muchísimo en alcanzarla.` };
      return { tone: 'info' as const, text: `La media temporal se acerca a Boltzmann, cada vez más despacio cuanto más baja es $T$: compara la distancia con la de $T = 0.2$.` };
    }
    if (frozen) return { tone: fracSA > fracHC + 0.15 ? ('good' as const) : ('warn' as const), text: `Congelado tras ${S.k} pasos: ${pct(fracSA, 0)} de las partículas de recocido y ${pct(fracHC, 0)} de las de hill climbing acaban en la cuenca del mínimo global.` };
    return null;
  })();

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setPreset('deceptive');
        setHandles(PRESETS.deceptive.h);
        setRipple(0.16);
        setMode('fixed');
        setLogT(T_FIXED0);
        setLogT0(Math.log10(0.5));
        setLogRate(-2.5);
        setSpeed(SPEED0);
        setRunning(true);
      }}
      hint={en ? 'Drag the handles to change the global shape. At fixed temperature, compare bars with the Boltzmann curve; then switch to cooling and try fast and slow rates.' : 'Arrastra las asas para cambiar la forma global. A temperatura fija, compara las barras con la curva de Boltzmann; después pasa a «Enfriamiento» y prueba un ritmo brusco y uno lento.'}
      controls={
        <>
          <Segmented label={en ? 'Mode' : 'Modo'} value={mode} onChange={setMode} options={[{ value: 'fixed', label: en ? 'Fixed temperature' : 'Temperatura fija' }, { value: 'cool', label: en ? 'Cooling' : 'Enfriamiento' }]} />
          {mode === 'fixed' ? (
            <Slider label={en ? 'Temperature $T$' : 'Temperatura $T$'} value={logT} min={-2.3} max={0} step={0.01} onChange={setLogT} format={(v) => num(10 ** v, 3)} />
          ) : (
            <>
              <Slider label={en ? 'Initial temperature $T_0$' : 'Temperatura inicial $T_0$'} value={logT0} min={-1.5} max={0.3} step={0.01} onChange={setLogT0} format={(v) => num(10 ** v, 2)} />
              <Slider label={en ? String.raw`Rate $1 - \alpha$ per step` : String.raw`Ritmo $1 - \alpha$ por paso`} value={logRate} min={-4} max={-1} step={0.05} onChange={setLogRate} format={(v) => (10 ** v).toExponential(1).replace('e-', 'e−')} />
            </>
          )}
          <Slider label={en ? 'Roughness (wave height)' : 'Rugosidad (altura de las ondas)'} value={ripple} min={0} max={0.3} step={0.01} onChange={setRipple} format={(v) => num(v, 2)} />
          <Select
            label={en ? 'Global shape' : 'Forma global'}
            value={preset}
            options={Object.keys(PRESETS).map((k) => ({ value: k, label: en ? ({ funnel: 'Rough funnel', deceptive: 'Deceptive broad valley', twin: 'Two nearly equal valleys' } as Record<string, string>)[k] : PRESETS[k].label }))}
            onChange={(k) => {
              setPreset(k);
              setHandles(PRESETS[k].h);
            }}
          />
          <Slider label={en ? 'Steps per frame' : 'Pasos por fotograma'} value={speed} min={1} max={60} step={1} onChange={setSpeed} format={(v) => String(v)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setRunning(!running)}>
              {running && !frozen ? (en ? 'Pause' : 'Pausa') : (en ? 'Continue' : 'Seguir')}
            </Button>
            <Button onClick={restart}>{en ? 'Release again' : 'Soltar de nuevo'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Step $k$' : 'Paso $k$'} value={String(S.k)} />
          <Readout label={en ? 'Current temperature' : 'Temperatura actual'} value={num(Tnow, 4)} emphasis={mode === 'cool'} />
          {mode === 'cool' && <Readout label={en ? 'Steps until $T = 0.01$' : 'Pasos hasta $T = 0.01$'} value={stepsTo > 0 ? String(Math.ceil(stepsTo)) : '0'} />}
          <Readout label={en ? (mode === 'fixed' ? 'TV distance to Boltzmann (time average)' : 'TV distance to Boltzmann (instantaneous)') : (mode === 'fixed' ? 'Distancia TV a Boltzmann (media temporal)' : 'Distancia TV a Boltzmann (instantánea)')} value={num(tv, 3)} emphasis={mode === 'fixed'} />
          <Readout label={en ? 'In global minimum basin: annealing' : 'En la cuenca del mínimo global: recocido'} value={pct(fracSA, 0)} color={VIZ(1)} />
          <Readout label={en ? 'In global minimum basin: hill climbing' : 'En la cuenca del mínimo global: hill climbing'} value={pct(fracHC, 0)} color={VIZ(2)} />
          <Readout label={en ? 'Same according to Boltzmann at this $T$' : 'Lo mismo según Boltzmann a esta $T$'} value={pct(piGlobal, 0)} />
          {callout && (
            <Callout tone={callout.tone}>
              <RichText text={callout.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg
          width="100%"
          viewBox={`0 0 ${W} ${H1}`}
          style={{ display: 'block', touchAction: 'none' }}
          role="img"
          aria-label={en ? 'Energy landscape with hill-climbing and annealing particles' : 'Paisaje de energía con partículas de hill climbing y de recocido'}
          onPointerMove={onMove}
          onPointerUp={() => (dragging.current = null)}
          onPointerLeave={() => (dragging.current = null)}
        >
          <polygon points={`${px(0)},${H1 - 6} ${curve} ${px(NS - 1)},${H1 - 6}`} fill="var(--viz-grid)" opacity={0.45} />
          <polyline points={curve} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} />
          <line x1={px(gmin)} x2={px(gmin)} y1={py(E[gmin]) + 4} y2={H1 - 6} stroke={VIZ(5)} strokeWidth={1.5} strokeDasharray="3 3" />
          <text x={gmin > NS * 0.85 ? r2(px(gmin) - 12) : gmin < NS * 0.15 ? r2(px(gmin) + 12) : px(gmin)} y={H1 - 1} textAnchor={gmin > NS * 0.85 ? 'end' : gmin < NS * 0.15 ? 'start' : 'middle'} style={{ font: '500 10.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
            {en ? 'global minimum' : 'mínimo global'}
          </text>
          {hcDots.map((d, i) => (
            <circle key={`h${i}`} cx={d.x} cy={d.y} r={2.3} fill="var(--viz-surface)" stroke={VIZ(2)} strokeWidth={1.3} />
          ))}
          {saDots.map((d, i) => (
            <circle key={`s${i}`} cx={d.x} cy={d.y} r={2.1} fill={VIZ(1)} opacity={0.85} />
          ))}
          {handles.map((h, k) => (
            <circle
              key={`a${k}`}
              cx={r2(padL + handleX(k) * (W - padL - padR))}
              cy={handleY(h)}
              r={7}
              fill="var(--viz-surface)"
              stroke="var(--ink)"
              strokeWidth={1.5}
              strokeDasharray="2 2"
              style={{ cursor: 'ns-resize' }}
              role="slider"
              aria-label={en ? `global shape handle ${k + 1}` : `asa ${k + 1} de la forma global`}
              aria-valuemin={0}
              aria-valuemax={1.1}
              aria-valuenow={r2(h)}
              tabIndex={0}
              onKeyDown={(e) => {
                const d = e.key === 'ArrowUp' ? 0.03 : e.key === 'ArrowDown' ? -0.03 : 0;
                if (d) {
                  e.preventDefault();
                  setHandles((hh) => hh.map((v, i) => (i === k ? Math.min(1.1, Math.max(0, v + d)) : v)));
                }
              }}
              onPointerDown={(e) => {
                dragging.current = k;
                (e.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture(e.pointerId);
              }}
            />
          ))}
        </svg>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.35rem 0 0.1rem 0.25rem' }}>
          {en ? (mode === 'fixed' ? `Mean annealing-particle occupancy since step ${BURN_IN} versus Boltzmann` : 'Current annealing-particle positions versus Boltzmann at current T') : (mode === 'fixed' ? `Ocupación media de las partículas de recocido desde el paso ${BURN_IN} frente a Boltzmann` : 'Posición actual de las partículas de recocido frente a Boltzmann a la T actual')}
        </div>
        <svg width="100%" viewBox={`0 0 ${W} ${H2}`} style={{ display: 'block' }} role="img" aria-label={en ? 'Occupancy histogram versus Boltzmann distribution' : 'Histograma de ocupación frente a la distribución de Boltzmann'}>
          {empBin.map((v, b) => (
            <rect key={b} x={r2(padL + b * bw + 0.5)} y={hy(v)} width={r2(Math.max(0.5, bw - 1))} height={r2(H2 - 18 - hy(v))} fill={VIZ(1)} opacity={0.55} />
          ))}
          <polyline points={piLine} fill="none" stroke="var(--ink)" strokeWidth={1.8} />
          <line x1={padL} x2={W - padR} y1={H2 - 18} y2={H2 - 18} stroke="var(--viz-axis)" strokeWidth={1} />
          <text x={padL} y={H2 - 4} style={{ font: '400 10.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
            {en ? 'state s = 0' : 'estado s = 0'}
          </text>
          <text x={W - padR} y={H2 - 4} textAnchor="end" style={{ font: '400 10.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
            s = {NS - 1}
          </text>
        </svg>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'annealing (Metropolis)' : 'recocido (Metropolis)', color: VIZ(1), kind: 'dot' },
            { label: en ? 'hill climbing (downhill only)' : 'hill climbing (solo bajadas)', color: VIZ(2), kind: 'dot' },
            { label: en ? 'exact Boltzmann, $\\pi_T(s) \\propto e^{-E(s)/T}$' : 'Boltzmann exacta, $\\pi_T(s) \\propto e^{-E(s)/T}$', color: 'var(--ink)', kind: 'line' },
            { label: en ? 'global shape handles' : 'asas de la forma global', color: 'var(--ink)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
