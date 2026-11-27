"""Ablación pareada; requiere servidor local y guarda cada llamada real."""
import argparse
import json
from pathlib import Path
from ablation import configure
from campaign import run_one
from server_campaign import LocalServer,MODEL,REVISION,SHAS
from tool_bank import make_cases

def main():
    p=argparse.ArgumentParser();p.add_argument('--output',required=True);p.add_argument('--port',type=int,default=11441)
    p.add_argument('--n',type=int,default=32);p.add_argument('--batch-rows',type=int,help='Cede la ranura tras guardar filas nuevas');args=p.parse_args()
    if not 1<=args.n<=150:raise ValueError('invalid n')
    if args.batch_rows is not None and args.batch_rows<1:raise ValueError('invalid batch size')
    metadata={'model':MODEL,'revision':REVISION,'expected_sha256':SHAS,'n':args.n,
              'temperature':0,'constrained':False,'repair':False,'kind':'ablation'}
    path=Path(args.output);done=set()
    if path.exists() and path.stat().st_size:
        lines=path.read_text(encoding='utf8').splitlines()
        if json.loads(lines[0])!={'metadata':metadata}:raise ValueError('metadata mismatch')
        for line in lines[1:]:
            row=json.loads(line);key=(row['id'],row['size'],row['opaque'],row['ambiguous'],row['similar'])
            if key in done:raise ValueError('duplicate row')
            done.add(key)
    server=LocalServer(args.port);written=0
    with path.open('a',encoding='utf8') as handle:
        if handle.tell()==0:handle.write(json.dumps({'metadata':metadata})+'\n');handle.flush()
        for size in (8,60):
            for opaque in (False,True):
                for ambiguous in (False,True):
                    for similar in ((False,) if size==8 else (False,True)):
                        for row in make_cases(args.n):
                            key=(row['id'],size,opaque,ambiguous,similar)
                            if key in done:continue
                            case,bank=configure(row,size,opaque,ambiguous,similar)
                            result=run_one(server,case,bank,False,False)
                            result.update(size=size,opaque=opaque,ambiguous=ambiguous,similar=similar)
                            handle.write(json.dumps(result,ensure_ascii=False)+'\n');handle.flush()
                            print(*key,result['initial']['exact'],flush=True)
                            written+=1
                            if args.batch_rows is not None and written>=args.batch_rows:return
if __name__=='__main__':main()
