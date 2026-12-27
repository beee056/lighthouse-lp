# 見出し・ラベルの文節改行 (2026-12-27)

iPhone の Safari は `word-break:auto-phrase` を使えないため、見出しや表・一覧の短い文が
語の途中で折れていた。`phrase_wrap.py` が文節の切れ目に `<wbr>` を入れ、
CSS(`assets/card.css` `sub-card.css` `tools-card.css` 末尾の「文節改行」)の `keep-all` と組で、
Safari でも Chrome でも文節の切れ目だけで折り返す。

ページの文章を書き足したり直したりしたあとは、もう一度かける(何度かけても同じ結果)。

```
python3 phrase-build/apply.py
```

- 文節の判定は BudouX (Google, Apache License 2.0) の日本語モデル `budoux-ja.json`。
- `/universities` 以下は大学DBからの自動反映で上書きされるので対象外(CSS だけ `universities/mobile.css`)。
