import React from 'react';
import { Helmet } from 'react-helmet-async';
import { SEO_CONFIG, getAbsoluteUrl, type SEOProps } from '../lib/seo';

export const SEO: React.FC<SEOProps> = ({
  title,
  description,
  keywords,
  canonical,
  ogType = 'website',
  ogImage,
  noindex = false,
  structuredData,
}) => {
  const seoTitle = title ? (title.includes('FactoryFit') ? title : `${title} | ${SEO_CONFIG.siteName}`) : SEO_CONFIG.defaultTitle;
  const seoDescription = description || SEO_CONFIG.defaultDescription;
  const seoKeywords = keywords || SEO_CONFIG.defaultKeywords;
  
  // Use the common helper to calculate the absolute URL
  const seoUrl = getAbsoluteUrl(canonical);
  const seoOgImage = ogImage || SEO_CONFIG.defaultOgImage;

  return (
    <Helmet>
      {/* Basic Meta Tags */}
      <title>{seoTitle}</title>
      <meta name="description" content={seoDescription} />
      <meta name="keywords" content={seoKeywords} />
      <link rel="canonical" href={seoUrl} />

      {/* Robots Tag */}
      {noindex ? (
        <meta name="robots" content="noindex, nofollow" />
      ) : (
        <meta name="robots" content="index, follow" />
      )}

      {/* Open Graph / Facebook */}
      <meta property="og:site_name" content={SEO_CONFIG.siteName} />
      <meta property="og:type" content={ogType} />
      <meta property="og:url" content={seoUrl} />
      <meta property="og:title" content={seoTitle} />
      <meta property="og:description" content={seoDescription} />
      <meta property="og:image" content={seoOgImage} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:type" content="image/png" />

      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:site" content={SEO_CONFIG.twitterHandle} />
      <meta name="twitter:url" content={seoUrl} />
      <meta name="twitter:title" content={seoTitle} />
      <meta name="twitter:description" content={seoDescription} />
      <meta name="twitter:image" content={seoOgImage} />

      {/* Structured Data */}
      {structuredData && (
        <script type="application/ld+json">
          {JSON.stringify(structuredData)}
        </script>
      )}
    </Helmet>
  );
};

export default SEO;
