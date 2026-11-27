"""Máscara sintáctica ASCII para el DSL, sin acceso a tarea ni respuesta."""
import regex
import time

# Subconjunto canónico: claves en orden fijo, sin espacios; valores libres del
# DSL, no el operador ni los operandos correctos de una tarea concreta.
VALUE=r'(?:-?(?:0|[1-9][0-9]*)|"\$[01]")'
STEP=r'\{"op":"(?:add|sub|mul)","a":'+VALUE+r',"b":'+VALUE+r'\}'
PATTERN=r'\{"steps":\['+STEP+','+STEP+r'\],"result":"\$[01]"\}'
GRAMMAR=regex.compile(PATTERN)
ALPHABET=set('{}[]":,$-0123456789stepsobradmul')

class SyntaxConstraint:
    """Trie de piezas ASCII y comprobación final con decodificación real."""
    def __init__(self,tokenizer,prompt_length):
        self.tokenizer=tokenizer;self.prompt_length=prompt_length;self.eos=tokenizer.eos_token_id
        self.trie={};self.candidates=0;self.callback_count=0;self.callback_seconds=0.0
        special=set(tokenizer.all_special_ids)
        for token in range(len(tokenizer)):
            if token in special:continue
            piece=tokenizer.decode([token],skip_special_tokens=False,clean_up_tokenization_spaces=False)
            if not piece or not piece.isascii() or not set(piece)<=ALPHABET:continue
            node=self.trie
            for char in piece:node=node.setdefault(char,{})
            node.setdefault(None,[]).append(token);self.candidates+=1

    def allowed(self,generated):
        ids=list(generated)
        prefix=self.tokenizer.decode(ids,skip_special_tokens=False,clean_up_tokenization_spaces=False)
        state=GRAMMAR.fullmatch(prefix,partial=True)
        if state is None:raise ValueError('generated prefix violates syntax')
        if not state.partial:return [self.eos]
        result=[]
        def walk(node,piece):
            if GRAMMAR.fullmatch(prefix+piece,partial=True) is None:return
            for token in node.get(None,[]):
                # Evita depender de la composición individual de piezas BPE.
                actual=self.tokenizer.decode(ids+[token],skip_special_tokens=False,clean_up_tokenization_spaces=False)
                if actual==prefix+piece:result.append(token)
            for char,child in node.items():
                if char is not None:walk(child,piece+char)
        walk(self.trie,'')
        if not result:raise ValueError('no tokenizer token continues the grammar')
        return result

    def __call__(self,batch_id,input_ids):
        if batch_id!=0:raise ValueError('constraint supports batch size one')
        start=time.perf_counter()
        try:return self.allowed(input_ids[self.prompt_length:].tolist())
        finally:
            self.callback_count+=1;self.callback_seconds+=time.perf_counter()-start
