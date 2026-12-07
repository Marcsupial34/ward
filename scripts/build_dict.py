"""Compila data/es.txt: diccionario español con orden de rareza.

Entrada:
  - word list (JSON array, formas sin tilde salvo ñ): an-array-of-spanish-words (MIT)
  - frecuencias: FrequencyWords es_full.txt (hermitdave, subtítulos OpenSubtitles)
Salida (una palabra por línea):
  - primero las palabras que aparecen en el corpus, de la más común a la más rara
    (con su forma acentuada más frecuente para mostrarla bonita)
  - una línea "#"
  - después las palabras válidas que no aparecen en el corpus (rarísimas)
Uso: python3 build_dict.py words.json es_full.txt salida.txt
"""
import json, sys, unicodedata

def norm(w):
    w = w.strip().lower()
    out = []
    for ch in unicodedata.normalize("NFD", w):
        if ch == "̃" and out and out[-1] == "n":
            out[-1] = "ñ"
        elif unicodedata.category(ch) == "Mn":
            continue
        else:
            out.append(ch)
    return "".join(out)

ALPHA = set("abcdefghijklmnopqrstuvwxyzñ")

def main(words_path, freq_path, out_path):
    words = set(json.load(open(words_path, encoding="utf-8")))
    words = {w for w in words if len(w) >= 2 and set(w) <= ALPHA}
    counts, best = {}, {}
    for line in open(freq_path, encoding="utf-8"):
        parts = line.split()
        if len(parts) != 2:
            continue
        form, c = parts[0], int(parts[1])
        k = norm(form)
        if k not in words:
            continue
        counts[k] = counts.get(k, 0) + c
        if k not in best or c > best[k][1]:
            best[k] = (form.lower(), c)
    ranked = sorted(counts, key=lambda k: -counts[k])
    rest = sorted(words - set(counts))
    with open(out_path, "w", encoding="utf-8") as f:
        for k in ranked:
            f.write(best[k][0] + "\n")
        f.write("#\n")
        for k in rest:
            f.write(k + "\n")
    print(f"{len(words)} palabras; {len(ranked)} con frecuencia; {len(rest)} sin frecuencia")

if __name__ == "__main__":
    main(*sys.argv[1:4])
