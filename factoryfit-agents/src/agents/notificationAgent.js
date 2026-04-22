import { db } from '../config/firebase.js';
import { sendEmail } from '../services/emailService.js';
import { sendTelegram, tg } from '../services/telegramService.js';
import { logger } from '../utils/logger.js';

async function fetchApplication(applicationId) {
  if (!applicationId) return null;
  const snap = await db().collection('applications').doc(applicationId).get();
  return snap.exists ? { id: snap.id, ...snap.data() } : null;
}

async function fetchBooking(bookingId) {
  if (!bookingId) return null;
  const snap = await db().collection('bookings').doc(bookingId).get();
  return snap.exists ? { id: snap.id, ...snap.data() } : null;
}

function pickName(doc) {
  return doc?.name || doc?.clientInfo?.name || doc?.userName || '고객님';
}

function pickEmail(doc) {
  return doc?.email || doc?.clientInfo?.email || doc?.contactEmail || '';
}

function pickProduct(doc) {
  return doc?.productName || doc?.product || doc?.productSpec?.productName || '';
}

function pickPlatform(doc) {
  return doc?.platform || doc?.clientInfo?.platform || '';
}

export async function runNotificationAgent({ event, applicationId, bookingId, payload = {} }) {
  console.log('>>> [NOTIFICATION_AGENT] ENTER event=%s applicationId=%s bookingId=%s payloadKeys=%o',
    event, applicationId, bookingId, Object.keys(payload || {})
  );
  const results = { telegram: null, email: null };

  const application = applicationId ? await fetchApplication(applicationId) : null;
  const booking = bookingId ? await fetchBooking(bookingId) : null;
  const source = application || booking || payload;
  console.log('>>> [NOTIFICATION_AGENT] fetched application=%s booking=%s', Boolean(application), Boolean(booking));

  const name = payload.name || pickName(source);
  const email = payload.email || pickEmail(source);
  const product = payload.product || pickProduct(source);
  const platform = payload.platform || pickPlatform(source);
  const bookingAt = payload.bookingAt || booking?.bookingAt || application?.bookingAt || '';

  const commonVars = { name, product, platform, bookingAt, ...payload };

  let tgMessage = '';
  let emailSpec = null;

  switch (event) {
    case 'application.submitted':
      tgMessage = tg.newApplication({
        name, product, platform,
        score: payload.score, passed: payload.passed
      });
      break;

    case 'payment.completed':
      console.log('>>> [NOTIFICATION_AGENT] BRANCH=payment.completed name=%s amount=%s bookingAt=%s', name, payload.amount, bookingAt);
      tgMessage = tg.paymentCompleted({ name, amount: payload.amount, bookingAt });
      break;

    case 'booking.confirmed':
      console.log('>>> [NOTIFICATION_AGENT] BRANCH=booking.confirmed name=%s bookingAt=%s email=%s', name, bookingAt, email || '(none)');
      tgMessage = tg.bookingConfirmed({ name, bookingAt });
      emailSpec = { subject: '[팩토리핏] 예약이 확정되었습니다', template: 'bookingConfirmed' };
      break;

    case 'booking.bank_transfer_pending':
      console.log('>>> [NOTIFICATION_AGENT] BRANCH=booking.bank_transfer_pending name=%s bookingAt=%s amount=%s', name, bookingAt, payload.amount);
      tgMessage = tg.bankTransferPending({ name, bookingAt, amount: payload.amount });
      break;

    case 'application.consulting':
      tgMessage = tg.consultingStart({ name, product });
      emailSpec = { subject: '[팩토리핏] 상담이 시작되었습니다', template: 'consultingStart' };
      break;

    case 'application.supplement':
      tgMessage = tg.supplementRequest({ name, product });
      emailSpec = { subject: '[팩토리핏] 추가 정보 요청 안내', template: 'supplementRequest' };
      break;

    case 'application.completed':
      tgMessage = tg.consultingComplete({ name, product });
      emailSpec = { subject: '[팩토리핏] 상담이 완료되었습니다', template: 'consultingComplete' };
      break;

    case 'application.production':
      tgMessage = tg.productionConfirmed({ name, product });
      emailSpec = { subject: '[팩토리핏] 생산 진행이 확정되었습니다', template: 'productionConfirmed' };
      break;

    case 'application.terminated':
      tgMessage = tg.terminated({ name, product });
      emailSpec = { subject: '[팩토리핏] 컨설팅 종료 안내', template: 'terminated' };
      break;

    default:
      console.warn('>>> [NOTIFICATION_AGENT] UNKNOWN EVENT:', event);
      throw new Error(`unknown notification event: ${event}`);
  }

  console.log('>>> [NOTIFICATION_AGENT] prepared tgMessage=%s emailSpec=%s',
    tgMessage ? `${tgMessage.length}chars` : '(empty)',
    emailSpec?.template || '(none)'
  );

  if (tgMessage) {
    console.log('>>> [NOTIFICATION_AGENT] → calling sendTelegram');
    results.telegram = await sendTelegram(tgMessage);
    console.log('>>> [NOTIFICATION_AGENT] ← sendTelegram result:', results.telegram);
    if (!results.telegram.ok) logger.warn(`Telegram failed for ${event}:`, results.telegram.error);
  } else {
    console.log('>>> [NOTIFICATION_AGENT] SKIP telegram (no message)');
    results.telegram = { ok: true, skipped: true, reason: 'no_admin_msg' };
  }

  if (emailSpec && email) {
    results.email = await sendEmail({
      to: email,
      subject: emailSpec.subject,
      template: emailSpec.template,
      vars: commonVars
    });
    if (!results.email.ok) logger.warn(`Email failed for ${event}:`, results.email.error);
  } else {
    results.email = { ok: true, skipped: true, reason: emailSpec ? 'no_email' : 'no_template' };
  }

  return results;
}
