import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useWidth, useNarrow, num, fmtCount, Chart, logTicks, pathOf, panelTitle, SvgText } from './lib';
import { bestRelMse, requiredN, logGrid } from './core';

/*
  Interactivo 4 de m12-l04: cuántos datos pide cada dimensión.
  Pregunta: ¿cuántos datos necesita una KDE gaussiana para estimar la densidad de N(0, I_d) en su moda con un error relativo dado?
  Modelo explícito (sin simulación): el error cuadrático medio relativo en el origen de la KDE gaussiana con núcleo producto de
  ancho h y n datos N(0, I_d) tiene forma cerrada (core.ts, relMseOrigin):
    sesgo = (2π(1+h²))^(−d/2) − (2π)^(−d/2),   varianza = (E[K_h²] − E[K_h]²)/n,
  y se minimiza sobre h con búsqueda de sección áurea. Es el criterio de Silverman (1986, tabla 4.2): error relativo del 10 %.
  Para d = 1..10 reproduce su tabla: 4, 19, 67, 223, 768, 2788, 10730, 43684, 187275, 841566 datos (la tabla del libro redondea).
*/

const DS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const NG = logGrid(10, 1e8, 36);

export default function KdeCurse({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);
  const [d, setD] = useState(5);
  const [lt, setLt] = useState(Math.log10(0.1));
  const [ln, setLn] = useState(3);
  const target = 10 ** lt;
  const nUser = Math.round(10 ** ln);

  const req = useMemo(() => DS.map((dd) => requiredN(dd, target)), [target]);
  const curves = useMemo(() => DS.map((dd) => NG.map((n) => bestRelMse(dd, n).err)), []);
  const best = useMemo(() => bestRelMse(d, nUser), [d, nUser]);
  const hAtReq = useMemo(() => bestRelMse(d, req[d - 1]).h, [d, req]);

  const reset = () => {
    setD(5);
    setLt(Math.log10(0.1));
    setLn(3);
  };

  const nd = req[d - 1];
  const ratio = d > 1 ? nd / req[d - 2] : NaN;
  const factor10 = 10 ** ((4 + d) / 4);
  const msg =
    d === 1
      ? (en ? `In dimension 1, ${fmtCount(nd)} samples give a relative squared error of ${num(target * 100, 0)}% at the mode. Increase the dimension.` : `En dimensión 1, ${fmtCount(nd)} datos bastan para un error cuadrático relativo del ${num(target * 100, 0)} % en la moda. Sube la dimensión.`)
      : (en ? `Dimension ${d} requires ${fmtCount(nd)} samples, ${num(ratio, 1)} times the requirement in dimension ${d - 1}. With your n = ${fmtCount(nUser)}, the best relative MSE is ${num(best.err * 100, 1)}% (RMSE ${num(Math.sqrt(best.err) * 100, 0)}% of f(0)).` : `En dimensión ${d} hacen falta ${fmtCount(nd)} datos (${num(ratio, 1)} veces los de la dimensión ${d - 1}). Con tu n = ${fmtCount(nUser)} el mejor error posible es del ${num(best.err * 100, 1)} % en MSE relativo (RMSE ${num(Math.sqrt(best.err) * 100, 0)} % de f(0)).`);

  const H1 = narrow ? 190 : 215;
  const H2 = narrow ? 190 : 215;
  // el eje crece con lo que pide la tolerancia elegida (con un 2 %, d = 10 pide unos 4.5·10^8 datos)
  const yReqDom: [number, number] = [1, Math.max(1e7, 10 ** Math.ceil(Math.log10(req[req.length - 1] * 3)))];

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Change dimension and your error tolerance. Both charts use the optimal bandwidth at each point. Even under these ideal conditions, the sample requirement rises sharply." : "Cambia la dimensión y el error que toleras. Las dos gráficas usan el ancho de banda óptimo en cada punto: es el mejor caso para la KDE, y aun así el coste explota."}
      controls={
        <>
          <Slider label={en ? "Dimension $d$" : "Dimensión $d$"} value={d} min={1} max={10} step={1} onChange={setD} format={(v) => String(v)} color="var(--viz-1)" />
          <Slider label={en ? "Tolerated relative squared error" : "Error cuadrático relativo tolerado"} value={lt} min={Math.log10(0.02)} max={Math.log10(0.5)} step={0.01} onChange={setLt} format={(v) => `${num(10 ** v * 100, 1)} %`} />
          <Slider label={en ? "Available samples $n$" : "Datos de que dispones $n$"} value={ln} min={1} max={7} step={0.05} onChange={setLn} format={(v) => fmtCount(Math.round(10 ** v))} color="var(--viz-2)" />
        </>
      }
      readouts={
        <>
          <Readout label={(en ? `Samples needed at $d = ${d}$` : `Datos necesarios en $d = ${d}$`)} value={fmtCount(nd)} emphasis />
          <Readout label={en ? "Ratio to the previous dimension" : "Cociente con la dimensión anterior"} value={Number.isFinite(ratio) ? `×${num(ratio, 1)}` : (en ? "n/a" : 'n.d.')} />
          <Readout label={en ? "Optimal h at that sample size" : "h óptimo con esos datos"} value={num(hAtReq, 3)} />
          <Readout label={en ? "Relative error with your $n$" : "Error relativo con tu $n$"} value={`${num(best.err * 100, 1)} %`} color="var(--viz-2)" />
          <Readout label={en ? "Asymptotic exponent −4/(4+d)" : "Exponente asintótico −4/(4+d)"} value={num(-4 / (4 + d), 3)} />
          <Readout label={en ? "Sample multiplier to divide error by 10 (asymptotic)" : "Datos extra por dividir el error entre 10 (asintótico)"} value={`×${num(factor10, 0)}`} />
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gap: '0.45rem', minWidth: 0 }}>
        <div style={panelTitle}>{en ? 'Required sample size versus dimension (log scale)' : 'Datos necesarios frente a la dimensión (escala logarítmica)'}</div>
        <Chart
          width={w}
          height={H1}
          x={{ domain: [0.6, 10.4], ticks: DS.map((v) => ({ v, label: String(v) })), label: (en ? "dimension d" : 'dimensión d') }}
          y={{ domain: yReqDom, log: true, ticks: logTicks(yReqDom[0], yReqDom[1], [1]) }}
          ariaLabel={en ? "Required sample size versus dimension" : "Tamaño muestral necesario frente a la dimensión"}
        >
          {(c) => (
            <g>
              <path d={pathOf(DS, req, c)} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} />
              {DS.map((dd) => (
                <circle key={dd} cx={c.sx(dd)} cy={c.sy(req[dd - 1])} r={dd === d ? 7 : 4} fill={dd === d ? 'var(--viz-1)' : 'var(--ink-2)'} stroke="var(--viz-surface)" strokeWidth={1.8} />
              ))}
              <SvgText x={c.sx(d)} y={c.sy(nd) - 12} anchor={d > 8 ? 'end' : 'middle'} color="var(--ink)">
                {fmtCount(nd)}
              </SvgText>
            </g>
          )}
        </Chart>
        <div style={panelTitle}>{en ? 'Best achievable relative error versus n. Gray curves show other dimensions, from 1 on the left to 10 on the right.' : 'Mejor error relativo alcanzable frente a n (curvas grises: las otras dimensiones, de la 1 a la izquierda a la 10 a la derecha)'}</div>
        <Chart
          width={w}
          height={H2}
          x={{ domain: [NG[0], NG[NG.length - 1]], log: true, ticks: logTicks(NG[0], NG[NG.length - 1], [1]), label: (en ? "sample count n" : 'datos n') }}
          y={{ domain: [1e-3, 1.5], log: true, ticks: logTicks(1e-3, 1.5, [1]) }}
          ariaLabel={en ? "Relative error versus sample count" : "Error relativo frente al número de datos"}
        >
          {(c) => (
            <g>
              {DS.map((dd) => (dd === d ? null : <path key={dd} d={pathOf(NG, curves[dd - 1], c)} fill="none" stroke="var(--ink-3)" strokeWidth={1} opacity={0.55} />))}
              <path d={pathOf(NG, curves[d - 1], c)} fill="none" stroke="var(--viz-1)" strokeWidth={2.6} />
              <line x1={c.x0} x2={c.x1} y1={c.sy(target)} y2={c.sy(target)} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="5 4" />
              <line x1={c.sx(nUser)} x2={c.sx(nUser)} y1={c.y0} y2={c.y1} stroke="var(--viz-2)" strokeWidth={1.4} strokeDasharray="3 3" />
              <circle cx={c.sx(nUser)} cy={c.sy(Math.max(1e-3, Math.min(1.5, best.err)))} r={5} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
              <circle cx={c.sx(nd)} cy={c.sy(target)} r={5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
            </g>
          )}
        </Chart>
      </div>
      <Legend
        items={[
          { label: (en ? "selected dimension" : 'dimensión elegida'), color: 'var(--viz-1)', kind: 'line' },
          { label: (en ? "other dimensions" : 'otras dimensiones'), color: 'var(--ink-3)', kind: 'line' },
          { label: (en ? "tolerated error" : 'error tolerado'), color: 'var(--ink-2)', kind: 'dash' },
          { label: (en ? "your n" : 'tu n'), color: 'var(--viz-2)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
