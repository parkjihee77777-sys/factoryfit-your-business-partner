/**
 * React 앱용 클라이언트 헬퍼.
 * Firestore status/postStatus 업데이트 직후 Cloud Run 웹훅을 호출해
 * 자동화 파이프라인(스펙시트/키워드/오더시트/알림)을 트리거한다.
 *
 * 사용 예 (React):
 *   import { updateApplicationStatus } from '@/agents/statusUpdater';
 *   await updateApplicationStatus(docId, { status: '상담 진행' });
 *
 * 환경변수(Vite): VITE_AGENTS_API_BASE, VITE_INTERNAL_API_KEY
 */

import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase'; // 프로젝트의 Firebase 클라이언트 경로에 맞춰 수정

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_AGENTS_API_BASE) ||
  '';
const INTERNAL_KEY =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_INTERNAL_API_KEY) ||
  '';

async function callWebhook(path, body) {
  if (!API_BASE) {
    console.warn('[statusUpdater] VITE_AGENTS_API_BASE not set — skipping webhook');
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

export async function updateApplicationStatus(applicationId, { status, postStatus, payload }) {
  const patch = { updatedAt: serverTimestamp() };
  if (status !== undefined) patch.status = status;
  if (postStatus !== undefined) patch.postStatus = postStatus;

  await updateDoc(doc(db, 'applications', applicationId), patch);

  return callWebhook('/webhooks/application-status-change', {
    applicationId,
    status,
    postStatus,
    payload
  });
}

export async function updateBookingStatus(bookingId, { status, applicationId, payload }) {
  await updateDoc(doc(db, 'bookings', bookingId), {
    status,
    updatedAt: serverTimestamp()
  });

  return callWebhook('/webhooks/booking-status-change', {
    bookingId,
    applicationId,
    status,
    payload
  });
}

export async function notifyApplicationSubmitted(applicationId, payload = {}) {
  return callWebhook('/webhooks/application-submitted', { applicationId, payload });
}

export async function notifyPaymentCompleted({ applicationId, bookingId, payload = {} }) {
  return callWebhook('/webhooks/payment-completed', { applicationId, bookingId, payload });
}
