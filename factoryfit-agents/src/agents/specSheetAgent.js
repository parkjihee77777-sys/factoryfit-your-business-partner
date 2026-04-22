import { admin, db } from '../config/firebase.js';
import { completeJson, completeText } from '../services/claudeService.js';
import { logger } from '../utils/logger.js';

const SCHEMA_HINT = `{
  "clientInfo": { "name": string, "contact": string, "platform": string },
  "productSpec": {
    "productName": string,
    "category": string,
    "targetPrice": string,
    "targetMOQ": string,
    "keyFeatures": string[],
    "referenceProducts": string[],
    "certRequired": string[],
    "packagingNotes": string,
    "colorOptions": string[],
    "sizeOptions": string[]
  }
}`;

function buildExtractionPrompt(application) {
  const ans = application.answers || application.questions || application;
  return `다음은 팩토리핏 컨설팅 신청서의 10문항 답변이다. 이 데이터를 스펙시트 JSON 구조로 정리하라.

[신청서 원본 데이터]
${JSON.stringify(ans, null, 2)}

[지침]
- clientInfo.platform 은 "쿠팡", "스마트스토어", "자사몰", "기타" 중 하나로 정규화
- productSpec.category 는 단일 카테고리 라벨 (예: "주방용품", "반려동물용품", "미용기기")
- keyFeatures 는 3~6개, 각 20자 이내 한국어
- referenceProducts 는 신청서에 명시된 레퍼런스만 (없으면 빈 배열)
- certRequired: KC, 전파, 식품, 의료기기 등에서 해당되는 것만 (추정 금지, 없으면 빈 배열)
- targetPrice, targetMOQ 는 신청서에 있는 문자열 그대로 (예: "5000원 이하", "500개")
- colorOptions / sizeOptions 는 신청서에 명시된 것만 (없으면 빈 배열)
- 값이 없으면 빈 문자열 또는 빈 배열로 두되 키는 반드시 포함`;
}

async function generateConsultingNotes(spec) {
  const category = spec.productSpec?.category || '미분류';
  const platform = spec.clientInfo?.platform || '미정';
  const price = spec.productSpec?.targetPrice || '미정';
  const features = (spec.productSpec?.keyFeatures || []).join(', ') || '명시 없음';

  const user = `다음 스펙시트 요약을 한 문장으로 정리하라. 반드시 아래 형식을 따를 것:

"이 고객은 [카테고리] 제품을 [플랫폼]에서 판매 예정이며, 희망 단가는 [금액], 핵심 요구사항은 [요약]입니다."

- 카테고리: ${category}
- 플랫폼: ${platform}
- 희망 단가: ${price}
- 핵심 요구사항 키워드: ${features}

문장만 출력하라. 따옴표, 접두어, 설명 없이 본문 한 줄만.`;

  const text = await completeText({ user, maxTokens: 300, temperature: 0.2 });
  return text.replace(/^["'\s]+|["'\s]+$/g, '').split('\n')[0].trim();
}

export async function runSpecSheetAgent({ applicationId, application }) {
  if (!applicationId) throw new Error('applicationId required');

  let appDoc = application;
  if (!appDoc) {
    const snap = await db().collection('applications').doc(applicationId).get();
    if (!snap.exists) throw new Error(`application not found: ${applicationId}`);
    appDoc = { id: snap.id, ...snap.data() };
  }

  const extracted = await completeJson({
    system: '너는 팩토리핏의 컨설팅 접수 담당자다. 신청서에서 스펙시트 구조로 정확히 정보를 추출한다.',
    user: buildExtractionPrompt(appDoc),
    schemaHint: SCHEMA_HINT,
    maxTokens: 2048,
    temperature: 0.1
  });

  const clientInfo = {
    name: extracted.clientInfo?.name || appDoc.name || '',
    contact: extracted.clientInfo?.contact || appDoc.contact || appDoc.email || appDoc.phone || '',
    platform: extracted.clientInfo?.platform || ''
  };

  const productSpec = {
    productName: extracted.productSpec?.productName || '',
    category: extracted.productSpec?.category || '',
    targetPrice: extracted.productSpec?.targetPrice || '',
    targetMOQ: extracted.productSpec?.targetMOQ || '',
    keyFeatures: Array.isArray(extracted.productSpec?.keyFeatures) ? extracted.productSpec.keyFeatures : [],
    referenceProducts: Array.isArray(extracted.productSpec?.referenceProducts) ? extracted.productSpec.referenceProducts : [],
    certRequired: Array.isArray(extracted.productSpec?.certRequired) ? extracted.productSpec.certRequired : [],
    packagingNotes: extracted.productSpec?.packagingNotes || '',
    colorOptions: Array.isArray(extracted.productSpec?.colorOptions) ? extracted.productSpec.colorOptions : [],
    sizeOptions: Array.isArray(extracted.productSpec?.sizeOptions) ? extracted.productSpec.sizeOptions : []
  };

  const consultingNotes = await generateConsultingNotes({ clientInfo, productSpec });

  const specSheet = {
    applicationId,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    clientInfo,
    productSpec,
    consultingNotes,
    status: 'draft'
  };

  await db().collection('specSheets').doc(applicationId).set(specSheet, { merge: true });
  logger.info(`specSheet saved for ${applicationId}`);

  return { ...specSheet, createdAt: null };
}
