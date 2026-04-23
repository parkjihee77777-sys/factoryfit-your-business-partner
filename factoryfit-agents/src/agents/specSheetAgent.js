import { admin, db } from '../config/firebase.js';
import { completeJson } from '../services/openaiService.js';
import { createSpecSheet } from '../services/googleSheetsService.js';
import { logger } from '../utils/logger.js';

const SPEC_ITEMS_SCHEMA = `{
  "specItems": [
    { "항목": string }
  ]
}`;

function buildSpecItemsPrompt(application) {
  return `너는 중국 공장 소싱·제조 전문가다. 아래 제품 정보를 보고, 이 제품을 실제로 개발·발주하기 위해 확정이 필요한 세부 스펙 항목들을 생성하라.

[제품 정보]
제품명: ${application.productName || '(미입력)'}
제품 설명: ${application.description || '(미입력)'}
희망 단가: ${application.targetPrice || '(미입력)'}
희망 MOQ: ${application.moq || '(미입력)'}
참고 URL: ${application.referenceUrl || '(없음)'}

[지침]
- 제품 카테고리를 먼저 추론한 뒤, 해당 카테고리에서 개발/생산 시 반드시 확정해야 하는 실무 스펙 항목을 나열하라.
- 항목명은 한국어로 10~20자 이내, 명사/명사구 형태 (예: "충전 출력 와트수", "방수 등급 (IPXX)", "배터리 용량(mAh)")
- 재질·치수·전기사양·인증·포장·라벨·동봉 구성품·색상·사이즈·옵션·내수성 등 실제 공장 확인이 필요한 항목을 빠짐없이 포함하라.
- 너무 일반적인 "품질", "디자인" 같은 추상 항목은 금지.
- 최소 15개, 최대 25개.
- 출력은 JSON: { "specItems": [{ "항목": "..." }, ...] }`;
}

export async function runSpecSheetAgent({ applicationId, application }) {
  if (!applicationId) throw new Error('applicationId required');
  console.log('>>> [SPEC_SHEET_AGENT] ENTER applicationId=%s', applicationId);

  // 1) Load application if not provided
  let appDoc = application;
  if (!appDoc) {
    const snap = await db().collection('applications').doc(applicationId).get();
    if (!snap.exists) throw new Error(`application not found: ${applicationId}`);
    appDoc = { docId: snap.id, ...snap.data() };
  }
  console.log('>>> [SPEC_SHEET_AGENT] application loaded: productName=%s name=%s', appDoc.productName, appDoc.name);

  // 2) Ask OpenAI for spec items
  const extracted = await completeJson({
    system: '너는 팩토리핏의 제조 컨설턴트다. 제품별로 실제 공장 발주에 필요한 스펙 항목을 한국어로 구체적이고 실무적으로 생성한다.',
    user: buildSpecItemsPrompt(appDoc),
    schemaHint: SPEC_ITEMS_SCHEMA,
    maxTokens: 2048,
    temperature: 0.3
  });

  let specItems = Array.isArray(extracted.specItems) ? extracted.specItems : [];
  // Normalize to { 항목 } shape
  specItems = specItems
    .map((it) => {
      if (typeof it === 'string') return { 항목: it };
      if (it && typeof it === 'object') return { 항목: it['항목'] || it.name || it.title || '' };
      return null;
    })
    .filter((it) => it && it['항목']);

  if (specItems.length < 3) {
    throw new Error(`OpenAI returned too few spec items (${specItems.length})`);
  }
  console.log('>>> [SPEC_SHEET_AGENT] generated %d spec items', specItems.length);

  // 3) Build application object passed to sheet builder
  //    `id` = user-facing application id (FF-...), fallbacks cover legacy docs
  const applicationForSheet = {
    id: appDoc.id || appDoc.docId || applicationId,
    name: appDoc.name || '',
    company: appDoc.company || '',
    contact: appDoc.contact || '',
    email: appDoc.email || '',
    productName: appDoc.productName || '',
    description: appDoc.description || '',
    targetPrice: appDoc.targetPrice || '',
    moq: appDoc.moq || '',
    referenceUrl: appDoc.referenceUrl || ''
  };

  // 4) Create Google Sheet
  const sheet = await createSpecSheet({ application: applicationForSheet, specItems });
  console.log('>>> [SPEC_SHEET_AGENT] sheet created: id=%s url=%s', sheet.spreadsheetId, sheet.spreadsheetUrl);

  // 5) Save pointer to Firestore specSheets/{applicationId}
  const docPayload = {
    applicationId,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    googleSheetUrl: sheet.spreadsheetUrl,
    googleSheetId: sheet.spreadsheetId,
    title: sheet.title,
    specItems,
    status: 'created',
    sharedWith: sheet.shared || []
  };

  await db().collection('specSheets').doc(applicationId).set(docPayload, { merge: true });
  logger.info(`specSheet saved for ${applicationId}: ${sheet.spreadsheetUrl}`);

  return { ...docPayload, createdAt: null };
}
