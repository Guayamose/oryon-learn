import * as tk from './vendor/tiktoken_bg.js';
import { SentencePieceProcessor } from './vendor/sentencepiece-browser.mjs';
import gpt2 from './vendor/gpt2.json';
import cl100k from './vendor/cl100k_base.json';
import models from './vendor/sp-models.json';

type Engine={g:tk.Tiktoken;c:tk.Tiktoken;b:SentencePieceProcessor;u:SentencePieceProcessor};
let engines:Promise<Engine>|undefined;
async function initialize():Promise<Engine>{
 const response=await fetch(new URL('./vendor/tiktoken_bg.wasm',import.meta.url));if(!response.ok)throw new Error('No se pudo cargar el motor local.');
 const wasm=await WebAssembly.instantiate(await response.arrayBuffer(),{'./tiktoken_bg.js':tk});tk.__wbg_set_wasm(wasm.instance.exports);
 const g=new tk.Tiktoken(gpt2.bpe_ranks,gpt2.special_tokens,gpt2.pat_str),c=new tk.Tiktoken(cl100k.bpe_ranks,cl100k.special_tokens,cl100k.pat_str);
 const b=new SentencePieceProcessor(),u=new SentencePieceProcessor();await b.loadFromB64StringModel(models.bpe);await u.loadFromB64StringModel(models.unigram);
 return {g,c,b,u};
}
const hex=(x:Uint8Array)=>Array.from(x,v=>v.toString(16).padStart(2,'0')).join('');
function tokenized(model:tk.Tiktoken,text:string){const ids=Array.from(model.encode_ordinary(text));return {ids,token_bytes_hex:ids.map(id=>hex(model.decode_single_token_bytes(id))),decoded:new TextDecoder().decode(model.decode(Uint32Array.from(ids)))};}
function sentencepiece(model:SentencePieceProcessor,text:string){const ids=model.encodeIds(text),decoded=model.decodeIds(ids);return {ids,pieces:model.encodePieces(text),decoded,roundtrip_exact:decoded===text,vocab_size:2048};}
self.addEventListener('message',async(event:MessageEvent<{id:number;text:string}>)=>{
 const {id,text}=event.data;
 try{const {g,c,b,u}=await(engines??=initialize());const encodings={gpt2:tokenized(g,text),cl100k_base:tokenized(c,text),sp_bpe:sentencepiece(b,text),sp_unigram:sentencepiece(u,text)};
  self.postMessage({id,result:{id:'editable',text,utf8_hex:hex(new TextEncoder().encode(text)),characters:Array.from(text),encodings}});
 }catch(error){self.postMessage({id,error:error instanceof Error?error.message:String(error)});}
});
