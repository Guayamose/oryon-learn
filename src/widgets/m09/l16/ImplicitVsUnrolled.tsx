import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, LineChart, Slider, Readout, Callout, RichText, ControlGroup, Toggle, num, VIZ, ROLE } from '@/widgets/kit';
import { makeFP, unroll, fixedPoint, implicitGrad, FP_N } from './lib';

/*
  Interactivo 2 de m09-l16: implícito frente a desenrollado.
  Pregunta: si una capa es el punto fijo z* = tanh(Wz* + θx + b), ¿qué gradiente da retropropagar por k iteraciones y
  cuánto cuesta frente a diferenciar el punto fijo con el teorema de la función implícita?
  Modelo (n = 8, W simétrica con ‖W‖₂ = ρ, semilla fija): se itera desde z₀ = 0. La curva del estado es ‖z_k − z*‖; la
  del desenrollado, el error de d L(z_k)/dθ (la derivada exacta del programa de k iteraciones); la del implícito, el
  error de la fórmula implícita evaluada en z_k, con el sistema adjunto resuelto exacto o con m iteraciones de punto
  fijo. Todo se calcula en vivo.
*/

const K_MAX = 100;
const FLOOR = 1e-14;
/** puntos (k, error) hasta que el error cae al nivel del redondeo: por debajo de 1e-14 solo hay ruido, que además
    puede diferir en el último bit entre el servidor y el navegador */
const curve = (errs: number[]) => {
  const pts: [number, number][] = [];
  for (let k = 1; k < errs.length; k++) {
    const e = errs[k];
    pts.push([k, Math.max(FLOOR, e)]);
    if (!(e > FLOOR)) break;
  }
  return pts;
};
const C_STATE = 'var(--ink-3)';
const C_UNR = ROLE.v;
const C_IMP = VIZ(3);

export default function ImplicitVsUnrolled({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [rho, setRho] = useState(0.9);
  const [k, setK] = useState(20);
  const [exactAdj, setExactAdj] = useState(true);
  const [m, setM] = useState(10);
  // la gráfica se dibuja solo en el cliente: los errores del orden del redondeo pueden diferir en el último bit
  // entre el servidor y el navegador (implementaciones de tanh), y eso rompería la hidratación
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const model = useMemo(() => makeFP(rho), [rho]);
  const zStar = useMemo(() => fixedPoint(model), [model]);
  const Gref = useMemo(() => implicitGrad(model, zStar), [model, zStar]);
  const { zs, grads } = useMemo(() => unroll(model, K_MAX), [model]);
  const mAdj = exactAdj ? Infinity : m;
  const impl = useMemo(() => zs.map((z) => implicitGrad(model, z, mAdj)), [zs, model, mAdj]);

  const dist = (z: number[]) => Math.sqrt(z.reduce((s, zi, i) => s + (zi - zStar[i]) ** 2, 0));
  const series = [
    { name: tr("estado ‖z_k − z*‖", "state ‖z_k − z*‖"), color: C_STATE, points: curve(zs.map(dist)) },
    { name: tr("gradiente desenrollado", "unrolled gradient"), color: C_UNR, points: curve(grads.map((g) => Math.abs(g - Gref))) },
    { name: tr("gradiente implícito en z_k", "implicit gradient at z_k"), color: C_IMP, points: curve(impl.map((g) => Math.abs(g - Gref))) },
  ];
  const eUnr = Math.abs(grads[k] - Gref);
  const eImp = Math.abs(impl[k] - Gref);
  const eZ = dist(zs[k]);
  // tasa observada entre k = 10 y k = 30
  const rate = Math.pow(Math.max(FLOOR, dist(zs[30])) / dist(zs[10]), 1 / 20);

  const memUnr = k * FP_N;
  const memImp = 2 * FP_N; // z* y el adjunto u (más los vectores del solver, independientes de k)
  const maxMem = K_MAX * FP_N;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setRho(0.9);
        setK(20);
        setExactAdj(true);
        setM(10);
      }}
      hint={tr("Mueve $k$ y compara los errores de estado, desenrollado e implícito. Sube $\\rho$ hacia 1 y observa este ejemplo. Desactiva el adjunto exacto para ver el efecto de detener su iteración; la tabla identifica cada serie sin usar color.", "Move $k$ and compare the state, unrolled and implicit errors. Raise $\\rho$ toward 1 and observe this example. Turn off the exact adjoint to see the effect of stopping its iteration; the table identifies each series without color.")}
      controls={
        <>
          <ControlGroup title={tr("La capa", "The layer")}>
            <Slider label="$\rho = \norm{\mat{W}}_2$" value={rho} min={0.5} max={0.98} step={0.01} onChange={setRho} />
            <Slider label={tr("iteraciones hacia delante $k$", "forward iterations $k$")} value={k} min={1} max={K_MAX} step={1} onChange={setK} format={(x) => String(x)} />
          </ControlGroup>
          <ControlGroup title={tr("El sistema adjunto", "The adjoint system")}>
            <Toggle label={tr("Resolverlo exacto", "Solve exactly")} checked={exactAdj} onChange={setExactAdj} />
            <Slider label={tr("iteraciones del adjunto $m$", "adjoint iterations $m$")} value={m} min={1} max={60} step={1} onChange={setM} format={(x) => String(x)} disabled={exactAdj} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={tr("$dL/d\\theta$ en $\\vb{z}^*$ (referencia)", "$dL/d\\theta$ at $\\vb{z}^*$ (reference)")} value={num(Gref, 8)} />
          <Readout label={`${tr('desenrollado', 'unrolled')}, $k = ${k}$`} value={num(grads[k], 8)} color={C_UNR} />
          <Readout label={`${tr('implícito en', 'implicit at')} $\\vb{z}_{${k}}$`} value={num(impl[k], 8)} color={C_IMP} />
          <Readout label={tr("error desenrollado / $\\norm{\\vb{z}_k - \\vb{z}^*}$", "unrolled error / $\\norm{\\vb{z}_k - \\vb{z}^*}$")} value={eZ > 1e-15 ? num(eUnr / eZ, 2) : tr("z_k = z* en float64", "z_k = z* in float64")} color={C_UNR} emphasis />
          <Readout label={tr("error implícito / $\\norm{\\vb{z}_k - \\vb{z}^*}$", "implicit error / $\\norm{\\vb{z}_k - \\vb{z}^*}$")} value={eZ > 1e-15 ? num(eImp / eZ, 2) : tr("z_k = z* en float64", "z_k = z* in float64")} color={C_IMP} />
          <Readout label={tr("tasa observada de $\\norm{\\vb{z}_k - \\vb{z}^*}$", "observed rate of $\\norm{\\vb{z}_k - \\vb{z}^*}$")} value={num(rate, 3)} />
          <div style={{ display: 'grid', gap: '0.3rem', marginTop: '0.3rem' }}>
            <MemBar label={`${tr('Memoria del desenrollado', 'Unrolled memory')}: ${k} ${tr('estados', 'states')}`} value={memUnr} max={maxMem} color={C_UNR} />
            <MemBar label={tr("Memoria del implícito: z* y u", "Implicit memory: z* and u")} value={memImp} max={maxMem} color={C_IMP} />
          </div>
          {!exactAdj && eImp > 3 * Math.abs(implicitGrad(model, zs[k]) - Gref) + 1e-14 && (
            <Callout tone="warn">
              <RichText text={locale === 'en' ? `With $m = ${m}$ iterations the adjoint has not converged yet: its error dominates the state error. The adjoint converges at the same rate as the forward iteration.` : `Con $m = ${m}$ iteraciones el adjunto aún no ha convergido: su error domina al del estado. El adjunto converge al mismo ritmo que la iteración hacia delante.`} />
            </Callout>
          )}
        </>
      }
    >
      {mounted ? <LineChart series={series} x={{ label: tr("iteraciones k", "iterations k"), domain: [1, K_MAX] }} y={{ label: 'error', log: true, domain: [1e-14, 10] }} height={300} marker={k} /> : <div style={{ height: 330 }} />}
      <details style={{ marginTop: '0.6rem' }}>
        <summary>{tr('Tabla de errores por iteración', 'Error table by iteration')}</summary>
        <p>{tr('Valores calculados antes del límite visual de 10⁻¹⁴ de la gráfica. En pantallas estrechas, desplaza la tabla horizontalmente.', 'Values computed before the chart’s visual floor of 10⁻¹⁴. On narrow screens, scroll the table horizontally.')}</p>
        <div role="region" aria-label={tr('Tabla de errores desplazable', 'Scrollable error table')} tabIndex={0} style={{ maxWidth: '100%', overflowX: 'auto' }}>
        <table style={{ display: 'table', maxWidth: 'none', whiteSpace: 'nowrap', width: 'max-content', minWidth: '100%' }}>
          <thead><tr><th scope="col" style={{ position: 'sticky', left: 0, background: 'var(--surface)', zIndex: 1 }}>k</th><th scope="col">{tr('Estado', 'State')}</th><th scope="col">{tr('Desenrollado', 'Unrolled')}</th><th scope="col">{tr('Implícito', 'Implicit')}</th></tr></thead>
          <tbody>{mounted && zs.slice(1).map((z, i) => <tr key={i + 1}><th scope="row" style={{ position: 'sticky', left: 0, background: 'var(--surface)', zIndex: 1 }}>{i + 1}</th><td>{dist(z).toExponential(3)}</td><td>{Math.abs(grads[i + 1] - Gref).toExponential(3)}</td><td>{Math.abs(impl[i + 1] - Gref).toExponential(3)}</td></tr>)}</tbody>
        </table>
        </div>
      </details>
    </Widget>
  );
}

function MemBar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '500 0.74rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>{label}</div>
      <div style={{ height: 8, background: 'var(--viz-grid)', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ width: `${Math.max(1, (100 * value) / max)}%`, height: '100%', background: color, borderRadius: 4 }} />
      </div>
    </div>
  );
}
