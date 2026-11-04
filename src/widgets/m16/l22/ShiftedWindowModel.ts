export type Grid={height:number;width:number;window:number;shift:number};
export type Cell={row:number;column:number};
export type Mode='regular'|'shifted';
export type Assignment={rolledRow:number;rolledColumn:number;windowRow:number;windowColumn:number;wrapRow:boolean;wrapColumn:boolean};

export function validate(grid:Grid) {
  const {height,width,window,shift}=grid;
  if(![height,width,window,shift].every(Number.isInteger)||height<1||width<1||window<1||shift<0||shift>=window||height%window||width%window)
    throw new Error('Se requieren dimensiones positivas divisibles por la ventana y 0 ≤ desplazamiento < ventana');
}
export function effectiveShift(grid:Grid,mode:Mode):Cell {
  validate(grid);
  return {row:mode==='shifted'&&grid.height>grid.window?grid.shift:0,column:mode==='shifted'&&grid.width>grid.window?grid.shift:0};
}
export function assignment(grid:Grid,cell:Cell,mode:Mode):Assignment {
  const {height,width,window}=grid;
  if(cell.row<0||cell.row>=height||cell.column<0||cell.column>=width||!Number.isInteger(cell.row)||!Number.isInteger(cell.column))throw new RangeError('Celda fuera de la rejilla');
  const shift=effectiveShift(grid,mode);
  const rolledRow=(cell.row-shift.row+height)%height,rolledColumn=(cell.column-shift.column+width)%width;
  return {rolledRow,rolledColumn,windowRow:Math.floor(rolledRow/window),windowColumn:Math.floor(rolledColumn/window),wrapRow:cell.row<shift.row,wrapColumn:cell.column<shift.column};
}
export function sameRolledWindow(a:Assignment,b:Assignment) {return a.windowRow===b.windowRow&&a.windowColumn===b.windowColumn;}
export function allowed(a:Assignment,b:Assignment) {return sameRolledWindow(a,b)&&a.wrapRow===b.wrapRow&&a.wrapColumn===b.wrapColumn;}
export function cells(grid:Grid):Cell[] {
  validate(grid);
  return Array.from({length:grid.height*grid.width},(_,i)=>({row:Math.floor(i/grid.width),column:i%grid.width}));
}
// Alcance estructural: una arista permitida transmite, no es un valor aprendido.
export function reachability(grid:Grid,origin:Cell,steps:number):boolean[][] {
  const all=cells(grid);assignment(grid,origin,'regular');
  if(!Number.isInteger(steps)||steps<0)throw new RangeError('Número de capas inválido');
  const state=Array.from({length:all.length},(_,i)=>i===origin.row*grid.width+origin.column),history=[state];
  for(let step=1;step<=steps;step++){
    const mode:Mode=step%2?'regular':'shifted',groups=all.map(c=>assignment(grid,c,mode));
    const connected=new Set(groups.filter((_,i)=>history[step-1][i]).map(g=>`${g.windowRow},${g.windowColumn},${Number(g.wrapRow)},${Number(g.wrapColumn)}`));
    history.push(groups.map(g=>connected.has(`${g.windowRow},${g.windowColumn},${Number(g.wrapRow)},${Number(g.wrapColumn)}`)));
  }
  return history;
}
