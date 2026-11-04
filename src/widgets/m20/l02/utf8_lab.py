"""Codificación y decodificación UTF-8 estrictas a partir de escalares Unicode."""
import random


def utf8_encode(codepoints):
    result = bytearray()
    for cp in codepoints:
        if not isinstance(cp, int) or not 0 <= cp <= 0x10FFFF or 0xD800 <= cp <= 0xDFFF:
            raise ValueError('Se requieren valores escalares Unicode')
        if cp <= 0x7F:
            result.append(cp)
        elif cp <= 0x7FF:
            result.extend((0xC0 | (cp >> 6), 0x80 | (cp & 0x3F)))
        elif cp <= 0xFFFF:
            result.extend((0xE0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3F),
                           0x80 | (cp & 0x3F)))
        else:
            result.extend((0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3F),
                           0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F)))
    return bytes(result)


def utf8_decode(data):
    result = []
    data = bytes(data)
    i = 0
    while i < len(data):
        first = data[i]
        if first <= 0x7F:
            n, cp, minimum = 1, first, 0
        elif 0xC2 <= first <= 0xDF:
            n, cp, minimum = 2, first & 0x1F, 0x80
        elif 0xE0 <= first <= 0xEF:
            n, cp, minimum = 3, first & 0x0F, 0x800
        elif 0xF0 <= first <= 0xF4:
            n, cp, minimum = 4, first & 0x07, 0x10000
        else:
            raise ValueError('Cabecera inválida o continuación huérfana')
        if i + n > len(data):
            raise ValueError('Secuencia truncada')
        for byte in data[i + 1:i + n]:
            if not 0x80 <= byte <= 0xBF:
                raise ValueError('Continuación inválida')
            cp = (cp << 6) | (byte & 0x3F)
        if cp < minimum or cp > 0x10FFFF or 0xD800 <= cp <= 0xDFFF:
            raise ValueError('Secuencia sobrelarga o escalar inválido')
        result.append(cp)
        i += n
    return result


boundaries = [0, 0x7F, 0x80, 0x7FF, 0x800, 0xD7FF, 0xE000,
              0xFDD0, 0xFFFF, 0x10000, 0x10FFFF]
invalid = ['80', 'C0 80', 'C1 BF', 'C2', 'C2 41', 'E0 80 AF',
           'ED A0 80', 'ED BF BF', 'E1 80', 'F0 8F BF BF',
           'F4 90 80 80', 'F5 80 80 80', 'FF']
for cp in boundaries:
    encoded = utf8_encode([cp])
    assert encoded == chr(cp).encode('utf-8')
    assert utf8_decode(encoded) == [cp]
for cp in [-1, 0xD800, 0xDFFF, 0x110000]:
    try:
        utf8_encode([cp])
    except ValueError:
        pass
    else:
        raise AssertionError(cp)
for case in invalid:
    raw = bytes.fromhex(case)
    try:
        utf8_decode(raw)
    except ValueError:
        pass
    else:
        raise AssertionError(case)
    try:
        raw.decode('utf-8', errors='strict')
    except UnicodeDecodeError:
        pass
    else:
        raise AssertionError('Python aceptó ' + case)

randomizer = random.Random(2002)
for _ in range(1500):
    cps = []
    for _ in range(randomizer.randrange(9)):
        cp = randomizer.randrange(0x110000)
        while 0xD800 <= cp <= 0xDFFF:
            cp = randomizer.randrange(0x110000)
        cps.append(cp)
    expected = ''.join(map(chr, cps)).encode('utf-8')
    assert utf8_encode(cps) == expected and utf8_decode(expected) == cps
for _ in range(1500):
    raw = bytes(randomizer.randrange(256) for _ in range(randomizer.randrange(9)))
    try:
        ours = utf8_decode(raw)
    except ValueError:
        ours = None
    try:
        reference = list(map(ord, raw.decode('utf-8', errors='strict')))
    except UnicodeDecodeError:
        reference = None
    assert ours == reference

# Comprueba exhaustivamente toda secuencia de uno y dos bytes.
for size in (1, 2):
    for value in range(256 ** size):
        raw = value.to_bytes(size, 'big')
        try:
            ours = utf8_decode(raw)
        except ValueError:
            ours = None
        try:
            reference = list(map(ord, raw.decode('utf-8', errors='strict')))
        except UnicodeDecodeError:
            reference = None
        assert ours == reference

family = '👨‍👩‍👧‍👦'
print('Fronteras válidas:', len(boundaries), '| secuencias inválidas:', len(invalid))
print('Pruebas aleatorias: 1500 de escalares y 1500 de bytes, semilla 2002')
print('Comprobadas exhaustivamente las 65 792 secuencias de uno o dos bytes')
print('Familia: puntos de código', len(family), '| bytes', len(utf8_encode(map(ord, family))))
print('añ€😀: bytes', len(utf8_encode(map(ord, 'añ€😀'))))
