export const clean=(s:string)=>s.replace(/[^0-9]/g,'').slice(0,32);
export function carryData(a:string,b:string){
 const length=Math.max(a.length,b.length), out:{a:number;b:number;carryIn:number;digit:number;carryOut:number}[]=[];
 let carry=0;
 for(let i=0;i<length;i++){const x=Number(a[a.length-1-i]??0),y=Number(b[b.length-1-i]??0),sum=x+y+carry;out.push({a:x,b:y,carryIn:carry,digit:sum%10,carryOut:Math.floor(sum/10)});carry=Math.floor(sum/10);}
 if(carry)out.push({a:0,b:0,carryIn:carry,digit:carry,carryOut:0});
 return out;
}
