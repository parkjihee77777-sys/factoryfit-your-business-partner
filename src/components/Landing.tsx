import { Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import SEO from './SEO';

export default function Landing() {
  const [exchangeRate, setExchangeRate] = useState<number>(220); // Default value

  useEffect(() => {
    const fetchRate = async () => {
      try {
        const response = await fetch('/api/exchange-rate');
        if (!response.ok) throw new Error('Network response was not ok');
        const data = await response.json();
        if (data && data.rate) {
          // 하나은행 기준 현찰 살 때 환율 + 5원
          setExchangeRate(Math.ceil(data.rate + 5));
        }
      } catch (error) {
        console.error('Failed to fetch exchange rate:', error);
      }
    };

    fetchRate();
  }, []);

  return (
    <div className="bg-[#0A0A0A] relative">
      <SEO 
        title="팩토리핏 FactoryFit | 중국 제조 대행 · 자체 브랜드 제품 개발 파트너"
        description="내 브랜드 제품을 중국에서 만들고 싶으신가요? 팩토리핏(FactoryFit)은 중국 공장 소통부터 샘플 제작, 품질 관리, 통관, 물류까지 원스톱으로 대행합니다. 제조 경험이 없어도 괜찮습니다."
        canonical="/"
        structuredData={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "LocalBusiness",
              "name": "팩토리핏 FactoryFit",
              "alternateName": "제이제이 인터내셔널",
              "url": "https://factoryfit.co.kr",
              "logo": "https://factoryfit.co.kr/og-image.png",
              "image": "https://factoryfit.co.kr/og-image.png",
              "description": "중국 제조 대행, 자체 브랜드 제품 개발, 샘플 제작, 품질 관리, 통관, 물류까지 원스톱으로 대행합니다.",
              "email": "jjtemporary@naver.com",
              "address": {
                "@type": "PostalAddress",
                "streetAddress": "노해로 33길 60",
                "addressLocality": "강북구",
                "addressRegion": "서울",
                "addressCountry": "KR"
              }
            },
            {
              "@type": "FAQPage",
              "mainEntity": [
                {
                  "@type": "Question",
                  "name": "상담 신청서를 제출하면 바로 진행되나요?",
                  "acceptedAnswer": {
                    "@type": "Answer",
                    "text": "제출 즉시 AI가 내용을 분석하여 결과를 화면에 표시합니다. 추가 검토가 필요한 경우 담당 매니저가 연락을 드립니다. 실현 가능성이 있는 아이템에 한해 구체적인 미팅이 진행되며, AI 진단 점수에 따라 우선순위가 결정됩니다."
                  }
                },
                {
                  "@type": "Question",
                  "name": "중국 공장과 직접 소통해야 하나요?",
                  "acceptedAnswer": {
                    "@type": "Answer",
                    "text": "아니요. FactoryFit의 현지 전담 팀이 공장 섭외부터 기술 협의, 품질 관리까지 모든 과정을 대행합니다. 고객님은 한국어 전담 매니저와만 소통하시면 되므로 언어 장벽이나 문화적 차이로 인한 리스크가 없습니다."
                  }
                },
                {
                  "@type": "Question",
                  "name": "샘플 제작 기간과 비용은 어느 정도인가요?",
                  "acceptedAnswer": {
                    "@type": "Answer",
                    "text": "제품의 복잡도에 따라 다르지만, 통상적으로 2주에서 4주 정도 소요됩니다. 비용은 기성품 수정의 경우 수십만 원대, 신규 금형 제작이 필요한 경우 수백만 원에서 수천만 원까지 다양합니다."
                  }
                },
                {
                  "@type": "Question",
                  "name": "품질 관리는 어떻게 이루어지나요?",
                  "acceptedAnswer": {
                    "@type": "Answer",
                    "text": "샘플 단계에서 만들어진 샘플을 기준으로 총 생산량의 5% 검품이 기본으로 포함되어 있습니다. 전수 검사가 필요한 경우 담당 매니저와 별도 상담을 진행할 수 있습니다."
                  }
                },
                {
                  "@type": "Question",
                  "name": "결제 대금은 어떻게 송금하나요?",
                  "acceptedAnswer": {
                    "@type": "Answer",
                    "text": "FactoryFit의 안전 결제 시스템을 통해 한국 원화로 입금하시면 됩니다. 간편결제 및 카드결제를 지원하며, 당일 환율을 적용하여 현지 공장에 외화로 송금합니다."
                  }
                },
                {
                  "@type": "Question",
                  "name": "수입 통관과 물류도 대행해 주시나요?",
                  "acceptedAnswer": {
                    "@type": "Answer",
                    "text": "네. 해상/항공 운송 예약부터 관세사 협업을 통한 통관 업무, 한국 내 내륙 운송까지 원스톱으로 처리합니다. 고객님은 창고에서 제품을 받기만 하시면 됩니다."
                  }
                },
                {
                  "@type": "Question",
                  "name": "지식재산권(IP) 보호는 어떻게 보장받나요?",
                  "acceptedAnswer": {
                    "@type": "Answer",
                    "text": "모든 프로젝트 시작 전 NDA(비밀유지계약)를 체결하며, 핵심 기술이나 디자인이 유출되지 않도록 공정 분할 생산이나 보안 계약을 통해 철저히 관리합니다."
                  }
                }
              ]
            }
          ]
        }}
      />
      {/* TopNavBar */}
      <header className="fixed top-0 left-0 w-full flex justify-between items-center px-4 md:px-6 py-4 z-50 bg-[#0A0A0A]/80 backdrop-blur-lg border-b border-white/5">
        <Link to="/" className="text-xl md:text-2xl font-black tracking-tighter text-[#FF7A00] uppercase font-headline hover:opacity-80 transition-opacity">
          팩토리핏 FactoryFit
        </Link>
        <nav className="flex items-center space-x-4 md:space-x-8">
          <a className="hidden lg:block text-[#C8C6C5] font-medium hover:text-[#FF7A00] transition-colors duration-200 font-label tracking-widest uppercase text-xs" href="#process">PROCESS</a>
          <a className="hidden lg:block text-[#C8C6C5] font-medium hover:text-[#FF7A00] transition-colors duration-200 font-label tracking-widest uppercase text-xs" href="#pricing">Pricing</a>
          <a className="hidden lg:block text-[#C8C6C5] font-medium hover:text-[#FF7A00] transition-colors duration-200 font-label tracking-widest uppercase text-xs" href="#faq">FAQ</a>
          <Link className="bg-primary-container text-on-primary-fixed font-bold py-2 px-4 md:py-2.5 md:px-6 active:scale-95 transition-all text-[10px] md:text-xs whitespace-nowrap" to="/apply">
            상담 신청
          </Link>
          <Link className="text-[#C8C6C5] font-medium hover:text-[#FF7A00] transition-colors duration-200 font-label tracking-widest uppercase text-[10px] md:text-xs" to="/login">ADMIN</Link>
        </nav>
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative min-h-[90vh] md:min-h-screen flex items-center pt-24 pb-16 px-6 overflow-hidden">
          <div className="absolute inset-0 z-0 opacity-30">
            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#0A0A0A]/60 to-[#0A0A0A]"></div>
            <img alt="Industrial production background" className="w-full h-full object-cover grayscale" src="https://lh3.googleusercontent.com/aida-public/AB6AXuDjwt4pFh4jHiDF8y0YrbvvtHPhPVte788emmA5jn4F983nVa3l156XtAZ46uASCbP3yJwFeYe6ncXakPxS0AZCse6MjrLFKObDL7NlU9i8guNDovtMsIYbD2b9kIu5mHeFQV1wxxw8uMs_kkGX3aFDN9AqRzxF7iTgYcQ_3IhbFAKdXf53D9r1GuaotTqEZydVoUGnv8U0bFkB88PxnSf4Q-4UblPNRFfOafY4R5jdmUefIHH6mC3OQoF6ZRkNmm7AcqMvBp0T34o" referrerPolicy="no-referrer" />
          </div>
          <div className="relative z-10 max-w-7xl mx-auto w-full">
            <div className="max-w-4xl">
              <h1 className="font-headline font-black text-5xl md:text-8xl tracking-tighter mb-8 leading-[1.05] text-on-background">
                <span className="block text-primary-container text-2xl md:text-4xl mb-4">팩토리핏 FactoryFit</span>
                만들고 싶은<br />상품이 있으신가요?
              </h1>
              <p className="text-lg md:text-2xl text-secondary mb-12 max-w-2xl font-body leading-relaxed opacity-90">
                중국 샘플 개발부터 양산까지, 팩토리핏(FactoryFit)이 도와드립니다. <br className="hidden md:block" />
                불확실한 시작 대신, 검증된 생산 파트너십을 제안합니다.
              </p>
              <div className="flex flex-col items-center md:items-start gap-6">
                <Link className="w-full md:w-auto bg-primary-container text-on-primary-fixed text-sm md:text-base font-black py-4 px-10 text-center active:scale-95 transition-all uppercase tracking-tight shadow-lg shadow-[#FF7A00]/20 whitespace-nowrap" to="/apply">
                  AI 정밀 분석 시작하기
                </Link>
                <div className="flex items-center gap-3 text-primary font-label text-sm tracking-widest bg-white/5 px-4 py-2 rounded-full backdrop-blur-sm">
                  <span className="material-symbols-outlined text-sm">info</span>
                  AI 엔진이 제조 적합도를 즉시 도출합니다
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Problem Recognition */}
        <section className="py-24 md:py-32 bg-[#0E0E0E] px-6 border-y border-white/5">
          <div className="max-w-7xl mx-auto">
            <div className="grid md:grid-cols-2 gap-16 md:gap-24 items-center">
              <div>
                <span className="font-label text-primary tracking-[0.2em] uppercase mb-4 block text-sm font-bold">Precision Check</span>
                <h2 className="font-headline font-bold text-3xl md:text-5xl leading-tight text-on-background">
                  데이터와 현장을 바탕으로 <br className="hidden md:block" />제조의 <span className="text-[#FF7A00]">불확실성</span>을 제거합니다.
                </h2>
              </div>
              <div className="bg-surface-container-high p-8 md:p-10 space-y-6 md:space-y-8">
                <div className="flex items-center justify-between border-b border-white/10 pb-5">
                  <span className="font-label text-secondary text-sm">01</span>
                  <span className="font-headline text-xl md:text-2xl font-bold">예상 MOQ</span>
                  <span className="material-symbols-outlined text-[#FF7A00]">factory</span>
                </div>
                <div className="flex items-center justify-between border-b border-white/10 pb-5">
                  <span className="font-label text-secondary text-sm">02</span>
                  <span className="font-headline text-xl md:text-2xl font-bold">예상 개발비</span>
                  <span className="material-symbols-outlined text-[#FF7A00]">payments</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-label text-secondary text-sm">03</span>
                  <span className="font-headline text-xl md:text-2xl font-bold">예상 제품 단가</span>
                  <span className="material-symbols-outlined text-[#FF7A00]">monitoring</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* The 3 Checkpoints */}
        <section className="py-24 md:py-32 bg-[#0A0A0A] px-6 overflow-hidden relative">
          <div className="max-w-7xl mx-auto">
            <div className="mb-16 md:mb-24 text-center md:text-left">
              <h3 className="font-headline font-black text-6xl md:text-8xl tracking-tighter opacity-5 absolute -mt-12 md:-mt-16 left-0 right-0 md:left-auto select-none pointer-events-none">CHECKPOINTS</h3>
              <h2 className="relative font-headline font-bold text-3xl md:text-5xl">3가지 핵심 판단 지표</h2>
            </div>
            <div className="grid md:grid-cols-3 gap-6 md:gap-4">
              <div className="bg-surface-container-low p-10 md:p-12 border border-white/5">
                <div className="text-primary-container mb-8">
                  <span className="material-symbols-outlined text-4xl md:text-5xl">inventory_2</span>
                </div>
                <h4 className="font-headline font-bold text-2xl md:text-3xl mb-4">예상 MOQ</h4>
                <p className="text-secondary leading-relaxed text-base md:text-lg">
                  아이디어의 실현을 위한 최소 주문 수량을 공장별 데이터베이스를 통해 상담 후 산출해 드립니다.
                </p>
                <div className="mt-10 h-1.5 w-12 bg-[#FF7A00]"></div>
              </div>
              <div className="bg-surface-container-low p-10 md:p-12 border border-white/5">
                <div className="text-primary-container mb-8">
                  <span className="material-symbols-outlined text-4xl md:text-5xl">engineering</span>
                </div>
                <h4 className="font-headline font-bold text-2xl md:text-3xl mb-4">예상 개발비</h4>
                <p className="text-secondary leading-relaxed text-base md:text-lg">
                  금형 제작, 샘플링, 회로 설계 등 실제 착수 전에 투입될 예산을 정밀하게 예측합니다.
                </p>
                <div className="mt-10 h-1.5 w-12 bg-[#FF7A00]"></div>
              </div>
              <div className="bg-surface-container-low p-10 md:p-12 border border-white/5">
                <div className="text-primary-container mb-8">
                  <span className="material-symbols-outlined text-4xl md:text-5xl">request_quote</span>
                </div>
                <h4 className="font-headline font-bold text-2xl md:text-3xl mb-4">예상 제품 단가</h4>
                <p className="text-secondary leading-relaxed text-base md:text-lg">
                  공장 출고가(FOB 단가)를 제공하여 비즈니스 수익성 검토를 돕습니다.
                </p>
                <div className="mt-10 h-1.5 w-12 bg-[#FF7A00]"></div>
              </div>
            </div>
          </div>
        </section>

        {/* Process Section */}
        <section className="py-24 md:py-32 bg-[#0E0E0E] px-6" id="process">
          <div className="max-w-7xl mx-auto">
            <div className="flex flex-col md:flex-row md:items-end justify-between mb-16 md:mb-24 gap-8">
              <h2 className="font-headline font-bold text-3xl md:text-6xl tracking-tight leading-tight">
                상담을 통해 <span className="text-[#FF7A00]">예상 MOQ와 단가</span>를 먼저 확인하고, <br className="hidden md:block" />데이터를 기반으로 안전한 제조를 시작하세요.
              </h2>
              <p className="text-secondary max-w-md font-body text-base md:text-lg opacity-80">
                신청부터 출고까지, 모든 과정은 투명하게 공유되며 단계별 승인을 통해 진행됩니다.
              </p>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-y-12 md:gap-y-16 gap-x-8 md:gap-x-12">
              <div className="relative border-l-2 border-[#FF7A00] pl-6 md:pl-8 pb-4">
                <span className="absolute -left-[6px] top-0 w-3 h-3 bg-[#FF7A00]"></span>
                <div className="font-headline font-bold text-base text-primary mb-1">01</div>
                <h4 className="font-headline font-bold text-xl md:text-2xl mb-3">상담 신청서 작성</h4>
                <p className="text-secondary text-sm md:text-base leading-relaxed">아이템 종류, 타겟 단가, 필요 수량 등 기초 정보를 작성합니다.</p>
              </div>
              <div className="relative border-l-2 border-white/10 pl-6 md:pl-8 pb-4">
                <div className="font-headline font-bold text-base text-secondary mb-1">02</div>
                <h4 className="font-headline font-bold text-xl md:text-2xl mb-3">AI 자동 검토</h4>
                <p className="text-secondary text-sm md:text-base leading-relaxed">AI 알고리즘이 구현 가능 여부와 시장성을 즉시 분석하여 결과를 안내합니다.</p>
              </div>
              <div className="relative border-l-2 border-white/10 pl-6 md:pl-8 pb-4">
                <div className="font-headline font-bold text-base text-secondary mb-1">03</div>
                <h4 className="font-headline font-bold text-xl md:text-2xl mb-3">상담 및 개발 기획 진행</h4>
                <p className="text-secondary text-sm md:text-base leading-relaxed">구체적인 사양 확정 및 개발과 생산 로드맵을 설계하는 핵심 단계입니다.</p>
              </div>
              <div className="relative border-l-2 border-white/10 pl-6 md:pl-8 pb-4">
                <div className="font-headline font-bold text-base text-secondary mb-1">04</div>
                <h4 className="font-headline font-bold text-xl md:text-2xl mb-3">개발 착수</h4>
                <p className="text-secondary text-sm md:text-base leading-relaxed">샘플 제작 및 금형 설계 등 물리적인 개발 프로세스를 시작합니다.</p>
              </div>
              <div className="relative border-l-2 border-white/10 pl-6 md:pl-8 pb-4">
                <div className="font-headline font-bold text-base text-secondary mb-1">05</div>
                <h4 className="font-headline font-bold text-xl md:text-2xl mb-3">양산 진행</h4>
                <p className="text-secondary text-sm md:text-base leading-relaxed">최종 샘플 승인 후 본 생산 라인을 가동하여 제품을 생산합니다.</p>
              </div>
              <div className="relative border-l-2 border-white/10 pl-6 md:pl-8 pb-4">
                <div className="font-headline font-bold text-base text-secondary mb-1">06</div>
                <h4 className="font-headline font-bold text-xl md:text-2xl mb-3">출고 및 물류 진행</h4>
                <p className="text-secondary text-sm md:text-base leading-relaxed">검수 후 한국 수입 통관 및 창고 입고를 마무리합니다.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section className="py-24 md:py-32 bg-[#0A0A0A] px-6" id="pricing">
          <div className="max-w-7xl mx-auto">
            <div className="max-w-3xl mb-16 md:mb-24">
              <h2 className="font-headline font-bold text-4xl md:text-5xl mb-6">Service Fee</h2>
              <p className="text-secondary text-lg md:text-xl opacity-80">합리적인 비용으로 전문적인 서비스를 제공합니다. 투명한 가격 정책으로 예산 수립을 돕습니다.</p>
            </div>
            <div className="grid gap-4 md:gap-6">
              <div className="bg-surface-container-low p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between border-l-4 border-[#FF7A00]">
                <div className="mb-4 md:mb-0">
                  <h3 className="text-xl md:text-2xl font-bold font-headline mb-1">상담 및 개발 기획</h3>
                  <p className="text-secondary text-sm md:text-base opacity-70">진행 가능성 검토, 예상 MOQ 및 단가 산출 리포트 포함</p>
                </div>
                <div className="text-left md:text-right">
                  <span className="text-secondary text-sm line-through mr-3 opacity-50">100,000원</span>
                  <span className="text-2xl md:text-3xl font-black font-headline text-[#FF7A00]">70,000원</span>
                  <span className="text-[#FF7A00] text-[10px] font-bold block mt-1 tracking-widest uppercase">PROMOTION</span>
                </div>
              </div>
              <div className="bg-surface-container-low p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between">
                <div className="mb-4 md:mb-0">
                  <h3 className="text-xl md:text-2xl font-bold font-headline mb-1">개발 착수</h3>
                  <p className="text-secondary text-sm md:text-base opacity-70">기술 설계서 작성 및 공장 섭외, 샘플 대응 (항목별 상이)</p>
                </div>
                <div className="text-left md:text-right">
                  <span className="text-2xl md:text-3xl font-black font-headline">150,000원 <span className="text-lg font-medium text-secondary opacity-60">부터</span></span>
                </div>
              </div>
              <div className="bg-surface-container-low p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between">
                <div className="mb-4 md:mb-0">
                  <h3 className="text-xl md:text-2xl font-bold font-headline mb-1">양산 대행</h3>
                  <p className="text-secondary text-sm md:text-base opacity-70">품질 관리(QC), 검품, 물류 핸들링 및 결제 대행</p>
                </div>
                <div className="text-left md:text-right">
                  <span className="text-2xl md:text-3xl font-black font-headline text-[#FF7A00]">5%</span>
                  <span className="text-secondary text-xs block mt-1 opacity-60">(5% 기본 검품 포함)</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Exchange Rate Section */}
        <section className="py-20 md:py-24 bg-[#FF7A00] text-[#0A0A0A] px-6">
          <div className="max-w-7xl mx-auto flex flex-col md:min-w-[400px] items-center justify-between gap-12 lg:flex-row">
            <div className="text-center md:text-left">
              <h2 className="font-headline font-bold text-2xl md:text-3xl mb-4 uppercase tracking-widest">당일 적용 환율 안내</h2>
              <p className="max-w-lg opacity-90 leading-relaxed font-medium text-base md:text-lg">
                하나은행 기준 현찰 살 때 환율 + 5원. 환율 변동과 정산 과정의 차이를 최소한으로 반영한 기준입니다.
              </p>
            </div>
            <div className="bg-[#0A0A0A] text-[#FF7A00] p-10 md:p-12 text-center w-full md:min-w-[400px]">
              <span className="font-label text-xs tracking-[0.3em] uppercase block mb-4 opacity-70 font-bold">Current Rate</span>
              <div className="font-headline font-black text-5xl md:text-7xl tracking-tighter">
                1 CNY = {exchangeRate.toLocaleString()}원
              </div>
            </div>
          </div>
        </section>

        {/* Target Audience */}
        <section className="py-24 md:py-32 bg-[#0E0E0E] px-6">
          <div className="max-w-7xl mx-auto">
            <h2 className="font-headline font-bold text-2xl md:text-5xl mb-16 md:mb-24 text-center leading-snug">
              성공적인 제조의 시작, <span className="text-[#FF7A00]">핵심 기준</span>부터 확인하세요. <br className="hidden md:block" />
              상담을 통해 <span className="text-[#FF7A00]">예상 MOQ</span>, <span className="text-[#FF7A00]">예상 개발비</span>, <span className="text-[#FF7A00]">예상 제품 단가</span>를 먼저 확인하실 수 있습니다.
            </h2>
            <div className="grid md:grid-cols-2 gap-px bg-white/5 border border-white/5">
              <div className="bg-[#0E0E0E] p-10 md:p-12">
                <div className="w-12 h-1.5 bg-[#FF7A00] mb-8"></div>
                <p className="text-xl md:text-2xl font-bold leading-snug">자사 브랜드 제품을 <br />중국에서 처음 제조하려는 사업자</p>
              </div>
              <div className="bg-[#0E0E0E] p-10 md:p-12">
                <div className="w-12 h-1.5 bg-[#FF7A00] mb-8"></div>
                <p className="text-xl md:text-2xl font-bold leading-snug">현지 공장과의 소통 부재로 <br />생산 차질을 겪고 계신 분</p>
              </div>
              <div className="bg-[#0E0E0E] p-10 md:p-12">
                <div className="w-12 h-1.5 bg-[#FF7A00] mb-8"></div>
                <p className="text-xl md:text-2xl font-bold leading-snug">시중 기성품이 아닌 <br />독자적인 사양의 제품 개발이 필요한 분</p>
              </div>
              <div className="bg-[#0E0E0E] p-10 md:p-12">
                <div className="w-12 h-1.5 bg-[#FF7A00] mb-8"></div>
                <p className="text-xl md:text-2xl font-bold leading-snug">수입부터 통관, 물류까지 <br />원스톱 대행이 필요한 수입 업자</p>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="py-24 md:py-32 bg-[#0A0A0A] px-6" id="faq">
          <div className="max-w-3xl mx-auto">
            <h2 className="font-headline font-bold text-3xl md:text-5xl mb-12 md:mb-16">자주 묻는 질문</h2>
            <div className="space-y-4">
              <details className="group bg-surface-container-high p-6 md:p-8">
                <summary className="flex justify-between items-center cursor-pointer list-none">
                  <h3 className="font-bold text-lg md:text-xl pr-6">상담 신청서를 제출하면 바로 진행되나요?</h3>
                  <span className="material-symbols-outlined transition-transform duration-300 group-open:rotate-180">expand_more</span>
                </summary>
                <div className="mt-6 text-secondary text-sm md:text-base leading-relaxed border-t border-white/5 pt-6 opacity-80">
                  제출 즉시 AI가 내용을 분석하여 결과를 화면에 표시합니다. 추가 검토가 필요한 경우 담당 매니저가 연락을 드립니다. 실현 가능성이 있는 아이템에 한해 구체적인 미팅이 진행되며, AI 진단 점수에 따라 우선순위가 결정됩니다.
                </div>
              </details>
              <details className="group bg-surface-container-high p-6 md:p-8">
                <summary className="flex justify-between items-center cursor-pointer list-none">
                  <h3 className="font-bold text-lg md:text-xl pr-6">중국 공장과 직접 소통해야 하나요?</h3>
                  <span className="material-symbols-outlined transition-transform duration-300 group-open:rotate-180">expand_more</span>
                </summary>
                <div className="mt-6 text-secondary text-sm md:text-base leading-relaxed border-t border-white/5 pt-6 opacity-80">
                  아니요. FactoryFit의 현지 전담 팀이 공장 섭외부터 기술 협의, 품질 관리까지 모든 과정을 대행합니다. 고객님은 한국어 전담 매니저와만 소통하시면 되므로 언어 장벽이나 문화적 차이로 인한 리스크가 없습니다.
                </div>
              </details>
              <details className="group bg-surface-container-high p-6 md:p-8">
                <summary className="flex justify-between items-center cursor-pointer list-none">
                  <h3 className="font-bold text-lg md:text-xl pr-6">샘플 제작 기간과 비용은 어느 정도인가요?</h3>
                  <span className="material-symbols-outlined transition-transform duration-300 group-open:rotate-180">expand_more</span>
                </summary>
                <div className="mt-6 text-secondary text-sm md:text-base leading-relaxed border-t border-white/5 pt-6 opacity-80">
                  제품의 복잡도에 따라 다르지만, 통상적으로 2주에서 4주 정도 소요됩니다. 비용은 기성품 수정의 경우 수십만 원대, 신규 금형 제작이 필요한 경우 수백만 원에서 수천만 원까지 다양합니다. 상담 단계에서 정밀한 예상 비용을 산출해 드립니다.
                </div>
              </details>
              <details className="group bg-surface-container-high p-6 md:p-8">
                <summary className="flex justify-between items-center cursor-pointer list-none">
                  <h3 className="font-bold text-lg md:text-xl pr-6">품질 관리는 어떻게 이루어지나요?</h3>
                  <span className="material-symbols-outlined transition-transform duration-300 group-open:rotate-180">expand_more</span>
                </summary>
                <div className="mt-6 text-secondary text-sm md:text-base leading-relaxed border-t border-white/5 pt-6 opacity-80">
                  샘플 단계에서 만들어진 샘플을 기준으로 총 생산량의 5% 검품이 기본으로 생산 옵션에 포함되어 있습니다. 만약 전수 검사를 원하실 경우, 담당 매니저와 별도로 상담을 진행해 주시기 바랍니다.
                </div>
              </details>
              <details className="group bg-surface-container-high p-6 md:p-8">
                <summary className="flex justify-between items-center cursor-pointer list-none">
                  <h3 className="font-bold text-lg md:text-xl pr-6">결제 대금은 어떻게 송금하나요?</h3>
                  <span className="material-symbols-outlined transition-transform duration-300 group-open:rotate-180">expand_more</span>
                </summary>
                <div className="mt-6 text-secondary text-sm md:text-base leading-relaxed border-t border-white/5 pt-6 opacity-80">
                  FactoryFit의 안전 결제 시스템을 통해 한국 원화로 입금하시면 됩니다. 간편결제 및 카드결제를 지원하며, 저희가 당일 환율을 적용하여 현지 공장에 외화로 송금하며, 인보이스 발행 및 세금 계산서 처리를 완벽하게 지원합니다.
                </div>
              </details>
              <details className="group bg-surface-container-high p-6 md:p-8">
                <summary className="flex justify-between items-center cursor-pointer list-none">
                  <h3 className="font-bold text-lg md:text-xl pr-6">수입 통관과 물류도 대행해 주시나요?</h3>
                  <span className="material-symbols-outlined transition-transform duration-300 group-open:rotate-180">expand_more</span>
                </summary>
                <div className="mt-6 text-secondary text-sm md:text-base leading-relaxed border-t border-white/5 pt-6 opacity-80">
                  네. 해상/항공 운송 예약부터 관세사 협업을 통한 통관 업무, 한국 내 내륙 운송까지 원스톱으로 처리합니다. 고객님은 창고에서 제품을 받기만 하시면 되는 DDP(Delivered Duty Paid) 수준의 서비스를 제공합니다.
                </div>
              </details>
              <details className="group bg-surface-container-high p-6 md:p-8">
                <summary className="flex justify-between items-center cursor-pointer list-none">
                  <h3 className="font-bold text-lg md:text-xl pr-6">지식재산권(IP) 보호는 어떻게 보장받나요?</h3>
                  <span className="material-symbols-outlined transition-transform duration-300 group-open:rotate-180">expand_more</span>
                </summary>
                <div className="mt-6 text-secondary text-sm md:text-base leading-relaxed border-t border-white/5 pt-6 opacity-80">
                  모든 프로젝트 시작 전 NDA(비밀유지계약)를 체결하며, FactoryFit의 오랜 파트너 공장들은 IP 보호에 대한 엄격한 기준을 준수합니다. 또한, 핵심 기술이나 디자인이 유출되지 않도록 공정 분할 생산이나 보안 계약을 통해 철저히 관리합니다.
                </div>
              </details>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="py-32 md:py-48 bg-[#0E0E0E] text-center px-6 relative overflow-hidden">
          <div className="absolute inset-0 opacity-10 grayscale">
            <img alt="Engineering abstract" className="w-full h-full object-cover" src="https://lh3.googleusercontent.com/aida-public/AB6AXuAwq0r5XFh74lE5S7CyYdxvv8hXI6sO6o2Sa-JfmwLMrj469Sodpte8Qc0BYehg2EuYrZ19todeQEAHNuHy6jFYdg7ZiKL3UeL4adQMRGPsnE-4rdVgkOxnF3zpn71V2lOaoqb36vnE24sw7oVtiqoe4_QAoJS5iMaov8bH_m5Xfb0_kOrYdAObe3zeyNktu9cIOZCm0bBCPC5AyF3jEe1EgTgHQwx4L2pywlX7p_Q2Kj6-ye2GNwtR8SwWjmdLYbC4dMBSr6EUq2c" referrerPolicy="no-referrer" />
          </div>
          <div className="relative z-10 max-w-4xl mx-auto">
            <h2 className="font-headline font-black text-4xl md:text-7xl tracking-tighter mb-12 leading-[1.1]">
              불확실한 제조, <span className="text-[#FF7A00]">정밀한 데이터</span>로 확신을 더합니다. <br className="hidden md:block" />지금 바로 AI 검토 결과를 확인하세요.
            </h2>
            <div className="flex justify-center">
              <Link className="w-full md:w-auto inline-block bg-primary-container text-[#0A0A0A] text-base md:text-lg font-black py-5 px-16 active:scale-95 transition-all shadow-xl shadow-[#FF7A00]/10 whitespace-nowrap" to="/apply">
                상담 신청서 작성하기
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-[#0A0A0A] w-full border-t border-white/5">
        <div className="max-w-7xl mx-auto py-16 px-6">
          <div className="flex flex-col md:flex-row justify-between items-start gap-12 mb-12">
            <div>
              <div className="text-2xl font-black text-[#FF7A00] mb-6 font-headline uppercase tracking-tighter">팩토리핏 FactoryFit</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-12 gap-y-2 text-[#C8C6C5] font-label text-[10px] md:text-xs tracking-widest leading-loose opacity-60">
                <p>회사명 : 제이제이 인터내셔널</p>
                <p>대표 : 박지희</p>
                <p className="sm:col-span-2">주소 : 서울시 강북구 노해로 33길 60</p>
                <p>E-MAIL : jjtemporary@naver.com</p>
                <p>사업자등록번호 : 287-45-01096</p>
                <p className="sm:col-span-2">통신판매업신고번호 : 제2025-서울강북0029호</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-12">
              <div className="flex flex-col gap-4">
                <span className="font-label text-[#FF7A00] text-xs tracking-widest font-bold uppercase">Legal</span>
                <Link className="text-[#C8C6C5] hover:text-white transition-colors font-label text-xs uppercase opacity-70" to="/terms">서비스 이용약관</Link>
                <Link className="text-[#C8C6C5] hover:text-white transition-colors font-label text-xs uppercase opacity-70" to="/privacy">개인정보 처리방침</Link>
              </div>
              <div className="flex flex-col gap-4">
                <span className="font-label text-[#FF7A00] text-xs tracking-widest font-bold uppercase">Admin Access</span>
                <Link className="text-[#C8C6C5] hover:text-white transition-colors font-label text-xs uppercase opacity-70" to="/login">Admin Dashboard</Link>
                <Link className="text-[#C8C6C5] hover:text-white transition-colors font-label text-xs uppercase opacity-70" to="/apply">Contact Support</Link>
              </div>
            </div>
          </div>
          <div className="pt-8 border-t border-white/5 flex flex-col md:flex-row justify-between items-center gap-4">
            <p className="text-[#C8C6C5] font-label text-[10px] tracking-widest opacity-40 uppercase">
              TRUSTED PRODUCTION PARTNER FOR SMART BUSINESS.
            </p>
            <p className="text-[#C8C6C5] font-label text-[10px] tracking-widest opacity-40 uppercase">
              © 2024 팩토리핏 FactoryFit. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
