export type DocumentRecord={
 id:string;source:string;split:string;tokens:number|null;bytes:number;
 language:string|null;language_probability:number|null;quality_score:number|null;label:number|string|null;
 metrics:{mean_word_length:number|null;[key:string]:number|null};
 flags:{heuristic_pass:boolean|null;pii:boolean|null;toxic:boolean|null};dedup_group:string|null;
};
export type Stage='language'|'heuristic'|'quality'|'pii'|'dedup';
export type Config={languageThreshold:number;qualityThreshold:number;maxWordLength:number;enabled:Record<Stage,boolean>};
export type StageResult={stage:Stage;before:DocumentRecord[];kept:DocumentRecord[];removed:DocumentRecord[];unknown:DocumentRecord[]};

// Los valores desconocidos se dejan pasar y se cuentan como no evaluados.
export function funnel(input:DocumentRecord[],order:Stage[],config:Config):StageResult[]{
 let current=input.slice();const out:StageResult[]=[];
 for(const stage of order){
  const before=current,removed:DocumentRecord[]=[],unknown:DocumentRecord[]=[],kept:DocumentRecord[]=[],seen=new Set<string>();
  for(const row of before){
   let pass:boolean|null=true;
   if(config.enabled[stage]){
    if(stage==='language')pass=row.language===null||row.language_probability===null?null:row.language==='en'&&row.language_probability>=config.languageThreshold;
    if(stage==='heuristic')pass=row.metrics.mean_word_length===null?null:row.metrics.mean_word_length>=3&&row.metrics.mean_word_length<=config.maxWordLength;
    if(stage==='quality')pass=row.quality_score===null?null:row.quality_score>=config.qualityThreshold;
    if(stage==='pii')pass=row.flags.pii===null?null:!row.flags.pii;
    if(stage==='dedup'){
     if(row.dedup_group===null)pass=null;
     else if(seen.has(row.dedup_group))pass=false;
     else seen.add(row.dedup_group);
    }
   }
   if(pass===false)removed.push(row);
   else {kept.push(row);if(pass===null)unknown.push(row);}
  }
  out.push({stage,before,kept,removed,unknown});current=kept;
 }
 return out;
}
export function tokenCount(rows:DocumentRecord[]){
 return {total:rows.reduce((sum,r)=>sum+(r.tokens??0),0),missing:rows.filter(r=>r.tokens===null).length};
}
