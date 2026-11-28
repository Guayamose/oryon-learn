import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Legend } from '@/widgets/kit';

type Layer = 'primera' | 'segunda';
const START_FIRST = [1, 2, 2, 3];
const START_SECOND = [1, 2, 3, 3];
const D = 4;
const INPUT = [1, 2, 3, 4];

/** Construye las máscaras binarias y sus caminos booleanos, sin suponer pesos concretos. */
function buildMasks(first: number[], second: number[], leak: boolean) {
  const a = first.map((m) => INPUT.map((d) => Number(d <= m)));
  const b = second.map((m) => first.map((d) => Number(d <= m)));
  const c = INPUT.map((d) => second.map((m) => Number(leak ? m <= d : m < d)));
  const through = b.map((row) => INPUT.map((_, i) => row.some((edge, h) => edge && a[h][i])));
  const depends = c.map((row) => INPUT.map((_, i) => row.some((edge, h) => edge && through[h][i])));
  return { a, b, c, depends };
}

/** Permite cambiar grados y descubrir por qué las conexiones de MADE son autorregresivas. */
export default function MadeMaskBuilder({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [first, setFirst] = useState(START_FIRST);
  const [second, setSecond] = useState(START_SECOND);
  const [layer, setLayer] = useState<Layer>('primera');
  const [unit, setUnit] = useState(0);
  const [output, setOutput] = useState(3);
  const [leak, setLeak] = useState(false);
  const masks = useMemo(() => buildMasks(first, second, leak), [first, second, leak]);
  const degrees = layer === 'primera' ? first : second;
  const forbidden = masks.depends.reduce((sum, row, d) => sum + row.filter((active, i) => active && i >= d).length, 0);
  const changeDegree = (value: number) => {
    const updated = degrees.map((m, i) => i === unit ? value : m);
    if (layer === 'primera') setFirst(updated); else setSecond(updated);
  };
  const xs = [46, 154, 262, 370];
  const ys = [50, 100, 150, 200];
  const selectedSecond = masks.c[output].map(Boolean);
  const selectedFirst = first.map((_, i) => selectedSecond.some((selected, j) => selected && Boolean(masks.b[j][i])));
  const selectedInput = INPUT.map((_, i) => selectedFirst.some((selected, j) => selected && Boolean(masks.a[j][i])));
  const edges = [masks.a, masks.b, masks.c];
  const involved = [selectedInput, selectedFirst, selectedSecond, INPUT.map((_, i) => i === output)];
  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Elige una unidad, arrastra su grado y sigue los caminos hacia la salida marcada. Activa la máscara defectuosa para descubrir la fuga.")}
      onReset={() => { setFirst(START_FIRST); setSecond(START_SECOND); setLayer('primera'); setUnit(0); setOutput(3); setLeak(false); }}
      controls={
        <>
          <Segmented label={tr("Capa oculta")} value={layer} onChange={setLayer} options={[
            { value: 'primera', label: tr("Primera") }, { value: 'segunda', label: tr("Segunda") },
          ]} />
          <Segmented label={tr("Unidad oculta")} value={String(unit)} onChange={(v) => setUnit(Number(v))} options={INPUT.map((n, i) => ({ value: String(i), label: String(n) }))} />
          <Slider label={tr("Grado de la unidad")} value={degrees[unit]} min={1} max={3} step={1} onChange={changeDegree} />
          <Segmented label={tr("Salida destacada")} value={String(output)} onChange={(v) => setOutput(Number(v))} options={INPUT.map((n, i) => ({ value: String(i), label: String(n) }))} />
          <Toggle label={tr("Permitir igualdad en la salida (error)")} checked={leak} onChange={setLeak} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Dependencias prohibidas posibles")} value={String(forbidden)} emphasis />
          <Readout label={tr("Entradas que pueden afectar la salida destacada")} value={masks.depends[output].map((yes, i) => yes ? `x${i + 1}` : '').filter(Boolean).join(', ') || tr("ninguna")} />
        </>
      }
    >
      <Legend items={[
        { label: tr("Camino a la salida elegida"), color: 'var(--viz-1)', kind: 'line' },
        { label: tr("Conexión permitida"), color: 'var(--ink-3)', kind: 'line' },
        { label: tr("Dependencia prohibida"), color: 'var(--viz-8)', kind: 'area' },
      ]} />
      <svg viewBox="0 0 416 230" role="img" aria-label={tr("Grafo de conexiones permitidas entre entradas, dos capas ocultas y salidas")} style={{ width: '100%', maxHeight: 310, display: 'block' }}>
        {edges.flatMap((matrix, layerIndex) => matrix.flatMap((row, j) => row.map((connected, i) => connected ? (
          <line key={`${layerIndex}-${j}-${i}`} x1={xs[layerIndex]} y1={ys[i]} x2={xs[layerIndex + 1]} y2={ys[j]}
            stroke={involved[layerIndex][i] && involved[layerIndex + 1][j] ? 'var(--viz-1)' : 'var(--ink-3)'}
            strokeWidth={involved[layerIndex][i] && involved[layerIndex + 1][j] ? 1.8 : 0.7}
            opacity={involved[layerIndex][i] && involved[layerIndex + 1][j] ? 0.85 : 0.25} />
        ) : null)))}
        {INPUT.map((_, col) => INPUT.map((n, i) => {
          const active = involved[col][i];
          const isSelected = (col === 1 && layer === 'primera' || col === 2 && layer === 'segunda') && i === unit;
          const label = col === 0 ? `x${n}` : col === 3 ? `y${n}` : `${col === 1 ? first[i] : second[i]}`;
          return <g key={`${col}-${i}`}>
            <circle cx={xs[col]} cy={ys[i]} r={14} fill="var(--viz-surface)" stroke={isSelected ? 'var(--viz-2)' : active ? 'var(--viz-1)' : 'var(--ink-3)'} strokeWidth={isSelected ? 3 : 1.4} />
            <text x={xs[col]} y={ys[i] + 4} textAnchor="middle" fontSize="11" fill="var(--ink)">{label}</text>
          </g>;
        }))}
        {[tr("Entrada"), tr("Oculta 1"), tr("Oculta 2"), tr("Salida")].map((s, i) => <text key={s} x={xs[i]} y={19} textAnchor="middle" fontSize="11" fill="var(--ink-2)">{s}</text>)}
        <text x="208" y="225" textAnchor="middle" fontSize="10" fill="var(--ink-2)">{""}{tr("Los números ocultos son grados, no activaciones")}{""}</text>
      </svg>
      <div style={{ margin: '0.7rem auto 0', maxWidth: 340 }}>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', textAlign: 'center', marginBottom: '0.3rem' }}>{""}{tr("Dependencias posibles: filas = salidas, columnas = entradas")}{""}</div>
        <svg viewBox="0 0 210 176" role="img" aria-label={tr("Matriz de dependencias estructurales entre cada entrada y salida")} style={{ display: 'block', width: '100%' }}>
          {INPUT.map((n, i) => <text key={`c${i}`} x={67 + 32 * i} y="16" fontSize="11" textAnchor="middle" fill="var(--ink-2)">{`x${n}`}</text>)}
          {INPUT.map((n, d) => <g key={`row${d}`}>
            <text x="36" y={40 + 32 * d} fontSize="11" textAnchor="end" fill="var(--ink-2)">{`y${n}`}</text>
            {INPUT.map((_, i) => {
              const active = masks.depends[d][i];
              const bad = active && i >= d;
              return <g key={i}>
                <rect x={52 + 32 * i} y={20 + 32 * d} width="30" height="30" rx="3" fill={bad ? 'var(--viz-8)' : active ? 'var(--viz-1)' : 'var(--viz-surface)'} fillOpacity={active ? 0.2 : 1} stroke="var(--ink-3)" strokeWidth="0.6" />
                <text x={67 + 32 * i} y={40 + 32 * d} fontSize="12" textAnchor="middle" fill="var(--ink)">{active ? '1' : '0'}</text>
              </g>;
            })}
          </g>)}
        </svg>
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.3rem 0 0' }}>
        {"\n        "}{tr("Una casilla marcada significa que existe un camino permitido, no que la derivada sea necesariamente no nula: los pesos o las activaciones pueden anularla. Las conexiones se permiten si el grado no disminuye, salvo en la salida, donde debe aumentar estrictamente.")}{"\n      "}</p>
    </Widget>
  );
}
