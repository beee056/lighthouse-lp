// 実行：node --test scripts/test_textbook_delivery.mjs（メールは送らない）
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createHandler } from '../api/_lib/textbook-delivery.mjs';

const env = {
  STRIPE_WEBHOOK_SECRET: 'whsec_dummy',
  TEXTBOOK_PAYMENT_LINK_ID: 'plink_textbook',
  TEXTBOOK_PDF_URL: 'https://example.com/textbook.pdf',
  SMTP_PASSWORD: 'dummy',
};
const order = (over = {}) => ({
  id: 'cs_1', payment_link: 'plink_textbook', payment_status: 'paid',
  customer_details: { email: 'buyer@example.com' }, ...over,
});

async function post(session, { type = 'checkout.session.completed', secret = env.STRIPE_WEBHOOK_SECRET,
  age = 0, tamper = false, sendError = () => null, config = env, method = 'POST' } = {}) {
  const mails = [];
  const handle = createHandler({
    env: config,
    log: { error() {} },
    sendMail: async (mail) => {
      const error = sendError(mail);
      if (error) throw Object.assign(new Error('smtp'), error);
      mails.push(mail);
    },
  });
  const body = JSON.stringify({ type, data: { object: session } });
  const t = Math.floor(Date.now() / 1000) - age;
  const v1 = createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
  const response = await handle(new Request('https://x.test/api/textbook-delivery', {
    method,
    headers: { 'stripe-signature': `t=${t},v1=${'0'.repeat(64)},v1=${v1}` },
    body: method === 'POST' ? (tamper ? body.replace('buyer@', 'thief@') : body) : undefined,
  }));
  return { status: response.status, result: (await response.json()).result, mails };
}
const toBuyer = (mail) => typeof mail.to === 'object';

test('教材の支払いなら購入者と自分に送る', async () => {
  const r = await post(order());
  assert.deepEqual([r.status, r.result, r.mails.length], [200, 'sent', 2]);
  assert.equal(r.mails[0].to.address, 'buyer@example.com');
  assert.ok(r.mails[0].text.includes(env.TEXTBOOK_PDF_URL));
  assert.equal(r.mails[1].to, 'info@p-quest.com');
});

for (const [name, session, options, status, result] of [
  ['塾のコースの支払い', order({ payment_link: 'plink_course' }), {}, 200, 'ignored_product'],
  ['決済リンクを通らない支払い', order({ payment_link: null }), {}, 200, 'ignored_product'],
  ['まだ支払われていない', order({ payment_status: 'unpaid' }), {}, 200, 'not_paid_yet'],
  ['別の種類の知らせ', order(), { type: 'charge.refunded' }, 200, 'ignored_event'],
  ['鍵が違う', order(), { secret: 'whsec_wrong' }, 400, 'invalid_signature'],
  ['中身を書き換えた', order(), { tamper: true }, 400, 'invalid_signature'],
  ['古い知らせの使い回し', order(), { age: 3600 }, 400, 'invalid_signature'],
  ['設定が足りない', order(), { config: { ...env, TEXTBOOK_PDF_URL: '' } }, 500, 'not_configured'],
  ['ブラウザで開いた', order(), { method: 'GET' }, 405, 'method_not_allowed'],
]) {
  test(`${name}なら送らない`, async () => {
    const r = await post(session, options);
    assert.deepEqual([r.status, r.result, r.mails.length], [status, result, 0]);
  });
}

test('あとから支払いが確定しても送る', async () => {
  const r = await post(order(), { type: 'checkout.session.async_payment_succeeded' });
  assert.equal(r.result, 'sent');
});

test('100%引きで0円の注文にも送る', async () => {
  const r = await post(order({ payment_status: 'no_payment_required' }));
  assert.deepEqual([r.result, r.mails.length], ['sent', 2]);
});

test('メールサーバーの不調なら500を返して再送を待つ', async () => {
  const r = await post(order(), { sendError: () => ({ code: 'ETIMEDOUT' }) });
  assert.deepEqual([r.status, r.mails.length], [500, 0]);
});

test('宛先が無効なら自分に要対応を知らせる', async () => {
  const r = await post(order(), { sendError: (m) => toBuyer(m) && { code: 'EENVELOPE', responseCode: 550 } });
  assert.deepEqual([r.status, r.result], [200, 'needs_manual_delivery']);
  assert.match(r.mails[0].subject, /要対応/);
});

test('メールアドレスがなければ自分に要対応を知らせる', async () => {
  const r = await post(order({ customer_details: null }));
  assert.equal(r.result, 'needs_manual_delivery');
});

test('控えだけ失敗しても購入者に二度送らせない', async () => {
  const r = await post(order(), { sendError: (m) => !toBuyer(m) && { code: 'ETIMEDOUT' } });
  assert.deepEqual([r.status, r.result, r.mails.length], [200, 'sent', 1]);
});
