"""BM25 pequeño para la localización de archivos en el banco didáctico."""
from collections import Counter
import math
import re

def tokenize(text):return re.findall(r'[a-z0-9]+',text.lower())

def rank(query,documents):
    if not documents:return []
    tokens={name:tokenize(name+' '+source) for name,source in documents.items()}
    avg=sum(len(doc) for doc in tokens.values())/len(tokens)
    if avg==0:return list(documents)
    df=Counter(term for doc in tokens.values() for term in set(doc))
    def score(doc):
        counts=Counter(doc); value=0.
        for word in tokenize(query):
            frequency=counts[word]
            if frequency:
                idf=math.log(1+(len(tokens)-df[word]+.5)/(df[word]+.5))
                value+=idf*frequency*2.2/(frequency+1.2*(.25+.75*len(doc)/avg))
        return value
    return sorted(documents,key=lambda name:(-score(tokens[name]),name))
