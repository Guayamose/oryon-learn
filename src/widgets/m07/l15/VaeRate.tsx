import { useCallback, useMemo, useState } from 'react';
import { Widget, Plot, Contours, Curve, Polygon, Segment, Label, Slider, Button, Readout, Callout, RichText, Legend, useWidth, useNarrow, type Vec2 } from '@/widgets/kit';
import { num, px, normalPdf, svgText, panelTitle } from './lib';

/*
  Interactivo 4 de m07-l15: «La tasa de un VAE descompuesta».
  Pregunta: ¿qué mide el término KL de un VAE y por qué una KL pequeña (o grande) no dice si el latente sirve?
  Datos 1D: mezcla ½N(−2, 0.5²) + ½N(2, 0.5²). Codificador gaussiano de juguete q(z|x) = N(a x + b, σ_e²) y prior
  p(z) = N(0, 1). La tasa E_x D(q(z|x)‖p(z)) tiene forma cerrada y se descompone en I_q(X;Z) + D(q(z)‖p(z)), con q(z)
  la marginal agregada (aquí, una mezcla de dos gaussianas, también exacta). La figura muestra la densidad conjunta
  q(x, z), la recta del codificador, la marginal agregada frente al prior y la barra de la tasa partida en sus dos
  sumandos. Con a = 0 el latente no lleva información: colapso (tasa 0) o desperdicio (tasa > 0 sin información).
*/

const MX = 2;
const SX = 0.5;
const XR: [number, number] = [-3.5, 3.5];
const ZR: [number, number] = [-4, 4];
const NZ = 1121;
const ZMIN = -14; // la media de q(z|x) llega a ±(1.5·2 + 2) = ±5 y su desviación a 1.7: la malla cubre más de 5 desviaciones
const ZMAX = 14;
const DZ = (ZMAX - ZMIN) / (NZ - 1);
const zs = Array.from({ length: NZ }, (_, i) => ZMIN + i * DZ);

const C_I = 'var(--viz-1)';
const C_D = 'var(--viz-2)';
const C_ENC = 'var(--viz-5)';
const C_PRIOR = 'var(--ink-2)';

const pX = (x: number) => 0.5 * normalPdf(x, -MX, SX) + 0.5 * normalPdf(x, MX, SX);

function analyse(a: number, b: number, se: number) {
  // tasa: E_x ½(σ_e² + μ_x² − 1 − log σ_e²), con E[μ_x²] = a²(m² + s²) + b² (la media de x es 0)
  const rate = 0.5 * (se * se + a * a * (MX * MX + SX * SX) + b * b - 1 - Math.log(se * se));
  const sz = Math.sqrt(a * a * SX * SX + se * se);
  const qz = zs.map((z) => 0.5 * normalPdf(z, -a * MX + b, sz) + 0.5 * normalPdf(z, a * MX + b, sz));
  let dm = 0;
  for (let i = 0; i < NZ; i++) {
    const q = qz[i];
    if (q > 1e-300) dm += q * (Math.log(q) - Math.log(normalPdf(zs[i], 0, 1))) * DZ;
  }
  dm = Math.max(0, dm);
  const mi = Math.max(0, rate - dm);
  return { rate, dm, mi, sz, qz };
}

const PRESETS = {
  util: { a: 0.45, b: 0, se: 0.3 },
  colapso: { a: 0, b: 0, se: 1 },
  desperdicio: { a: 0, b: 1.5, se: 1 },
  ancho: { a: 1.2, b: 0, se: 0.3 },
};

export default function VaeRate({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [a, setA] = useState(PRESETS.util.a);
  const [b, setB] = useState(PRESETS.util.b);
  const [se, setSe] = useState(PRESETS.util.se);
  const [barRef, bw] = useWidth<HTMLDivElement>(520, 240);
  const narrow = useNarrow();

  const res = useMemo(() => analyse(a, b, se), [a, b, se]);
  const joint = useCallback((x: number, z: number) => pX(x) * normalPdf(z, a * x + b, se), [a, b, se]);
  const jmax = useMemo(() => {
    // máximo aproximado de la conjunta: en x = ±m, z sobre la recta
    return pX(MX) * normalPdf(0, 0, se);
  }, [se]);
  const levels = useMemo(() => [0.03, 0.1, 0.22, 0.4, 0.6, 0.8].map((f) => f * jmax), [jmax]);
  const fill = useCallback((_l: number, i: number) => `var(--seq-${100 + 100 * i})`, []);

  const sideMax = Math.max(0.45, ...res.qz) * 1.08;
  const qzPts: Vec2[] = zs.filter((z) => z >= ZR[0] && z <= ZR[1]).map((z) => [0.5 * normalPdf(z, -a * MX + b, res.sz) + 0.5 * normalPdf(z, a * MX + b, res.sz), z]);
  const qzPoly: Vec2[] = [[0, ZR[0]], ...qzPts, [0, ZR[1]]];
  const priorPts: Vec2[] = zs.filter((z) => z >= ZR[0] && z <= ZR[1]).map((z) => [normalPdf(z, 0, 1), z]);

  const H = narrow ? 250 : 300;
  const scaleMax = Math.max(3, res.rate * 1.1);
  const BH = 50;
  const ml = 8;
  const W = bw - 2 * ml;
  const Xb = (v: number) => ml + (v / scaleMax) * W;

  const note = (() => {
    if (res.rate < 0.02)
      return { tone: 'warn' as const, text: (en ? 'Posterior collapse: $q(z\\,|\\,x) = p(z)$ for every $x$. KL is zero and the latent carries no bits about $x$; a powerful decoder would ignore it.' : 'Colapso posterior: $q(z\\,|\\,x) = p(z)$ para todo $x$. La KL es nula y el latente no lleva ningún bit sobre $x$; un decodificador potente lo ignoraría.') };
    if (res.mi < 0.02)
      return { tone: 'warn' as const, text: en ? `The rate is ${num(res.rate, 2)} nats and carries nothing: it is entirely $\\KL(q(z)\\,\\|\\,p(z))$, mismatch between the aggregated marginal and the prior. A large KL does not guarantee a useful latent either.` : `La tasa es ${num(res.rate, 2)} nats y no transporta nada: toda ella es $\\KL(q(z)\\,\\|\\,p(z))$, desajuste entre la marginal agregada y el prior. Una KL grande tampoco garantiza un latente útil.` };
    if (res.dm > 0.4 * res.rate)
      return { tone: 'info' as const, text: en ? `${num((100 * res.dm) / res.rate, 0)} % of the rate is spent because $q(z)$ differs from the prior. That part is not information about $x$: it is the cost of a poorly fitted prior.` : `${num((100 * res.dm) / res.rate, 0)} % de la tasa se va en que $q(z)$ no se parece al prior. Esa parte no es información sobre $x$: es el precio de un prior mal ajustado.` };
    return { tone: 'good' as const, text: en ? `Useful latent: ${num(res.mi, 2)} nats of mutual information and only ${num(res.dm, 2)} of mismatch with the prior. Lower $\\sigma_e$ so that $I$ grows as $-\\log\\sigma_e$.` : `Latente útil: ${num(res.mi, 2)} nats de información mutua y solo ${num(res.dm, 2)} de desajuste con el prior. Baja $\\sigma_e$ para que $I$ crezca como $-\\log\\sigma_e$.` };
  })();

  const set = (p: { a: number; b: number; se: number }) => {
    setA(p.a);
    setB(p.b);
    setSe(p.se);
  };

  return (
    <Widget
      onReset={() => set(PRESETS.util)}
      hint={en ? "Adjust the encoder gain, offset, and noise, or try the button presets." : "Mueve la ganancia, el desplazamiento y el ruido del codificador, o prueba los casos de los botones."}
      controls={
        <>
          <Slider label={en ? "Gain $a$ (mean $a x + b$)" : "Ganancia $a$ (media $a x + b$)"} value={a} min={-1.5} max={1.5} step={0.05} onChange={setA} color={C_ENC} format={(v) => num(v, 2)} />
          <Slider label={en ? "Offset $b$" : "Desplazamiento $b$"} value={b} min={-2} max={2} step={0.05} onChange={setB} color={C_ENC} format={(v) => num(v, 2)} />
          <Slider label={en ? "Encoder noise $\\sigma_e$" : "Ruido del codificador $\\sigma_e$"} value={se} min={0.1} max={1.5} step={0.01} onChange={setSe} color={C_ENC} format={(v) => num(v, 2)} />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={() => set(PRESETS.util)}>{en ? "Useful" : "Útil"}</Button>
            <Button onClick={() => set(PRESETS.colapso)}>{en ? "Collapse" : "Colapso"}</Button>
            <Button onClick={() => set(PRESETS.desperdicio)}>{en ? "Shifted" : "Desplazado"}</Button>
            <Button onClick={() => set(PRESETS.ancho)}>{en ? "Too wide" : "Demasiado ancho"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Rate $\\E_x \\KL(q(z|x)\\,\\|\\,p(z))$" : "Tasa $\\E_x \\KL(q(z|x)\\,\\|\\,p(z))$"} value={`${num(res.rate, 3)} nats`} emphasis />
          <Readout label="$I_q(X; Z)$" value={`${num(res.mi, 3)} nats`} color={C_I} />
          <Readout label="$\KL(q(z)\,\|\,p(z))$" value={`${num(res.dm, 3)} nats`} color={C_D} />
          <Readout label={en ? "Mean / variance of $q(z)$" : "Media / varianza de $q(z)$"} value={`${num(b, 2)} / ${num(a * a * (MX * MX + SX * SX) + se * se, 3)}`} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2.4fr) minmax(0, 1fr)', gap: '0.5rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Joint $q(x, z) = p(x)\\,q(z\\,|\\,x)$" : "Conjunta $q(x, z) = p(x)\\,q(z\\,|\\,x)$"} />
          </div>
          <Plot x={XR} y={ZR} equal={false} height={H} grid={false} axes={false} ticks={false} margin={{ left: 22, bottom: 20, top: 6, right: 6 }} ariaLabel={en ? "Joint density of data and latent variable with encoder mean line" : "Densidad conjunta de datos y latente con la recta media del codificador"}>
            <Contours f={joint} levels={levels} color="none" width={0} resolution={narrow ? 90 : 120} fillRamp={fill} />
            <Segment from={[XR[0], 0]} to={[XR[1], 0]} color="var(--viz-axis)" width={1} />
            <Segment from={[0, ZR[0]]} to={[0, ZR[1]]} color="var(--viz-axis)" width={1} />
            <Segment from={[XR[0], a * XR[0] + b]} to={[XR[1], a * XR[1] + b]} color={C_ENC} width={2} dashed />
            {[-3, -2, -1, 1, 2, 3].map((t) => (
              <Label key={`x${t}`} at={[t, ZR[0]]} text={num(t, 0)} offset={[0, 11]} size={11} color="var(--viz-text)" />
            ))}
            {[-3, -2, -1, 0, 1, 2, 3].map((t) => (
              <Label key={`z${t}`} at={[XR[0], t]} text={num(t, 0)} offset={[-11, 0]} size={11} color="var(--viz-text)" />
            ))}
            <Label at={[XR[1], ZR[0]]} tex="x" offset={[-8, -12]} size={13} />
            <Label at={[XR[0], ZR[1]]} tex="z" offset={[10, 10]} size={13} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text="$q(z)$ y $p(z)$" />
          </div>
          <Plot x={[0, sideMax]} y={ZR} equal={false} height={H} grid={false} axes={false} ticks={false} margin={{ left: 4, bottom: 20, top: 6, right: 6 }} ariaLabel={en ? "Aggregated latent marginal versus prior" : "Marginal agregada del latente frente al prior"}>
            <Polygon points={qzPoly} fill={C_I} fillOpacity={0.22} />
            <Curve points={qzPts} color={C_I} width={2.25} />
            <Curve points={priorPts} color={C_PRIOR} width={1.75} dashed />
            <Segment from={[0, ZR[0]]} to={[0, ZR[1]]} color="var(--viz-axis)" width={1} />
          </Plot>
        </div>
      </div>
      <div ref={barRef} style={{ minWidth: 0, marginTop: '0.5rem' }}>
        <div style={panelTitle}>
          <RichText text={en ? "The rate decomposed: $\\E_x \\KL(q(z|x)\\,\\|\\,p(z)) = I_q(X;Z) + \\KL(q(z)\\,\\|\\,p(z))$" : "La tasa partida: $\\E_x \\KL(q(z|x)\\,\\|\\,p(z)) = I_q(X;Z) + \\KL(q(z)\\,\\|\\,p(z))$"} />
        </div>
        <svg width={bw} height={BH} role="img" aria-label={en ? "Rate bar decomposed into mutual information and marginal mismatch" : "Barra de la tasa descompuesta en información mutua y desajuste marginal"} style={{ display: 'block', maxWidth: '100%' }}>
          <rect x={ml} y={6} width={px(W)} height={20} fill="var(--surface-2)" rx={3} />
          <rect x={ml} y={6} width={px(Math.max(0, Xb(res.mi) - ml))} height={20} fill={C_I} />
          <rect x={px(Xb(res.mi))} y={6} width={px(Math.max(0, Xb(res.mi + res.dm) - Xb(res.mi)))} height={20} fill={C_D} />
          {Array.from({ length: Math.floor(scaleMax) + 1 }, (_, i) => i).map((t) => (
            <g key={t}>
              <line x1={px(Xb(t))} x2={px(Xb(t))} y1={26} y2={31} stroke="var(--viz-axis)" />
              <text x={px(Xb(t))} y={44} textAnchor={t === 0 ? 'start' : 'middle'} style={svgText}>
                {t === 0 ? '0 nats' : num(t, 0)}
              </text>
            </g>
          ))}
        </svg>
        <Legend
          items={[
            { label: (en ? '$I_q(X;Z)$: information about $x$' : '$I_q(X;Z)$: información sobre $x$'), color: C_I, kind: 'area' },
            { label: (en ? '$\\KL(q(z)\\,\\|\\,p(z))$: mismatch with the prior' : '$\\KL(q(z)\\,\\|\\,p(z))$: desajuste con el prior'), color: C_D, kind: 'area' },
            { label: (en ? 'encoder mean $a x + b$' : 'media del codificador $a x + b$'), color: C_ENC, kind: 'dash' },
            { label: 'prior $p(z) = \\mathcal{N}(0, 1)$', color: C_PRIOR, kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
