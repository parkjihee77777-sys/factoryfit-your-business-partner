import React from 'react';
import { Link } from 'react-router-dom';
import SEO from './SEO';

export default function PrivacyPolicy() {
  return (
    <div className="bg-surface-container-lowest text-on-surface min-h-screen flex flex-col">
      <SEO 
        title="개인정보처리방침 | FactoryFit"
        description="팩토리핏(FactoryFit)의 개인정보처리방침입니다. 이용자의 개인정보 처리 기준과 보호 정책을 안내합니다."
        canonical="/privacy"
      />
      <header className="fixed top-0 left-0 w-full z-40 bg-[#131313] px-5 sm:px-6 py-4 flex justify-between items-center border-b border-white/5">
        <Link to="/" className="text-xl sm:text-2xl font-black tracking-tighter text-[#FF7A00] font-headline uppercase hover:opacity-80 transition-opacity">
          팩토리핏 FactoryFit
        </Link>
      </header>

      <main className="flex-grow pt-24 pb-20 px-6 max-w-4xl mx-auto w-full">
        <h1 className="text-3xl md:text-4xl font-headline font-bold mb-8">개인정보 처리방침</h1>
        
        <div className="prose prose-invert max-w-none text-secondary space-y-6 font-body text-sm md:text-base leading-relaxed">
          <p className="font-bold text-on-surface">팩토리핏 개인정보 처리방침</p>
          <p>팩토리핏(이하 “회사”)은 이용자의 개인정보를 중요하게 생각하며, 관련 법령에 따라 개인정보를 안전하게 처리하고 보호하기 위해 다음과 같이 개인정보 처리방침을 수립·공개합니다.</p>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">1. 수집하는 개인정보 항목</h2>
            <p>회사는 서비스 제공을 위해 다음과 같은 개인정보를 수집할 수 있습니다.</p>
            <div className="bg-surface-container p-4 rounded-lg space-y-3 mt-2">
              <p className="font-bold text-on-surface">필수 또는 이용자가 직접 입력하는 정보</p>
              <ul className="list-disc pl-5 space-y-1">
                <li>이름, 이메일 주소, 연락처</li>
                <li>회사명 또는 브랜드명</li>
                <li>상품 개발 및 생산 상담에 필요한 정보</li>
                <li>신청서, 문의 내용, 첨부 자료에 포함된 정보</li>
              </ul>
              <p className="font-bold text-on-surface mt-4">서비스 이용 과정에서 자동으로 수집될 수 있는 정보</p>
              <ul className="list-disc pl-5 space-y-1">
                <li>접속 일시, IP 주소, 브라우저 정보, 기기 정보</li>
                <li>쿠키 및 로그 정보, 서비스 이용 기록</li>
              </ul>
            </div>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">2. 개인정보의 수집 및 이용 목적</h2>
            <p>회사는 수집한 개인정보를 다음 목적 범위 내에서 이용합니다.</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>상담 신청 접수 및 본인 확인</li>
              <li>문의 응대 및 상담 진행</li>
              <li>견적, 개발 가능성, 생산 관련 안내</li>
              <li>서비스 운영 및 품질 개선</li>
              <li>부정 이용 방지 및 보안 관리</li>
              <li>법령상 의무 이행 및 분쟁 대응</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">3. 개인정보 보유 및 이용 기간</h2>
            <ol className="list-decimal pl-5 space-y-2">
              <li>회사는 개인정보 수집 및 이용 목적이 달성된 후에는 해당 정보를 지체 없이 파기합니다.</li>
              <li>다만, 다음의 경우에는 관련 법령 또는 회사 내부 기준에 따라 일정 기간 보관할 수 있습니다.
                <ul className="list-disc pl-5 mt-1">
                  <li>상담 및 문의 이력 관리: 최대 3년</li>
                  <li>계약 또는 거래 관련 기록: 관련 법령에 따른 보관 기간</li>
                  <li>분쟁 대응 또는 법적 의무 이행이 필요한 경우: 해당 사유 종료 시까지</li>
                </ul>
              </li>
            </ol>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">4. 개인정보의 제3자 제공</h2>
            <p>회사는 원칙적으로 이용자의 개인정보를 외부에 제공하지 않습니다. 다만, 다음의 경우에는 예외로 할 수 있습니다.</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>이용자가 사전에 동의한 경우</li>
              <li>법령에 따라 제공이 요구되는 경우</li>
              <li>서비스 수행을 위해 필요한 범위 내에서 별도 고지 또는 동의를 거친 경우</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">5. 개인정보 처리의 위탁</h2>
            <p>회사는 서비스 운영을 위해 필요한 경우 개인정보 처리 업무의 일부를 외부에 위탁할 수 있습니다. 이 경우 관련 법령에 따라 수탁자에 대한 관리·감독을 수행합니다.</p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">6. 개인정보의 파기</h2>
            <p>회사는 개인정보 보유기간의 경과, 처리 목적 달성 등 개인정보가 불필요하게 되었을 때에는 지체 없이 해당 개인정보를 파기합니다.</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>전자적 파일 형태의 정보: 복구 또는 재생이 불가능한 방법으로 삭제</li>
              <li>종이 문서 형태의 정보: 분쇄 또는 소각</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">7. 이용자의 권리</h2>
            <p>이용자는 언제든지 자신의 개인정보에 대해 열람 요청, 정정 또는 삭제 요청, 처리 정지 요청, 동의 철회 요청 등의 권리를 행사할 수 있습니다. 회사는 관련 법령에 따라 정당한 범위 내에서 이용자의 요청에 성실히 대응합니다.</p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">8. 쿠키의 사용</h2>
            <p>회사는 이용자에게 보다 나은 서비스 환경을 제공하기 위해 쿠키를 사용할 수 있습니다. 이용자는 브라우저 설정을 통해 쿠키 저장을 거부하거나 삭제할 수 있습니다.</p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">9. 개인정보 보호를 위한 조치</h2>
            <p>회사는 개인정보 접근 권한의 최소화, 관리자 계정 및 시스템 접근 통제, 보안 프로그램 운영, 내부 관리계획 수립 등 기술적/관리적 보호조치를 취하고 있습니다.</p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">10. 외부 링크에 관한 사항</h2>
            <p>회사의 웹사이트에는 외부 사이트로 연결되는 링크가 포함될 수 있습니다. 외부 사이트에서의 개인정보 처리에 대해서는 해당 사이트의 정책을 확인하시기 바랍니다.</p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">11. 개인정보 보호책임자 및 문의</h2>
            <p>개인정보 처리와 관련한 문의, 요청, 불만처리는 아래 연락처로 접수할 수 있습니다.</p>
            <div className="bg-surface-container p-4 rounded-lg mt-2">
              <p>담당자: <span className="text-on-surface">팩토리핏 운영팀</span></p>
              <p>이메일: <span className="text-on-surface">jjtemporary@naver.com</span></p>
            </div>
          </section>

          <section>
            <h2 className="text-xl font-bold text-on-surface mb-3">12. 처리방침의 변경</h2>
            <p>본 개인정보 처리방침은 법령, 정책 또는 서비스 변경에 따라 수정될 수 있으며, 변경 시 웹사이트를 통해 공지합니다.</p>
          </section>

          <section className="pt-8 border-t border-white/10">
            <p className="font-bold text-on-surface">부칙</p>
            <p>본 방침은 2026년 3월 28일부터 적용됩니다.</p>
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
