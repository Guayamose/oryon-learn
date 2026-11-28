import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Slider, Widget, num, useNarrow } from '@/widgets/kit';
import { advantages } from './banditMath';

const startRewards = [1, 0, 0, 0, 1, 0, 1, 0], startLengths = [10, 25, 40, 60, 20, 30, 50, 80];
export default function GrpoAdvantageTable({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const narrow = useNarrow();
  const [group, setGroup] = useState(4), [rewards, setRewards] = useState(startRewards), [lengths, setLengths] = useState(startLengths);
  const data = advantages(rewards.slice(0, group), lengths.slice(0, group));
  return <Widget locale={locale} layout="bottom" hint={tr("Edita recompensas y longitudes; compara las ventajas y los coeficientes por token.")} onReset={() => { setGroup(4); setRewards(startRewards); setLengths(startLengths); }}
    controls={<><Slider label={tr("Tamaño del grupo G")} value={group} min={2} max={8} step={1} onChange={setGroup} />
      {Array.from({ length: group }, (_, i) => <div key={i} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '.4rem' }}>
        <Slider label={`${en ? "Reward " : "Recompensa "}${i+1}`} value={rewards[i]} min={0} max={1} step={.1} onChange={v => setRewards(old => old.map((x, j) => i === j ? v : x))} />
        <Slider label={`${en ? "Length " : "Longitud "}${i+1}`} value={lengths[i]} min={1} max={100} step={1} onChange={v => setLengths(old => old.map((x, j) => i === j ? v : x))} /></div>)}</>}
    readouts={<><div><span>{""}{tr("Media")}{""}</span><br/><strong>{num(data.mean, 3)}</strong></div><div><span>{""}{tr("Desviación poblacional")}{""}</span><br/><strong>{num(data.sd, 3)}</strong></div><div><span>{""}{tr("Grupo sin variación")}{""}</span><br/><strong>{data.sd === 0 ? tr("sí") : 'no'}</strong></div></>}>
    {narrow ? <div style={{ display: 'grid', gap: '.7rem', margin: '.8rem 0', fontSize: 'var(--text-sm)' }}>
      {data.rows.map((row, i) => <div key={i} style={{ borderBottom: '1px solid var(--line)', paddingBottom: '.6rem' }}>
        <strong>{""}{tr("Respuesta")}{" "}{i+1}</strong>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '.35rem' }}>
          {[tr("Recompensa"),tr("Longitud"),'A GRPO','A Dr. GRPO','A RLOO',tr("Peso GRPO / token"),tr("Peso Dr. GRPO / token"),tr("Peso RLOO / token")].map((label, j) => <div key={label}><span>{label}</span><br/><strong>{num([row.reward,row.length,row.grpo,row.drgrpo,row.rloo,row.grpoToken,row.drgrpoToken,row.rlooToken][j], j === 0 ? 1 : j === 1 ? 0 : 4)}</strong></div>)}
        </div>
      </div>)}
    </div> : <div style={{ overflowX: 'auto', margin: '.8rem 0' }}><table style={{ width: '100%', minWidth: 780, borderCollapse: 'collapse', fontSize: 'var(--text-sm)' }}><thead><tr>{[tr("Respuesta"),'r',tr("longitud"),'A GRPO','A Dr. GRPO','A RLOO',tr("peso GRPO / token"),tr("peso Dr. GRPO / token"),tr("peso RLOO / token")].map(label => <th key={label} style={{ textAlign: 'right', padding: '.4rem' }}>{label}</th>)}</tr></thead>
      <tbody>{data.rows.map((row, i) => <tr key={i}><th style={{ textAlign: 'left', padding: '.4rem' }}>{i+1}</th>{[row.reward,row.length,row.grpo,row.drgrpo,row.rloo,row.grpoToken,row.drgrpoToken,row.rlooToken].map((v, j) => <td key={j} style={{ textAlign: 'right', padding: '.4rem' }}>{num(v, j === 0 ? 1 : j === 1 ? 0 : 4)}</td>)}</tr>)}</tbody></table></div>}
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Con recompensas idénticas la desviación es cero y, por convenio, GRPO devuelve ventajas cero. El cociente no se evalúa en ese caso.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("GRPO usa (r−media)/desviación poblacional; Dr. GRPO usa r−media; RLOO usa r−media de las otras G−1 respuestas. Los pesos mostrados son coeficientes antes del score o recorte: A/(G·longitud) con media por secuencia en GRPO; A/(G·100) para Dr. GRPO con presupuesto fijo de 100 tokens; A/G para RLOO con suma por secuencia. El presupuesto fijo cambia la escala, no el peso relativo entre longitudes. Una ventaja negativa larga tiene menor magnitud por token con la normalización por secuencia; por sí sola no prueba que cambie la longitud generada.")}{""}</p>
  </Widget>;
}
