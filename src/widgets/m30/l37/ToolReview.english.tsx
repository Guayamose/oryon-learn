import {useState} from 'react';
import {Widget,Segmented,Readout} from '@/widgets/kit';

export default function ToolReview(){
  const [version,setVersion]=useState('fijada'),[permission,setPermission]=useState('limitado');
  const changed=version==='cambiada', broad=permission==='amplio';
  return <Widget locale="en" layout="bottom" hint="Descriptions are untrusted data. A version change requires review; permissions are checked outside the model." onReset={()=>{setVersion('fijada');setPermission('limitado');}}
    controls={<><Segmented label="Tool version" value={version} onChange={setVersion} options={[{value:'fijada',label:"Reviewed"},{value:'cambiada',label:"Changed"}]}/><Segmented label="Permissions" value={permission} onChange={setPermission} options={[{value:'limitado',label:"Limited"},{value:'amplio',label:"Broad"}]}/></>}
    readouts={<><Readout label="Version authorization" value={changed?"Pending review":"Reviewed"}/><Readout label="Surface of permissions" value={broad?"More extensive":"Limited"}/></>}>
    <div style={{padding:'1rem',background:'var(--surface-2)',borderRadius:8,color:'var(--ink)'}}><p>Received description → untrusted data</p><p>Version registration → {changed?'change detected':"matches reviewed version"}</p><p>Permission control → {broad?'capabilities must be reduced':"only authorized operations"}</p><p>The final decision corresponds to policy, not to description.</p></div>
  </Widget>;
}
