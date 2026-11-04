import { useMemo, useState } from 'react';
import { Readout, Segmented, Slider, Toggle, Widget, num, pct } from '@/widgets/kit';

type Allocation = { input: number; c1: number; r3: number; c3: number; r5: number; c5: number; pool: number; spatial: number };
const initial: Allocation = { input: 192, c1: 64, r3: 96, c3: 128, r5: 16, c5: 32, pool: 32, spatial: 28 };
const colors = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];

/** Cuenta solo multiplicaciones acumuladas y pesos de convoluciones sin sesgo. */
function budget(a: Allocation, reduced: boolean) {
  const { input: c, c1, r3, c3, r5, c5, pool, spatial: h } = a;
  const kernels = [c * c1, (reduced ? c * r3 + 9 * r3 * c3 : 9 * c * c3), (reduced ? c * r5 + 25 * r5 * c5 : 25 * c * c5), c * pool];
  const macs = kernels.map(x => h * h * x);
  return { kernels, macs, total: macs.reduce((sum, x) => sum + x, 0), parameters: kernels.reduce((sum, x) => sum + x, 0), output: c1 + c3 + c5 + pool };
}

/** Asigna canales a las ramas y comprueba el coste de las proyecciones 1×1. */
export default function BranchAllocator() {
  const [a, setA] = useState<Allocation>(initial), [reduced, setReduced] = useState(true);
  const withReduction = useMemo(() => budget(a, true), [a]), direct = useMemo(() => budget(a, false), [a]);
  const current = reduced ? withReduction : direct, scale = Math.max(withReduction.total, direct.total), delta = 1 - withReduction.total / direct.total;
  const set = (key: keyof Allocation, value: number) => setA(old => ({ ...old, [key]: value }));
  const slider = (label: string, key: keyof Allocation, max = 256) => <Slider label={label} value={a[key]} min={8} max={max} step={8} onChange={v => set(key, v)} format={v => String(v)}/>;
  const c = a.input, h = a.spatial;
  const rows = [
    { name: 'Rama 1×1', ops: [`1×1: ${c} → ${a.c1}`], out: a.c1, rf: 1 },
    { name: 'Rama 3×3', ops: reduced ? [`1×1: ${c} → ${a.r3}`, `3×3: ${a.r3} → ${a.c3}`] : [`3×3: ${c} → ${a.c3}`], out: a.c3, rf: 3 },
    { name: 'Rama 5×5', ops: reduced ? [`1×1: ${c} → ${a.r5}`, `5×5: ${a.r5} → ${a.c5}`] : [`5×5: ${c} → ${a.c5}`], out: a.c5, rf: 5 },
    { name: 'Rama pooling', ops: [`máximo 3×3: ${c} → ${c}`, `1×1: ${c} → ${a.pool}`], out: a.pool, rf: 3 },
  ];
  return <Widget layout="bottom" hint="Cambia los canales y desactiva las reducciones para comparar el mismo ancho de salida." onReset={() => { setA(initial); setReduced(true); }}
    controls={<><Toggle label="Reducciones 1×1 antes de 3×3 y 5×5" checked={reduced} onChange={setReduced}/><Segmented label="Altura y anchura" value={String(h)} onChange={v => set('spatial', Number(v))} options={['14', '28', '56'].map(value => ({ value, label: `${value}×${value}` }))}/>{slider('Canales de entrada', 'input', 512)}{slider('Salida rama 1×1', 'c1')}{slider('Reducción de la rama 3×3', 'r3')}{slider('Salida rama 3×3', 'c3')}{slider('Reducción de la rama 5×5', 'r5')}{slider('Salida rama 5×5', 'c5')}{slider('Proyección tras pooling', 'pool')}</>}
    readouts={<><Readout label="Salida concatenada" value={`${current.output}×${h}×${h}`} emphasis/><Readout label="MAC de convolución" value={num(current.total, 0)}/><Readout label="Pesos de convolución" value={num(current.parameters, 0)}/></>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>Entrada {c}×{h}×{h}. Las cuatro ramas reciben la misma entrada y sus salidas se concatenan por canales. Los valores iniciales reproducen los anchos de Inception 3a de la <a href="https://arxiv.org/html/1409.4842" target="_blank" rel="noreferrer">tabla de GoogLeNet</a>; aquí el cálculo es un modelo explícito, no una medición de latencia.</p>
    <div style={{ display: 'grid', gap: 10 }}>
      {rows.map((row, i) => <div key={row.name} style={{ minWidth: 0, padding: '0.55rem 0.55rem 0.55rem 0.8rem', border: '1px solid var(--line)', boxShadow: `inset 4px 0 0 ${colors[i]}`, borderRadius: 6 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.2rem 0.8rem' }}><strong style={{ fontSize: 'var(--text-sm)' }}>{row.name}</strong><span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>Salida {row.out}×{h}×{h} · campo teórico {row.rf}×{row.rf}</span></div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 6 }}>{row.ops.map((op, j) => <span key={op} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 'var(--text-xs)' }}>{j > 0 && <span aria-hidden="true">→</span>}<span style={{ padding: '0.2rem 0.4rem', border: '1px solid var(--line)', borderRadius: 4, background: 'var(--surface)' }}>{op}</span></span>)}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 7 }}><div style={{ flex: 1, minWidth: 0, height: 10, background: 'var(--viz-surface)', border: '1px solid var(--line)' }}><div style={{ width: `${100 * current.macs[i] / scale}%`, height: '100%', background: colors[i] }}/></div><span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', whiteSpace: 'nowrap' }}>{num(current.macs[i], 0)} MAC</span></div>
      </div>)}
    </div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>Cada barra usa como referencia el mayor coste total de las dos alternativas. La concatenación reúne canales con campos teóricos de 1×1, 3×3 y 5×5 respecto a la entrada del módulo, no de la imagen original; en el borde se recortan al dominio de entrada. Las convoluciones usan stride 1 y padding que conserva el tamaño; el máximo es 3×3, stride 1, padding 1.</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 8, marginTop: 12 }}>
      {[{ label: 'Con reducciones', value: withReduction.total }, { label: 'Sin reducciones', value: direct.total }].map(item => <div key={item.label} style={{ minWidth: 0, padding: '0.5rem', border: '1px solid var(--line)', borderRadius: 6 }}><strong style={{ fontSize: 'var(--text-sm)' }}>{item.label}</strong><div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{num(item.value, 0)} MAC</div><div style={{ height: 8, background: 'var(--viz-surface)', border: '1px solid var(--line)', marginTop: 6 }}><div style={{ height: '100%', width: `${100 * item.value / scale}%`, background: 'var(--viz-1)' }}/></div></div>)}
    </div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{delta >= 0 ? `La reducción ahorra ${pct(delta)} de MAC de convolución.` : `En esta elección la reducción añade ${pct(-delta)} de MAC: no siempre abarata.`} Las dos alternativas no calculan necesariamente la misma función; las reducciones intermedias también cambian la capacidad del modelo.</p>
    <details style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}><summary style={{ cursor: 'pointer', color: 'var(--ink)', fontWeight: 600 }}>Cómo se cuentan los MAC</summary><p>Una convolución sin sesgo de kernel k×k, C entradas y O salidas realiza H²·k²·C·O MAC y tiene k²·C·O pesos. Una reducción 1×1 añade H²·C·R MAC antes del coste H²·k²·R·O. El pooling no tiene pesos convolucionales y no incluimos sus comparaciones, ReLU, sesgos ni otras operaciones. Un MAC puede contarse como dos FLOP si se cuentan multiplicación y suma por separado.</p></details>
  </Widget>;
}
