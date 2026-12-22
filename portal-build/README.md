# 大学ポータル(/universities)の自動反映

大学DBの控え(GitHub: beee056/university-db-backup)に新しい控えが入ると、
そのリポジトリの GitHub Actions「LIGHTHOUSE ポータルへ反映」が動き、ここにあるスクリプトで
LIGHTHOUSE 向けに組み立て直して、このリポジトリへコミットします(Vercel が自動で公開)。

## 流れ
1. `fetch_dist.py` … 控えの中から、ページ一式(`universities/index.html` などを含む dist)が入った
   いちばん新しい控えを取り出す。データだけの控え(例: 2026-12-19 v682)は使わない。
2. `build.py` … dist に LIGHTHOUSE 向けの変更をかけ直して書き込む。
   - 色を紫系に(`colormap.json`、未知の青緑系は同じ規則で変換)
   - 書体、ロゴ、GA4、アイコン・共有画像、スマホ用 `mobile.css/js`、LINE相談、締切リンク
   - 大学ページの title / description / canonical / 構造化データ、要項のない大学は noindex
   - 一覧・地図・カレンダーなど7ページと一部のJS/CSSの個別の変更(`edits.json`)
   - `sitemap.xml` の大学ページ分を作り直し(変わったページだけ lastmod を更新)
3. 想定外の形のページがあったり、大学ページが大きく減る内容だったりすると止まり、何も書き込まない。

## 手で確かめる
```
python3 portal-build/fetch_dist.py --repo ../university-db-backup --out /tmp/dist
python3 portal-build/build.py --dist /tmp/dist --check   # 0=変化なし 3=変化あり 2=止めた
```

## 注意
- `/universities` 以下の大学DB由来のファイル(`managed.txt` の一覧)は、次の反映で上書きされる。
  見た目を変えるときは、ページを直接直さず `transform.py` / `edits.json` を直す。
- このリポジトリだけのファイル(`universities/mobile.css` `mobile.js` `deadlines.mjs` `icon.svg` `og.png`
  `apple-touch-icon.png`、ルートの `favicon.svg` など)は上書きしない。
- 週次のデータ取得(scrape.yml)は data.json などルートのファイルだけを触るので重ならない。
