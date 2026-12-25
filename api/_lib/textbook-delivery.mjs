import { createHmac, timingSafeEqual } from 'node:crypto';

const SHOP = 'info@p-quest.com';
const TOLERANCE_SEC = 300;
const PAID_EVENTS = new Set(['checkout.session.completed', 'checkout.session.async_payment_succeeded']);

// no_payment_required は、店が発行した100%引きのコードで0円になった注文。
const SETTLED = new Set(['paid', 'no_payment_required']);

// このリポジトリは公開されているため、PDFのリンクや鍵は環境変数にだけ置く。
const REQUIRED = [
  'STRIPE_WEBHOOK_SECRET',
  'TEXTBOOK_PAYMENT_LINK_ID',
  'TEXTBOOK_PDF_URL',
  'SMTP_PASSWORD',
];

export function verifySignature(rawBody, header, secret, nowSec = Date.now() / 1000) {
  const parts = (header || '').split(',').map((part) => part.trim().split('='));
  const timestamp = parts.find(([key]) => key === 't')?.[1];
  if (!/^\d+$/.test(timestamp || '') || Math.abs(nowSec - Number(timestamp)) > TOLERANCE_SEC) return false;
  const expected = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest();
  return parts.some(([key, value]) => {
    if (key !== 'v1' || !/^[0-9a-f]{64}$/.test(value || '')) return false;
    return timingSafeEqual(Buffer.from(value, 'hex'), expected);
  });
}

export function buyerMessage(session, pdfUrl) {
  return {
    from: { name: 'LIGHTHOUSE', address: SHOP },
    to: { name: '', address: session.customer_details.email },
    replyTo: SHOP,
    // 同じ注文で二度送られても、同じメールとして扱えるようにする。
    messageId: `<${session.id}@p-quest.com>`,
    subject: '【LIGHTHOUSE】実践テキスト（PDF版）をお送りします',
    text: `このたびは『総合型・学校推薦型選抜 実践テキスト（PDF版）』をご購入いただき、ありがとうございます。
下のリンクからPDFを保存してください。

${pdfUrl}

印刷して書き込みながらお使いいただけます。ご購入者本人の学習のためのもので、共有や転載はご遠慮ください。
ファイルが開けない場合は、このメールにご返信ください。

株式会社PIVOT&QUEST
${SHOP}
`,
  };
}

function shopMessage(session, sent) {
  return {
    from: { name: 'LIGHTHOUSE', address: SHOP },
    to: SHOP,
    subject: sent ? '【教材】PDFのリンクを自動で送りました' : '【要対応】教材のPDFを送れませんでした',
    text: `${sent
      ? '購入者へPDFのリンクを送りました。対応は不要です。'
      : '購入者のメールアドレスに送れませんでした。アドレスを確かめて、手で送ってください。'}

購入者：${session.customer_details?.email || '（メールアドレスなし）'}
Stripeの注文番号：${session.id}
`,
  };
}

const reply = (status, result) => Response.json({ result }, { status });

export function createHandler({ env, sendMail, log = console }) {
  return async function handle(request) {
    if (request.method !== 'POST') return reply(405, 'method_not_allowed');

    const missing = REQUIRED.filter((name) => !env[name]);
    if (missing.length) {
      log.error('textbook-delivery: missing env', missing.join(', '));
      return reply(500, 'not_configured');
    }

    const rawBody = await request.text();
    if (!verifySignature(rawBody, request.headers.get('stripe-signature'), env.STRIPE_WEBHOOK_SECRET)) {
      return reply(400, 'invalid_signature');
    }

    const event = JSON.parse(rawBody);
    const session = event.data?.object;
    if (!PAID_EVENTS.has(event.type)) return reply(200, 'ignored_event');
    if (session.payment_link !== env.TEXTBOOK_PAYMENT_LINK_ID) return reply(200, 'ignored_product');
    if (!SETTLED.has(session.payment_status)) return reply(200, 'not_paid_yet');

    let sent = false;
    if (session.customer_details?.email) {
      try {
        await sendMail(buyerMessage(session, env.TEXTBOOK_PDF_URL));
        sent = true;
      } catch (error) {
        log.error('textbook-delivery: buyer mail failed', session.id, error.code, error.responseCode);
        // 宛先が受け付けられない場合だけ手作業に回す。ほかの失敗は500を返し、Stripeの再送に任せる。
        const badAddress = error.code === 'EENVELOPE' && error.responseCode >= 500;
        if (!badAddress) return reply(500, 'mail_failed');
      }
    }

    try {
      await sendMail(shopMessage(session, sent));
    } catch (error) {
      log.error('textbook-delivery: shop mail failed', session.id, error.code, error.responseCode);
      // 送付済みなら再送させない。未送付を伝えられなかったときだけ、もう一度知らせてもらう。
      if (!sent) return reply(500, 'mail_failed');
    }
    return reply(200, sent ? 'sent' : 'needs_manual_delivery');
  };
}
