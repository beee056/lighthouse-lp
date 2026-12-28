"""LIGHTHOUSE の静的ページに文節の <wbr> を入れる. 使い方は README.md."""
import glob
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from phrase_wrap import DEFAULT_TAGS, bind_numbers, wrap_html  # noqa: E402

ROOT = os.path.dirname(HERE)
TAGS = set(DEFAULT_TAGS) | {"dd", "td", "li"}
CLASSES = ("faq-q", "compare-badge", "contact-val", "info-text", "btn", "dark-quote",
           "tagline", "badge", "chip", "hero-description")


def pages():
    for p in sorted(glob.glob(os.path.join(ROOT, "**", "*.html"), recursive=True)):
        rel = os.path.relpath(p, ROOT)
        if rel.startswith(("universities", "node_modules", "phrase-build", "portal-build")):
            continue
        if os.path.basename(rel) == "sp-check.html":
            continue
        yield p


for p in pages():
    s = open(p, encoding="utf-8").read()
    t = bind_numbers(wrap_html(s, tags=TAGS, classes=CLASSES),
                     classes=("faq-a", "tl-desc"), tags=("p", "td", "dd"))
    if t != s:
        open(p, "w", encoding="utf-8").write(t)
        print("updated", os.path.relpath(p, ROOT))
