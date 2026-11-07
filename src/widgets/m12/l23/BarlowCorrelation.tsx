import { useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, Player, useStepper, LineChart } from '@/widgets/kit';
import { makeToy, trainBarlow, effRank, num, panelTitle, SvgText, divColor, useWidth, useNarrow, p2 } from './lib';

/*
  Interactivo «La matriz de correlación cruzada» de m12-l23.
  Pregunta: ¿qué hace cada término de Barlow Twins con la matriz C entre las dos vistas?
  Codificador lineal z = W x sobre los datos de juguete (4 direcciones invariantes entre vistas, 4 de «estilo» propias
  de cada vista y ruido isótropo; ver makeToy), entrenado con Adam sobre L = Σ(1 − C_ii)² + λ Σ_{i≠j} C_ij².
  Se muestra C en cada paso, el espectro de la matriz de correlación de una vista (suma d) y las dos partes de la pérdida.
*/

const LAMS = ['0', '0.005', '0.05', '0.5', '2'] as const;
type Lam = (typeof LAMS)[number];
const TOYDATA = makeToy();

export default function BarlowCorrelation() {
  const narrow = useNarrow();
  const [lam, setLam] = useState<Lam>('0.05');
  const [dim, setDim] = useState<'4' | '6'>('4');
  const snaps = useMemo(() => trainBarlow(TOYDATA, Number(lam), Number(dim)), [lam, dim]);
  const stepper = useStepper(snaps.length, { interval: 120, startAtEnd: true });
  const k = Math.min(stepper.step, snaps.length - 1);
  const S = snaps[k];
  const d = S.C.length;
  const [ref, w] = useWidth<HTMLDivElement>(520, 260);

  const reset = () => {
    setLam('0.05');
    setDim('4');
    stepper.setPlaying(false);
    stepper.setStep(snaps.length - 1);
  };

  const diag = S.C.map((row, i) => row[i]);
  let maxOff = 0;
  S.C.forEach((row, i) => row.forEach((v, j) => (j !== i ? (maxOff = Math.max(maxOff, Math.abs(v))) : null)));
  const er = effRank(S.spec.map(Math.sqrt));
  const nHigh = diag.filter((v) => v > 0.9).length;

  // geometría del mapa de calor
  const W = Math.max(260, w);
  const side = Math.min(narrow ? W - 40 : W * 0.56, 300);
  const pad = 26;
  const cell = (side - pad) / d;
  const specW = W - side - 24;
  const showSpecRight = !narrow && specW > 150;
  const specBoxW = showSpecRight ? specW : W - 10;
  const specH = 150;
  const maxSpec = Math.max(d, ...S.spec);

  const terms = [
    { name: 'invarianza', color: 'var(--viz-1)', points: snaps.map((s) => [s.t, Math.max(1e-4, s.inv)] as [number, number]) },
    { name: 'redundancia', color: 'var(--viz-8)', points: snaps.map((s) => [s.t, Math.max(1e-4, s.red)] as [number, number]) },
  ];

  const spectrum = (
    <svg viewBox={`0 0 ${p2(specBoxW)} ${specH}`} width={p2(specBoxW)} height={specH} role="img" aria-label="Espectro de la matriz de correlación de una vista" style={{ display: 'block', maxWidth: '100%' }}>
      <line x1={0} x2={p2(specBoxW)} y1={specH - 20} y2={specH - 20} stroke="var(--viz-axis)" />
      {/* nivel 1: espectro de una representación blanqueada */}
      <line x1={0} x2={p2(specBoxW)} y1={p2(specH - 20 - (1 / maxSpec) * (specH - 40))} y2={p2(specH - 20 - (1 / maxSpec) * (specH - 40))} stroke="var(--ink-3)" strokeDasharray="4 3" />
      <SvgText x={specBoxW - 2} y={specH - 20 - (1 / maxSpec) * (specH - 40) - 4} anchor="end" size={10} color="var(--ink-3)">
        blanqueada: todos 1
      </SvgText>
      {S.spec.map((v, i) => {
        const bw = specBoxW / d;
        const hh = p2((v / maxSpec) * (specH - 40));
        return (
          <g key={i}>
            <rect x={p2(i * bw + bw * 0.2)} y={p2(specH - 20 - hh)} width={p2(bw * 0.6)} height={hh} fill="var(--viz-3)" opacity={0.85} rx={2} />
            <SvgText x={i * bw + bw / 2} y={specH - 20 - hh - 4} anchor="middle" size={10} weight={500}>
              {num(v, 2)}
            </SvgText>
            <SvgText x={i * bw + bw / 2} y={specH - 5} anchor="middle" size={10}>
              {`λ${i + 1}`}
            </SvgText>
          </g>
        );
      })}
    </svg>
  );

  return (
    <Widget
      onReset={reset}
      hint="Cambia λ y la dimensión de salida, y reproduce el entrenamiento. Azul es correlación positiva y rojo, negativa."
      controls={
        <>
          <Segmented label="Peso de la redundancia $\lambda$" value={lam} onChange={setLam} options={LAMS.map((l) => ({ value: l, label: l }))} />
          <Segmented
            label="Dimensión de salida $d$"
            value={dim}
            onChange={setDim}
            options={[
              { value: '4', label: '4 (= direcciones invariantes)' },
              { value: '6', label: '6 (sobran 2)' },
            ]}
          />
          <Player stepper={stepper} label={(s) => `paso ${snaps[Math.min(s, snaps.length - 1)].t}`} />
        </>
      }
      readouts={
        <>
          <Readout label="Invarianza $\sum_i (1 - C_{ii})^2$" value={num(S.inv, 3)} />
          <Readout label="Redundancia $\sum_{i \neq j} C_{ij}^2$" value={num(S.red, 3)} />
          <Readout label="Diagonal $C_{ii}$" value={diag.map((v) => num(v, 2)).join('  ')} />
          <Readout label="Mayor $|C_{ij}|$ fuera de la diagonal" value={num(maxOff, 2)} emphasis />
          <Readout label="Rango efectivo de una vista" value={`${num(er, 2)} de ${d}`} />
          {maxOff > 0.6 && (
            <Callout tone="warn">
              <RichText text="Las componentes están muy correlacionadas: varias dimensiones repiten la misma característica. Es colapso dimensional aunque la diagonal esté cerca de 1." />
            </Callout>
          )}
          {maxOff <= 0.6 && nHigh < d && (
            <Callout tone="info">
              <RichText text={`Solo ${nHigh} de ${d} componentes tienen $C_{ii} > 0.9$: no hay más direcciones invariantes que repartir, y las demás pagan en invarianza.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0 }}>
            <div style={panelTitle}>
              <RichText text={`Correlación cruzada $\\mat{C}$ entre vistas (paso ${S.t})`} />
            </div>
            <svg viewBox={`0 0 ${p2(side)} ${p2(side)}`} width={p2(side)} height={p2(side)} role="img" aria-label="Mapa de calor de la matriz de correlación cruzada" style={{ display: 'block', maxWidth: '100%' }}>
              {S.C.map((row, i) =>
                row.map((v, j) => (
                  <g key={`${i}-${j}`}>
                    <rect x={p2(pad + j * cell)} y={p2(pad + i * cell)} width={p2(cell - 1.5)} height={p2(cell - 1.5)} fill={divColor(v)} rx={2} stroke={i === j ? 'var(--ink-3)' : 'none'} strokeWidth={i === j ? 1 : 0} />
                    <SvgText x={pad + j * cell + cell / 2} y={pad + i * cell + cell / 2 + 4} anchor="middle" size={d > 4 ? 10 : 11} weight={500} color="var(--ink)">
                      {num(v, 2)}
                    </SvgText>
                  </g>
                )),
              )}
              {Array.from({ length: d }, (_, i) => (
                <g key={i}>
                  <SvgText x={pad + i * cell + cell / 2} y={pad - 8} anchor="middle" size={10}>{`B${i + 1}`}</SvgText>
                  <SvgText x={pad - 5} y={pad + i * cell + cell / 2 + 4} anchor="end" size={10}>{`A${i + 1}`}</SvgText>
                </g>
              ))}
            </svg>
          </div>
          <div style={{ minWidth: 0, flex: showSpecRight ? '1 1 0' : '1 1 100%' }}>
            <div style={panelTitle}>
              <RichText text="Espectro de la correlación de la vista A, $\tfrac1B\hat{\mat{Z}}_A^\top\hat{\mat{Z}}_A$" />
            </div>
            {spectrum}
          </div>
        </div>
        <div style={{ ...panelTitle, marginTop: '0.6rem' }}>
          <RichText text="Las dos partes de la pérdida durante el entrenamiento (escala logarítmica)" />
        </div>
        <LineChart series={terms} height={170} marker={S.t} x={{ label: 'paso de Adam', domain: [0, snaps[snaps.length - 1].t] }} y={{ label: 'valor', log: true, domain: [1e-3, 20] }} />
      </div>
    </Widget>
  );
}
