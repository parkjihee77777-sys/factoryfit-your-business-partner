import { admin, db } from '../config/firebase.js';
import { logger } from '../utils/logger.js';

const DEFAULT_CHECKLIST = [
  { item: '결제 조건 확정 (30/70 또는 협의)', done: false },
  { item: '납기일 서면 확인 완료', done: false },
  { item: '패키징 파일 공장 전달 완료', done: false }
];

function parseIntLoose(s) {
  if (s == null) return 0;
  const m = String(s).replace(/[^\d]/g, '');
  return m ? Number(m) : 0;
}

function buildInitialItem(specSheet) {
  const ps = specSheet?.productSpec || {};
  const qty = parseIntLoose(ps.targetMOQ) || 0;
  const unit = parseIntLoose(ps.targetPrice) || 0;
  return {
    productName: ps.productName || '',
    spec: [
      ps.category || '',
      (ps.keyFeatures || []).slice(0, 3).join(' / ')
    ].filter(Boolean).join(' | '),
    quantity: qty,
    unitPrice: unit,
    totalPrice: qty * unit,
    packaging: ps.packagingNotes || '',
    colorOptions: ps.colorOptions || [],
    sizeOptions: ps.sizeOptions || []
  };
}

function computeCostSummary(items, extras = {}) {
  const productCost = items.reduce((s, it) => s + (Number(it.totalPrice) || 0), 0);
  const shippingCost = Number(extras.shippingCost) || 0;
  const customsDuty = Number(extras.customsDuty) || 0;
  const vatKorea = Number(extras.vatKorea) || 0;
  const otherFees = Number(extras.otherFees) || 0;

  const totalLandedCost = productCost + shippingCost + customsDuty + vatKorea + otherFees;
  const totalQty = items.reduce((s, it) => s + (Number(it.quantity) || 0), 0);
  const unitLandedCost = totalQty > 0 ? Math.round(totalLandedCost / totalQty) : 0;

  return { productCost, shippingCost, customsDuty, vatKorea, otherFees, totalLandedCost, unitLandedCost };
}

export async function runOrderSheetAgent({ applicationId }) {
  if (!applicationId) throw new Error('applicationId required');

  const [specSnap, keywordsSnap] = await Promise.all([
    db().collection('specSheets').doc(applicationId).get(),
    db().collection('searchKeywords').doc(applicationId).get()
  ]);

  if (!specSnap.exists) throw new Error(`specSheet required for orderSheet: ${applicationId}`);

  const specSheet = specSnap.data();
  const searchKeywords = keywordsSnap.exists ? keywordsSnap.data() : null;

  const items = [buildInitialItem(specSheet)];
  const costSummary = computeCostSummary(items);

  const orderSheet = {
    applicationId,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    clientInfo: specSheet.clientInfo || {},
    items,
    costSummary,
    checklist: DEFAULT_CHECKLIST.map(c => ({ ...c })),
    references: {
      specSheetId: applicationId,
      searchKeywordsId: searchKeywords ? applicationId : null
    },
    status: 'draft'
  };

  await db().collection('orderSheets').doc(applicationId).set(orderSheet, { merge: true });
  logger.info(`orderSheet saved for ${applicationId}`);

  return { ...orderSheet, createdAt: null };
}
