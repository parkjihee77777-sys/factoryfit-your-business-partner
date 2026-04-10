import React from 'react';
import { Link } from 'react-router-dom';
import SEO from './SEO';

export default function TermsOfService() {
  return (
    <div className="bg-surface-container-lowest text-on-surface min-h-screen flex flex-col">
      <SEO 
        title="이용약관 | FactoryFit"
        description="팩토리핏(FactoryFit) 서비스 이용약관입니다. 상담 신청 및 서비스 이용 조건, 권리와 의무를 안내합니다."
        canonical="/terms"
      />
      <header className="fixed top-0 left-0 w-full z-40 bg-[#131313] px-5 sm:px-6 py-4 flex justify-between items-center border-b border-white/5">
        <Link to="/" className="text-xl sm:text-2xl font-black tracking-tighter text-[#FF7A00] font-headline uppercase hover:opacity-80 transition-opacity">
          팩토리핏 FactoryFit
        </Link>
      </header>

      <main className="flex-grow pt-24 pb-20 px-6 max-w-4xl mx-auto w-full">
        <h1 className="text-3xl md:text-4xl font-headline font-bold mb-8">서비스 이용약관</h1>
        
        <div className="prose prose-invert max-w-none text-secondary space-y-6 font-body text-sm md:text-base leading-relaxed">
          <p className="font-bold text-on-surface">팩토리핏 서비스 이용약관</p>
          <p>본 약관은 팩토리핏(이하 “회사”)이 제공하는 상품 개발·생산 상담 및 관련 서비스(이하 “서비스”)의 이용과 관련하여 회사와 이용자 간의 권리, 의무 및 책임사항을 규정하는 것을 목적으로 합니다.</p>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">제1조 목적</h2>
            <p>본 약관은 회사가 운영하는 웹사이트 및 관련 서비스를 이용함에 있어 회사와 이용자 간의 기본적인 사항을 정하는 데 목적이 있습니다.</p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">제2조 서비스의 내용</h2>
            <p>회사가 제공하는 서비스는 다음 각 호를 포함할 수 있습니다.</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>중국 상품 개발 및 생산 관련 상담</li>
              <li>상담 신청서 접수 및 검토</li>
              <li>제품 기획, 샘플 개발, 생산 가능성 검토</li>
              <li>견적, MOQ, 개발비, 단가 등 관련 정보 안내</li>
              <li>기타 회사가 정하는 부가 서비스</li>
            </ul>
            <p>회사는 서비스의 내용 및 운영 방식을 필요에 따라 변경할 수 있습니다.</p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">제3조 이용 신청 및 성립</h2>
            <ol className="list-decimal pl-5 space-y-2">
              <li>이용자는 회사가 제공하는 신청서 또는 별도 절차를 통해 서비스 이용을 신청할 수 있습니다.</li>
              <li>회사는 신청 내용을 검토한 후 상담 또는 서비스 제공 여부를 결정할 수 있습니다.</li>
              <li>회사는 다음 각 호에 해당하는 경우 신청을 제한하거나 거절할 수 있습니다.
                <ul className="list-disc pl-5 mt-1">
                  <li>허위 또는 부정확한 정보를 기재한 경우</li>
                  <li>타인의 정보를 무단으로 사용한 경우</li>
                  <li>서비스 운영상 또는 기술상 문제가 있는 경우</li>
                  <li>기타 회사가 부적절하다고 판단하는 경우</li>
                </ul>
              </li>
            </ol>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">제4조 이용자의 의무</h2>
            <p>이용자는 다음 행위를 하여서는 안 됩니다.</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>허위 정보 입력 또는 타인 정보 도용</li>
              <li>회사 및 제3자의 권리 침해</li>
              <li>서비스 운영을 방해하는 행위</li>
              <li>관계 법령에 위반되는 행위</li>
              <li>회사의 사전 동의 없이 서비스 내용을 무단 복제, 배포, 상업적으로 이용하는 행위</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">제5조 회사의 권리 및 의무</h2>
            <ol className="list-decimal pl-5 space-y-2">
              <li>회사는 안정적인 서비스 제공을 위해 노력합니다.</li>
              <li>회사는 서비스 운영상 또는 업무상 필요에 따라 서비스의 일부 또는 전부를 변경, 중단할 수 있습니다.</li>
              <li>회사는 이용자가 제공한 정보를 바탕으로 상담을 진행하되, 이용자가 제공한 정보의 정확성까지 보증하지는 않습니다.</li>
            </ol>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">제6조 상담 및 견적에 관한 유의사항</h2>
            <ol className="list-decimal pl-5 space-y-2">
              <li>회사가 제공하는 상담, 안내, 견적, 예상 개발비, MOQ, 단가 등의 정보는 이용자가 제공한 자료 및 당시 조건을 기준으로 한 참고 정보일 수 있으며, 실제 진행 과정에서 변경될 수 있습니다.</li>
              <li>샘플 제작, 개발, 생산, 물류, 통관, 인증 등은 개별 프로젝트의 특성에 따라 별도 계약 또는 협의가 필요할 수 있습니다.</li>
              <li>회사는 최종 생산 결과, 시장 반응, 판매 성과까지 보장하지 않습니다.</li>
            </ol>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">제7조 지식재산권</h2>
            <ol className="list-decimal pl-5 space-y-2">
              <li>회사가 제작하거나 제공한 문서, 자료, 이미지, 제안서, 기획안 등 서비스 관련 결과물에 대한 권리는 별도 약정이 없는 한 회사에 귀속됩니다.</li>
              <li>이용자는 회사의 사전 서면 동의 없이 이를 복제, 배포, 수정, 2차 활용할 수 없습니다.</li>
              <li>이용자가 회사에 제공한 자료에 대한 권리와 책임은 해당 이용자에게 있습니다.</li>
            </ol>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">제8조 개인정보 보호</h2>
            <p>회사는 관련 법령에 따라 이용자의 개인정보를 보호하며, 개인정보의 수집 및 이용에 관한 사항은 별도로 게시한 개인정보 처리방침에 따릅니다.</p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">제9조 면책</h2>
            <ol className="list-decimal pl-5 space-y-2">
              <li>회사는 천재지변, 시스템 장애, 통신 장애, 제휴처 또는 외부 기관의 사정 등 회사의 합리적 통제 범위를 벗어난 사유로 인한 서비스 제공의 지연 또는 불가에 대해 책임을 지지 않습니다.</li>
              <li>회사는 이용자가 입력한 정보의 오류, 누락, 부정확성으로 인해 발생하는 문제에 대해 책임을 지지 않습니다.</li>
              <li>회사는 이용자와 제3자 사이에 발생한 분쟁에 직접 개입하지 않으며, 법령상 책임이 없는 한 이에 대한 책임을 지지 않습니다.</li>
            </ol>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">제10조 약관의 변경</h2>
            <p>회사는 관련 법령을 위반하지 않는 범위에서 본 약관을 변경할 수 있으며, 변경 시 웹사이트를 통해 공지합니다. 변경된 약관은 공지된 시행일로부터 효력이 발생합니다.</p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">제11조 준거법 및 관할</h2>
            <p>본 약관은 대한민국 법령에 따르며, 서비스 이용과 관련하여 회사와 이용자 간 분쟁이 발생한 경우 관련 법령에 따른 관할 법원을 전속 관할 법원으로 합니다.</p>
          </section>

          <section className="pt-8 border-t border-white/10">
            <p className="font-bold text-on-surface">부칙</p>
            <p>본 약관은 2026년 3월 28일부터 적용됩니다.</p>
          </section>
        </div>
      </main>

      <footer className="bg-[#0E0E0E] py-10 px-6 border-t border-white/5">
        <div className="max-w-7xl mx-auto flex flex-col items-center gap-4">
          <div className="text-xl font-black text-[#FF7A00] font-headline">팩토리핏 FactoryFit</div>
          <div className="text-[10px] text-secondary tracking-widest uppercase">© 2024 팩토리핏 FactoryFit. ALL RIGHTS RESERVED.</div>
        </div>
      </footer>
    </div>
  );
}
