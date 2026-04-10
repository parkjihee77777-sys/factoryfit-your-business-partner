export const SEO_CONFIG = {
  defaultTitle: '팩토리핏 FactoryFit | 중국 제조 대행 · 자체 브랜드 제품 개발 파트너',
  defaultDescription: '내 브랜드 제품을 중국에서 만들고 싶으신가요? 팩토리핏(FactoryFit)은 중국 공장 소통부터 샘플 제작, 품질 관리, 통관, 물류까지 원스톱으로 대행합니다. 제조 경험이 없어도 괜찮습니다.',
  siteName: 'FactoryFit',
  canonicalBase: 'https://factoryfit.co.kr',
  defaultKeywords: '팩토리핏, FactoryFit, 중국 제조 대행, 자체 브랜드 제품 만들기, 중국 공장 소통 대행, 제품 개발 대행, 중국 OEM ODM, 중국 공장 매칭, 샘플 제작 중국, 중국 생산 관리, 수입 통관 대행, 제조 파트너, 셀러 제품 제조, 나만의 제품 제조',
  defaultOgImage: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDjwt4pFh4jHiDF8y0YrbvvtHPhPVte788emmA5jn4F983nVa3l156XtAZ46uASCbP3yJwFeYe6ncXakPxS0AZCse6MjrLFKObDL7NlU9i8guNDovtMsIYbD2b9kIu5mHeFQV1wxxw8uMs_kkGX3aFDN9AqRzxF7iTgYcQ_3IhbFAKdXf53D9r1GuaotTqEZydVoUGnv8U0bFkB88PxnSf4Q-4UblPNRFfOafY4R5jdmUefIHH6mC3OQoF6ZRkNmm7AcqMvBp0T34o',
  twitterHandle: '@factoryfit',
};

export type SEOProps = {
  title?: string;
  description?: string;
  keywords?: string;
  canonical?: string;
  ogType?: 'website' | 'article';
  ogImage?: string;
  noindex?: boolean;
  structuredData?: object;
};

export const getAbsoluteUrl = (path?: string): string => {
  const base = SEO_CONFIG.canonicalBase;
  if (!path || path === '/') {
    return `${base}/`;
  }
  if (path.startsWith('http')) {
    return path;
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}`;
};