import type { Locale } from '@/lib/i18n';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, fmtCount, num } from '@/widgets/kit';
import { runs, widths, floor, analyse, winnerAt, X0, X1 } from './lib';

// Curvas reales del laboratorio de esta lección: media de tres semillas por anchura y horizonte.
// Con 81 curvas solo se colorean la anchura ganadora y sus dos vecinas disponibles; el resto queda de fondo.
const WIN = 'var(--viz-1)', LOWER = 'var(--viz-2)', UPPER = 'var(--viz-3)', REST = 'var(--ink-3)';
const r2 = (v: number) => Math.round(v * 100) / 100;

type Mode = 'all' | 'nolarge' | 'nomid';
const DX0 = 8.75, DX1 = 10.6;             // ventana de dibujo en log10 C
const Y0 = 1.62, Y1 = 2.15;               // ventana de dibujo de la pérdida
const XT: [number, string][] = [[9, '1e9'], [Math.log10(3e9), '3e9'], [10, '1e10'], [Math.log10(3e10), '3e10']];

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => setW(Math.max(260, Math.round(e[0].contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export default function LossEnvelopePlot({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const init = 9.7;
  const [logC, setLogC] = useState(init);
  const [mode, setMode] = useState<Mode>('all');
  const [ref, W] = useWidth();
  const avail = mode === 'all' ? widths : mode === 'nolarge' ? widths.slice(0, -1) : widths.filter((w) => w !== 20 && w !== 24);
  const res = useMemo(() => analyse(avail), [mode]);
  const win = winnerAt(logC, avail);
  const wi = win ? avail.indexOf(win.run.w) : -1;
  const lower = wi > 0 ? avail[wi - 1] : null, upper = wi >= 0 && wi < avail.length - 1 ? avail[wi + 1] : null;
  const colorOf = (w: number) => (win && w === win.run.w ? WIN : w === lower ? LOWER : w === upper ? UPPER : REST);
  const rank = (r: { w: number }) => (win && r === win.run ? 2 : colorOf(r.w) === REST ? 0 : 1);

  const m = { l: 46, r: 12, t: 10, b: 34 };
  const H1 = 270, H2 = 170;
  const sx = (x: number) => r2(m.l + ((x - DX0) / (DX1 - DX0)) * (W - m.l - m.r));
  const sy = (y: number) => r2(m.t + ((Y1 - y) / (Y1 - Y0)) * (H1 - m.t - m.b));
  const nLo = Math.log10(runs.find((r) => r.w === widths[0])!.n) - 0.08;
  const nHi = Math.log10(runs.find((r) => r.w === widths[widths.length - 1])!.n) + 0.08;
  const sy2 = (v: number) => r2(m.t + ((nHi - v) / (nHi - nLo)) * (H2 - m.t - m.b));
  const inside = (x: number, y: number) => x >= DX0 && x <= DX1 && y <= Y1 && y >= Y0;
  const path = (pts: [number, number][]) => pts.map(([a, b], i) => `${i ? 'L' : 'M'}${a},${b}`).join('');
  const env = res.pts.filter((p) => p !== null).map((p) => [sx(p!.x), sy(p!.loss)] as [number, number]);
  const inSel = res.sel.length > 0;
  const selX0 = inSel ? res.sel[0].x : 0, selX1 = inSel ? res.sel[res.sel.length - 1].x : 0;
  const ok = inSel && res.decades >= 1 && res.sizes >= 3;

  return <Widget
    hint={en ? "Vary the compute budget. The point marks the winning curve and how far it is through its schedule. Change available widths to see how the identified range and slope change." : "Mueve el presupuesto: el punto marca la curva que gana y qué fracción de su calendario ha recorrido. Cambia las anchuras disponibles y mira cómo se mueven el tramo identificado y la pendiente."}
    onReset={() => { setLogC(init); setMode('all'); }}
    controls={<>
      <Slider label={en ? "log₁₀ budget C (FLOPs)" : "log₁₀ del presupuesto C (FLOPs)"} value={logC} min={9} max={10.5} step={0.01} onChange={setLogC} />
      <Segmented label={en ? "Available widths" : "Anchuras disponibles"} value={mode} onChange={setMode} options={[{ value: 'all', label: (en ? "All" : "Todas") }, { value: 'nolarge', label: (en ? "Without 48" : "Sin la 48") }, { value: 'nomid', label: (en ? "Without 20 or 24" : "Sin 20 ni 24") }]} />
    </>}
    readouts={<>
      <Readout label={en ? "Winning width" : "Anchura ganadora"} value={win ? `d = ${win.run.w}` : (en ? "none" : "ninguna")} emphasis />
      <Readout label={en ? "Parameters N" : "Parámetros N"} value={win ? fmtCount(win.run.n) : '·'} />
      <Readout label={en ? "Horizon (steps)" : "Horizonte (pasos)"} value={win ? String(win.run.steps) : '·'} />
      <Readout label={en ? "Schedule fraction" : "Calendario recorrido"} value={win ? `${Math.round(100 * win.fraction)} %` : '·'} />
      <Readout label={en ? "Tokens per parameter, D/N" : "Tokens por parámetro, D/N"} value={win ? num(10 ** logC / (6 * win.run.n * win.run.n), 1) : '·'} />
      <Readout label={en ? "Bracketed by competing widths" : "Rivales a ambos lados"} value={win ? (win.flanked ? (en ? "yes" : "sí") : (en ? "no" : "no")) : '·'} />
      <Readout label={en ? "Fitted slope a" : "Pendiente a ajustada"} value={ok ? num(res.a, 3) : (en ? "not identified" : "no identificada")} emphasis />
    </>}>
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <Legend items={[
        ...(win ? [{ label: (en ? `d=${win.run.w}, winner` : `d=${win.run.w}, gana`), color: WIN, kind: 'line' as const }] : []),
        ...(lower ? [{ label: (en ? `d=${lower}, smaller neighbor` : `d=${lower}, vecina menor`), color: LOWER, kind: 'line' as const }] : []),
        ...(upper ? [{ label: (en ? `d=${upper}, larger neighbor` : `d=${upper}, vecina mayor`), color: UPPER, kind: 'line' as const }] : []),
        { label: (en ? "other widths" : "otras anchuras"), color: REST, kind: 'line' as const },
        { label: (en ? "envelope" : "envolvente"), color: 'var(--ink)', kind: 'dash' as const }]} />
      <svg viewBox={`0 0 ${W} ${H1}`} width={W} height={H1} style={{ display: 'block', width: '100%', height: 'auto', marginTop: 6 }} role="img" aria-label={en ? "Loss curves for all runs versus compute, with the lower envelope" : "Curvas de pérdida de todas las ejecuciones frente al cómputo, con la envolvente inferior"}>
        {inSel && <rect x={sx(selX0)} y={m.t} width={r2(sx(selX1) - sx(selX0))} height={H1 - m.t - m.b} fill="var(--viz-1)" opacity={0.07} />}
        {[1.7, 1.8, 1.9, 2.0, 2.1].map((t) => <g key={t}>
          <line x1={m.l} x2={W - m.r} y1={sy(t)} y2={sy(t)} stroke="var(--grid)" strokeWidth={1} />
          <text x={m.l - 6} y={sy(t) + 4} textAnchor="end" fontSize={11} fill="var(--ink-3)">{t.toFixed(1)}</text>
        </g>)}
        <line x1={m.l} x2={W - m.r} y1={sy(floor)} y2={sy(floor)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
        <text x={W - m.r - 4} y={sy(floor) - 4} textAnchor="end" fontSize={10} fill="var(--ink-3)">{en ? "source entropy" : "entropía de la fuente"}</text>
        {XT.map(([k, s]) => <text key={s} x={sx(k)} y={H1 - m.b + 15} textAnchor="middle" fontSize={11} fill="var(--ink-3)">{s}</text>)}
        <text x={(m.l + W - m.r) / 2} y={H1 - 3} textAnchor="middle" fontSize={11} fill="var(--ink-2)">{en ? "C, FLOPs (6ND, log scale)" : "C, FLOPs (6ND, escala logarítmica)"}</text>
        <text x={11} y={(m.t + H1 - m.b) / 2} textAnchor="middle" fontSize={11} fill="var(--ink-2)" transform={`rotate(-90 11 ${(m.t + H1 - m.b) / 2})`}>{en ? "loss on held-out sequences" : "pérdida en cadenas reservadas"}</text>
        {[...runs.filter((r) => avail.includes(r.w))].sort((p, q) => rank(p) - rank(q)).map((r) => {
          const hot = !!win && win.run === r;
          const bg = colorOf(r.w) === REST;
          const pts = r.x.map((x, i) => [x, r.y[i]] as [number, number]).filter(([x, y]) => inside(x, y));
          if (pts.length < 2) return null;
          const [ex, ey] = [r.x[r.x.length - 1], r.y[r.y.length - 1]];
          return <g key={`${r.w}-${r.steps}`}>
            <path d={path(pts.map(([x, y]) => [sx(x), sy(y)]))} fill="none" stroke={colorOf(r.w)} strokeWidth={hot ? 3 : bg ? 1 : 1.6} opacity={hot ? 1 : bg ? 0.22 : 0.8} />
            {inside(ex, ey) && <circle cx={sx(ex)} cy={sy(ey)} r={hot ? 3.5 : 2.2} fill={colorOf(r.w)} opacity={bg ? 0.35 : 1} />}
          </g>;
        })}
        <path d={path(env)} fill="none" stroke="var(--ink)" strokeWidth={2.2} strokeDasharray="6 3" />
        <line x1={sx(logC)} x2={sx(logC)} y1={m.t} y2={H1 - m.b} stroke="var(--ink-3)" strokeWidth={1} />
        {win && <circle cx={sx(logC)} cy={sy(win.loss)} r={5.5} fill={colorOf(win.run.w)} stroke="var(--viz-surface)" strokeWidth={2} />}
      </svg>
      <svg viewBox={`0 0 ${W} ${H2}`} width={W} height={H2} style={{ display: 'block', width: '100%', height: 'auto', marginTop: 6 }} role="img" aria-label={en ? "Winning model size versus compute on log–log axes with the fitted line" : "Tamaño ganador frente al cómputo en escala doble logarítmica con la recta ajustada"}>
        {inSel && <rect x={sx(selX0)} y={m.t} width={r2(sx(selX1) - sx(selX0))} height={H2 - m.t - m.b} fill="var(--viz-1)" opacity={0.07} />}
        {[widths[0], 16, 24, widths[widths.length - 1]].map((w) => {
          const n = runs.find((r) => r.w === w)!.n;
          return <g key={w}>
            <line x1={m.l} x2={W - m.r} y1={sy2(Math.log10(n))} y2={sy2(Math.log10(n))} stroke="var(--grid)" strokeWidth={1} />
            <text x={m.l - 6} y={sy2(Math.log10(n)) + 4} textAnchor="end" fontSize={10} fill="var(--ink-3)">{`d=${w}`}</text>
          </g>;
        })}
        {XT.map(([k, s]) => <text key={s} x={sx(k)} y={H2 - m.b + 15} textAnchor="middle" fontSize={11} fill="var(--ink-3)">{s}</text>)}
        <text x={(m.l + W - m.r) / 2} y={H2 - 3} textAnchor="middle" fontSize={11} fill="var(--ink-2)">C, FLOPs</text>
        <text x={11} y={(m.t + H2 - m.b) / 2} textAnchor="middle" fontSize={11} fill="var(--ink-2)" transform={`rotate(-90 11 ${(m.t + H2 - m.b) / 2})`}>{en ? "winning N" : "N ganador"}</text>
        {res.pts.map((p, i) => p && <circle key={i} cx={sx(p.x)} cy={sy2(Math.log10(p.run.n))} r={1.8} fill={p.flanked ? WIN : REST} />)}
        {ok && <line x1={sx(selX0)} x2={sx(selX1)} y1={sy2(res.k + res.a * selX0)} y2={sy2(res.k + res.a * selX1)} stroke="var(--ink)" strokeWidth={2} />}
        <line x1={sx(logC)} x2={sx(logC)} y1={m.t} y2={H2 - m.b} stroke="var(--ink-3)" strokeWidth={1} />
        {win && <circle cx={sx(logC)} cy={sy2(Math.log10(win.run.n))} r={5} fill={WIN} stroke="var(--viz-surface)" strokeWidth={2} />}
      </svg>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '4px 0 0' }}>{en ? <>The upper chart shows {runs.length} mean lab curves, one per width and horizon, and a dashed envelope. Endpoint markers show the end of each schedule, and color highlights the winning width and its neighbors. The lower chart shows the winning size at each designed budget from 1e9 to 3.2e10 FLOPs on a logarithmic vertical axis. Blue means the winner is bracketed by smaller and larger widths; gray marks a boundary winner. The band identifies the fitted range, and the line fits log N against log C.</> : <>Arriba, las {runs.length} curvas medias del laboratorio (una curva por anchura y horizonte; el punto es el fin de su calendario; en color, la anchura ganadora y sus vecinas) y la envolvente discontinua. Abajo, el tamaño ganador en cada presupuesto del rango diseñado, de 1e9 a 3.2e10 FLOPs: en azul si tiene rivales menores y mayores, en gris si gana un extremo (la escala vertical es logarítmica). La banda es el tramo identificado y la recta, el ajuste de log N frente a log C.</>}</p>
    </div>
  </Widget>;
}
