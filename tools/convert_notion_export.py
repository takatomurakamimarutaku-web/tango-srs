"""Notion「Data」データベースのエクスポート(Markdown & CSV)を、アプリの初期データJSONに変換する。

使い方:
    python3 convert_notion_export.py <展開したエクスポートのフォルダ> <出力JSONパス>

- 「..._all.csv」(全プロパティ入り)を優先して読む。無ければ通常のCSVを読む。
- ページID(32桁)は Data/ フォルダ内の .md ファイル名から取得する(CSVにはIDが無いため)。
- Notion側の計算用列(ID-1min, ID-10min, Nb Premiers, bo, bu など)はアプリでは再計算するので取り込まない。
- 元の値は notion オブジェクトに残す(移行の検証用)。
"""
import csv
import json
import re
import sys
from datetime import datetime
from pathlib import Path

LEVELS = [2, 4, 7, 10, 15]


def parse_dmy(s):  # Last: 22/07/2026
    return datetime.strptime(s, "%d/%m/%Y").date().isoformat() if s else None


def parse_long_date(s):  # Next: August 6, 2026
    return datetime.strptime(s, "%B %d, %Y").date().isoformat() if s else None


def parse_long_datetime(s):  # First: April 10, 2026 1:52 PM
    return datetime.strptime(s, "%B %d, %Y %I:%M %p").isoformat() if s else None


def split_link(s):  # "Apparence (https://app.notion.com/p/...)"
    m = re.match(r"^(.*?) \((https?://[^)]+)\)$", s or "")
    return (m.group(1), m.group(2)) if m else (s or "", None)


def main(src_dir, out_path):
    src = Path(src_dir)
    csvs = sorted(src.glob("*_all.csv")) or sorted(src.glob("*.csv"))
    if not csvs:
        sys.exit("CSVが見つかりません")
    rows = list(csv.DictReader(open(csvs[0], encoding="utf-8-sig")))

    ids = {}
    for md in src.glob("*/*.md"):
        m = re.match(r"^(.*) ([0-9a-f]{32})$", md.stem)
        if m:
            ids[m.group(1)] = m.group(2)

    chapters, words, warnings = {}, [], []
    for r in rows:
        title = r["Vocabulaire"].strip()
        chap_name, chap_url = split_link(r.get("vocab chapter", ""))
        chap_id = None
        if chap_name:
            m = re.search(r"([0-9a-f]{32})", chap_url or "")
            chap_id = m.group(1) if m else chap_name
            chapters.setdefault(chap_id, {"id": chap_id, "name": chap_name})

        niveau = r.get("Niveau", "").strip()
        if niveau == "x":
            level, mastered = None, True
        elif niveau.isdigit():
            level, mastered = int(niveau), False
            if level not in LEVELS:
                warnings.append(f"{title}: 想定外のNiveau {niveau}")
        else:
            level, mastered = LEVELS[0], False
            warnings.append(f"{title}: Niveauが空または不正 '{niveau}'")

        page_id = ids.get(title)
        if not page_id:
            warnings.append(f"{title}: ページIDが見つからない")

        words.append({
            "id": page_id or f"tmp-{len(words)+1}",
            "word": title,
            "focus": r.get("Mot Focus", "").strip() or None,
            "reading": r.get("Lecture", "").strip() or None,
            "meaning": r.get("Sens", "").strip(),
            "chapterId": chap_id,
            "level": level,
            "mastered": mastered,
            "lastReviewed": parse_dmy(r.get("Last", "")),
            "nextDue": parse_long_date(r.get("Next", "")),
            "createdAt": parse_long_datetime(r.get("First", "")),
            "notion": {k: r.get(k) for k in ("ok", "Niveau", "L-OK", "S-OK", "MàJ", "Last", "Next")},
        })

    out = {
        "schemaVersion": 1,
        "source": csvs[0].name,
        "levels": LEVELS,
        "chapters": sorted(chapters.values(), key=lambda c: c["name"]),
        "words": words,
    }
    Path(out_path).write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"単語 {len(words)} 件 / 章 {len(chapters)} 件 → {out_path}")
    for w in warnings:
        print("警告:", w)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
