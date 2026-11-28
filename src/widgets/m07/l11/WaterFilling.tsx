import { useState } from 'react';
import { Widget, Plot, Polygon, Curve, Segment, Label, Draggable, Slider, Toggle, Button, Readout, Legend, Callout, RichText, useAnimationFrame, useNarrow } from '@/widgets/kit';
import { capGauss, num, px, waterFill } from './lib';

/*
  Interactivo 3 de m07-l11: llenado de agua.
  Pregunta: con una potencia total P y varios canales gaussianos en paralelo con ruidos N_i distintos, ¿cómo se reparte para maximizar la capacidad?
  El fondo irregular del recipiente es el ruido N_i de cada canal (arrastra la cima de cada fondo). El agua sube hasta el nivel ν con Σ (ν − N_i)+ = P.
  Derecha: la capacidad que aporta cada canal con el reparto de agua y con el uniforme.
*/

const K = 5;
const COL_W = 'var(--viz-1)';
const COL_U = 'var(--viz-2)';
const COL_F = 'var(--ink-3)';
const YMAX = 11;
const PMAX = 32; // basta para activar el quinto canal en los dos primeros conjuntos (24.5 y 29.3)

const SETS: Record<string, number[]> = {
  stairs: [0.5, 1, 2, 4, 8],
  one: [1, 1.2, 1.4, 1.1, 8.5],
  equal: [3, 3, 3, 3, 3],
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// barras de capacidad por canal
const BW = 330;
const BH = 250;

function CapBars({ noise, powers, uni, showUni, en }: { noise: number[]; powers: number[]; uni: number[]; showUni: boolean; en: boolean }) {
  const w = powers.map((p, i) => capGauss(p, noise[i]));
  const u = uni.map((p, i) => capGauss(p, noise[i]));
  const ymax = Math.max(0.8, ...w, ...(showUni ? u : [])) * 1.18;
  const base = BH - 46;
  const top = 22;
  const sy = (v: number) => base - ((v / ymax) * (base - top));
  const slot = (BW - 40) / K;
  return (
    <svg viewBox={`0 0 ${BW} ${BH}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "Capacity per channel with water filling and uniform allocation" : "Capacidad aportada por cada canal con el reparto de llenado de agua y con el reparto uniforme"}>
      <text x={8} y={14} fontSize={12} fill="var(--ink-2)">
        {en ? 'bits per use' : 'bits por uso'}, ½ log₂(1 + Pᵢ/Nᵢ)
      </text>
      <line x1={30} x2={BW - 8} y1={base} y2={base} stroke="var(--ink-3)" strokeWidth={1} />
      {Array.from({ length: K }, (_, i) => {
        const cx = 34 + slot * (i + 0.5);
        const bw = slot * 0.5;
        return (
          <g key={i}>
            <rect x={px(cx - bw / 2)} y={px(sy(w[i]))} width={px(bw)} height={px(Math.max(0, base - sy(w[i])))} fill={COL_W} opacity={0.85} rx={2} />
            {showUni && (
              <rect x={px(cx - bw / 2 - 3)} y={px(sy(u[i]))} width={px(bw + 6)} height={px(Math.max(0, base - sy(u[i])))} fill="none" stroke={COL_U} strokeWidth={2} strokeDasharray="4 3" rx={2} />
            )}
            <text x={px(cx)} y={base + 15} fontSize={12} textAnchor="middle" fill="var(--ink)">
              {en ? 'channel' : 'canal'} {i + 1}
            </text>
            <text x={px(cx)} y={base + 30} fontSize={11} textAnchor="middle" fill="var(--ink-2)">
              P = {num(powers[i], 2)}
            </text>
            <text x={px(cx)} y={px(sy(showUni ? Math.max(w[i], u[i]) : w[i]) - 5)} fontSize={11} textAnchor="middle" fill="var(--ink)">
              {w[i] < 0.005 ? (en ? 'dry' : 'seco') : num(w[i], 2)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function WaterFilling({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [noise, setNoise] = useState<number[]>(SETS.stairs);
  const [P, setP] = useState(6);
  const [uniform, setUniform] = useState(true);
  const [pouring, setPouring] = useState(false);
  const [resumable, setResumable] = useState(false);

  useAnimationFrame((_, dt) => {
    setP((p) => {
      const n = p + 4 * dt;
      if (n >= PMAX) {
        setPouring(false);
        return PMAX;
      }
      return n;
    });
  }, pouring);

  const wf = waterFill(noise, P);
  const uni = noise.map(() => P / K);
  const Cu = uni.reduce((s, p, i) => s + capGauss(p, noise[i]), 0);
  const marginal = 1 / (2 * Math.LN2 * wf.nu);
  const allEqual = Math.max(...noise) - Math.min(...noise) < 1e-6;
  // lo que se dibuja se recorta a la vista; las lecturas dan los valores exactos
  const nuV = Math.min(wf.nu, YMAX);
  const topU = (n: number) => Math.min(n + P / K, YMAX);

  const note =
    P < 0.05
      ? { tone: 'info' as const, text: en ? 'Without power there is no water. Start pouring: the first watt goes to the lowest-bottomed, least noisy channel.' : 'Sin potencia no hay agua. Empieza a verter: el primer vatio va al canal de fondo más bajo, es decir, el menos ruidoso.' }
      : allEqual
        ? { tone: 'info' as const, text: en ? 'All channels have equal noise: the water level is flat and uniform allocation is optimal.' : 'Todos los canales tienen el mismo ruido: el nivel de agua es plano y el reparto uniforme ya es el óptimo.' }
        : wf.active < K
          ? { tone: 'warn' as const, text: en ? `Only ${wf.active} of ${K} channels receive power. The others have noise $N_i \\ge \\nu = ${num(wf.nu, 2)}$: a watt there yields less than in any active channel, so they stay dry.` : `Solo ${wf.active} de ${K} canales reciben potencia. Los demás tienen un ruido $N_i \\ge \\nu = ${num(wf.nu, 2)}$: un vatio puesto ahí rinde menos que en cualquiera de los canales activos, así que quedan secos.` }
          : { tone: 'good' as const, text: en ? `With this much power every channel is active and level $\\nu = ${num(wf.nu, 2)}$ covers all floors. Each receives $P_i = \\nu - N_i$.` : `Con tanta potencia todos los canales están activos y el nivel $\\nu = ${num(wf.nu, 2)}$ cubre todos los fondos. Cada canal recibe $P_i = \\nu - N_i$.` };

  const reset = () => {
    setNoise(SETS.stairs);
    setP(6);
    setUniform(true);
    setPouring(false);
    setResumable(false);
  };

  const nz = (i: number, v: number) => setNoise((n) => n.map((x, j) => (j === i ? clamp(v, 0.2, YMAX - 0.8) : x)));

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Drag each channel floor to change its noise $N_i$, and pour power using the slider or “Pour water”." : "Arrastra el fondo de cada canal para cambiar su ruido $N_i$ y vierte potencia con el deslizador o con «Verter agua»."}
      controls={
        <>
          <Slider label={en ? "Total power $P$" : "Potencia total $P$"} value={P} min={0} max={PMAX} step={0.05} onChange={(v) => { setPouring(false); setResumable(false); setP(v); }} format={(v) => num(v, 2)} color={COL_W} />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button
              variant="primary"
              onClick={() => {
                if (pouring) {
                  setPouring(false);
                  setResumable(true);
                } else {
                  // «Verter agua» empieza siempre desde P = 0; tras una pausa, «Seguir» continúa
                  if (!(resumable && P < PMAX - 0.05)) setP(0);
                  setPouring(true);
                }
              }}
            >
              {pouring ? (en ? 'Pause' : 'Pausar') : resumable && P < PMAX - 0.05 ? (en ? 'Resume pouring' : 'Seguir vertiendo') : (en ? 'Pour water' : 'Verter agua')}
            </Button>
            <Button onClick={() => { setNoise(SETS.stairs); }}>{en ? 'Stepped noise' : 'Ruidos escalonados'}</Button>
            <Button onClick={() => { setNoise(SETS.one); }}>{en ? 'One very noisy channel' : 'Un canal muy ruidoso'}</Button>
            <Button onClick={() => { setNoise(SETS.equal); }}>{en ? 'Equal noise' : 'Ruidos iguales'}</Button>
          </div>
          <Toggle label={en ? "Compare with uniform allocation" : "Comparar con el reparto uniforme"} checked={uniform} onChange={setUniform} color={COL_U} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Water level $\\nu$" : "Nivel de agua $\\nu$"} value={num(wf.nu, 3)} color={COL_W} emphasis />
          <Readout label={en ? "Active channels" : "Canales activos"} value={`${wf.active} ${en ? 'of' : 'de'} ${K}`} />
          <Readout label={en ? "Capacity with water filling" : "Capacidad con llenado de agua"} value={`${num(wf.capacity, 3)} bits`} emphasis color={COL_W} />
          <Readout label={en ? "Capacity with uniform allocation" : "Capacidad con reparto uniforme"} value={`${num(Cu, 3)} bits`} color={COL_U} />
          <Readout label={en ? "Uniform allocation's loss" : "Lo que pierde el uniforme"} value={`${num(wf.capacity - Cu, 3)} bits`} />
          <Readout label={en ? "Value of an extra watt, $\\frac{1}{2\\ln 2\\,\\nu}$" : "Valor de un vatio extra, $\\frac{1}{2\\ln 2\\,\\nu}$"} value={`${num(marginal, 3)} bits`} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.2fr) minmax(0, 0.8fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[0, K]} y={[0, YMAX]} equal={false} height={narrow ? 300 : 360} grid={false} ticks={false} margin={{ left: 34, bottom: 30, top: 10, right: 58 }} yLabel={en ? "noise N" : "ruido N"} ariaLabel={en ? "Container with five channels: each floor is its noise level and water is allocated power" : "Recipiente con cinco canales: el fondo de cada uno es su nivel de ruido y el agua es la potencia asignada"}>
            {noise.map((n, i) => {
              const x0 = i + 0.07;
              const x1 = i + 0.93;
              return (
                <g key={i}>
                  {wf.nu > n && (
                    <Polygon
                      points={[
                        [x0, n],
                        [x1, n],
                        [x1, nuV],
                        [x0, nuV],
                      ]}
                      fill={COL_W}
                      fillOpacity={0.4}
                      width={1}
                    />
                  )}
                  <Polygon
                    points={[
                      [x0, 0],
                      [x1, 0],
                      [x1, n],
                      [x0, n],
                    ]}
                    fill={COL_F}
                    fillOpacity={0.5}
                    stroke="var(--ink-2)"
                    width={1.25}
                  />
                  {uniform && !allEqual && (
                    <Curve
                      points={[
                        [x0 - 0.03, n],
                        [x0 - 0.03, topU(n)],
                        [x1 + 0.03, topU(n)],
                        [x1 + 0.03, n],
                      ]}
                      color={COL_U}
                      width={2}
                      dashed
                    />
                  )}
                </g>
              );
            })}
            <Segment from={[0, nuV]} to={[K, nuV]} color={COL_W} width={2} dashed />
            <Label at={[K, nuV]} tex={`\\nu = ${num(wf.nu, 2)}`} offset={[28, 0]} color={COL_W} size={13} />
            {noise.map((n, i) => (
              <Draggable
                key={i}
                value={[i + 0.5, n]}
                color="var(--ink)"
                r={6}
                name={`${en ? 'noise of channel' : 'ruido del canal'} ${i + 1}`}
                snap={0.05}
                constrain={(v) => [i + 0.5, clamp(v[1], 0.2, YMAX - 0.8)]}
                onChange={(v) => nz(i, v[1])}
              />
            ))}
            {noise.map((n, i) => (
              <Label key={`l${i}`} at={[i + 0.5, 0]} text={`${en ? 'channel' : 'canal'} ${i + 1}`} offset={[0, 16]} color="var(--ink-2)" size={12} />
            ))}
            {noise.map((n, i) => (
              <Label key={`n${i}`} at={[i + 0.5, n]} tex={narrow ? num(n, 2) : `N_${i + 1}=${num(n, 2)}`} offset={[0, -15]} color="var(--ink)" size={11} />
            ))}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <CapBars noise={noise} powers={wf.powers} uni={uni} showUni={uniform} en={en} />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'floor: noise $N_i$' : 'fondo: ruido $N_i$', color: COL_F, kind: 'area' },
            { label: en ? 'water: power $P_i = (\\nu - N_i)^+$' : 'agua: potencia $P_i = (\\nu - N_i)^+$', color: COL_W, kind: 'area' },
            { label: en ? 'uniform allocation $P/K$' : 'reparto uniforme $P/K$', color: COL_U, kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
