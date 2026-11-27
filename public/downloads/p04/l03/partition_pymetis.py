"""Partición METIS reproducible de ogbn-arxiv para PyG en Windows."""
import argparse
import gzip
import hashlib
import json
import time
from pathlib import Path
import pymetis

parser=argparse.ArgumentParser()
parser.add_argument('--root',default=str(Path.home()/'.cache'/'oryon'/'datasets'/'OGB'))
parser.add_argument('--output',default='ogbn-arxiv-metis-128.json')
parser.add_argument('--parts',type=int,default=128)
parser.add_argument('--seed',type=int,default=14)
args=parser.parse_args()
t0=time.perf_counter()
path=Path(args.root)/'ogbn_arxiv'/'raw'/'edge.csv.gz'
digest=hashlib.sha256(path.read_bytes()).hexdigest()
n=169343
neighbors=[set() for _ in range(n)]
with gzip.open(path,'rt',encoding='utf-8') as f:
    for line in f:
        a,b=map(int,line.strip().split(','))
        if a!=b: neighbors[a].add(b); neighbors[b].add(a)
adjacency=[sorted(row) for row in neighbors]
result=pymetis.part_graph(args.parts,adjacency=adjacency,options=pymetis.Options(seed=args.seed))
members=list(result.vertex_part)
assert len(members)==n and all(0<=int(x)<args.parts for x in members)
out={'source_sha256':digest,'nodes':n,'parts':args.parts,'seed':args.seed,
     'method':'PyMETIS undirected simple graph without self-loops',
     'edge_cuts':int(result.edge_cuts),'elapsed_seconds':time.perf_counter()-t0,'members':[int(x) for x in members]}
Path(args.output).write_text(json.dumps(out),encoding='utf-8')
print('partición',args.output,'cortes',out['edge_cuts'],'nodos',n,flush=True)
