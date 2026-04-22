import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { notifyPaymentCompleted } from '../utils/statusUpdater';
import SEO from './SEO';

interface PaymentConfirmError {
  message?: string;
}

async function readPaymentConfirmResponse(response: Response): Promise<PaymentConfirmError> {
  const contentType = response.headers.get('content-type') || '';

  if (!contentType.includes('application/json')) {
    return {
      message: '결제 확인 중 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
    };
  }

  try {
    return await response.json();
  } catch {
    return {
      message: '결제 확인 응답을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.',
    };
  }
}

function formatCurrency(amount: string | null) {
  const numericAmount = Number(amount);
  return Number.isFinite(numericAmount) ? `${numericAmount.toLocaleString()}원` : null;
}

export default function PaymentSuccess() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);

  const paymentKey = searchParams.get('paymentKey');
  const orderId = searchParams.get('orderId');
  const amount = searchParams.get('amount');
  const formattedAmount = useMemo(() => formatCurrency(amount), [amount]);

  useEffect(() => {
    const confirmPayment = async () => {
      if (!paymentKey || !orderId || !amount) {
        setStatus('error');
        setError('결제 확인에 필요한 정보가 누락되었습니다.');
        return;
      }

      try {
        const response = await fetch('/api/payment/confirm', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            paymentKey,
            orderId,
            amount: Number(amount),
          }),
        });

        if (response.ok) {
          setStatus('success');
          notifyPaymentCompleted(orderId, {
            paymentKey,
            amount: Number(amount),
          }).then(result => {
            console.log('>>> [PAYMENT_SUCCESS] AGENTS_WEBHOOK_RESULT:', result);
          }).catch(webhookError => {
            console.warn('>>> [PAYMENT_SUCCESS] AGENTS_WEBHOOK_FAIL_CONTINUE:', webhookError);
          });
          return;
        }

        const errorData = await readPaymentConfirmResponse(response);
        setStatus('error');
        setError(errorData.message || '결제 확인에 실패했습니다.');
      } catch {
        setStatus('error');
        setError('서버와 통신하는 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.');
      }
    };

    confirmPayment();
  }, [amount, orderId, paymentKey]);

  return (
    <div className="min-h-screen bg-surface-container-lowest px-6">
      <SEO title="결제 완료 | FactoryFit" description="결제 완료 안내 화면입니다." canonical="/payment/success" noindex={true} />

      <main className="mx-auto flex min-h-screen max-w-3xl items-center justify-center py-20">
        <div className="w-full max-w-xl border border-surface-container-highest bg-surface-container p-10 text-center shadow-2xl">
          {status === 'loading' && (
            <div className="space-y-6 py-8">
              <Loader2 size={64} className="mx-auto animate-spin text-primary-container" />
              <div className="space-y-2">
                <h1 className="text-3xl font-headline font-black tracking-tight">결제를 확인하고 있습니다</h1>
                <p className="text-sm leading-relaxed text-secondary">
                  결제 승인 상태를 확인하는 중입니다. 잠시만 기다려 주세요.
                </p>
              </div>
            </div>
          )}

          {status === 'success' && (
            <div className="space-y-8 py-4">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-primary-container/10">
                <CheckCircle2 size={48} className="text-primary-container" />
              </div>

              <div className="space-y-3">
                <p className="text-[11px] font-headline font-black uppercase tracking-[0.18em] text-primary-container">
                  Payment Complete
                </p>
                <h1 className="text-3xl font-headline font-black tracking-tight">결제가 정상적으로 완료되었습니다</h1>
                <p className="text-sm leading-relaxed text-secondary">
                  상담 예약이 접수되었습니다. 확인 후 예약 확정 안내를 순차적으로 보내드리겠습니다.
                </p>
              </div>

              <div className="rounded-sm border border-outline-variant/20 bg-surface-container-high px-5 py-4 text-left">
                <div className="flex items-center justify-between gap-4 text-sm">
                  <span className="text-secondary">주문번호</span>
                  <strong className="text-on-surface">{orderId}</strong>
                </div>
                {formattedAmount && (
                  <div className="mt-3 flex items-center justify-between gap-4 text-sm">
                    <span className="text-secondary">결제금액</span>
                    <strong className="text-on-surface">{formattedAmount}</strong>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => navigate('/')}
                className="w-full bg-primary-container py-5 text-xs font-black uppercase tracking-[0.2em] text-on-primary-fixed transition hover:bg-primary"
              >
                홈으로 돌아가기
              </button>
            </div>
          )}

          {status === 'error' && (
            <div className="space-y-8 py-4">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-red-500/10">
                <AlertCircle size={48} className="text-red-500" />
              </div>

              <div className="space-y-3">
                <h1 className="text-3xl font-headline font-black tracking-tight">결제 확인에 문제가 발생했습니다</h1>
                <p className="text-sm leading-relaxed text-red-300">{error}</p>
              </div>

              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => navigate(-1)}
                  className="w-full border border-outline-variant py-5 text-xs font-bold uppercase tracking-[0.2em] transition hover:bg-surface-bright"
                >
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
          )}
        </div>
      </main>
    </div>
  );
}
