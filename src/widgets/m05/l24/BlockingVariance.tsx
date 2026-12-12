import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, RichText, Button, Callout, rng } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linearTicks, stepArea, density, mean, sdev, f2, COL } from './lib';

/*
  Interactivo 1 de m05-l24: bloquear para ver el efecto.
  Pregunta: ¿qué diseño de asignación estima mejor el efecto de un cambio de planificador sobre servidores que no son iguales?
  Hay b racks de 4 servidores (n = 4b). El rendimiento sin tratar de un servidor es 100 + σb·(efecto del rack) + σe·(ruido);
  el tratamiento suma τ = 5 a quien lo recibe. Tres diseños, todos con n/2 servidores tratados:
    - completamente aleatorizado (CRD): se sortean n/2 servidores entre los n;
    - por bloques (RBD): en cada rack se sortean 2 de 4 (equilibrio exacto dentro de cada rack);
    - sistemático: los racks que rinden más (los nuevos) reciben todos el tratamiento (confusión).
  Se repiten 2000 experimentos con los mismos números aleatorios y se dibuja la distribución del efecto estimado.
  Teoría exacta (racks y ruido normales independientes): Var_CRD = 4σe²/n + 4σb²(n−4)/(n(n−1)) y Var_RBD = 4σe²/n.
*/

const TAU = 5;
const REPS = 2000;
const BS = [4, 6, 8, 10, 12];
const NB = 44;
type Design = 'crd' | 'rbd' | 'sys';
const DEFAULTS = { bi: 1, sb: 8, se: 4, design: 'crd' as Design };
const COLOR: Record<Design, string> = { crd: COL.ctrl, rbd: COL.alt, sys: COL.bad };
const NAME: Record<Design, string> = { crd: 'completamente aleatorizado', rbd: 'por bloques', sys: 'sistemático (racks nuevos al tratamiento)' };

export default function BlockingVariance({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [bi, setBi] = useState(DEFAULTS.bi);
  const [sb, setSb] = useState(DEFAULTS.sb);
  const [se, setSe] = useState(DEFAULTS.se);
  const [design, setDesign] = useState<Design>(DEFAULTS.design);
  const [draw, setDraw] = useState(0);
  const [refA, wA] = useWidth<HTMLDivElement>(620, 260);
  const b = BS[bi];
  const n = 4 * b;

  /* números aleatorios comunes: efecto de rack, ruido y banderas de tratamiento de cada diseño */
  const base = useMemo(() => {
    const r = rng(3400 + b);
    const zb = new Float64Array(REPS * b);
    const ze = new Float64Array(REPS * n);
    const fC = new Uint8Array(REPS * n);
    const fR = new Uint8Array(REPS * n);
    const fS = new Uint8Array(REPS * n);
    const order = new Int16Array(REPS * b); // racks ordenados de menor a mayor efecto
    for (let k = 0; k < REPS; k++) {
      for (let j = 0; j < b; j++) zb[k * b + j] = r.normal();
      for (let i = 0; i < n; i++) ze[k * n + i] = r.normal();
      const keys = Array.from({ length: n }, () => r.uniform());
      const idx = keys.map((_, i) => i).sort((p, q) => keys[p] - keys[q]);
      for (let t = 0; t < n / 2; t++) fC[k * n + idx[t]] = 1;
      for (let j = 0; j < b; j++) {
        const ks = [0, 1, 2, 3].map(() => r.uniform());
        const ii = [0, 1, 2, 3].sort((p, q) => ks[p] - ks[q]);
        fR[k * n + 4 * j + ii[0]] = 1;
        fR[k * n + 4 * j + ii[1]] = 1;
      }
      const ord = Array.from({ length: b }, (_, j) => j).sort((p, q) => zb[k * b + p] - zb[k * b + q]);
      ord.forEach((j, pos) => {
        order[k * b + pos] = j;
        if (pos >= b / 2) for (let s = 0; s < 4; s++) fS[k * n + 4 * j + s] = 1;
      });
    }
    return { zb, ze, fC, fR, fS, order };
  }, [b, n]);

  const sim = useMemo(() => {
    const est: Record<Design, number[]> = { crd: [], rbd: [], sys: [] };
    const flags: Record<Design, Uint8Array> = { crd: base.fC, rbd: base.fR, sys: base.fS };
    (Object.keys(est) as Design[]).forEach((d) => {
      const f = flags[d];
      for (let k = 0; k < REPS; k++) {
        let t = 0;
        let c = 0;
        for (let i = 0; i < n; i++) {
          const y = sb * base.zb[k * b + (i >> 2)] + se * base.ze[k * n + i];
          if (f[k * n + i]) t += y;
          else c += y;
        }
        est[d].push(TAU + (t - c) / (n / 2));
      }
    });
    const all = [...est.crd, ...est.rbd, ...est.sys];
    const lo0 = Math.min(...all);
    const hi0 = Math.max(...all);
    const pad = 0.06 * (hi0 - lo0 + 1e-6);
    const lo = Math.floor((lo0 - pad) * 2) / 2;
    const hi = Math.ceil((hi0 + pad) * 2) / 2;
    const dens = (['crd', 'rbd', 'sys'] as Design[]).map((d) => ({ d, ...density(est[d], lo, hi, NB) }));
    const ymax = Math.max(...dens.flatMap((q) => q.heights)) * 1.12 || 1;
    return { est, lo, hi, dens, ymax };
  }, [base, sb, se, b, n]);

  const sdTheory = {
    crd: Math.sqrt((4 * se * se) / n + (4 * sb * sb * (n - 4)) / (n * (n - 1))),
    rbd: Math.sqrt((4 * se * se) / n),
  };
  const stats = (d: Design) => ({ m: mean(sim.est[d]), s: sdev(sim.est[d]) });
  const sC = stats('crd');
  const sR = stats('rbd');
  const sS = stats('sys');
  const vr = (sC.s / sR.s) ** 2;
  const vrTheory = (sdTheory.crd / sdTheory.rbd) ** 2;

  /* panel A: una repetición */
  const rep = draw % REPS;
  const flagsSel = design === 'crd' ? base.fC : design === 'rbd' ? base.fR : base.fS;
  const rackOrder = Array.from({ length: b }, (_, p) => (design === 'sys' ? base.order[rep * b + p] : p));
  const L = Math.max(20, Math.ceil((2.7 * sb + 2.7 * se + TAU) / 5) * 5);
  const mA = { l: 40, r: 10, t: 24, b: 34 };
  const hA = narrow ? 210 : 230;
  const sxA = scaleOf(0, b, mA.l, wA - mA.r);
  const syA = scaleOf(100 - L, 100 + L, hA - mA.b, mA.t);
  const cellW = (wA - mA.l - mA.r) / b;

  /* panel B: distribuciones */
  const mB = { l: 40, r: 10, t: 10, b: 34 };
  const hB = narrow ? 210 : 240;
  const sxB = scaleOf(sim.lo, sim.hi, mB.l, wA - mB.r);
  const syB = scaleOf(0, sim.ymax, hB - mB.b, mB.t);

  const biasSys = sS.m - TAU;
  const verdict = en
    ? sb < 2
      ? 'With nearly equal rack performance there is nothing to block: both randomized designs agree. Increase $\\sigma_b$.'
      : `Both randomized designs are centered at $\\tau = 5$, but complete randomization carries between-rack variation (standard deviation ${f2(sC.s, 2)}) and blocking does not (${f2(sR.s, 2)}). The systematic design is also precise but biased by ${f2(biasSys, 2)}: precision without validity.`
    :
    sb < 2
      ? 'Con rendimientos casi iguales entre racks no hay nada que bloquear: los dos diseños aleatorizados coinciden. Sube $\\sigma_b$.'
      : `Los dos diseños aleatorizados están centrados en $\\tau = 5$, pero el sorteo completo arrastra la variación entre racks (desv. típica ${f2(sC.s, 2)}) y el bloqueado no (${f2(sR.s, 2)}). El sistemático también es preciso, pero ${biasSys > 0 ? 'se equivoca de sitio' : 'queda descentrado'} en ${f2(biasSys, 2)}: precisión sin validez.`;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setBi(DEFAULTS.bi);
        setSb(DEFAULTS.sb);
        setSe(DEFAULTS.se);
        setDesign(DEFAULTS.design);
        setDraw(0);
      }}
      hint={en ? 'Increase $\\sigma_b$ (rack inequality): the blue curve (complete randomization) widens, aquamarine (blocks) keeps its width, and red (new racks treated) moves away from truth. Change the design shown above and press “Another repetition”.' : 'Sube $\\sigma_b$ (la desigualdad entre racks): la curva azul (sorteo completo) se ensancha, la aguamarina (bloques) no cambia de anchura y la roja (racks nuevos al tratamiento) se despega del valor verdadero. Cambia el diseño dibujado arriba y pulsa «Otra repetición».'}
      controls={
        <>
          <Segmented<Design>
            label={en ? 'Design shown above' : 'Diseño dibujado arriba'}
            value={design}
            onChange={setDesign}
            options={[
              { value: 'crd', label: en ? 'Completely randomized' : 'Aleatorio completo' },
              { value: 'rbd', label: en ? 'Blocked' : 'Por bloques' },
              { value: 'sys', label: en ? 'Systematic' : 'Sistemático' },
            ]}
          />
          <Slider label={en ? 'Between-rack inequality $\\sigma_b$' : 'Desigualdad entre racks $\\sigma_b$'} value={sb} min={0} max={15} step={0.5} onChange={setSb} format={(v) => v.toFixed(1)} />
          <Slider label={en ? 'Noise per server $\\sigma_e$' : 'Ruido de cada servidor $\\sigma_e$'} value={se} min={1} max={10} step={0.5} onChange={setSe} format={(v) => v.toFixed(1)} />
          <Slider label={en ? 'Number of racks $b$ (4 servers each)' : 'Número de racks $b$ (4 servidores cada uno)'} value={bi} min={0} max={BS.length - 1} step={1} onChange={(v) => setBi(Math.round(v))} format={(v) => `${BS[Math.round(v)]} (n = ${4 * BS[Math.round(v)]})`} />
          <Button onClick={() => setDraw((k) => k + 1)}>{en ? 'Another repetition' : 'Otra repetición'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Complete randomization: mean | SD (theory)' : 'Aleatorio completo: media | desv. típica (teoría)'} value={`${f2(sC.m, 2)} | ${f2(sC.s, 2)} (${f2(sdTheory.crd, 2)})`} color={COL.ctrl} />
          <Readout label={en ? 'Blocked: mean | SD (theory)' : 'Por bloques: media | desv. típica (teoría)'} value={`${f2(sR.m, 2)} | ${f2(sR.s, 2)} (${f2(sdTheory.rbd, 2)})`} color={COL.alt} />
          <Readout label={en ? 'Systematic: mean | SD' : 'Sistemático: media | desv. típica'} value={`${f2(sS.m, 2)} | ${f2(sS.s, 2)}`} color={COL.bad} emphasis={Math.abs(biasSys) > 1} />
          <Readout label={en ? 'CRD / blocked variance: simulated (theory)' : 'Varianza CRD / bloques: simulada (teoría)'} value={`${f2(vr, 2)} (${f2(vrTheory, 2)})`} />
          <Readout label={en ? 'Savings: blocking with $n$ equals CRD with' : 'Ahorro: bloques con $n$ equivale a CRD con'} value={`${Math.round(n * vrTheory)} ${en ? 'servers' : 'servidores'}`} />
          <Callout tone={sb < 2 ? 'info' : Math.abs(biasSys) > 1 ? 'warn' : 'good'}>
            <RichText text={verdict} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? `One repetition of the ${design === 'crd' ? 'completely randomized' : design === 'rbd' ? 'blocked' : 'systematic'} design: each point is a server, grouped by rack` : `Una repetición del diseño ${NAME[design]}: cada punto es un servidor, agrupados por rack`} />
        </div>
        <div ref={refA} style={{ minWidth: 0 }}>
          <Frame
            width={wA}
            height={hA}
            m={mA}
            sx={sxA}
            sy={syA}
            xTicks={[]}
            yTicks={linearTicks(100 - L, 100 + L, 5)}
            yLabel={en ? 'throughput (thousands of requests/s)' : 'rendimiento (miles de peticiones/s)'}
            ariaLabel={en ? 'Servers grouped by rack, treated in orange and controls in blue' : 'Servidores agrupados por rack, con los tratados en naranja y los de control en azul'}
          >
            {rackOrder.map((j, p) => {
              const ys = [0, 1, 2, 3].map((s) => 100 + sb * base.zb[rep * b + j] + se * base.ze[rep * n + 4 * j + s] + (flagsSel[rep * n + 4 * j + s] ? TAU : 0));
              const yr = 100 + sb * base.zb[rep * b + j];
              const x0 = sxA(p) + 3;
              const x1 = sxA(p + 1) - 3;
              return (
                <g key={j}>
                  {p % 2 === 0 && <rect x={sxA(p)} y={mA.t} width={cellW} height={hA - mA.t - mA.b} fill="var(--ink-3)" fillOpacity={0.06} />}
                  <line x1={x0} x2={x1} y1={syA(yr)} y2={syA(yr)} stroke="var(--ink-2)" strokeWidth={1.8} strokeDasharray="5 3" />
                  {ys.map((y, s) => {
                    const trt = flagsSel[rep * n + 4 * j + s] === 1;
                    const cx = x0 + ((s + 0.5) / 4) * (x1 - x0);
                    const radius = narrow ? 3.2 : 4.2;
                    return trt
                      ? <rect key={s} x={cx - radius} y={syA(y) - radius} width={2 * radius} height={2 * radius} fill={COL.trt} fillOpacity={0.92} stroke="var(--viz-surface)" strokeWidth={1} />
                      : <circle key={s} cx={Math.round(cx * 100) / 100} cy={syA(y)} r={radius} fill={COL.ctrl} fillOpacity={0.92} stroke="var(--viz-surface)" strokeWidth={1} />;
                  })}
                </g>
              );
            })}
            <SvgText x={mA.l + 6} y={mA.t + 12} size={10.5}>
              {en ? (design === 'sys' ? 'racks ordered by baseline throughput' : 'racks in physical order') : (design === 'sys' ? 'racks ordenados de menor a mayor rendimiento base' : 'racks en su orden físico')}
            </SvgText>
          </Frame>
        </div>
        <div style={panelTitle}>
          <RichText text={en ? `Estimated effect $\\hat\\tau = \\bar y_{\\text{trat}} - \\bar y_{\\text{ctrl}}$ in ${REPS} repeated experiments (truth: $\\tau = ${TAU}$)` : `Efecto estimado $\\hat\\tau = \\bar y_{\\text{trat}} - \\bar y_{\\text{ctrl}}$ en ${REPS} experimentos repetidos (verdad: $\\tau = ${TAU}$)`} />
        </div>
        <Frame width={wA} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(sim.lo, sim.hi, narrow ? 5 : 9)} yTicks={[]} xLabel={en ? 'estimated effect' : 'efecto estimado'} ariaLabel={en ? 'Estimated effect distributions across three assignment designs' : 'Distribuciones del efecto estimado en tres diseños de asignación'}>
          {sim.dens.map((q) => {
            const a = stepArea(q.centers, q.heights, q.w, sxB, syB);
            const sel = q.d === design;
            return (
              <g key={q.d}>
                <path d={a.fill} fill={COLOR[q.d]} fillOpacity={sel ? 0.34 : 0.1} stroke="none" />
                <path d={a.line} fill="none" stroke={COLOR[q.d]} strokeWidth={sel ? 2.4 : 1.6} strokeDasharray={q.d === 'rbd' ? '6 3' : q.d === 'sys' ? '2 3' : undefined} />
              </g>
            );
          })}
          <line x1={sxB(TAU)} x2={sxB(TAU)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.6} strokeDasharray="5 3" />
          <SvgText x={sxB(TAU) + 5} y={mB.t + 11} size={10.5} color="var(--ink)">
            {en ? 'truth' : 'verdad'}
          </SvgText>
        </Frame>
        <div style={{ marginTop: '0.3rem' }}>
          <ul style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem 1rem', padding: 0, listStyle: 'none' }}>
            <li><svg width="18" height="12" aria-hidden="true"><rect x="5" y="2" width="8" height="8" fill={COL.trt} /></svg> {en ? 'treated (+τ)' : 'tratado (+τ)'}</li>
            <li><svg width="18" height="12" aria-hidden="true"><circle cx="9" cy="6" r="4" fill={COL.ctrl} /></svg> control</li>
            {([
              [en ? 'rack baseline' : 'nivel base del rack', 'var(--ink-2)', '5 3'],
              [en ? 'completely randomized' : 'aleatorio completo', COL.ctrl, undefined],
              [en ? 'blocked' : 'por bloques', COL.alt, '6 3'],
              [en ? 'systematic' : 'sistemático', COL.bad, '2 3'],
            ] as const).map(([label, color, dash]) => <li key={label}><svg width="20" height="12" aria-hidden="true"><line x1="0" y1="6" x2="20" y2="6" stroke={color} strokeWidth="2" strokeDasharray={dash} /></svg> {label}</li>)}
          </ul>
        </div>
      </div>
    </Widget>
  );
}
