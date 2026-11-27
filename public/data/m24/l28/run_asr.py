"""Whisper small/medium y ajuste CTC sobre FLEURS; datos y pesos fijados por revisión."""
import io, os, csv, tarfile, json, time, re, gc, unicodedata, hashlib
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly
from math import gcd
import torch
from torch import nn
from transformers import (WhisperProcessor, WhisperForConditionalGeneration,
    Wav2Vec2ForCTC, Wav2Vec2CTCTokenizer, Wav2Vec2FeatureExtractor)
from huggingface_hub import snapshot_download

torch.manual_seed(28);rng=np.random.default_rng(28)
device='cuda' if torch.cuda.is_available() else 'cpu'
root=Path(os.environ.get('ASR_ROOT','asr-fleurs-data'));models=Path(os.environ.get('ASR_MODELS','asr-models'))
out=Path(os.environ.get('ASR_OUTPUT','asr-results'))
DATA_REV='70bb2e84b976b7e960aa89f1c648e09c59f894dd'
model_revs={'whisper-small':'973afd24965f72e36ca33b3055d56a652f456b4d',
            'whisper-medium':'abdf7c39ab9d0397620ccaea8974cc764cd0953e',
            'wav2vec2-base':'0b5b8e868dd84f03fd87d01f9c4ff0f080fecfe8'}
def get_data():
    patterns=[f'data/{lang}/{part}.tsv' for lang in ('en_us','es_419') for part in ('train','test')]
    patterns += [f'data/{lang}/audio/{part}.tar.gz' for lang in ('en_us','es_419') for part in ('train','test')]
    if not all((root / p).is_file() for p in patterns):
        snapshot_download('google/fleurs',repo_type='dataset',revision=DATA_REV,allow_patterns=patterns,local_dir=root)
def get_model(name):
    repo=('facebook/' if name=='wav2vec2-base' else 'openai/')+name
    weight='pytorch_model.bin' if name=='wav2vec2-base' else 'model.safetensors'
    local=models/name
    if (local/'config.json').is_file() and (local/weight).is_file(): return local
    return Path(snapshot_download(repo,revision=model_revs[name],local_dir=local,allow_patterns=['*.json','*.txt',weight]))
def normalize(text):
    text=unicodedata.normalize('NFC',text.lower())
    return ' '.join(''.join(' ' if unicodedata.category(c)[0] in ('P','S') else c for c in text).split())
def edit_distance(a,b):
    a=a.split();b=b.split();prev=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        cur=[i]+[0]*len(b)
        for j,y in enumerate(b,1):cur[j]=min(prev[j]+1,cur[j-1]+1,prev[j-1]+(x!=y))
        prev=cur
    return prev[-1],len(a)
def read_samples(lang,part,count):
    rows=[]
    with (root/f'data/{lang}/{part}.tsv').open(encoding='utf-8',newline='') as f:
        for row in csv.reader(f,delimiter='\t'):
            if len(row)>=6 and row[5].isdigit() and int(row[5])<=16000*15:
                rows.append((row[1],normalize(row[3])))
                if len(rows)==count:break
    if len(rows)<count:raise RuntimeError('no hay suficientes ejemplos cortos')
    wanted={name for name,_ in rows};decoded={}
    with tarfile.open(root/f'data/{lang}/audio/{part}.tar.gz','r|gz') as archive:
        for item in archive:
            name=Path(item.name).name
            if item.isfile() and name in wanted:
                sr,signal=wavfile.read(io.BytesIO(archive.extractfile(item).read()))
                if np.issubdtype(signal.dtype,np.integer):
                    signal=signal.astype('float32')/max(abs(np.iinfo(signal.dtype).min),np.iinfo(signal.dtype).max)
                else:signal=signal.astype('float32')
                if signal.ndim>1:signal=signal.mean(axis=1)
                if sr!=16000:
                    g=gcd(sr,16000);signal=resample_poly(signal,16000//g,sr//g).astype('float32')
                decoded[name]=signal
                if len(decoded)==len(wanted):break
    if len(decoded)!=len(wanted):raise RuntimeError('archivos de audio ausentes')
    return [{'lang':lang,'file':name,'text':text,'audio':decoded[name]} for name,text in rows]
def noise(signal,seed):
    g=np.random.default_rng(seed);z=g.normal(size=len(signal)).astype('float32')
    rms=lambda x:np.sqrt(np.mean(x*x))
    return signal+z*(rms(signal)/(max(float(rms(z)),1e-9)*10**(.5)))
def atomic_json(path, payload):
    temp=path.with_suffix('.tmp')
    temp.write_text(json.dumps(payload,ensure_ascii=False,indent=2),encoding='utf-8')
    os.replace(temp,path)

def evaluate_records(records):
    summary={}
    for lang in ('en_us','es_419'):
        for condition in ('clean','noise10db'):
            subset=[r for r in records if r['lang']==lang and r['condition']==condition]
            errors=words=0
            for r in subset:
                e,n=edit_distance(r['reference'],r['hypothesis']);errors+=e;words+=n
            summary[f'{lang}_{condition}']={'errors':errors,'words':words,'wer':errors/words if words else None,
                'seconds_per_audio_second':sum(r['seconds'] for r in subset)/sum(r['duration'] for r in subset)}
    return summary


def main():
    stage=os.environ.get('ASR_STAGE','all')
    if stage not in ('all','whisper-small','whisper-medium','wav2vec2-ctc'): raise ValueError('ASR_STAGE desconocida')
    out.mkdir(parents=True,exist_ok=True)
    get_data()
    train=sum((read_samples(lang,'train',int(os.environ.get('ASR_TRAIN_PER_LANGUAGE','20'))) for lang in ('en_us','es_419')),[])
    test=sum((read_samples(lang,'test',int(os.environ.get('ASR_TEST_PER_LANGUAGE','10'))) for lang in ('en_us','es_419')),[])
    print('muestras train/test',len(train),len(test),'device',device,flush=True)
    results={}
    for name in ('whisper-small','whisper-medium'):
        if stage not in ('all',name): continue
        if device=='cuda':torch.cuda.reset_peak_memory_stats()
        path=get_model(name);processor=WhisperProcessor.from_pretrained(path,local_files_only=True)
        dtype=torch.float16 if device=='cuda' else torch.float32
        model=WhisperForConditionalGeneration.from_pretrained(path,torch_dtype=dtype,local_files_only=True).to(device).eval()
        warm=processor(test[0]['audio'],sampling_rate=16000,return_tensors='pt').input_features.to(device=device,dtype=dtype)
        with torch.no_grad(): model.generate(warm,language='english',task='transcribe',max_new_tokens=128)
        if device=='cuda': torch.cuda.synchronize()
        progress=out/f'{name}.partial.json'
        protocol={'runner_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),'model_revision':model_revs[name],'data_revision':DATA_REV,
                  'test':[(i['lang'],i['file'],i['text']) for i in test],
                  'normalization':'NFC lower, punctuation and symbols as spaces',
                  'noise':'seed 2800+index, rms SNR 10dB','decode':'transcribe greedy 128',
                  'device':torch.cuda.get_device_name() if device=='cuda' else 'cpu','dtype':str(dtype)}
        fingerprint=hashlib.sha256(json.dumps(protocol,ensure_ascii=False,sort_keys=True).encode('utf-8')).hexdigest()
        records=[]
        if progress.is_file():
            saved=json.loads(progress.read_text(encoding='utf-8'))
            if saved.get('fingerprint')!=fingerprint:raise ValueError('La transcripción parcial pertenece a otro protocolo')
            records=saved['records']
        done={(r['lang'],r['file'],r['condition']) for r in records}
        if len(done)!=len(records):raise ValueError('Transcripciones parciales duplicadas')
        for index,item in enumerate(test):
            for condition in ('clean','noise10db'):
                if (item['lang'],item['file'],condition) in done:continue
                audio=item['audio'] if condition=='clean' else noise(item['audio'],2800+index)
                inputs=processor(audio,sampling_rate=16000,return_tensors='pt').input_features.to(device=device,dtype=dtype)
                if device=='cuda':torch.cuda.synchronize()
                start=time.perf_counter()
                with torch.no_grad():ids=model.generate(inputs,language='english' if item['lang']=='en_us' else 'spanish',task='transcribe',max_new_tokens=128)
                if device=='cuda':torch.cuda.synchronize()
                seconds=time.perf_counter()-start;pred=normalize(processor.batch_decode(ids,skip_special_tokens=True)[0])
                records.append({'lang':item['lang'],'file':item['file'],'condition':condition,'reference':item['text'],'hypothesis':pred,'seconds':seconds,'duration':len(audio)/16000,
                                'generated_tokens':int(ids.shape[-1]),'final_token':int(ids[0,-1]),
                                'peak_allocated_bytes':torch.cuda.max_memory_allocated() if device=='cuda' else None,
                                'peak_reserved_bytes':torch.cuda.max_memory_reserved() if device=='cuda' else None})
                atomic_json(progress,{'fingerprint':fingerprint,'protocol':protocol,'records':records})
                print(name,len(records),'/',2*len(test),item['lang'],condition,'hipótesis',pred,
                      'pico asignado/reservado MiB',
                      (round(torch.cuda.max_memory_allocated()/2**20,1),round(torch.cuda.max_memory_reserved()/2**20,1)) if device=='cuda' else 'CPU',flush=True)
        results[name]={'summary':evaluate_records(records),'records':records}
        print(name,results[name]['summary'],flush=True)
        (out/f'{name}.json').write_text(json.dumps(results[name],ensure_ascii=False,indent=2),encoding='utf-8')
        del model,processor;gc.collect()
        if device=='cuda':torch.cuda.empty_cache()

    if stage not in ('all','wav2vec2-ctc'): return
    chars=sorted(set(''.join(item['text'] for item in train)) - {' '})
    vocab={c:i for i,c in enumerate(chars)}
    for c in ('|','[UNK]','[PAD]'):vocab[c]=len(vocab)
    (out/'vocab.json').write_text(json.dumps(vocab,ensure_ascii=False,indent=2),encoding='utf-8')
    tokenizer=Wav2Vec2CTCTokenizer(str(out/'vocab.json'),unk_token='[UNK]',pad_token='[PAD]',word_delimiter_token='|',bos_token=None,eos_token=None)
    feature=Wav2Vec2FeatureExtractor(feature_size=1,sampling_rate=16000,padding_value=0.,do_normalize=True,return_attention_mask=True)
    if device=='cuda':torch.cuda.reset_peak_memory_stats()
    model=Wav2Vec2ForCTC.from_pretrained(get_model('wav2vec2-base'),vocab_size=len(vocab),pad_token_id=tokenizer.pad_token_id,bos_token_id=None,eos_token_id=None,ctc_loss_reduction='mean',ignore_mismatched_sizes=True).to(device)
    model.freeze_feature_encoder();optimizer=torch.optim.AdamW((p for p in model.parameters() if p.requires_grad),lr=3e-5)
    protocol={'runner_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),'model_revision':model_revs['wav2vec2-base'],'data_revision':DATA_REV,'train':[(i['lang'],i['file'],i['text']) for i in train],
              'vocab':vocab,'seed':28,'lr':3e-5,'freeze':'feature_encoder',
              'device':torch.cuda.get_device_name() if device=='cuda' else 'cpu','torch':torch.__version__}
    fingerprint=hashlib.sha256(json.dumps(protocol,ensure_ascii=False,sort_keys=True).encode('utf-8')).hexdigest()
    checkpoint=out/'ctc-training.pt';start_epoch=0;history=[]
    if checkpoint.is_file():
        saved=torch.load(checkpoint,map_location=device,weights_only=False)
        if saved['fingerprint']!=fingerprint:raise ValueError('El checkpoint CTC pertenece a otro protocolo o conjunto')
        model.load_state_dict(saved['model']);optimizer.load_state_dict(saved['optimizer'])
        torch.set_rng_state(saved['torch_rng'].cpu());rng.bit_generator.state=saved['numpy_rng']
        if device=='cuda' and saved['cuda_rng'] is not None:torch.cuda.set_rng_state_all([x.cpu() for x in saved['cuda_rng']])
        start_epoch=int(saved['epoch']);history=list(saved['history'])
        print('CTC continúa después de época',start_epoch,flush=True)
    target_epochs=int(os.environ.get('ASR_EPOCHS','2'))
    if start_epoch>target_epochs:raise ValueError('Checkpoint tiene más épocas que el objetivo')
    model.train()
    for epoch in range(start_epoch,target_epochs):
        order=rng.permutation(len(train));losses=[]
        for i in order:
            item=train[int(i)];x=feature(item['audio'],sampling_rate=16000,return_tensors='pt')
            labels=tokenizer(item['text'],return_tensors='pt').input_ids.to(device)
            loss=model(input_values=x.input_values.to(device),attention_mask=x.attention_mask.to(device),labels=labels).loss
            if not torch.isfinite(loss):raise RuntimeError('pérdida CTC no finita')
            optimizer.zero_grad();loss.backward();nn.utils.clip_grad_norm_(model.parameters(),1.);optimizer.step();losses.append(float(loss.detach()))
        history.append(float(np.mean(losses)))
        temp=checkpoint.with_suffix('.tmp')
        torch.save({'epoch':epoch+1,'fingerprint':fingerprint,'model':model.state_dict(),
                    'optimizer':optimizer.state_dict(),'history':history,'torch_rng':torch.get_rng_state(),
                    'cuda_rng':torch.cuda.get_rng_state_all() if device=='cuda' else None,
                    'numpy_rng':rng.bit_generator.state},temp)
        os.replace(temp,checkpoint)
        print('CTC época',epoch+1,'pérdida media',history[-1],
              'pico asignado/reservado MiB',
              (round(torch.cuda.max_memory_allocated()/2**20,1),round(torch.cuda.max_memory_reserved()/2**20,1)) if device=='cuda' else 'CPU',flush=True)
    model.eval();records=[]
    for index,item in enumerate(test):
        for condition in ('clean','noise10db'):
            audio=item['audio'] if condition=='clean' else noise(item['audio'],2800+index)
            x=feature(audio,sampling_rate=16000,return_tensors='pt')
            values=x.input_values.to(device);mask=x.attention_mask.to(device)
            if device=='cuda':torch.cuda.synchronize()
            start=time.perf_counter()
            with torch.no_grad():logits=model(input_values=values,attention_mask=mask).logits
            if device=='cuda':torch.cuda.synchronize()
            seconds=time.perf_counter()-start;pred=normalize(tokenizer.batch_decode(logits.argmax(-1))[0])
            records.append({'lang':item['lang'],'file':item['file'],'condition':condition,'reference':item['text'],'hypothesis':pred,'seconds':seconds,'duration':len(audio)/16000})
    results['wav2vec2-ctc']={'summary':evaluate_records(records),'records':records,'training_loss':history,'vocabulary':vocab,
                               'peak_allocated_bytes':torch.cuda.max_memory_allocated() if device=='cuda' else None,
                               'peak_reserved_bytes':torch.cuda.max_memory_reserved() if device=='cuda' else None}
    print('wav2vec2-ctc',results['wav2vec2-ctc']['summary'],flush=True)
    (out/'wav2vec2-ctc.json').write_text(json.dumps(results['wav2vec2-ctc'],ensure_ascii=False,indent=2),encoding='utf-8')
    model.save_pretrained(out/'ctc-model');tokenizer.save_pretrained(out/'ctc-model');feature.save_pretrained(out/'ctc-model')

if __name__ == '__main__':
    main()
