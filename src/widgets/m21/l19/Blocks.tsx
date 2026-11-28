import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
type Block={id:string;tokens:string;refs:number};
const states:{tables:[string,string][],blocks:Block[],explanation:string}[]=[
 {tables:[['raíz','A B']],blocks:[{id:'A',tokens:'0 1 2 3',refs:1},{id:'B',tokens:'4 5',refs:1}],explanation:'Una secuencia ocupa un bloque lleno y otro parcial.'},
 {tables:[['raíz','A B'],['haz 1','A B'],['haz 2','A B']],blocks:[{id:'A',tokens:'0 1 2 3',refs:3},{id:'B',tokens:'4 5',refs:3}],explanation:'Bifurcar comparte ambos bloques; los recuentos aumentan.'},
 {tables:[['raíz','A B'],['haz 1','A C'],['haz 2','A D']],blocks:[{id:'A',tokens:'0 1 2 3',refs:3},{id:'B',tokens:'4 5',refs:1},{id:'C',tokens:'4 5 90',refs:1},{id:'D',tokens:'4 5 91',refs:1}],explanation:'Al escribir en el bloque parcial compartido, cada haz obtiene su copia privada.'},
 {tables:[['raíz','A B'],['haz 1','A C']],blocks:[{id:'A',tokens:'0 1 2 3',refs:2},{id:'B',tokens:'4 5',refs:1},{id:'C',tokens:'4 5 90',refs:1}],explanation:'Podar el haz 2 decrementa A y libera D; B y C permanecen.'}
];
export default function Blocks({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
const [phase,P]=useState(0),s=states[phase];return <Widget locale={locale} hint={tr("Bloques de cuatro tokens. Las tablas contienen identificadores físicos; los contadores son referencias de tablas activas.")} onReset={()=>P(0)} controls={<Slider label={tr("Paso de la operación")} value={phase} min={0} max={3} step={1} onChange={P}/>} readouts={<><Readout label={tr("Bloques físicos ocupados")} value={num(s.blocks.length,0)}/><Readout label={tr("Secuencias vivas")} value={num(s.tables.length,0)}/></>}><div style={{padding:'1rem'}}><p>{tr(s.explanation)}</p><strong>{""}{tr("Tablas por secuencia")}{""}</strong>{s.tables.map(([name,blocks])=><div key={name} style={{display:'flex',gap:8,margin:'8px 0',alignItems:'center'}}><span style={{minWidth:60}}>{tr(name)}</span>{blocks.split(' ').map(id=><strong key={id} style={{padding:'.4rem .7rem',background:'var(--viz-1)',color:'white',borderRadius:4}}>{id}</strong>)}</div>)}<strong>{""}{tr("Depósito físico")}{""}</strong><div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:8}}>{s.blocks.map(b=><div key={b.id} style={{padding:'.6rem',background:'var(--surface-2)',borderLeft:'4px solid var(--viz-2)'}}><strong>{b.id}</strong> · refs {b.refs}<br/><small>{b.tokens}</small></div>)}</div></div></Widget>}
