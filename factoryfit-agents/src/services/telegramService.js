import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

function escapeMd(text) {
  return String(text).replace(/([_*`\[\]()])/g, '\\$1');
}

export async function sendTelegram(text, { parseMode = 'Markdown' } = {}) {
  console.log('>>> [TELEGRAM] sendTelegram CALLED; tokenSet=%s chatIdSet=%s textLen=%d',
    Boolean(config.telegram.botToken),
    Boolean(config.telegram.chatId),
    text ? text.length : 0
  );

  if (!config.telegram.botToken || !config.telegram.chatId) {
    console.warn('>>> [TELEGRAM] SKIP: not configured (botToken or chatId missing)');
    logger.warn('Telegram not configured — skipping send');
    return { ok: false, skipped: true, reason: 'not_configured' };
  }

  const url = `https://api.telegram.org/bot${config.telegram.botToken}/sendMessage`;
  console.log('>>> [TELEGRAM] POST to api.telegram.org chatId=%s', config.telegram.chatId);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: config.telegram.chatId,
        text,
        parse_mode: parseMode,
        disable_web_page_preview: true
      })
    });
    const body = await res.json().catch(() => ({}));
    console.log('>>> [TELEGRAM] RESPONSE status=%d ok=%s body.ok=%s', res.status, res.ok, body.ok);
    if (!res.ok || body.ok === false) {
      logger.error('Telegram send failed:', body);
      return { ok: false, error: body.description || `HTTP ${res.status}` };
    }
    console.log('>>> [TELEGRAM] SENT messageId=%s', body.result?.message_id);
    return { ok: true, messageId: body.result?.message_id };
  } catch (err) {
    console.error('>>> [TELEGRAM] EXCEPTION:', err);
    logger.error('Telegram send exception:', err);
    return { ok: false, error: err.message };
  }
}

export const tg = {
  newApplication: ({ name, product, platform, score, passed }) =>
    [
      '🆕 *새 신청서 접수*',
      '',
      `이름: ${escapeMd(name)}`,
      `제품: ${escapeMd(product)}`,
      `플랫폼: ${escapeMd(platform)}`,
      score != null ? `점수: ${score}점 ${passed ? '(기준 통과)' : '(기준 미달)'}` : '',
      '',
      `👉 대시보드: ${config.urls.dashboard}`
    ].filter(Boolean).join('\n'),

  paymentCompleted: ({ name, amount, bookingAt }) =>
    [
      '💳 *결제 완료*',
      '',
      `이름: ${escapeMd(name)}`,
      `금액: ${Number(amount || 0).toLocaleString('ko-KR')}원`,
      bookingAt ? `예약일: ${escapeMd(bookingAt)}` : ''
    ].filter(Boolean).join('\n'),

  bookingConfirmed: ({ name, bookingAt }) =>
    [
      '📅 *예약 확정*',
      '',
      `이름: ${escapeMd(name)}`,
      bookingAt ? `예약일: ${escapeMd(bookingAt)}` : ''
    ].filter(Boolean).join('\n'),

  bankTransferPending: ({ name, bookingAt, amount }) =>
    [
      '💰 *무통장 예약 접수*',
      '',
      `이름: ${escapeMd(name)}`,
      bookingAt ? `예약일: ${escapeMd(bookingAt)}` : '',
      amount != null ? `금액: ${Number(amount).toLocaleString('ko-KR')}원` : '',
      '',
      '👉 입금 확인 후 예약 확정해 주세요'
    ].filter(Boolean).join('\n'),

  consultingStart: ({ name, product }) =>
    [
      '🗣 *신규 상담 시작*',
      '',
      `이름: ${escapeMd(name)}`,
      product ? `제품: ${escapeMd(product)}` : '',
      '',
      `스펙시트 자동 생성 진행 중`,
      `👉 대시보드: ${config.urls.dashboard}`
    ].filter(Boolean).join('\n'),

  supplementRequest: ({ name, product }) =>
    [
      '⚠️ *보완 요청 발송*',
      '',
      `이름: ${escapeMd(name)}`,
      product ? `제품: ${escapeMd(product)}` : ''
    ].filter(Boolean).join('\n'),

  consultingComplete: ({ name, product }) =>
    [
      '✅ *상담 완료*',
      '',
      `이름: ${escapeMd(name)}`,
      product ? `제품: ${escapeMd(product)}` : '',
      '',
      `👉 대시보드: ${config.urls.dashboard}`
    ].filter(Boolean).join('\n'),

  productionConfirmed: ({ name, product }) =>
    [
      '🏭 *생산 진행 확정*',
      '',
      `이름: ${escapeMd(name)}`,
      product ? `제품: ${escapeMd(product)}` : '',
      '',
      `오더시트 자동 생성 완료`,
      `👉 대시보드: ${config.urls.dashboard}`
    ].filter(Boolean).join('\n'),

  terminated: ({ name, product }) =>
    [
      '🛑 *컨설팅 종료*',
      '',
      `이름: ${escapeMd(name)}`,
      product ? `제품: ${escapeMd(product)}` : ''
    ].filter(Boolean).join('\n')
};
