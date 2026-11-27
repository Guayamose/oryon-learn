import iris from './data/IRIS.json';
import simulus from './data/Simulus.json';
import dreamer from './data/dreamerv3.json';
import rem from './data/REM.json';
import human from './data/HUMAN.json';
import random from './data/RANDOM.json';

/** Puntuaciones públicas Atari 100k; cada fila es un juego y cada columna una ejecución. */
export const names=['IRIS','Simulus','DreamerV3','REM'];
export const games=Object.keys(human).sort();
const refs=human as Record<string,number[]>;const rnd=random as Record<string,number[]>;
const raw=[iris,simulus,dreamer,rem] as Record<string,number[]>[];
export const scores=raw.map(method=>games.map(game=>method[game].map(v=>(v-rnd[game][0])/(refs[game][0]-rnd[game][0]))));
export const mean=(x:number[])=>x.reduce((a,b)=>a+b,0)/x.length;
export function iqm(x:number[]){const a=[...x].sort((a,b)=>a-b),cut=Math.floor(a.length*.25);return mean(a.slice(cut,a.length-cut));}
