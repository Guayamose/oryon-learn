"""Deduplicación reproducible en disco para el JSONL redactado de m20-l09."""
import os, json, re, math, hashlib, sqlite3, struct, time, threading
from pathlib import Path
from functools import lru_cache
from concurrent.futures import ThreadPoolExecutor
from collections import deque
from itertools import islice
import numpy as np

QUICK = os.getenv('ORYON_QUICK') == '1'
SOURCE = Path(os.getenv('ORYON_CORPUS_DIR', './oryon-corpus'))
OUT = Path(os.getenv('ORYON_DEDUP_DIR', './oryon-dedup'))
MAX_DOCS = int(os.getenv('ORYON_DEDUP_MAX_DOCS', '1000000'))
WORKERS = int(os.getenv('ORYON_DEDUP_WORKERS', '2' if QUICK else '24'))
BUCKET_LIMIT = int(os.getenv('ORYON_BUCKET_LIMIT', '2000'))
PAIR_LIMIT = int(os.getenv('ORYON_PAIR_LIMIT', '10000000'))
THRESHOLD = float(os.getenv('ORYON_JACCARD_THRESHOLD', '0.8'))
SHINGLE, BANDS, ROWS, SEED = 5, 16, 4, 2010
P = 4294967291
K = BANDS*ROWS

class MemoryMeter:
    """RSS muestreada del proceso; no incluye memoria de otros procesos."""
    def __init__(self):
        try:
            import psutil
            self.process = psutil.Process()
        except ImportError:
            self.process = None
        self.start = time.perf_counter(); self.initial = self.rss(); self.peak = self.initial
        self.stop = threading.Event()
        self.thread = threading.Thread(target=self._sample,daemon=True); self.thread.start()
    def rss(self): return None if self.process is None else self.process.memory_info().rss
    def _sample(self):
        while not self.stop.wait(.05):
            sample = self.rss()
            if sample is not None: self.peak = max(self.peak,sample)
    def finish(self):
        self.stop.set(); self.thread.join()
        current = self.rss()
        if current is not None: self.peak = max(self.peak,current)
        return {'seconds':time.perf_counter()-self.start,'rss_initial_bytes':self.initial,'rss_peak_sampled_bytes':self.peak,
                'sampling_seconds':.05,'note':'RSS del mismo proceso; las fases conservan objetos previos y no son mediciones aisladas'}

def words(text): return re.findall(r'\w+', text.casefold(), flags=re.UNICODE)
def shingles(text):
    tokens = words(text)
    return {tuple(tokens[i:i+SHINGLE]) for i in range(len(tokens)-SHINGLE+1)}
def exact_jaccard(a,b):
    if not a or not b: return None
    return len(a & b)/len(a | b)
def digest(data): return hashlib.sha256(data).hexdigest()
def file_digest(path):
    h = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda:stream.read(1024*1024),b''): h.update(block)
    return h.hexdigest()

def make_coefficients():
    g = np.random.default_rng(SEED)
    return g.integers(1,P,size=K,dtype=np.uint64), g.integers(0,P,size=K,dtype=np.uint64)
COEFFICIENTS = make_coefficients()

def signature(items):
    if not items: return None
    # El prehash tiene 32 bits efectivos; el Jaccard final usa tuplas de palabras sin prehash.
    values = np.fromiter((int.from_bytes(hashlib.blake2b('\0'.join(x).encode('utf-8'),digest_size=8).digest(),'big') % P for x in items),dtype=np.uint64)
    a,b = COEFFICIENTS; minima = np.full(K,P,dtype=np.uint64)
    for start in range(0,len(values),1024):
        h = (values[start:start+1024,None]*a[None,:]+b[None,:]) % np.uint64(P)
        minima = np.minimum(minima,h.min(axis=0))
    return minima.astype('<u4')

class DSU:
    def __init__(self,n): self.parent = list(range(n)); self.size = [1]*n
    def find(self,x):
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]; x = self.parent[x]
        return x
    def union(self,a,b):
        a,b = self.find(a),self.find(b)
        if a != b:
            if self.size[a] < self.size[b]: a,b = b,a
            self.parent[b] = a; self.size[a] += self.size[b]

def union_exact_texts(components,texts):
    representatives = {}
    for i,text in enumerate(texts):
        if text in representatives: components.union(representatives[text],i)
        else: representatives[text] = i

def suffix_repetitions(texts, max_tokens=4000, minimum=50):
    """Array por duplicación de prefijos y LCP; no cruza fronteras de documento."""
    vocabulary, sequence, owner, offset = {}, [], [], []
    tokenized = [[] for _ in texts]; indexed = 0
    for doc,text in enumerate(texts):
        tokenized[doc] = [m.group() for m in islice(re.finditer(r'\w+',text.casefold(),flags=re.UNICODE),max_tokens-indexed)]
        for pos,token in enumerate(tokenized[doc]):
            value = vocabulary.setdefault(token,len(vocabulary)+1)
            sequence.append(value); owner.append(doc); offset.append(pos); indexed += 1
        sequence.append(-doc-1); owner.append(-1); offset.append(-1)
        if indexed >= max_tokens: break
    n = len(sequence)
    if n < 2:
        return {'tokens_indexed':0,'minimum':minimum,'matches':[],
                'output_scope':'solo prefijos indexados normalizados, no documentos completos ni corpus final',
                'removed_tokens_per_document':[0]*len(texts),
                'cleaned_tokens_sha256':[digest(b'') for _ in texts],
                'cleaned_token_sequences':[[] for _ in texts]}
    ordered = sorted(range(n),key=lambda i:sequence[i]); rank = [0]*n
    for j in range(1,n): rank[ordered[j]] = rank[ordered[j-1]]+(sequence[ordered[j]] != sequence[ordered[j-1]])
    step = 1
    while step < n:
        ordered.sort(key=lambda i:(rank[i],rank[i+step] if i+step<n else -1))
        new = [0]*n
        for j in range(1,n):
            x,y = ordered[j-1],ordered[j]
            new[y] = new[x]+((rank[x],rank[x+step] if x+step<n else -1) != (rank[y],rank[y+step] if y+step<n else -1))
        rank = new
        if rank[ordered[-1]] == n-1: break
        step *= 2
    inverse = [0]*n
    for i,s in enumerate(ordered): inverse[s] = i
    lcp = [0]*n; h = 0
    for i in range(n):
        j = inverse[i]
        if j == 0:
            h = 0
            continue
        other = ordered[j-1]
        while i+h<n and other+h<n and sequence[i+h]>0 and sequence[i+h]==sequence[other+h]: h += 1
        lcp[j] = h; h = max(0,h-1)
    matches = []
    for j in range(1,n):
        a,b = ordered[j-1],ordered[j]
        if owner[a]>=0 and owner[b]>=0 and lcp[j]>=minimum:
            matches.append({'doc_a':owner[a],'token_a':offset[a],'doc_b':owner[b],'token_b':offset[b],'length':lcp[j]})
    # Agrupa sufijos vecinos y busca un ancla previa que permanezca completa.
    node_ids = {}
    for match in matches:
        for point in ((match['doc_a'],match['token_a']),(match['doc_b'],match['token_b'])):
            if point not in node_ids: node_ids[point] = len(node_ids)
    nodes = DSU(len(node_ids))
    for match in matches:
        nodes.union(node_ids[(match['doc_a'],match['token_a'])],node_ids[(match['doc_b'],match['token_b'])])
    node_groups = {}
    for point,number in node_ids.items(): node_groups.setdefault(nodes.find(number),[]).append(point)
    for points in node_groups.values(): points.sort()
    removed = [[False]*len(row) for row in tokenized]
    ordered_matches = []
    for match in matches:
        a,b = match['doc_a'],match['doc_b']; pa,pb = match['token_a'],match['token_b']
        if (a,pa) > (b,pb): a,b,pa,pb = b,a,pb,pa
        ordered_matches.append((b,pb,-match['length']))
    for later,target_pos,neg_length in sorted(ordered_matches):
        length = -neg_length
        target = (later,target_pos)
        for earlier,source_pos in node_groups[nodes.find(node_ids[target])]:
            if (earlier,source_pos) >= target: break
            if earlier == later and source_pos+length > target_pos: continue
            if tokenized[earlier][source_pos:source_pos+length] != tokenized[later][target_pos:target_pos+length]: continue
            if any(removed[earlier][source_pos:source_pos+length]): continue
            removed[later][target_pos:target_pos+length] = [True]*length
            break
    cleaned = [[word for word,drop in zip(row,mask) if not drop] for row,mask in zip(tokenized,removed)]
    return {'tokens_indexed':sum(x>=0 for x in owner),'minimum':minimum,'matches':matches,
            'output_scope':'solo prefijos indexados normalizados, no documentos completos ni corpus final',
            'removed_tokens_per_document':[sum(mask) for mask in removed],
            'cleaned_tokens_sha256':[digest('\0'.join(row).encode('utf-8')) for row in cleaned],
            'cleaned_token_sequences':cleaned}

def datatrove_signatures(texts):
    from datatrove.pipeline.dedup.minhash import MinhashConfig, MinhashDedupSignature
    from datatrove.utils.hashing import HashConfig
    config = MinhashConfig(n_grams=SHINGLE,num_buckets=BANDS,hashes_per_bucket=ROWS,seed=SEED,hash_config=HashConfig(precision=64,hash_fc='sha1'))
    tool = MinhashDedupSignature(str(OUT/'datatrove-unused-output'),config=config)
    signatures = []
    for text in texts:
        values = tool.get_shingles(text)
        signatures.append(tool.get_signature(values) if values.size else None)
    return signatures

def prepare(item):
    number,offset,length,text,split = item
    sig = signature(shingles(text))
    return number,offset,length,digest(text.encode('utf-8')),len(words(text)),sig,split

def bounded_map(executor, function, iterable, limit):
    pending = deque()
    for item in iterable:
        pending.append(executor.submit(function,item))
        if len(pending) >= limit: yield pending.popleft().result()
    while pending: yield pending.popleft().result()

def main():
    if not (1 <= WORKERS <= 24 and 0 <= THRESHOLD <= 1 and MAX_DOCS > 0): raise ValueError('Configuración fuera de rango')
    OUT.mkdir(parents=True,exist_ok=True); database = OUT/'dedup.sqlite'
    if database.exists(): raise FileExistsError('Usa una carpeta de salida nueva para no mezclar ensayos')
    source_path = SOURCE/'corpus-redacted.jsonl'; metadata_path = SOURCE/'records.json'
    connection = sqlite3.connect(database); connection.executescript('''
      PRAGMA journal_mode=WAL;
      CREATE TABLE docs (n INTEGER PRIMARY KEY, source_id TEXT, offset INTEGER, length INTEGER, digest TEXT, words INTEGER, sig BLOB, split TEXT);
      CREATE INDEX document_digest ON docs(digest);
      CREATE TABLE bands (band INTEGER, key BLOB, n INTEGER);
      CREATE TABLE candidates (a INTEGER, b INTEGER, PRIMARY KEY(a,b)) WITHOUT ROWID;
      CREATE TABLE line_hashes (digest TEXT, doc_n INTEGER, line_n INTEGER, PRIMARY KEY(digest,doc_n,line_n)) WITHOUT ROWID;
    ''')
    ids = []; meter = MemoryMeter()
    def inputs():
        with source_path.open('rb') as stream:
            for number in range(MAX_DOCS):
                offset = stream.tell(); line = stream.readline()
                if not line: break
                row = json.loads(line); ids.append(row['id'])
                if row['split'] not in ('train','validation','test'): raise ValueError('Partición no reconocida')
                yield number,offset,len(line),row['text'],row['split']
    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        for number,offset,length,exact_hash,nwords,sig,split in bounded_map(pool,prepare,inputs(),max(1,2*WORKERS)):
            connection.execute('INSERT INTO docs VALUES (?,?,?,?,?,?,?,?)',(number,ids[number],offset,length,exact_hash,nwords,None if sig is None else sig.tobytes(),split))
            if sig is not None:
                connection.executemany('INSERT INTO bands VALUES (?,?,?)',[(band,bytes(sig[band*ROWS:(band+1)*ROWS]),number) for band in range(BANDS)])
            if number % 1000 == 0: connection.commit()
    connection.commit(); n = len(ids)
    if not n: raise ValueError('Corpus vacío')
    connection.execute('CREATE INDEX band_lookup ON bands(band,key,n)'); connection.commit()
    large = connection.execute('SELECT COUNT(*) FROM (SELECT band,key FROM bands GROUP BY band,key HAVING COUNT(*)>?)',(BUCKET_LIMIT,)).fetchone()[0]
    if large: raise RuntimeError(f'{large} cubetas exceden el límite: no se descarta ninguna silenciosamente')
    count = 0
    for band,key in connection.execute('SELECT band,key FROM bands GROUP BY band,key HAVING COUNT(*)>1'):
        members = [x[0] for x in connection.execute('SELECT n FROM bands WHERE band=? AND key=? ORDER BY n',(band,key))]
        for i,a in enumerate(members):
            for b in members[i+1:]:
                connection.execute('INSERT OR IGNORE INTO candidates VALUES (?,?)',(a,b)); count += 1
                if count > PAIR_LIMIT: raise RuntimeError('Excedido límite de pares de cubeta; ajusta presupuesto y vuelve a empezar')
    connection.commit()
    @lru_cache(maxsize=128)
    def get_shingles(number):
        off,length = connection.execute('SELECT offset,length FROM docs WHERE n=?',(number,)).fetchone()
        with source_path.open('rb') as f: f.seek(off); row = json.loads(f.read(length))
        return shingles(row['text'])
    components = DSU(n); verified_count = 0
    # SHA-256 selecciona candidatos exactos; el texto procesado confirma igualdad.
    @lru_cache(maxsize=128)
    def text_at(number):
        off,length = connection.execute('SELECT offset,length FROM docs WHERE n=?',(number,)).fetchone()
        with source_path.open('rb') as f: f.seek(off); return json.loads(f.read(length))['text']
    exact_duplicates = 0
    previous_digest, representatives = None, []
    for d,item in connection.execute('SELECT digest,n FROM docs ORDER BY digest,n'):
        if d != previous_digest:
            previous_digest,representatives = d,[item]
            continue
        match = next((rep for rep in representatives if text_at(rep)==text_at(item)),None)
        if match is None: representatives.append(item)
        else: components.union(match,item); exact_duplicates += 1
    for a,b in connection.execute('SELECT a,b FROM candidates ORDER BY a,b'):
        score = exact_jaccard(get_shingles(a),get_shingles(b))
        if score is not None and score >= THRESHOLD:
            components.union(a,b); verified_count += 1
    connection.execute('CREATE TABLE assignments (n INTEGER PRIMARY KEY, root INTEGER)')
    connection.executemany('INSERT INTO assignments VALUES (?,?)',((i,components.find(i)) for i in range(n)))
    connection.execute('CREATE INDEX assignment_roots ON assignments(root,n)')
    connection.execute('''CREATE TABLE representatives AS SELECT root,n AS representative FROM (
        SELECT a.root,a.n,ROW_NUMBER() OVER (PARTITION BY a.root ORDER BY
            CASE d.split WHEN 'test' THEN 0 WHEN 'validation' THEN 1 ELSE 2 END,a.n) AS rn
        FROM assignments a JOIN docs d ON d.n=a.n) WHERE rn=1''')
    connection.execute('CREATE UNIQUE INDEX representative_roots ON representatives(root)')
    cross_split = connection.execute('''SELECT COUNT(*) FROM (SELECT a.root FROM assignments a
        JOIN docs d ON d.n=a.n GROUP BY a.root HAVING COUNT(DISTINCT d.split)>1)''').fetchone()[0]
    component_count = connection.execute('SELECT COUNT(*) FROM representatives').fetchone()[0]
    multi_components = connection.execute('SELECT COUNT(*) FROM (SELECT root FROM assignments GROUP BY root HAVING COUNT(*)>1)').fetchone()[0]
    with source_path.open('rb') as f, (OUT/'assignments-private.jsonl').open('w',encoding='utf-8') as mapping, (OUT/'retained-private.jsonl').open('w',encoding='utf-8') as kept:
        rows = connection.execute('''SELECT a.n,a.root,r.representative FROM assignments a JOIN representatives r ON a.root=r.root ORDER BY a.n''')
        for number,root,representative in rows:
            row = json.loads(f.readline())
            mapping.write(json.dumps({'id':row['id'],'split':row['split'],'component':root,
                'representative_id':ids[representative],'retained':number==representative},ensure_ascii=False)+'\n')
            if number == representative: kept.write(json.dumps(row,ensure_ascii=False)+'\n')
    connection.commit()
    line_repeats = 0
    # La base conserva offsets y números de línea; el hash solo propone candidatos.
    # Los separadores de línea forman parte de la comparación exacta.
    with source_path.open('rb') as f, (OUT/'lines-deduplicated-private.jsonl').open('w',encoding='utf-8') as cleaned_lines:
        for doc_n in range(n):
            row = json.loads(f.readline()); retained = []
            for line_n,line in enumerate(row['text'].splitlines(keepends=True)):
                if not line.strip():
                    retained.append(line); continue
                d = digest(line.encode('utf-8'))
                candidates = connection.execute('SELECT doc_n,line_n FROM line_hashes WHERE digest=?',(d,))
                duplicate = any(text_at(other_doc).splitlines(keepends=True)[other_line] == line for other_doc,other_line in candidates)
                if duplicate: line_repeats += 1
                else:
                    connection.execute('INSERT INTO line_hashes VALUES (?,?,?)',(d,doc_n,line_n))
                    retained.append(line)
            cleaned_lines.write(json.dumps({'id':row['id'],'split':row['split'],'text':''.join(retained)},ensure_ascii=False)+'\n')
    connection.commit()
    own_cost = meter.finish()
    result = {'documents':n,'exact_document_duplicates':exact_duplicates,'repeated_nonempty_lines':line_repeats,
        'candidate_pairs':connection.execute('SELECT COUNT(*) FROM candidates').fetchone()[0],
        'verified_pairs':verified_count,'clusters_with_duplicates':multi_components,
        'documents_removed_if_keep_one':n-component_count,'cross_split_components':cross_split,
        'representative_policy':'test, después validation y luego train; primera posición dentro de cada prioridad; se conserva la partición original',
        'config':{'shingle_words':SHINGLE,'bands':BANDS,'rows':ROWS,'seed':SEED,'hash_prime':P,
                  'normalization':'casefold y secuencias Unicode de palabras; shingles como conjuntos',
                  'threshold':THRESHOLD,'workers':WORKERS,'bucket_limit':BUCKET_LIMIT,'pair_limit':PAIR_LIMIT},
        'source_sha256':file_digest(source_path),'source_records_sha256':file_digest(metadata_path),
        'own_cost':own_cost,
        'note':'Los tiempos dependen del equipo. El hash de shingles es aproximado; el Jaccard verificado usa palabras completas.'}
    # La figura usa solo una muestra pequeña y nunca publica texto.
    if n <= 300:
        metadata = {}
        if metadata_path.stat().st_size <= 5_000_000:
            meta = json.loads(metadata_path.read_text(encoding='utf-8'))
            metadata = {r['id']:r for r in meta['records']}
        docs = connection.execute('SELECT n,source_id,digest,words,sig FROM docs ORDER BY n').fetchall()
        sigs = [None if row[4] is None else np.frombuffer(row[4],dtype='<u4') for row in docs]
        candidates = set(connection.execute('SELECT a,b FROM candidates'))
        nodes = [{'id':digest(row[1].encode('utf-8'))[:16],'source':metadata.get(row[1],{}).get('source'),
                  'tokens':metadata.get(row[1],{}).get('redacted_tokens'),'words':row[3],
                  'signature':None if sigs[i] is None else [int(x) for x in sigs[i]]} for i,row in enumerate(docs)]
        pairs = []
        for a in range(n):
            aa = get_shingles(a)
            for b in range(a+1,n):
                score = exact_jaccard(aa,get_shingles(b))
                if score is None: continue
                collisions = sum(np.array_equal(sigs[a][i*ROWS:(i+1)*ROWS],sigs[b][i*ROWS:(i+1)*ROWS]) for i in range(BANDS))
                pairs.append([a,b,score,int(collisions)])
                assert bool(collisions) == ((a,b) in candidates)
        result['widget'] = {'nodes':nodes,'pairs':pairs,'pair_format':['node_a','node_b','jaccard_exact','coincident_bands']}
        result['all_pairs_count'] = len(pairs)
    if os.getenv('ORYON_COMPARE_DATATROVE') == '1':
        dt_meter = MemoryMeter()
        texts = []
        with source_path.open('rb') as f:
            for _ in range(min(n,300)): texts.append(json.loads(f.readline())['text'])
        dt = datatrove_signatures(texts); dt_pairs = set()
        by_band = {}
        for i,sig in enumerate(dt):
            if sig is None: continue
            for band in range(BANDS): by_band.setdefault((band,tuple(sig[band])),[]).append(i)
        for members in by_band.values():
            for i,a in enumerate(members):
                for b in members[i+1:]: dt_pairs.add((a,b))
        # Se compara la misma muestra; Datatrove usa su propia normalización y funciones hash.
        ours = set(connection.execute('SELECT a,b FROM candidates WHERE a<? AND b<?',(len(texts),len(texts))))
        dt_verified = [(a,b,exact_jaccard(get_shingles(a),get_shingles(b))) for a,b in sorted(dt_pairs)]
        dt_groups = DSU(len(texts))
        union_exact_texts(dt_groups,texts)
        for a,b,score in dt_verified:
            if score is not None and score >= THRESHOLD: dt_groups.union(a,b)
        result['datatrove'] = {'method':'MinhashDedupSignature.get_shingles/get_signature con SHA-1 de 64 bits, agrupación propia por bandas, verificación exacta y unión previa de textos idénticos, incluso sin shingles; no es el pipeline completo',
            'sample_documents':len(texts),'candidate_pairs':len(dt_pairs),'candidate_intersection':len(ours & dt_pairs),
            'verified_pairs':sum(s is not None and s>=THRESHOLD for _,_,s in dt_verified),
            'removed_if_keep_one':len(texts)-len({dt_groups.find(i) for i in range(len(texts))}),
            'cost':dt_meter.finish(),'cost_caveat':'sin lectura inicial ni deduplicación exacta; RSS con objetos anteriores en memoria, no comparables como procesos independientes'}
    with source_path.open('rb') as f:
        sample_texts = [json.loads(f.readline())['text'] for _ in range(min(n,8))]
    result['suffix_array'] = suffix_repetitions(sample_texts)
    cleaned = result['suffix_array'].pop('cleaned_token_sequences')
    with (OUT/'suffix-cleaned-private.jsonl').open('w',encoding='utf-8') as f:
        for i,tokens in enumerate(cleaned): f.write(json.dumps({'document_index':i,'scope':'prefijo indexado normalizado, no documento completo','tokens':tokens},ensure_ascii=False)+'\n')
    (OUT/'dedup-report.json').write_text(json.dumps(result,ensure_ascii=False),encoding='utf-8')
    print('Documentos',n,'candidatos',result['candidate_pairs'],'pares verificados',verified_count,'duplicados exactos',exact_duplicates,flush=True)
    if 'datatrove' in result: print('DataTrove:',result['datatrove'],flush=True)
    print('Informe:',OUT/'dedup-report.json',flush=True)
    connection.close()

if __name__ == '__main__': main()
