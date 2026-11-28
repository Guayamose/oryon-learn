import { useState } from 'react';
import { Widget, Slider, Readout, Legend, RichText, Callout, Toggle } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linePath, f2, pctf, kappaModel } from './lib';

/*
  Interactivo 5 de m05-l13: la paradoja de la prevalencia del kappa de Cohen.
  Pregunta: dos anotadores igual de buenos, ¿por qué su kappa cae cuando la clase de interés se vuelve rara?
  Modelo: la clase verdadera es positiva con probabilidad π; cada anotador acierta con probabilidad a, de forma independiente
  dada la clase. El acuerdo observado es p_o = a² + (1 − a)², que no depende de π, pero el esperado por azar
  p_e = m² + (1 − m)² sí (m es la marginal de «positivo» de cada anotador), y κ = (p_o − p_e)/(1 − p_e) se desploma.
  Panel izquierdo: el mosaico de la tabla 2 × 2 y la descomposición del acuerdo en azar, mejora sobre el azar y desacuerdo.
  Panel derecho: κ frente a π para varias exactitudes; la línea discontinua es el PABAK 2p_o − 1, que no depende de π.
*/

const C_AGREE = 'var(--viz-1)';
const C_DIS = 'var(--viz-8)';
const C_CHANCE = 'var(--ink-3)';
const C_KAP = 'var(--viz-5)';
const ACCS = [0.8, 0.9, 0.95, 0.99];
const ACC_COLORS = ['var(--viz-4)', 'var(--viz-2)', 'var(--viz-7)', 'var(--viz-3)'];

export default function KappaPrevalence({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [pi, setPi] = useState(0.5);
  const [acc, setAcc] = useState(0.9);
  const [pabak, setPabak] = useState(true);
  const [refA, wA] = useWidth<HTMLDivElement>(360, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 240);

  const k = kappaModel(pi, acc);
  const pabakV = 2 * k.po - 1;

  /* mosaico */
  const sq = Math.min(wA - 24, narrow ? 190 : 210);
  const mx0 = Math.round(((wA - sq) / 2) * 100) / 100;
  const my0 = 8;
  const m = k.marg;
  const [[pp, pn], [, nn]] = k.table;
  // columna izquierda: A dice «+» (arriba B «+», acuerdo; abajo B «−», desacuerdo); derecha: A dice «−»
  const rects = [
    { x: 0, w: m, y: 0, h: pp / Math.max(m, 1e-9), agree: true, val: pp },
    { x: 0, w: m, y: pp / Math.max(m, 1e-9), h: pn / Math.max(m, 1e-9), agree: false, val: pn },
    { x: m, w: 1 - m, y: 0, h: pn / Math.max(1 - m, 1e-9), agree: false, val: pn },
    { x: m, w: 1 - m, y: pn / Math.max(1 - m, 1e-9), h: nn / Math.max(1 - m, 1e-9), agree: true, val: nn },
  ];

  /* descomposición del acuerdo */
  const barY = my0 + sq + 38;
  const barH = 26;
  const bx0 = 14;
  const bx1 = wA - 14;
  const sxBar = (v: number) => Math.round((bx0 + v * (bx1 - bx0)) * 100) / 100;
  const hA = barY + barH + 52;
  const braceLabel = `${en ? (narrow ? 'room above chance' : 'possible improvement above chance') : (narrow ? 'margen sobre el azar' : 'lo que se puede mejorar sobre el azar')}: ${pctf(1 - k.pe, 0)}`;
  const kapLabel = `κ = ${f2(k.po - k.pe, 2)} / ${f2(1 - k.pe, 2)} = ${f2(k.kappa, 2)}`;
  // centra la etiqueta en su tramo sin que se salga del lienzo (anchura estimada a partir del número de caracteres)
  const fitX = (cx: number, s: string) => {
    const half = s.length * 3.3;
    return Math.round(Math.max(half + 2, Math.min(wA - half - 2, cx)) * 100) / 100;
  };

  /* panel derecho */
  const hB = narrow ? 270 : 330;
  const mB = { l: 40, r: 14, t: 14, b: 40 };
  const sxB = scaleOf(0, 0.5, mB.l, wB - mB.r);
  const syB = scaleOf(0, 1, hB - mB.b, mB.t);
  const pis = Array.from({ length: 100 }, (_, i) => 0.003 + (0.497 * i) / 99);
  const curve = (a: number) => pis.map((p) => kappaModel(p, a).kappa);

  const reset = () => {
    setPi(0.5);
    setAcc(0.9);
    setPabak(true);
  };

  const message =
    pi > 0.4
      ? (en ? `With balanced prevalence and annotators who are ${pctf(acc, 0)} accurate, $\\kappa = ${f2(k.kappa, 2)}$. Lower prevalence without changing accuracy.` : `Con prevalencia equilibrada y anotadores que aciertan el ${pctf(acc, 0)}, $\\kappa = ${f2(k.kappa, 2)}$. Baja la prevalencia sin tocar la exactitud.`)
      : (en ? `Annotators remain ${pctf(acc, 0)} accurate and observed agreement remains ${pctf(k.po, 1)}, but at prevalence ${pctf(pi, 1)} expected chance agreement rises to ${pctf(k.pe, 1)} and $\\kappa$ falls to ${f2(k.kappa, 2)}. Low $\\kappa$ does not imply poor annotators: the class may be rare.` : `Los anotadores siguen acertando el ${pctf(acc, 0)} y el acuerdo observado sigue siendo ${pctf(k.po, 1)}, pero con prevalencia ${pctf(pi, 1)} el acuerdo esperado por azar sube a ${pctf(k.pe, 1)} y $\\kappa$ baja a ${f2(k.kappa, 2)}. Un $\\kappa$ bajo no significa anotadores malos: puede significar clase rara.`);

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Hold accuracy fixed and lower prevalence: $p_o$ stays put, but $p_e$ rises and $\\kappa$ falls. PABAK is insensitive to prevalence at the cost of ignoring each annotator's chance agreement." : "Deja la exactitud fija y baja la prevalencia: $p_o$ no se mueve, pero $p_e$ crece y $\\kappa$ cae. El PABAK es insensible a la prevalencia a costa de ignorar el azar de cada anotador."}
      controls={
        <>
          <Slider label={en ? "Positive class prevalence $\\pi$" : "Prevalencia de la clase positiva $\\pi$"} value={pi} min={0.01} max={0.5} step={0.005} onChange={setPi} format={(v) => pctf(v, 1)} color={C_AGREE} />
          <Slider label={en ? "Accuracy of each annotator $a$" : "Exactitud de cada anotador $a$"} value={acc} min={0.6} max={0.995} step={0.005} onChange={setAcc} format={(v) => pctf(v, 1)} />
          <Toggle label={en ? "Show PABAK $2p_o - 1$" : "Mostrar el PABAK $2p_o - 1$"} checked={pabak} onChange={setPabak} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Observed agreement $p_o$" : "Acuerdo observado $p_o$"} value={pctf(k.po, 1)} />
          <Readout label={en ? "Chance agreement $p_e$ (using marginals)" : "Acuerdo por azar $p_e$ (con las marginales)"} value={pctf(k.pe, 1)} color={C_CHANCE} />
          <Readout label={en ? "Cohen's kappa $\\kappa$" : "Kappa de Cohen $\\kappa$"} value={f2(k.kappa, 3)} emphasis color={C_KAP} />
          <Readout label="PABAK $2p_o - 1$" value={f2(pabakV, 3)} />
          <Callout tone={k.kappa < 0.5 && k.po > 0.8 ? 'warn' : 'info'}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Expected agreement table (area = probability) and decomposition of $\\kappa$" : "Tabla de acuerdo esperada (área = probabilidad) y descomposición de $\\kappa$"} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <svg viewBox={`0 0 ${wA} ${hA}`} width={wA} height={hA} role="img" aria-label={en ? "Mosaic of two annotators' agreement table and decomposition into chance, improvement and disagreement" : "Mosaico de la tabla de acuerdo entre dos anotadores y descomposición del acuerdo en azar, mejora y desacuerdo"} style={{ display: 'block', maxWidth: '100%' }}>
              {rects.map((r, i) => {
                const x = Math.round((mx0 + r.x * sq) * 100) / 100;
                const y = Math.round((my0 + r.y * sq) * 100) / 100;
                const w = Math.round(r.w * sq * 100) / 100;
                const h = Math.round(r.h * sq * 100) / 100;
                return (
                  <g key={i}>
                    <rect x={x} y={y} width={Math.max(0, w - 1.5)} height={Math.max(0, h - 1.5)} fill={r.agree ? C_AGREE : C_DIS} fillOpacity={r.agree ? 0.75 : 0.5} rx={3} />
                    {w > 38 && h > 20 && (
                      <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" style={{ font: '700 12px var(--font-sans)', fill: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
                        {pctf(r.val, r.val < 0.1 ? 1 : 0)}
                      </text>
                    )}
                  </g>
                );
              })}
              <text x={mx0 + (m * sq) / 2} y={my0 + sq + 14} textAnchor="middle" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>{en ? 'A says +' : 'A dice «+»'}</text>
              <text x={mx0 + m * sq + ((1 - m) * sq) / 2} y={my0 + sq + 14} textAnchor="middle" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>{en ? 'A says −' : 'A dice «−»'}</text>
              <text x={mx0 - 6} y={my0 + 12} textAnchor="end" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>B «+»</text>
              <text x={mx0 - 6} y={my0 + sq - 4} textAnchor="end" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>B «−»</text>

              {/* barra de acuerdo */}
              <rect x={sxBar(0)} y={barY} width={Math.max(0, sxBar(k.pe) - sxBar(0))} height={barH} fill={C_CHANCE} fillOpacity={0.55} rx={3} />
              <rect x={sxBar(k.pe)} y={barY} width={Math.max(0, sxBar(k.po) - sxBar(k.pe))} height={barH} fill={C_KAP} fillOpacity={0.85} rx={3} />
              <rect x={sxBar(k.po)} y={barY} width={Math.max(0, sxBar(1) - sxBar(k.po))} height={barH} fill={C_DIS} fillOpacity={0.5} rx={3} />
              <SvgText x={(sxBar(0) + sxBar(k.pe)) / 2} y={barY + 17} anchor="middle" color="var(--ink)" size={11}>
                {k.pe > 0.18 ? `${en ? 'chance' : 'azar'} ${pctf(k.pe, 0)}` : ''}
              </SvgText>
              <SvgText x={(sxBar(k.pe) + sxBar(k.po)) / 2} y={barY + 17} anchor="middle" color="var(--ink)" size={11}>
                {k.po - k.pe > 0.14 ? `${en ? 'above chance' : 'sobre el azar'} ${pctf(k.po - k.pe, 0)}` : ''}
              </SvgText>
              <text x={sxBar(0)} y={barY - 6} style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>{en ? 'annotator agreement (100% = all)' : 'acuerdo entre anotadores (100 % = todo)'}</text>
              {/* llave del denominador */}
              <line x1={sxBar(k.pe)} x2={sxBar(1)} y1={barY + barH + 10} y2={barY + barH + 10} stroke="var(--ink)" strokeWidth={1.6} />
              <line x1={sxBar(k.pe)} x2={sxBar(k.pe)} y1={barY + barH + 5} y2={barY + barH + 15} stroke="var(--ink)" strokeWidth={1.6} />
              <line x1={sxBar(1)} x2={sxBar(1)} y1={barY + barH + 5} y2={barY + barH + 15} stroke="var(--ink)" strokeWidth={1.6} />
              <text x={fitX((sxBar(k.pe) + sxBar(1)) / 2, braceLabel)} y={barY + barH + 30} textAnchor="middle" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink)' }}>{braceLabel}</text>
              <text x={fitX((sxBar(k.pe) + sxBar(k.po)) / 2, kapLabel)} y={barY + barH + 46} textAnchor="middle" style={{ font: '700 11.5px var(--font-sans)', fill: C_KAP }}>{kapLabel}</text>
            </svg>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "$\\kappa$ versus prevalence for annotators of fixed accuracy" : "$\\kappa$ frente a la prevalencia, para anotadores de exactitud fija"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={[0, 0.1, 0.2, 0.3, 0.4, 0.5].map((v) => ({ v, label: `${Math.round(v * 100)} %` }))} yTicks={[0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => ({ v, label: f2(v, 1) }))} xLabel={en ? "positive class prevalence π" : "prevalencia de la clase positiva π"} yLabel="κ" ariaLabel={en ? "Cohen's kappa versus prevalence for different annotator accuracies" : "Kappa de Cohen frente a la prevalencia para distintas exactitudes de los anotadores"}>
              {ACCS.map((a, i) => (
                <path key={a} d={linePath(pis, curve(a), sxB, syB)} fill="none" stroke={ACC_COLORS[i]} strokeWidth={Math.abs(a - acc) < 0.003 ? 3 : 1.6} strokeOpacity={Math.abs(a - acc) < 0.003 ? 1 : 0.7} />
              ))}
              <path d={linePath(pis, curve(acc), sxB, syB)} fill="none" stroke={C_KAP} strokeWidth={3} />
              {pabak && <line x1={mB.l} x2={wB - mB.r} y1={syB(pabakV)} y2={syB(pabakV)} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="5 3" />}
              {pabak && (
                <SvgText x={sxB(0.27)} y={syB(pabakV) - 6} anchor="middle" color="var(--ink)" size={10.5}>
                  PABAK
                </SvgText>
              )}
              <line x1={sxB(pi)} x2={sxB(pi)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
              <circle cx={sxB(pi)} cy={syB(k.kappa)} r={6} fill={C_KAP} stroke="var(--viz-surface)" strokeWidth={1.6} />
              {ACCS.map((a, i) => (
                <SvgText key={a} x={sxB(0.47)} y={syB(kappaModel(0.47, a).kappa) - 6 < mB.t + 10 ? syB(kappaModel(0.47, a).kappa) + 14 : syB(kappaModel(0.47, a).kappa) - 6} anchor="end" color={ACC_COLORS[i]} size={10}>
                  {`a = ${Math.round(a * 100)} %`}
                </SvgText>
              ))}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'curve for selected accuracy' : 'curva de la exactitud elegida', color: C_KAP, kind: 'line' },
                ...(pabak ? [{ label: 'PABAK', color: 'var(--ink)', kind: 'dash' as const }] : []),
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
