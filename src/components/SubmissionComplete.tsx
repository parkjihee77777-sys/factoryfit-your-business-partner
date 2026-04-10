import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import BookingFlow from './BookingFlow';
import SEO from './SEO';

interface SubmissionCompleteState {
  score: number;
  status: string;
  applicationId: string;
  companyName?: string;
}

function getStatusBadgeClass(status: string) {
  switch (status) {
    case '상담 진행':
      return 'bg-primary-container text-on-primary-fixed';
    case '보완 요청':
      return 'bg-yellow-500 text-black';
    case '미진행':
      return 'bg-red-500 text-white';
    default:
      return 'bg-surface-container-highest text-on-surface';
  }
}

function getStatusMessage(status: string) {
  switch (status) {
    case '상담 진행':
      return '예약 가능한 일정이 열렸습니다. 아래에서 날짜와 시간을 선택해 예약을 접수해 주세요.';
    case '보완 요청':
      return '추가 정보가 확인되면 상담 준비를 더 정확하게 도와드릴 수 있습니다. 안내에 따라 내용을 보완해 주세요.';
    case '미진행':
      return '현재 기준으로는 바로 상담 진행이 어렵습니다. 필요하시면 조건을 정리해 다시 문의해 주세요.';
    default:
      return '접수 내용을 확인하고 있습니다.';
  }
}

export default function SubmissionComplete() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as SubmissionCompleteState | undefined;

  if (!state?.applicationId) {
    return (
      <div className="min-h-screen bg-surface-container-lowest text-on-surface">
        <SEO
          title="신청 결과 안내 | FactoryFit"
          description="신청 결과는 제출 직후 화면에서 확인하실 수 있습니다."
          canonical="/complete"
          noindex={true}
        />

        <main className="mx-auto flex min-h-screen max-w-3xl items-center justify-center px-6 py-20">
          <div className="w-full border border-surface-container-highest bg-surface-container p-8 text-center md:p-12">
            <h1 className="text-3xl font-headline font-black tracking-tight md:text-4xl">
              신청 결과를 다시 불러오지 못했습니다
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-secondary md:text-base">
              보안 정책상 신청 결과는 제출 직후 화면에서 바로 확인하실 수 있습니다. 필요하시면 새 신청서를 작성해 다시
              진행해 주세요.
            </p>

            <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:justify-center">
              <Link
                to="/"
                className="border border-outline-variant px-8 py-4 text-sm font-bold uppercase tracking-[0.15em] transition hover:bg-surface-bright"
              >
                홈으로 이동
              </Link>
              <Link
                to="/apply"
                className="bg-primary-container px-8 py-4 text-sm font-bold uppercase tracking-[0.15em] text-on-primary-fixed transition hover:bg-primary"
              >
                새 신청서 작성
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const { score, status, applicationId, companyName } = state;

  return (
    <div className="min-h-screen bg-surface-container-lowest text-on-surface">
      <SEO title="신청 완료 | FactoryFit" description="상담 신청 결과를 확인해 주세요." canonical="/complete" noindex={true} />

      <main className="mx-auto max-w-5xl px-6 pb-20 pt-24 md:pt-28">
        <div className="mx-auto max-w-4xl space-y-12">
          <section className="space-y-6 text-center">
            <p className="text-[11px] font-headline font-black uppercase tracking-[0.18em] text-primary-container">
              Submission Complete
            </p>
            <h1 className="text-4xl font-headline font-black tracking-tight md:text-6xl">
              신청이 정상적으로 접수되었습니다
            </h1>
            <p className="mx-auto max-w-2xl text-base leading-relaxed text-secondary md:text-lg">
              {companyName ? `${companyName} 상담 신청 결과를 안내드립니다.` : '상담 신청 결과를 안내드립니다.'} 아래 내용을
              확인하시고 다음 단계를 진행해 주세요.
            </p>
          </section>

          <section className="grid gap-6 border border-surface-container-highest bg-surface-container p-6 md:grid-cols-[220px_minmax(0,1fr)] md:p-8">
            <div className="flex items-center justify-center">
              <div className="flex h-40 w-40 flex-col items-center justify-center rounded-full border-4 border-primary-container bg-primary-container/10">
                <span className="text-5xl font-headline font-black">{score}</span>
                <span className="mt-1 text-sm text-secondary">/100</span>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-2xl font-headline font-black">현재 안내</h2>
                <span
                  className={`inline-flex items-center px-4 py-1.5 text-[11px] font-black uppercase tracking-[0.15em] ${getStatusBadgeClass(status)}`}
                >
                  {status}
                </span>
              </div>

              <p className="text-sm leading-relaxed text-secondary md:text-base">{getStatusMessage(status)}</p>
            </div>
          </section>

          {status === '상담 진행' && (
            <section className="space-y-6">
              <div className="text-center">
                <h2 className="text-3xl font-headline font-black tracking-tight">상담 예약</h2>
                <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-secondary">
                  원하시는 날짜와 시간을 선택해 예약을 접수해 주세요. 이미 마감된 시간과 휴무일은 자동으로 선택할 수 없도록
                  표시됩니다.
                </p>
              </div>

              <BookingFlow applicationId={applicationId} onComplete={() => navigate('/')} />
            </section>
          )}

          <section className="flex flex-col gap-4 border-t border-surface-container-highest pt-8 sm:flex-row sm:justify-center">
            <Link
              className="border border-outline-variant px-8 py-4 text-center text-sm font-bold uppercase tracking-[0.15em] transition hover:bg-surface-bright"
              to="/"
            >
              홈으로 돌아가기
            </Link>
            <Link
              className="bg-primary-container px-8 py-4 text-center text-sm font-bold uppercase tracking-[0.15em] text-on-primary-fixed transition hover:bg-primary"
              to="/apply"
            >
              새 신청서 작성
            </Link>
          </section>
        </div>
      </main>
    </div>
  );
}
