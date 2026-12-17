"""Build BAĞYT's public-domain Tolstoy corpus from pinned Wikisource HTML."""
import argparse
import base64
import gzip
import json
import re
from pathlib import Path
from lxml import html

SOURCES = [
    (5138219, "Том 1", [25, 21, 19]),
    (5138221, "Том 2", [16, 21, 26, 13, 22]),
    (5138220, "Том 3", [23, 39, 33]),
    (5138218, "Том 4", [16, 19, 19, 20]),
    (5138217, "Эпилог", [16, 12]),
]
ROMAN = re.compile(r"^[IVXLCDM]+\.$")
ROMAN_ALTS = str.maketrans({"Х": "X", "І": "I"})

def prepare(story):
    """Drop only navigational/editorial nodes. lxml.drop_tree preserves their tails."""
    excluded = (
        './/style | .//link | .//sup[contains(@class,"reference")] | '
        './/*[@data-page-number] | '
        './/*[contains(concat(" ",normalize-space(@class)," ")," pagenumber ")] | '
        './/*[contains(concat(" ",normalize-space(@class)," ")," pagenum ")] | '
        './/*[contains(concat(" ",normalize-space(@class)," ")," mw-default-size ")]'
    )
    for item in story.xpath(excluded):
        if item.getparent() is not None:
            item.drop_tree()
    for br in story.xpath(".//br | .//tr"):
        br.tail = "\n" + (br.tail or "")
    for cell in story.xpath(".//td | .//th"):
        cell.tail = " " + (cell.tail or "")


def clean_text(text):
    lines = (" ".join(line.split()) for line in text.strip().splitlines())
    return "\n".join(line for line in lines if line)


def read_chapters(source, label, expected):
    story = html.fromstring(source.read_bytes()).xpath(
        '//div[contains(concat(" ",normalize-space(@class)," ")," prp-pages-output ")]'
    )[0]
    prepare(story)
    groups, chapter, chapters = [], [], []
    metadata = []

    def end_chapter():
        if not chapter:
            return
        groups[-1] += 1
        body = "\n\n".join(chapter)
        if len(body) < 250:
            raise ValueError((label, groups, len(body), body[:60]))
        chapters.append({"title":f"{label} · Часть {len(groups)} · Глава {groups[-1]}", "text":body})
        chapter.clear()

    # node(), not just element children: some original prose sits directly
    # between sibling p/div/span nodes. .text_content() alone omits those tails.
    for node in story.xpath("./node()"):
        if isinstance(node, str):
            tag, value = "", clean_text(node)
        elif isinstance(node.tag, str):
            tag, value = node.tag, clean_text(node.text_content())
        else:
            continue
        flat = " ".join(value.split())
        if not flat:
            continue
        if tag == "div" and flat.startswith("ЧАСТЬ "):
            end_chapter()
            groups.append(0)
        elif tag == "div" and ROMAN.fullmatch(flat.translate(ROMAN_ALTS)):
            end_chapter()
        elif tag == "div" and flat.startswith("Обложка первого издания "):
            pass
        else:
            if not groups:
                raise ValueError(("unexpected preface", source, flat[:60]))
            chapter.append(value)
            continue
        metadata.append(node)

    end_chapter()
    if groups != expected:
        raise ValueError((source, groups, expected))

    # Independently compare all surviving DOM text (including tails) to the
    # concatenated output, ignoring only changes in whitespace.
    for node in metadata:
        node.drop_tree()
    plain = "".join(ch["text"] for ch in chapters)
    if "".join(story.text_content().split()) != "".join(plain.split()):
        raise ValueError(("missing source text", source))
    if re.search(r"\[\d+\]|\bb\d+\.png\b", plain):
        raise ValueError(("unexpected editorial marker", source))
    return chapters


def render_volume(source, revision, title, expected):
    chapters = read_chapters(source, title, expected)
    payload = json.dumps(chapters, ensure_ascii=False, separators=(",", ":")).encode()
    encoded = base64.b64encode(gzip.compress(payload, compresslevel=9, mtime=0)).decode()
    # Short string lines keep the generated text tractable for code review/tools.
    ts = (f"// Wikisource oldid {revision}; see CREDITS.md. Generated; do not edit.\n"
          "export default [\n" +
          "".join(f"  '{encoded[i:i+120]}',\n" for i in range(0, len(encoded), 120)) +
          "].join('');\n")
    return chapters, payload, ts


def main():
    p = argparse.ArgumentParser()
    p.add_argument("sources", type=Path)
    p.add_argument("out_dir", type=Path)
    args = p.parse_args()
    args.out_dir.mkdir(parents=True, exist_ok=True)
    for ix, (revision, title, expected) in enumerate(SOURCES, 1):
        chapters, payload, ts = render_volume(args.sources / f"{revision}.html", revision, title, expected)
        (args.out_dir / f"reading-corpus-{ix}.ts").write_text(ts, encoding="utf-8")
        print(title, len(chapters), len(payload), len(ts))

if __name__ == "__main__":
    main()
