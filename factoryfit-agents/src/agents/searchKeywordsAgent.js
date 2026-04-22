import { admin, db } from '../config/firebase.js';
import { completeJson } from '../services/claudeService.js';
import { logger } from '../utils/logger.js';

const SCHEMA_HINT = `{
  "keywords": [
    {
      "korean": string,
      "chinese": string,
      "english": string,
      "searchTips": string
    }
  ]
}`;

function build1688Url(chinese) {
  const q = encodeURIComponent(chinese || '');
  return `https://s.1688.com/selloffer/offer_search.htm?keywords=${q}`;
}

function buildAlibabaUrl(english) {
  const q = encodeURIComponent((english || '').trim().replace(/\s+/g, '+'));
  return `https://www.alibaba.com/trade/search?SearchText=${q}`;
}

function buildPrompt(specSheet) {
  return `아래는 팩토리핏 고객의 스펙시트다. 이 제품을 1688(중국 B2B) 및 Alibaba 에서 찾기 위한 중국어/영어 검색 키워드를 5~8개 생성하라.

[스펙시트]
${JSON.stringify({
  clientInfo: specSheet.clientInfo,
  productSpec: specSheet.productSpec,
  consultingNotes: specSheet.consultingNotes
}, null, 2)}

[지침]
- 각 키워드는 한 개의 "검색어 관점" (예: 제품 본체, 부속품, 유사 카테고리, 인증 키워드 조합, 용도 조합)
- korean: 한국어 자연 검색어 (예: "무선 충전기 고속")
- chinese: 1688 에서 실제로 쓰는 중국어 검색어 (简体中文, 공백 없이 또는 공백 포함)
- english: Alibaba 용 영문 검색어 (소문자, 공백 포함 단어)
- searchTips: 이 키워드로 검색할 때 한국 사업자가 참고할 실전 팁 1문장 (예: MOQ 필터, 금형비 여부, 유사 키워드 치환)
- 같은 의미의 키워드 중복 금지
- 5개 이상 8개 이하`;
}

export async function runSearchKeywordsAgent({ applicationId, specSheet }) {
  if (!applicationId) throw new Error('applicationId required');

  let sheet = specSheet;
  if (!sheet) {
    const snap = await db().collection('specSheets').doc(applicationId).get();
    if (!snap.exists) throw new Error(`specSheet not found: ${applicationId}`);
    sheet = snap.data();
  }

  const result = await completeJson({
    system: '너는 중국 소싱 전문가다. 1688 및 Alibaba 에서 실제로 잘 검색되는 키워드를 생성한다.',
    user: buildPrompt(sheet),
    schemaHint: SCHEMA_HINT,
    maxTokens: 2048,
    temperature: 0.4
  });

  const keywords = (result.keywords || []).slice(0, 8).map(k => ({
    korean: k.korean || '',
    chinese: k.chinese || '',
    url1688: build1688Url(k.chinese),
    urlAlibaba: buildAlibabaUrl(k.english),
    searchTips: k.searchTips || ''
  })).filter(k => k.chinese);

  if (keywords.length < 1) throw new Error('no keywords generated');

  const doc = {
    applicationId,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    keywords,
    status: 'ready'
  };

  await db().collection('searchKeywords').doc(applicationId).set(doc, { merge: true });
  logger.info(`searchKeywords saved for ${applicationId} (${keywords.length} keywords)`);

  return { ...doc, createdAt: null };
}
