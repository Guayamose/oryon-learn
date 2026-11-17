"""Orquestación con aislamiento de contexto, RAG híbrido y 7B compartido."""
import asyncio,collections,importlib.util,json,re,string,sys,time,uuid
from pathlib import Path
import numpy as np
import torch
from sentence_transformers import SentenceTransformer
from transformers import AutoTokenizer,AutoModelForSequenceClassification

ROOT=Path('multiagent-lab');ROOT.mkdir(parents=True,exist_ok=True);SOURCE=Path('rag-eval')
def run(model,tok):
    # Motor de l25: el recurso de lector se extrae de su celda MDX al publicar.
    spec=importlib.util.spec_from_file_location('workflow_engine','workflow_engine.py')
    wf=importlib.util.module_from_spec(spec);sys.modules[spec.name]=wf;spec.loader.exec_module(wf)
    cases=json.loads((SOURCE/'hotpot.json').read_text(encoding='utf8'))[:20]
    docs=json.loads((SOURCE/'docs.json').read_text(encoding='utf8'));texts=docs['texts'];titles=docs['titles']
    vectors=np.load(SOURCE/'index.npz')['vectors'];words=[re.findall(r'\w+',x.lower()) for x in texts]
    counts=[collections.Counter(w) for w in words];df=collections.Counter(w for c in counts for w in c);n=len(texts)
    avg=np.mean([len(w) for w in words])
    encoder=SentenceTransformer('intfloat/multilingual-e5-small',revision='614241f622f53c4eeff9890bdc4f31cfecc418b3',device='cpu')
    nli_name='cross-encoder/nli-deberta-v3-small';nli_rev='fa2804872c3b4bd748f38c0185cc85775361e735'
    nli_tok=AutoTokenizer.from_pretrained(nli_name,revision=nli_rev)
    nli=AutoModelForSequenceClassification.from_pretrained(nli_name,revision=nli_rev).eval()
    def search(query,k):
        lex=np.zeros(n)
        for w in re.findall(r'\w+',query.lower()):
            if w not in df:continue
            idf=np.log(1+(n-df[w]+.5)/(df[w]+.5))
            for i,c in enumerate(counts):
                f=c[w]
                if f:lex[i]+=idf*f*2.2/(f+1.2*(.25+.75*len(words[i])/avg))
        q=encoder.encode(['query: '+query],normalize_embeddings=True,convert_to_numpy=True)[0];dense=vectors@q
        scores=np.zeros(n)
        for order in (np.argsort(-lex,kind='stable'),np.argsort(-dense,kind='stable')):
            for rank,i in enumerate(order,1):scores[i]+=1/(60+rank)
        return [int(i) for i in np.argsort(-scores,kind='stable')[:k]]
    def evidence(ids):return '\n'.join('[d'+str(i)+'] '+' '.join(texts[i].split()[:100]) for i in ids)
    def norm(s):return ' '.join(w for w in s.lower().translate(str.maketrans('','',string.punctuation)).split() if w not in ('a','an','the'))
    def call(prompt,events,budget=8192):
        chat=tok.apply_chat_template([{'role':'user','content':prompt}],tokenize=False,add_generation_prompt=True)
        batch=tok(chat,return_tensors='pt').to('cuda');ni=int(batch['input_ids'].shape[1]);remaining=budget-sum(e['input_tokens']+e['output_tokens'] for e in events)
        if remaining<=ni:return ''
        start=time.perf_counter()
        with torch.no_grad():out=model.generate(**batch,max_new_tokens=min(64,remaining-ni),do_sample=False,pad_token_id=tok.eos_token_id)
        generated=out[0,ni:];raw=tok.decode(generated,skip_special_tokens=True).strip()
        events.append({'prompt':prompt,'text':raw,'input_tokens':ni,'output_tokens':int(len(generated)),'seconds':time.perf_counter()-start})
        return raw
    def citation_eval(answer,ids):
        citations=[int(x) for x in re.findall(r'\[d(\d+)\]',answer)]
        valid=bool(citations) and all(i in ids for i in citations)
        if not valid:return {'citations':citations,'valid_ids':False,'nli_supported':False}
        claim=re.sub(r'\[d\d+\]','',answer).strip();premise='\n'.join(' '.join(texts[i].split()[:100]) for i in citations)
        if not claim:return {'citations':citations,'valid_ids':True,'nli_supported':False}
        b=nli_tok(premise,claim,return_tensors='pt',truncation='only_first',max_length=512)
        with torch.no_grad():p=torch.softmax(nli(**b).logits,dim=-1)[0].tolist()
        return {'citations':citations,'valid_ids':True,'nli_supported':int(np.argmax(p))==1,'nli_probabilities':p}
    def with_usage(patch,events,before):
        event=events[-1] if len(events)>before else {'input_tokens':0,'output_tokens':0}
        # Una unidad de coste hipotética por millón de tokens; no es precio real.
        return wf.StepResult(patch,event['input_tokens'],event['output_tokens'],
                             (event['input_tokens']+event['output_tokens'])/1_000_000)
    path=ROOT/'orchestrator.json';records=json.loads(path.read_text(encoding='utf8')) if path.exists() else []
    done={r['index'] for r in records};store=wf.Store(str(ROOT/'orchestrator.sqlite'))
    for i,case in enumerate(cases):
        if i in done:continue
        question=case['question'];events=[];branch_ids=[]
        async def split(state):
            before=len(events)
            raw=call('Split this question into exactly two short research questions, one per line. Do not answer.\nQuestion: '+question,events)
            lines=[re.sub(r'^\s*(?:\d+[.)]|[-*])\s*','',s).strip() for s in raw.splitlines() if s.strip()]
            return with_usage({'queries':(lines[:2] if len(lines)>=2 else [question,question]),'split_raw':raw,'fallback':len(lines)<2},events,before)
        def branch(index):
            async def research(state):
                query=state['queries'][index];ids=search(query,2);branch_ids.extend(ids)
                before=len(events)
                answer=call('Answer this research question using only the evidence. Cite evidence as [dN].\nQuestion: '+query+'\nEvidence:\n'+evidence(ids),events)
                return with_usage({'branch_'+str(index):{'query':query,'ids':ids,'answer':answer}},events,before)
            return research
        async def synth(state):
            parts=[state['branch_0']['answer'],state['branch_1']['answer']]
            before=len(events)
            answer=call('Answer the original question using only these subagent summaries. Cite a source as [dN].\nQuestion: '+question+'\nSummaries:\n'+'\n'.join(parts),events)
            return with_usage({'answer':answer},events,before)
        nodes=[wf.Node('split',(),split),wf.Node('branch0',('split',),branch(0)),
               wf.Node('branch1',('split',),branch(1)),wf.Node('synthesis',('branch0','branch1'),synth)]
        started=time.perf_counter();graph=asyncio.run(wf.run_graph(nodes,'case-'+str(i)+'-'+uuid.uuid4().hex,store,{'question':question}))
        multi=graph['state'];multi_answer=multi['answer'];multi_events=events.copy();multi_ids=sorted(set(branch_ids))
        base_events=[];ids=search(question,4)
        base=call('Answer the question using only the evidence. Cite evidence as [dN].\nQuestion: '+question+'\nEvidence:\n'+evidence(ids),base_events)
        gold=case['answer'];strip=lambda s:re.sub(r'\[d\d+\]','',s).strip()
        multi_tokens=sum(e['input_tokens']+e['output_tokens'] for e in multi_events)
        base_tokens=sum(e['input_tokens']+e['output_tokens'] for e in base_events)
        record={'index':i,'question':question,'reference':gold,'seconds':time.perf_counter()-started,
                'multi':{'state':multi,'ids':multi_ids,'events':multi_events,'tokens':multi_tokens,
                         'exact':norm(strip(multi_answer))==norm(gold),'citation':citation_eval(multi_answer,multi_ids)},
                'single':{'answer':base,'ids':ids,'events':base_events,'tokens':base_tokens,
                          'exact':norm(strip(base))==norm(gold),'citation':citation_eval(base,ids)}}
        records.append(record);path.write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf8')
        print('orchestrator',i,'exact',record['multi']['exact'],record['single']['exact'],'tokens',multi_tokens,base_tokens,flush=True)
    store.db.close()

if __name__=='__main__':
    from transformers import AutoTokenizer,AutoModelForCausalLM,BitsAndBytesConfig
    name='Qwen/Qwen2.5-7B-Instruct';revision='a09a35458c702b33eeacc393d103063234e8bc28'
    tokenizer=AutoTokenizer.from_pretrained(name,revision=revision)
    cfg=BitsAndBytesConfig(load_in_4bit=True,bnb_4bit_quant_type='nf4',bnb_4bit_compute_dtype=torch.float16)
    model=AutoModelForCausalLM.from_pretrained(name,revision=revision,quantization_config=cfg,device_map={'':0},dtype=torch.float16).eval()
    run(model,tokenizer)
