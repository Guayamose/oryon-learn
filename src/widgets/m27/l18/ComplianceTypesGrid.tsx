import { useState } from 'react';
import { Legend, Readout, Select, Slider, Widget, fmt } from '@/widgets/kit';

type Group = 'c' | 'a' | 'n' | 'd';
type Preset = 'base' | 'few' | 'defiers' | 'cancel' | 'custom';
type Effects = Record<Group, number>;
type Shares = Record<Group, number>;

const GROUPS: Record<Group, { name: string; color: string; d0: number; d1: number; y0: number }> = {
  c: { name: 'Cumplidores', color: 'var(--viz-1)', d0: 0, d1: 1, y0: 2 },
  a: { name: 'Siempre', color: 'var(--viz-2)', d0: 1, d1: 1, y0: 3 },
  n: { name: 'Nunca', color: 'var(--viz-3)', d0: 0, d1: 0, y0: 1 },
  d: { name: 'Desafiantes', color: 'var(--viz-7)', d0: 1, d1: 0, y0: 4 },
};
const KEYS: Group[] = ['c', 'a', 'n', 'd'];
const INITIAL: Effects = { c: 3, a: 1, n: -1, d: 4 };

/** Modelo poblacional: Z independiente del tipo y exclusión por construcción. */
export function complianceModel(shares: Shares, effects: Effects) {
  const outcome = (z: 0 | 1) => KEYS.reduce((sum, key) => {
    const group = GROUPS[key], treatment = z ? group.d1 : group.d0;
    return sum + shares[key] * (group.y0 + effects[key] * treatment);
  }, 0);
  const treated = (z: 0 | 1) => KEYS.reduce((sum, key) => sum + shares[key] * (z ? GROUPS[key].d1 : GROUPS[key].d0), 0);
  const y0 = outcome(0), y1 = outcome(1), d0 = treated(0), d1 = treated(1);
  const ittY = y1 - y0, ittD = d1 - d0;
  const ate = KEYS.reduce((sum, key) => sum + shares[key] * effects[key], 0);
  return { y0, y1, d0, d1, ittY, ittD, ate,
    wald: Math.abs(ittD) < 1e-12 ? null : ittY / ittD,
    complierEffect: shares.c > 0 ? effects.c : null };
}

function Cell({ z, treated, shares }: { z: 0 | 1; treated: 0 | 1; shares: Shares }) {
  const types = KEYS.filter(key => (z ? GROUPS[key].d1 : GROUPS[key].d0) === treated);
  const mass = types.reduce((sum, key) => sum + shares[key], 0);
  return <div style={{ border: '1px solid var(--line-strong)', borderRadius: '.5rem', padding: '.65rem', background: 'var(--surface-2)', minWidth: 0 }}>
    <strong style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}>Z = {z}, T = {treated}</strong>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '.25rem 0' }}>{fmt(mass * 100, 0)} % del brazo</div>
    <div aria-hidden="true" style={{ display: 'flex', height: '.7rem', width: '100%', borderRadius: '.25rem', overflow: 'hidden', background: 'var(--surface-3)', marginBottom: '.35rem' }}>
      {types.map(key => <span key={key} style={{ width: (shares[key] * 100) + '%', background: GROUPS[key].color }} />)}
    </div>
    {types.filter(key => shares[key] > 0).length === 0 ? <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>Celda vacía</div> :
      types.filter(key => shares[key] > 0).map(key => <div key={key} style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', lineHeight: 1.45 }}>
        <span aria-hidden="true" style={{ display: 'inline-block', width: '.5rem', height: '.5rem', borderRadius: '50%', background: GROUPS[key].color, marginRight: '.35rem' }} />
        {GROUPS[key].name}: {fmt(shares[key] * 100, 0)} %
      </div>)}
  </div>;
}

export default function ComplianceTypesGrid() {
  const [c, setC] = useState(40);
  const [a, setA] = useState(20);
  const [d, setD] = useState(0);
  const [effects, setEffects] = useState<Effects>(INITIAL);
  const [preset, setPreset] = useState<Preset>('base');
  const shares: Shares = { c: c / 100, a: a / 100, d: d / 100, n: (100 - c - a - d) / 100 };
  const result = complianceModel(shares, effects);
  const zeroStage = Math.abs(result.ittD) < 1e-12;
  const changePreset = (value: Preset) => {
    setPreset(value);
    if (value === 'base') { setC(40); setA(20); setD(0); }
    if (value === 'few') { setC(5); setA(20); setD(0); }
    if (value === 'defiers') { setC(40); setA(20); setD(35); }
    if (value === 'cancel') { setC(30); setA(20); setD(30); }
  };
  const setGroupEffect = (key: Group, value: number) => setEffects(old => ({ ...old, [key]: value }));
  const percent = (value: number) => fmt(100 * value, 0) + ' %';
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', lineHeight: 1.5 };
  return <Widget layout="bottom" ariaLabel="Tipos de cumplimiento y estimando de Wald"
    hint="Cambia la composición o los efectos y compara la razón de Wald con el efecto de los cumplidores."
    onReset={() => { setC(40); setA(20); setD(0); setEffects(INITIAL); setPreset('base'); }}
    controls={<><Select label="Escenario de proporciones" value={preset} onChange={changePreset} options={[
      { value: 'base', label: 'Sin desafiantes' }, { value: 'few', label: 'Pocos cumplidores' },
      { value: 'defiers', label: 'Con desafiantes' }, { value: 'cancel', label: 'Primera etapa cero' },
      { value: 'custom', label: 'Personalizado' },
    ]} />
      <Slider label="Cumplidores en la población" value={c} min={0} max={Math.max(1, 100-a-d)} step={1} onChange={v => { setC(v); setPreset('custom'); }} disabled={100-a-d === 0} format={v => v + ' %'} />
      <Slider label="Siempre tratados en la población" value={a} min={0} max={Math.max(1, 100-c-d)} step={1} onChange={v => { setA(v); setPreset('custom'); }} disabled={100-c-d === 0} format={v => v + ' %'} />
      <Slider label="Desafiantes en la población" value={d} min={0} max={Math.max(1, 100-c-a)} step={1} onChange={v => { setD(v); setPreset('custom'); }} disabled={100-c-a === 0} format={v => v + ' %'} />
      <Slider label="Efecto en cumplidores" value={effects.c} min={-5} max={5} step={.5} onChange={v => setGroupEffect('c', v)} />
      <Slider label="Efecto en siempre tratados" value={effects.a} min={-5} max={5} step={.5} onChange={v => setGroupEffect('a', v)} />
      <Slider label="Efecto en nunca tratados" value={effects.n} min={-5} max={5} step={.5} onChange={v => setGroupEffect('n', v)} />
      <Slider label="Efecto en desafiantes" value={effects.d} min={-5} max={5} step={.5} onChange={v => setGroupEffect('d', v)} /></>}
    readouts={<><Readout label="Nunca tratados: resto" value={percent(shares.n)} />
      <Readout label="ITT sobre tratamiento" value={fmt(result.ittD, 2)} />
      <Readout label="ITT sobre resultado" value={fmt(result.ittY, 2)} />
      <Readout label="Razón poblacional de Wald" value={result.wald === null ? 'No definida' : fmt(result.wald, 2)} emphasis />
      <Readout label="Efecto de cumplidores del modelo" value={result.complierEffect === null ? 'No hay cumplidores' : fmt(result.complierEffect, 2)} />
      <Readout label="ATE del modelo" value={fmt(result.ate, 2)} /></>}>
    <p style={paragraph}>Cada tarjeta muestra la composición de una celda de asignación Z y tratamiento recibido T. Los porcentajes son sobre cada brazo completo, no sobre la celda. Aquí conocemos los tipos porque definimos el modelo; en un ensayo solo se observa una asignación y un tratamiento por persona.</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '.65rem' }}>
      <Cell z={0} treated={0} shares={shares} /><Cell z={0} treated={1} shares={shares} />
      <Cell z={1} treated={0} shares={shares} /><Cell z={1} treated={1} shares={shares} />
    </div>
    <Legend items={KEYS.map(key => ({ label: GROUPS[key].name, color: GROUPS[key].color, kind: 'dot' as const }))} />
    <p style={paragraph}>Sin oferta, la tasa de tratamiento es {percent(result.d0)} y el resultado medio {fmt(result.y0, 2)}; con oferta, son {percent(result.d1)} y {fmt(result.y1, 2)}. El porcentaje de nunca tratados es el resto hasta el 100 %. Cada barra coloreada ocupa su proporción del brazo completo.</p>
    <p style={paragraph}>Modelo exacto: la asignación es independiente del tipo, y Z solo afecta al resultado mediante T. Para cumplidores, siempre, nunca y desafiantes, las parejas T(0), T(1) son respectivamente (0,1), (1,1), (0,0) y (1,0). Sus resultados Y(0) son 2, 3, 1 y 4; en cada grupo Y(1) = Y(0) + efecto del grupo. Las cifras son medias poblacionales de este modelo, sin error muestral.</p>
    <p style={paragraph}>La primera etapa es proporción de cumplidores menos proporción de desafiantes. El ITT del resultado es proporción de cumplidores × su efecto menos proporción de desafiantes × su efecto. {zeroStage ? 'Aquí la primera etapa es cero: la razón de Wald no está definida.' : d > 0 ? 'Con desafiantes la razón combina ambos efectos con signo opuesto y no identifica en general el efecto de los cumplidores; puede coincidir en casos especiales.' : 'Sin desafiantes y con primera etapa positiva, la razón coincide con el efecto medio de los cumplidores.'} Una primera etapa pequeña puede volver inestable la estimación en muestras finitas; para diagnosticar debilidad también hacen falta tamaño muestral y precisión.</p>
    <p style={paragraph}>El ATE promedia los efectos de todos los grupos y puede diferir del efecto local. La identificación requiere independencia, exclusión, consistencia, primera etapa no nula y monotonía; ni conocer el resultado de esta simulación ni ver una primera etapa positiva demuestra esas hipótesis en datos reales. Consulta <a href="https://www.theigc.org/sites/default/files/2014/08/angrist-et-al.pdf" target="_blank" rel="noreferrer">Angrist, Imbens y Rubin</a>.</p>
  </Widget>;
}
