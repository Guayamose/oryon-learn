import { useState } from 'react';
import { Widget, Toggle, Readout } from '@/widgets/kit';

/** Explora defectos comunes con una entrada ficticia y un duplicado. */
export default function BibCleaner() {
  const [year,setYear]=useState(false); const [protect,setProtect]=useState(false); const [duplicate,setDuplicate]=useState(true); const [venue,setVenue]=useState(false); const [published,setPublished]=useState(false);
  const issues=Number(!year)+Number(!protect)+Number(duplicate)+Number(!venue)+Number(!published);
  return <Widget layout="bottom" hint="Corrige los campos ficticios y revisa la versión. Una coincidencia de títulos no demuestra identidad bibliográfica." onReset={()=>{setYear(false);setProtect(false);setDuplicate(true);setVenue(false);setPublished(false);}} controls={<><Toggle label="Añadir año" checked={year} onChange={setYear}/><Toggle label="Proteger sigla" checked={protect} onChange={setProtect}/><Toggle label="Añadir sede" checked={venue} onChange={setVenue}/><Toggle label="Conservar duplicado" checked={duplicate} onChange={setDuplicate}/><Toggle label="Versión publicada ficticia" checked={published} onChange={setPublished}/></>} readouts={<Readout label="Avisos de ejemplo" value={String(issues)}/>}>
    <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{`@${published?'inproceedings':'misc'}{ejemplo,\n  title = {Estudio de ${protect?'{ML}':'ML'}},\n  author = {Autor, Ana},${year?'\n  year = {2025},':''}${venue?'\n  booktitle = {Actas de ejemplo},':''}${published?'':'\n  eprint = {0000.00000},'}\n}${duplicate?'\n@inproceedings{copia, title = {Estudio de ML}}':''}`}</pre>
    <p>Vista simulada de un estilo que baja mayúsculas: Autor, Ana{year?' (2025)':''}. Estudio de {protect?'ML':'ml'}.{venue?' Actas de ejemplo.':''}</p>
    <p>El ejemplo supone una versión publicada ficticia; la vista no es una compilación. En un caso real verifica la relación entre versiones antes de reemplazar una cita.</p>
  </Widget>;
}
