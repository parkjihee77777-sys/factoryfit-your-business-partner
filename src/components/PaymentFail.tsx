import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ChevronLeft } from 'lucide-react';
import SEO from './SEO';

export default function PaymentFail() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const message = searchParams.get('message') || '결제 처리 중 문제가 발생했습니다.';
  const code = searchParams.get('code') || 'UNKNOWN_ERROR';

  return (
    <div className="min-h-screen bg-surface-container-lowest px-6">
      <SEO title="결제 실패 | FactoryFit" description="결제 처리 중 오류가 발생했습니다." canonical="/payment/fail" noindex={true} />

      <main className="mx-auto flex min-h-screen max-w-3xl items-center justify-center py-20">
        <div className="w-full max-w-xl border border-surface-container-highest bg-surface-container p-10 text-center shadow-2xl">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-red-500/10">
            <AlertCircle size={48} className="text-red-500" />
          </div>

          <div className="mt-8 space-y-4">
            <h1 className="text-3xl font-headline font-black tracking-tight">결제가 완료되지 않았습니다</h1>
            <p className="text-sm leading-relaxed text-secondary">
              아래 안내를 확인하신 뒤 다시 시도해 주세요. 문제가 계속되면 문의를 남겨 주시면 빠르게 도와드리겠습니다.
            </p>
          </div>

          <div className="mt-8 rounded-sm border border-red-500/20 bg-red-500/5 p-4 text-left">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-red-400">{code}</p>
            <p className="mt-2 text-sm leading-relaxed text-red-300">{message}</p>
          </div>

          <div className="mt-8 space-y-3">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="flex w-full items-center justify-center gap-2 border border-outline-variant py-5 text-xs font-bold uppercase tracking-[0.2em] transition hover:bg-surface-bright"
            >
              <ChevronLeft size={18} />
              이전 화면으로 돌아가기
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="w-full bg-primary-container py-5 text-xs font-black uppercase tracking-[0.2em] text-on-primary-fixed transition hover:bg-primary"
            >
              홈으로 이동
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
