"""Heurísticas de revisión de LaTeX de researchkit, para el subconjunto documentado en m31-l18."""
import re


def quitar_comentarios(tex):
    return re.sub(r'(?<!\\)%[^\n]*', '', tex)


def quitar_matematicas(tex):
    return re.sub(r'\\begin\{(equation\*?|align\*?)\}.*?\\end\{\1\}|\$\$.*?\$\$|\$[^$]*\$|\\\(.*?\\\)|\\\[.*?\\\]',
                  ' ', tex, flags=re.S)


def undefined_acronyms(tex):
    text = quitar_matematicas(quitar_comentarios(tex))
    tokens = re.finditer(r'\(([A-Z]{2,})\)|\b[A-Z]{2,}\b', text)
    defined, missing = set(), set()
    for token in tokens:
        if token.group(1):
            defined.add(token.group(1))
        elif token.group() not in defined:
            missing.add(token.group())
    return sorted(missing)


def reverse_outline(tex):
    text = quitar_comentarios(tex)
    paragraphs = [p.strip() for p in re.split(r'\n\s*\n', text) if p.strip()]
    return [re.split(r'(?<=[.!?])\s+', p, maxsplit=1)[0] for p in paragraphs]


def broken_refs(tex):
    tex = quitar_comentarios(tex)
    labels = set(re.findall(r'\\label\{([^}]+)\}', tex))
    refs = set(re.findall(r'\\(?:ref|autoref)\{([^}]+)\}', tex))
    return sorted(refs - labels)


def long_sentences(tex, limit=25):
    text = quitar_matematicas(quitar_comentarios(tex))
    sentences = re.split(r'(?<=[.!?])\s+', text)
    return [s.strip() for s in sentences if len(re.findall(r'\b\w+\b', s)) > limit]


def symbols_before_definition(tex):
    pattern = r'\\defsym\{([a-z])\}|\$([^$]+)\$'
    defined, missing = set(), set()
    for item in re.finditer(pattern, quitar_comentarios(tex)):
        if item.group(1):
            defined.add(item.group(1))
        else:
            symbols = re.findall(r'(?<![\\a-zA-Z])[a-z](?![a-zA-Z])', item.group(2))
            missing.update(set(symbols) - defined)
    return sorted(missing)


def unlinked_contributions(section):
    items = re.split(r'\\item\b', section)[1:]
    return [i+1 for i, item in enumerate(items) if not re.search(r'\\ref\{[^}]+\}', item)]
