/**
 * React 앱용 클라이언트 헬퍼.
 * Firestore status/postStatus 업데이트 직후 Cloud Run 웹훅을 호출해
 * 자동화 파이프라인(스펙시트/키워드/오더시트/알림)을 트리거한다.
 *
 * 사용 예:
 *   import { updateApplicationStatus } from '@/utils/statusUpdater';
 *   await updateApplicationStatus(docId, '상담 진행');
 *
 * 환경변수(Vite): VITE_AGENTS_API_URL, VITE_INTERNAL_KEY
 */

import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_AGENTS_API_URL) ||
  '';
const INTERNAL_KEY =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_INTERNAL_KEY) ||
  '';

async function callWebhook(path, body) {
  if (!API_BASE) {
    console.warn('[statusUpdater] VITE_AGENTS_API_URL not set — skipping webhook');
    return { ok: false, skipped: true };
  }
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(INTERNAL_KEY ? { 'x-internal-key': INTERNAL_KEY } : {})
      },
      body: JSON.stringify(body)
    });
    return await res.json().catch(() => ({ ok: res.ok }));
  } catch (err) {
    console.error('[statusUpdater] webhook failed:', err);
    return { ok: false, error: err.message };
  }
}

/**
 * applications/{id} 의 status / postStatus 업데이트 + 웹훅 호출.
 * @param {string} id  applications 문서 ID
 * @param {string} [status]      변경할 status (없으면 skip)
 * @param {string} [postStatus]  변경할 postStatus (없으면 skip)
 * @param {object} [extra]       patch에 함께 병합할 추가 필드 (예: consultationNotes)
 */
export async function updateApplicationStatus(id, status, postStatus, extra = {}) {
  const patch = { updatedAt: serverTimestamp(), ...extra };
  if (status !== undefined) patch.status = status;
  if (postStatus !== undefined) patch.postStatus = postStatus;

  await updateDoc(doc(db, 'applications', id), patch);

  return callWebhook('/webhooks/application-status-change', {
    applicationId: id,
    status,
    postStatus,
    payload: extra
  });
}

/**
 * bookings/{id} 의 status 업데이트 + 웹훅 호출.
 * @param {string} id      bookings 문서 ID
 * @param {string} status  변경할 status
 * @param {object} [extra] patch에 함께 병합할 추가 필드
 */
export async function updateBookingStatus(id, status, extra = {}) {
  await updateDoc(doc(db, 'bookings', id), {
    status,
    updatedAt: serverTimestamp(),
    ...extra
  });

  return callWebhook('/webhooks/booking-status-change', {
    bookingId: id,
    status,
    payload: extra
  });
}

/**
 * 신청서 제출 완료 시 웹훅만 호출 (Firestore 저장은 addDoc에서 이미 완료).
 * @param {string} id      applications 문서 ID
 * @param {object} payload 추가 전달할 메타 (formData, totalScore, status 등)
 */
export async function notifyApplicationSubmitted(id, payload = {}) {
  return callWebhook('/webhooks/application-submitted', {
    applicationId: id,
    payload
  });
}

/**
 * 결제 완료 시 웹훅 호출.
 * @param {string} id      주문/예약 식별자 (orderId 또는 bookingId)
 * @param {object} payload 추가 전달할 메타 (applicationId, amount, paymentKey 등)
 */
export async function notifyPaymentCompleted(id, payload = {}) {
  return callWebhook('/webhooks/payment-completed', {
    orderId: id,
    payload
  });
}
