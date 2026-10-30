import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, RichText, useWidth, useNarrow, num, fmtCount } from '@/widgets/kit';
import { daryHeight, px } from './lib';

/*
  Interactivo 4 de m08-l06: ¿qué aridad d conviene?
  Modelo de peor caso por vértice de Dijkstra: 1 inserción (sube hasta h niveles, 1 comparación por nivel), 1 extract-min
  (d comparaciones por nivel: d − 1 para hallar el menor hijo y 1 con el elemento que se hunde) y ρ = m/n decrease-key
  (otra subida de h niveles cada una). h es la altura exacta de un montículo d-ario con n nodos.
*/

const D_MIN = 2;
const D_MAX = 16;

type Preset = 'eventos' | 'disperso' | 'denso' | 'libre';

export default function DaryTradeoff() {
  const [ln, setLn] = useState(6);
  const [rho, setRho] = useState(3);
  const [d, setD] = useState(4);
  const [preset, setPreset] = useState<Preset>('disperso');
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const n = Math.max(10, Math.round(10 ** ln));

  const rows = [];
  for (let k = D_MIN; k <= D_MAX; k++) {
    const h = daryHeight(n, k);
    rows.push({ d: k, h, ins: h, ext: k * h, dec: rho * h, total: h * (k + 1 + rho) });
  }
  const best = rows.reduce((a, b) => (b.total < a.total ? b : a));
  const johnson = Math.min(D_MAX, Math.max(2, Math.ceil(rho)));
  const row2 = rows[0];
  const rowD = rows[d - D_MIN];
  const gain = row2.total / best.total;

  const setPresetRho = (p: Preset) => {
    setPreset(p);
    if (p === 'eventos') setRho(0);
    if (p === 'disperso') setRho(3);
    if (p === 'denso') setRho(12);
  };

  // ---------- geometría ----------
  const m = { l: 46, r: 12 };
  const plotW = w - m.l - m.r;
  const top = 20;
  const hC = narrow ? 190 : 230;
  const Hsvg = top + hC + 44;
  const yMax = Math.max(...rows.map((r) => r.total)) * 1.08;
  const YS = (v: number) => px(top + hC * (1 - v / yMax));
  const slot = plotW / rows.length;
  const bw = Math.min(30, slot * 0.7);
  const XB = (k: number) => px(m.l + (k - D_MIN) * slot + slot / 2);

  const txt = { fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };
  // marcas «redondas» que nunca superan yMax (si no, la de arriba se sale del gráfico y pisa el título)
  const tickStep = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000].find((s) => yMax / s <= 5) ?? 5000;
  const ticks = Array.from({ length: Math.floor(yMax / tickStep) + 1 }, (_, i) => i * tickStep);

  const smooth = rows.map((r) => ((r.d + 1 + rho) * Math.log(n)) / Math.log(r.d));
  const smoothPath = rows.map((r, i) => `${i ? 'L' : 'M'}${XB(r.d)},${YS(smooth[i])}`).join('');

  return (
    <Widget
      onReset={() => {
        setLn(6);
        setRho(3);
        setD(4);
        setPreset('disperso');
      }}
      hint="Sin decrease-key ($\rho = 0$) el óptimo está entre $d = 3$ y $4$; al subir $\rho$ conviene una aridad mayor, porque las subidas (decrease-key) se abaratan al acortar el árbol y solo el extract-min paga el ancho."
      controls={
        <>
          <Segmented
            label="Escenario"
            value={preset}
            options={[
              { value: 'eventos', label: 'Eventos' },
              { value: 'disperso', label: 'Grafo disperso' },
              { value: 'denso', label: 'Grafo denso' },
              { value: 'libre', label: 'Libre' },
            ]}
            onChange={setPresetRho}
          />
          <Slider label="Tamaño del montículo $n$" value={ln} min={2} max={7} step={0.05} onChange={setLn} format={() => fmtCount(n)} />
          <Slider
            label="Decrease-key por extract-min"
            value={rho}
            min={0}
            max={40}
            step={1}
            onChange={(v) => {
              setRho(v);
              setPreset('libre');
            }}
            format={(v) => String(v)}
            color="var(--viz-2)"
          />
          <Slider label="Aridad $d$ a inspeccionar" value={d} min={D_MIN} max={D_MAX} step={1} onChange={setD} format={(v) => String(v)} color="var(--viz-5)" />
        </>
      }
      readouts={
        <>
          <Readout label="Mejor aridad del modelo" value={String(best.d)} color="var(--viz-3)" emphasis />
          <Readout label="Regla de Johnson $\max(2,\lceil m/n \rceil)$" value={String(johnson)} />
          <Readout label="Altura con $d = 2$ / con $d$ elegida" value={`${row2.h} / ${rowD.h}`} />
          <Readout label="Coste por vértice, $d = 2$" value={String(row2.total)} color="var(--viz-1)" />
          <Readout label="Coste por vértice, $d$ elegida" value={String(rowD.total)} color="var(--viz-5)" />
          <Readout label="Ahorro del mejor frente al binario" value={`${num(gain, 2)}×`} />
          <Callout tone="info">
            <RichText
              text={`Con $n$ = ${fmtCount(n)} y $\\rho = ${rho}$, el montículo binario tiene altura ${row2.h} y el de aridad ${best.d}, ${best.h}. El extract-min cuesta ${best.d}·${best.h} = ${best.ext} comparaciones y las ${rho} bajadas de clave, ${best.dec}.`}
            />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={Hsvg} role="img" aria-label="Comparaciones de peor caso por vértice según la aridad del montículo" style={{ display: 'block', maxWidth: '100%' }}>
          <text x={m.l - 40} y={12} style={{ font: '600 0.78rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {narrow ? 'Peor caso por vértice, según la aridad' : 'Comparaciones de peor caso por vértice, según la aridad'}
          </text>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={w - m.r} y1={YS(t)} y2={YS(t)} stroke="var(--viz-grid)" />
              <text x={m.l - 6} y={YS(t)} textAnchor="end" dominantBaseline="central" style={txt}>
                {t}
              </text>
            </g>
          ))}
          {rows.map((r) => {
            const x = px(XB(r.d) - bw / 2);
            const yIns = YS(r.ins);
            const yExt = YS(r.ins + r.ext);
            const yDec = YS(r.total);
            const isSel = r.d === d;
            return (
              <g key={r.d} onClick={() => setD(r.d)} style={{ cursor: 'pointer' }}>
                <rect x={x} y={yIns} width={bw} height={px(YS(0) - yIns)} fill="var(--ink-3)" opacity={0.55} />
                <rect x={x} y={yExt} width={bw} height={px(yIns - yExt)} fill="var(--viz-1)" opacity={0.9} />
                <rect x={x} y={yDec} width={bw} height={px(Math.max(0, yExt - yDec))} fill="var(--viz-2)" opacity={0.9} />
                {isSel && <rect x={px(x - 2)} y={px(yDec - 2)} width={px(bw + 4)} height={px(YS(0) - yDec + 4)} fill="none" stroke="var(--viz-5)" strokeWidth={2.2} rx={2} />}
                <text x={XB(r.d)} y={YS(0) + 14} textAnchor="middle" style={{ ...txt, fontWeight: r.d === best.d ? 700 : 400, fill: r.d === best.d ? 'var(--viz-3)' : 'var(--ink-3)' }}>
                  {r.d}
                </text>
                {r.d === best.d && (
                  <text x={XB(r.d)} y={px(yDec - 6)} textAnchor="middle" style={{ ...txt, fontWeight: 700, fill: 'var(--viz-3)' }}>
                    ★
                  </text>
                )}
                {r.d === johnson && johnson !== best.d && (
                  <text x={XB(r.d)} y={px(yDec - 6)} textAnchor="middle" style={{ ...txt, fontWeight: 700 }}>
                    J
                  </text>
                )}
              </g>
            );
          })}
          <path d={smoothPath} fill="none" stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="3 3" opacity={0.7} />
          <text x={w - m.r} y={YS(0) + 32} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            aridad d del montículo (★ mejor del modelo · J regla de Johnson)
          </text>
        </svg>
        <Legend
          items={[
            { label: 'inserción', color: 'var(--ink-3)', kind: 'area' },
            { label: 'extract-min ($d$ por nivel)', color: 'var(--viz-1)', kind: 'area' },
            { label: 'decrease-key ($\\rho$ subidas)', color: 'var(--viz-2)', kind: 'area' },
            { label: 'modelo continuo $(d+1+\\rho)\\ln n/\\ln d$', color: 'var(--ink)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
