export type Side = 'B' | 'S';
export type Order = { id:string; side:Side; price:number; qty:number };
export type Trade = { id:string; price:number; qty:number };

/** Motor didáctico FIFO. Los precios son ticks enteros y las cantidades unidades enteras. */
export class Book {
  orders:Order[]=[];
  trades:Trade[]=[];
  add(id:string,side:Side,price:number,qty:number,market=false) {
    if(!id || this.orders.some(o=>o.id===id) || !Number.isInteger(qty) || qty<=0 || (!market&&!Number.isInteger(price))) throw Error('Orden inválida o identificador repetido');
    let remaining=qty;
    while(remaining>0){
      const candidates=this.orders.filter(o=>o.side!==side && (market || (side==='B'?o.price<=price:o.price>=price)));
      if(!candidates.length)break;
      const best=candidates.reduce((a,b)=>(side==='B'?b.price<a.price:b.price>a.price)?b:a);
      const fill=Math.min(remaining,best.qty); remaining-=fill; best.qty-=fill;
      this.trades.push({id:best.id,price:best.price,qty:fill});
      if(!best.qty)this.orders.splice(this.orders.indexOf(best),1);
    }
    if(remaining && !market)this.orders.push({id,side,price,qty:remaining});
    return remaining;
  }
  cancel(id:string){const i=this.orders.findIndex(o=>o.id===id);if(i<0)throw Error('Orden no encontrada');this.orders.splice(i,1)}
  levels(side:Side){const m=new Map<number,number>();for(const o of this.orders)if(o.side===side)m.set(o.price,(m.get(o.price)||0)+o.qty);return [...m].sort((a,b)=>side==='B'?b[0]-a[0]:a[0]-b[0])}
}
export const seedBook=()=>{const b=new Book();b.add('A','B',99,5);b.add('B','B',99,3);b.add('C','B',98,4);b.add('D','S',101,4);b.add('E','S',102,6);return b};
