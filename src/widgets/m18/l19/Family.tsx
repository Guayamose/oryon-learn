import {useState} from 'react';
import {Widget,Segmented} from '@/widgets/kit';
const rows:Record<string,{eq:string,depends:string,state:string,parallel:string}>={
 lstm:{eq:'cₜ = fₜ ⊙ cₜ₋₁ + iₜ ⊙ gₜ',depends:'Puertas dependen de entrada y estado anterior',state:'c y h, ambos vectores',parallel:'No por scan simple si puertas usan hₜ₋₁'},
 gru:{eq:'hₜ = (1 − zₜ) ⊙ hₜ₋₁ + zₜ ⊙ nₜ',depends:'Puertas y candidato dependen del estado anterior',state:'Un vector h',parallel:'No por scan simple con esas dependencias'},
 linear:{eq:'Sₜ = Sₜ₋₁ + φ(kₜ)vₜᵀ',depends:'Escritura depende de kₜ y vₜ',state:'Matriz de características × valores',parallel:'Sí para prefijos de escrituras'},
 retnet:{eq:'Sₜ = γSₜ₋₁ + kₜvₜᵀ',depends:'Decaimiento γ fijo por cabeza',state:'Matriz por cabeza',parallel:'Sí; suma o scan con decaimiento'},
 gla:{eq:'Sₜ = Gₜ ⊙ Sₜ₋₁ + kₜvₜᵀ',depends:'Puertas Gₜ dependen de la entrada',state:'Matriz por cabeza',parallel:'Sí si puertas se calculan en paralelo'},
 rwkv:{eq:'aₜ = w ⊙ aₜ₋₁ + eᵏᵗ ⊙ vₜ; bₜ = w ⊙ bₜ₋₁ + eᵏᵗ',depends:'Escrituras y receptancia dependen de entrada y mezcla temporal',state:'Acumuladores por canal y estado de mezcla',parallel:'La parte afín admite scan con coeficientes conocidos'},
 mamba:{eq:'hₜ = exp(ΔₜA) ⊙ hₜ₋₁ + bₜ',depends:'Δₜ, Bₜ y Cₜ dependen de la entrada',state:'d_inner × N más estado de convolución',parallel:'Sí con scan de mapas afines'}
};
export default function Family(){const [kind,setKind]=useState('mamba');const x=rows[kind];return <Widget hint="Ecuaciones esquemáticas: omiten proyecciones, normalización y salidas. Una dependencia de puertas en hₜ₋₁ impide precalcularlas con un scan afín simple." onReset={()=>setKind('mamba')} controls={<Segmented label="Familia" value={kind} options={[{value:'lstm',label:'LSTM'},{value:'gru',label:'GRU'},{value:'linear',label:'Lineal'},{value:'retnet',label:'RetNet'},{value:'gla',label:'GLA'},{value:'rwkv',label:'RWKV'},{value:'mamba',label:'Mamba'}]} onChange={setKind}/>}><div style={{padding:16,display:'grid',gap:12,overflowWrap:'anywhere'}}><div><strong>Actualización</strong><div>{x.eq}</div></div><div><strong>Dependencia</strong><div>{x.depends}</div></div><div><strong>Estado</strong><div>{x.state}</div></div><div><strong>Paralelismo</strong><div>{x.parallel}</div></div></div></Widget>}
