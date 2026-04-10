export const SEO_CONFIG = {
  defaultTitle: '팩토리핏 FactoryFit | 중국 제조 및 제품 개발 파트너',
  defaultDescription: '중국 샘플 개발부터 양산까지, 팩토리핏(FactoryFit)이 제조의 불확실성을 줄여드립니다. MOQ, 개발비, 제품 단가 분석을 통해 검증된 생산 파트너십을 제안합니다.',
  siteName: 'FactoryFit',
  canonicalBase: 'https://factoryfit.co.kr',
  defaultKeywords: '중국 제조, 제품 개발, 중국 생산, OEM, ODM, 시제품 제작, 양산, 공장 매칭, FactoryFit',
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

/**
 * Generates an absolute URL for SEO purposes.
 * Ensures the root path has a trailing slash and subpaths are correctly appended.
 */
export const getAbsoluteUrl = (path?: string): string => {
  const base = SEO_CONFIG.canonicalBase; // 'https://factoryfit.co.kr'
  
  // If path is missing or is root, return base with trailing slash
  if (!path || path === '/') {
    return `${base}/`;
  }
  
  // If it's already an absolute URL, return as is
  if (path.startsWith('http')) {
    return path;
  }
  
  // Ensure path starts with a single slash
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  
  // Combine base and path
  return `${base}${normalizedPath}`;
};
