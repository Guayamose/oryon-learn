"""Tabla para dos documentos JSON booleanos sin espacios."""
import numpy as np

def build_table(tok,logit_vocab=151936):
    bs=list(range(ord('!'),ord('~')+1))+list(range(ord('¡'),ord('¬')+1))+list(range(ord('®'),ord('ÿ')+1))
    cs=bs[:];n=0
    for b in range(256):
        if b not in bs:bs.append(b);cs.append(256+n);n+=1
    inverse={chr(c):b for b,c in zip(bs,cs)}
    words=[b'{"ok":true}',b'{"ok":false}'];edges=[{}];accept=set()
    for word in words:
        state=0
        for b in word:
            if b not in edges[state]:edges[state][b]=len(edges);edges.append({})
            state=edges[state][b]
        accept.add(state)
    special=set(tok.all_special_ids)
    vocab=[None if i in special else bytes(inverse[c] for c in tok.convert_ids_to_tokens(i)) for i in range(len(tok))]
    table=np.full((len(edges),logit_vocab),-1,dtype=np.int16)
    for start in range(len(edges)):
        for token,piece in enumerate(vocab):
            if not piece:continue
            state=start
            for byte in piece:
                state=edges[state].get(byte,-1)
                if state<0:break
            table[start,token]=state
        if start in accept:table[start,tok.eos_token_id]=start
    for word in words:
        state=0
        for token in tok.encode(word.decode('ascii'),add_special_tokens=False):
            state=int(table[state,token]);assert state>=0
        assert state in accept
    return table
