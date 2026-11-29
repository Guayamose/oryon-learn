import {useState} from 'react';
import {Widget,Select,Readout,pct} from '@/widgets/kit';
import data from './reconstruction-data.json';
/** Una matriz, una base y un vector de ruido artificiales con semilla fija. */
export default function Reconstruction(){
 const [m,setM]=useState('128'),[s,setS]=useState('2');const row=data.rows.find(x=>x.queries===Number(m)&&x.sigma===Number(s))??data.rows[0];
 return <Widget locale="en" layout="bottom" hint="One database and one noise realization; does not set a universal protection threshold." onReset={()=>{setM('128');setS('2');}}
  controls={<><Select label="Queries" value={m} onChange={setM} options={['32','64','128','256'].map(value=>({value,label:value}))}/><Select label="Noise standard deviation" value={s} onChange={setS} options={['0','0.5','2','4','8'].map(value=>({value,label:value}))}/></>}
  readouts={<Readout label="Bits reconstructed correctly" value={pct(row.accuracy)}/>}>
  <div style={{padding:'1rem',display:'grid',gap:'.6rem'}}><div>32 synthetic bits and subset sums; unrestricted least squares followed by thresholding at 0.5. Each cell shows the true bit above and the reconstruction below.</div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(8,minmax(0,1fr))',gap:'.3rem'}}>{data.bits.map((bit,i)=><div key={i} style={{border:'1px solid var(--line)',borderRadius:3,padding:'.3rem',textAlign:'center',background:bit===row.reconstructed[i]?'var(--surface-2)':'var(--viz-4)',color:bit===row.reconstructed[i]?'var(--ink)':'#111'}}>{bit}<br/>{row.reconstructed[i]}</div>)}</div>
   <div>The amber boxes are errors. By increasing the noise or the number of queries, the results may vary non-monotonically in a specific realization.</div></div>
 </Widget>;
}
