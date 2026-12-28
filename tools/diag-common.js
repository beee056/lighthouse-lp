/* 診断ページ共通: 送信カード / LINE下書き / 結果画像の保存 */
(function () {
  var LINE_ID = "@331bezuy";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // ── スタイル ──
  var css = [
    ".dg-send{background:#fff;border:1.5px solid var(--line,#e5e7eb);border-radius:18px;padding:22px 20px;margin:20px 0;}",
    ".dg-send h3{font-family:'Shippori Mincho B1',serif;font-size:18px;color:var(--navy,#4D227F);margin:0 0 6px;}",
    ".dg-send .dg-lead{font-size:13px;color:var(--muted,#6b7280);line-height:1.8;margin:0 0 12px;}",
    ".dg-send dl{display:grid;grid-template-columns:max-content 1fr;column-gap:14px;margin:0 0 14px;padding:12px 14px;background:var(--soft,#f5f6f8);border-radius:12px;font-size:13px;line-height:1.7;}",
    ".dg-send dl div{display:contents;}",
    ".dg-send dt{color:var(--muted,#6b7280);white-space:nowrap;}",
    ".dg-send dd{margin:0;min-width:0;color:var(--ink,#2B2723);word-break:keep-all;overflow-wrap:anywhere;}",
    ".dg-send .email-row{display:flex;gap:8px;}",
    ".dg-send .dg-err{font-size:12px;color:var(--accent,#EE6223);margin:6px 0 0;min-height:1em;}",
    ".dg-send .dg-policy{font-size:12px;color:var(--muted,#6b7280);margin:8px 0 0;line-height:1.7;}",
    ".dg-send .dg-policy a{color:inherit;text-decoration:underline;}",
    ".dg-send .dg-done{font-size:14px;color:var(--ink,#2B2723);margin:0;}",
    ".dg-actions{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin:18px 0 6px;}",
    "@media (max-width:520px){.dg-send .email-row{flex-direction:column;}.dg-send dt{flex-basis:7.5em;}}"
  ].join("");
  var st = document.createElement("style");
  st.textContent = css;
  document.head.appendChild(st);

  // ── LINE: 結果入りの下書きでトークを開く ──
  function lineUrl(text) {
    return "https://line.me/R/oaMessage/" + LINE_ID + "/?" + encodeURIComponent(text);
  }
  function setLineLinks(selector, text) {
    var url = lineUrl(text);
    document.querySelectorAll(selector).forEach(function (a) { a.href = url; });
  }

  // ── 送信カード（押したときだけ送る） ──
  // opts: { name, items: [[ラベル, 値], ...], onSend: function(email) }
  function renderSendCard(el, opts) {
    if (!el) return;
    var rows = [["お名前", opts.name || "（未入力）"]].concat(opts.items || []);
    var id = "dgEmail" + Math.random().toString(36).slice(2, 7);
    el.innerHTML =
      '<div class="dg-send">' +
      '<h3>この結果をもとに相談を開始する</h3>' +
      '<p class="dg-lead">送るのは、下のボタンを押したときだけです。送る内容は次のとおりです。</p>' +
      "<dl>" +
      rows.map(function (r) { return "<div><dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd></div>"; }).join("") +
      '<div><dt>メールアドレス</dt><dd>下の欄に入力したもの</dd></div>' +
      "</dl>" +
      '<div class="dg-form"><div class="email-row">' +
      '<input type="email" id="' + id + '" class="email-input" placeholder="メールアドレスを入力" autocomplete="email">' +
      '<button type="button" class="btn btn-primary" style="min-height:48px;font-size:14px;">この内容で送る</button>' +
      "</div>" +
      '<p class="dg-err" aria-live="polite"></p></div>' +
      '<p class="dg-policy">送った情報の扱いは<a href="/privacy-policy.html" target="_blank" rel="noopener">プライバシーポリシー</a>をご覧ください。</p>' +
      "</div>";
    var input = el.querySelector("input");
    var btn = el.querySelector("button");
    var err = el.querySelector(".dg-err");
    btn.addEventListener("click", function () {
      var email = input.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        err.textContent = "メールアドレスを確認してください。";
        input.focus();
        return;
      }
      btn.disabled = true;
      opts.onSend(email);
      el.querySelector(".dg-form").innerHTML = '<p class="dg-done">送信しました。</p>';
    });
  }

  // ── 結果を画像で保存 ──
  // opts: { kicker, name, title, sub, bars: [{label, value, max, text, color}], file }
  function wrap(ctx, text, maxW) {
    var lines = [], line = "";
    String(text || "").split("").forEach(function (ch) {
      if (ch === "\n") { lines.push(line); line = ""; return; }
      var t = line + ch;
      if (ctx.measureText(t).width > maxW && line) {
        if (/[、。」』）！？]/.test(ch)) { lines.push(t); line = ""; }
        else { lines.push(line); line = ch; }
      } else line = t;
    });
    if (line) lines.push(line);
    return lines;
  }

  function drawCard(opts) {
    var W = 1080, P = 72, cw = W - P * 2;
    var c = document.createElement("canvas");
    var ctx = c.getContext("2d");
    var mincho = "'Shippori Mincho B1', serif";
    var goth = "'Zen Kaku Gothic New', sans-serif";

    // 高さを先に計算
    ctx.font = "700 54px " + mincho;
    var titleLines = wrap(ctx, opts.title, cw - 48);
    ctx.font = "400 30px " + goth;
    var subLines = wrap(ctx, opts.sub, cw - 48);
    var bars = opts.bars || [];
    var H = P + 60 + 56 + titleLines.length * 72 + (subLines.length ? 24 + subLines.length * 46 : 0) + 56 + bars.length * 92 + 40 + 90 + P;
    c.width = W; c.height = H;

    ctx.fillStyle = "#F7F3E5"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#fff";
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(P - 24, P - 24, cw + 48, H - P * 2 + 48 - 60, 32); ctx.fill(); }
    else ctx.fillRect(P - 24, P - 24, cw + 48, H - P * 2 + 48 - 60);

    var x = P + 24, y = P + 30;
    ctx.textBaseline = "top";
    ctx.fillStyle = "#EE6223"; ctx.font = "700 28px " + goth;
    ctx.fillText(opts.kicker || "", x, y); y += 52;
    ctx.fillStyle = "#6b7280"; ctx.font = "400 28px " + goth;
    ctx.fillText((opts.name ? opts.name + "さんの結果" : ""), x, y); y += 56;
    ctx.fillStyle = "#4D227F"; ctx.font = "700 54px " + mincho;
    titleLines.forEach(function (l) { ctx.fillText(l, x, y); y += 72; });
    if (subLines.length) {
      y += 24; ctx.fillStyle = "#2B2723"; ctx.font = "400 30px " + goth;
      subLines.forEach(function (l) { ctx.fillText(l, x, y); y += 46; });
    }
    y += 56;
    var labelW = 300, barX = x + labelW, barW = cw - 48 - labelW - 150;
    bars.forEach(function (b) {
      ctx.fillStyle = "#2B2723"; ctx.font = "500 30px " + goth;
      ctx.fillText(b.label, x, y + 4);
      ctx.fillStyle = "#eee9db"; ctx.fillRect(barX, y + 10, barW, 22);
      ctx.fillStyle = b.color || "#EE6223";
      ctx.fillRect(barX, y + 10, Math.max(0, Math.min(1, b.value / b.max)) * barW, 22);
      ctx.fillStyle = "#2B2723"; ctx.font = "700 30px " + goth; ctx.textAlign = "right";
      ctx.fillText(b.text != null ? b.text : String(b.value), x + cw - 48, y + 4);
      ctx.textAlign = "left";
      y += 92;
    });
    ctx.fillStyle = "#4D227F"; ctx.font = "400 26px " + goth;
    ctx.fillText("LIGHTHOUSE", P, H - P - 10);
    return c;
  }

  function saveImage(opts) {
    var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    return ready.then(function () {
      var c = drawCard(opts);
      if (/dgpreview/.test(location.search)) {
        var img = new Image(); img.src = c.toDataURL("image/png"); img.style.cssText = "display:block;width:100%;max-width:540px;margin:20px auto;border:1px solid #ccc;";
        document.body.appendChild(img); img.scrollIntoView(); return;
      }
      var name = (opts.file || "result") + ".png";
      return new Promise(function (resolve) {
        c.toBlob(function (blob) {
          var file = null;
          try { file = new File([blob], name, { type: "image/png" }); } catch (e) {}
          var mobile = /iPhone|iPad|Android/i.test(navigator.userAgent);
          if (mobile && file && navigator.canShare && navigator.canShare({ files: [file] })) {
            navigator.share({ files: [file] }).catch(function () {}).then(resolve);
            return;
          }
          var a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = name;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
          resolve();
        }, "image/png");
      });
    });
  }

  window.Diag = { lineUrl: lineUrl, setLineLinks: setLineLinks, renderSendCard: renderSendCard, saveImage: saveImage, drawCard: drawCard };
})();
