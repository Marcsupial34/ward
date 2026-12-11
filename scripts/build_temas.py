"""Compila data/temas.json desde scripts/temas.txt.

La rareza de cada respuesta (5–100) es su posición dentro del tema según la frecuencia
de uso en subtítulos (FrequencyWords es_full.txt): la más dicha vale 5, la menos, 100.
Uso: python3 build_temas.py temas.txt es_full.txt salida.json
"""
import json, re, sys, unicodedata

def norm_word(w):
    out = []
    for ch in unicodedata.normalize("NFD", w.strip().lower()):
        if ch == "̃" and out and out[-1] == "n":
            out[-1] = "ñ"
        elif unicodedata.category(ch) == "Mn":
            continue
        else:
            out.append(ch)
    return "".join(out)

def key(s):
    return re.sub(r"[^a-zñ]", "", norm_word(s))

def words(s):
    return [x for x in re.split(r"[^a-zñ]+", norm_word(s)) if x]

STOP = {"de", "del", "la", "las", "el", "los", "y", "a", "en"}

def main(src, freq_path, out_path):
    counts = {}
    for line in open(freq_path, encoding="utf-8"):
        p = line.split()
        if len(p) == 2:
            k = norm_word(p[0])
            counts[k] = counts.get(k, 0) + int(p[1])

    def count(form):
        ws = words(form)
        if len(ws) == 1:
            return counts.get(ws[0], 0)
        content = [w for w in ws if w not in STOP] or ws
        return min(counts.get(w, 0) for w in content) / 20  # las expresiones compuestas son más raras

    cats, cur, overrides = [], None, {}
    for line in open(src, encoding="utf-8"):
        line = line.strip()
        if not line or line.startswith("# "):
            continue
        if line.startswith("@"):
            cid, rest = line[1:].split(" ", 1)
            ov = overrides.setdefault(cid, {})
            for pair in rest.split(","):
                w, r = pair.rsplit("=", 1)
                ov[key(w)] = int(r)
            continue
        if line.startswith("## "):
            parts = [x.strip() for x in line[3:].split("|")]
            cid, name = parts[0], parts[1]
            emoji = parts[2] if len(parts) > 2 else ""
            cur = {"id": cid, "name": name, "emoji": emoji, "raw": []}
            cats.append(cur)
            continue
        cur["raw"] += [x.strip() for x in line.split(",") if x.strip()]

    out = []
    for c in cats:
        seen, items = set(), []
        for entry in c["raw"]:
            forms = [f.strip() for f in entry.split("/") if f.strip()]
            keys = [key(f) for f in forms if key(f)]
            if not keys or keys[0] in seen:
                continue
            keys = [k for k in dict.fromkeys(keys) if k not in seen]
            seen.update(keys)
            items.append({"d": forms[0], "k": keys, "c": max(count(f) for f in forms)})
            c.setdefault("raw_order", {})[forms[0]] = len(items)
        # rango medio para empates
        items.sort(key=lambda it: -it["c"])
        n = len(items)
        i = 0
        while i < n:
            j = i
            while j + 1 < n and items[j + 1]["c"] == items[i]["c"]:
                j += 1
            pos = (i + j) / 2 / max(n - 1, 1)
            for it in items[i : j + 1]:
                it["r"] = round(5 + 95 * pos)
            i = j + 1
        # Temas nuevos (sin emoji): la lista se escribe de más común a más rara, así que la
        # rareza mezcla frecuencia (40 %) y posición en la lista (60 %). Corrige nombres propios
        # y palabras con doble sentido («Morgan», «secretario», «radio»).
        if not c["emoji"]:
            order = {id(it): k for k, it in enumerate(sorted(items, key=lambda it: c["raw_order"][it["d"]]))}
            for it in items:
                pos = order[id(it)] / max(n - 1, 1)
                it["r"] = round(0.4 * it["r"] + 0.6 * (5 + 95 * pos))
        ov = overrides.get(c["id"], {})
        unused = set(ov) - {it["k"][0] for it in items}
        if unused:
            print("  ! correcciones sin respuesta en", c["id"], sorted(unused))
        for it in items:
            if it["k"][0] in ov:
                it["r"] = ov[it["k"][0]]
        items.sort(key=lambda it: it["r"])
        out.append({"id": c["id"], "name": c["name"], "emoji": c["emoji"],
                    "items": [{"d": it["d"], "k": it["k"], "r": it["r"]} for it in items]})
        print(f'{c["id"]:14s} {n:4d}  comunes: {", ".join(it["d"] for it in sorted(items, key=lambda x: x["r"])[:6])}  |  raras: {", ".join(it["d"] for it in sorted(items, key=lambda x: x["r"])[-3:])}')
    json.dump({"cats": out}, open(out_path, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

if __name__ == "__main__":
    main(*sys.argv[1:4])
