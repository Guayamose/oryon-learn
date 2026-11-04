// Cuatro entradas, tres logits libres por entrada. No hay imágenes ni red neuronal.
export const INITIAL:number[][]=[[1.8,.1,-.2],[1.65,.35,-.1],[1.65,-.05,.15],[1.7,.05,-.05]];
export const STUDENT_TEMPERATURE=.5, LEARNING_RATE=.5, TEACHER_MOMENTUM=.96, CENTER_MOMENTUM=.9, STEPS=120;
export type Settings={centered:boolean;sharpen:boolean;temperature:number};
export type Snapshot={step:number;teacher:number[][];student:number[][];center:number[];sampleEntropy:number;marginalEntropy:number;kl:number;teacherLogits:number[][];studentLogits:number[][]};

function logSoftmax(logits:number[],temperature:number) {
  const m=Math.max(...logits),scaled=logits.map(x=>(x-m)/temperature);
  const normalizer=Math.log(scaled.reduce((sum,x)=>sum+Math.exp(x),0));
  return scaled.map(x=>x-normalizer);
}
const average=(xs:number[])=>xs.reduce((a,b)=>a+b,0)/xs.length;
const entropy=(p:number[],logp:number[])=>-p.reduce((sum,value,i)=>sum+(value>0?value*logp[i]:0),0);
const copy=(matrix:number[][])=>matrix.map(row=>row.slice());

export function simulate(settings:Settings):Snapshot[] {
  if(!Number.isFinite(settings.temperature)||settings.temperature<=0)throw new RangeError('La temperatura debe ser positiva');
  let teacher=copy(INITIAL),student=copy(INITIAL),center=[0,0,0];
  const history:Snapshot[]=[];
  for(let step=0;step<=STEPS;step++) {
    const teacherLogP=teacher.map(row=>logSoftmax(row.map((value,j)=>value-(settings.centered?center[j]:0)),settings.sharpen?settings.temperature:1));
    const studentLogP=student.map(row=>logSoftmax(row,STUDENT_TEMPERATURE));
    const teacherP=teacherLogP.map(row=>row.map(Math.exp)),studentP=studentLogP.map(row=>row.map(Math.exp));
    const marginal=INITIAL[0].map((_,j)=>average(teacherP.map(row=>row[j])));
    const sampleEntropy=average(teacherP.map((row,i)=>entropy(row,teacherLogP[i])));
    const marginalEntropy=-marginal.reduce((sum,value)=>sum+(value>0?value*Math.log(value):0),0);
    const kl=average(teacherP.map((row,i)=>row.reduce((sum,value,j)=>sum+(value>0?value*(teacherLogP[i][j]-studentLogP[i][j]):0),0)));
    history.push({step,teacher:teacherP,student:studentP,center:center.slice(),sampleEntropy,marginalEntropy,kl,teacherLogits:copy(teacher),studentLogits:copy(student)});
    if(step===STEPS)break;
    const batchMean=INITIAL[0].map((_,j)=>average(teacher.map(row=>row[j])));
    student=student.map((row,i)=>row.map((value,j)=>value-LEARNING_RATE*(studentP[i][j]-teacherP[i][j])/(INITIAL.length*STUDENT_TEMPERATURE)));
    teacher=teacher.map((row,i)=>row.map((value,j)=>TEACHER_MOMENTUM*value+(1-TEACHER_MOMENTUM)*student[i][j]));
    if(settings.centered)center=center.map((value,j)=>CENTER_MOMENTUM*value+(1-CENTER_MOMENTUM)*batchMean[j]);
  }
  return history;
}
