import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Loader2, Trash2 } from 'lucide-react';

interface BookingOperationsPanelProps {
  userEmail: string | null;
}

interface BookingBlackout {
  id: string;
  date: string;
  reason?: string;
  updatedByEmail?: string | null;
}

interface BlackoutApiResponse {
  success?: boolean;
  error?: string;
  message?: string;
  code?: string;
  details?: string;
  databaseId?: string | null;
  projectId?: string | null;
  blackouts?: BookingBlackout[];
  blackout?: BookingBlackout;
}

async function readBlackoutApiResponse(response: Response): Promise<BlackoutApiResponse> {
  const contentType = response.headers.get('content-type') || '';

  if (!contentType.includes('application/json')) {
    return {
      message: '휴무일 관리 서버가 올바른 응답을 반환하지 않았습니다.',
    };
  }

  try {
    return (await response.json()) as BlackoutApiResponse;
  } catch {
    return {
      message: '휴무일 관리 응답을 해석하지 못했습니다.',
    };
  }
}

function buildAdminErrorMessage(result: BlackoutApiResponse, fallback: string) {
  if (result.message) {
    return result.message;
  }

  switch (result.error) {
    case 'ADMIN_EMAIL_REQUIRED':
      return '관리자 이메일을 확인하지 못했습니다. 다시 로그인해 주세요.';
    case 'ADMIN_FORBIDDEN':
      return '현재 계정에는 휴무일 관리 권한이 없습니다.';
    case 'FIREBASE_ADMIN_UNAVAILABLE':
      return '휴무일 관리 서버가 Firestore에 연결되지 않았습니다.';
    case 'INVALID_BLACKOUT_DATE':
      return '휴무일 날짜 형식이 올바르지 않습니다.';
    default:
      return fallback;
  }
}

function buildAdminErrorDetails(result: BlackoutApiResponse) {
  return [result.error, result.code, result.details].filter(Boolean).join(' | ');
}

export default function BookingOperationsPanel({ userEmail }: BookingOperationsPanelProps) {
  const [blackouts, setBlackouts] = useState<BookingBlackout[]>([]);
  const [holidayDate, setHolidayDate] = useState('');
  const [holidayReason, setHolidayReason] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string | null>(null);
  const [databaseLabel, setDatabaseLabel] = useState<string | null>(null);

  const selectedBlackout = useMemo(
    () => blackouts.find((blackout) => blackout.date === holidayDate) || null,
    [blackouts, holidayDate],
  );

  useEffect(() => {
    if (!selectedBlackout) {
      return;
    }

    setHolidayReason(selectedBlackout.reason || '');
  }, [selectedBlackout]);

  const loadBlackouts = async () => {
    if (!userEmail) {
      setBlackouts([]);
      setDatabaseLabel(null);
      setError('관리자 이메일을 확인하지 못했습니다. 다시 로그인해 주세요.');
      setErrorDetails(null);
      return;
    }

    setIsLoading(true);
    setError(null);
    setErrorDetails(null);

    try {
      const response = await fetch(`/api/admin/booking-blackouts?email=${encodeURIComponent(userEmail)}`);
      const result = await readBlackoutApiResponse(response);

      if (!response.ok || result.success === false) {
        const message = buildAdminErrorMessage(result, '휴무일 목록을 불러오지 못했습니다.');
        const details = buildAdminErrorDetails(result);
        console.error('>>> [BOOKING_BLACKOUTS] LIST_FAILED:', {
          status: response.status,
          result,
        });
        setBlackouts([]);
        setError(message);
        setErrorDetails(details || null);
        return;
      }

      setBlackouts(result.blackouts || []);
      setDatabaseLabel(result.databaseId || null);
    } catch (loadError) {
      console.error('>>> [BOOKING_BLACKOUTS] LIST_FAILED:', loadError);
      setBlackouts([]);
      setError('휴무일 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
      setErrorDetails(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadBlackouts();
  }, [userEmail]);

  const handleSaveBlackout = async () => {
    if (!holidayDate) {
      setError('휴무일로 지정할 날짜를 먼저 선택해 주세요.');
      setErrorDetails(null);
      return;
    }

    if (!userEmail) {
      setError('관리자 이메일을 확인하지 못했습니다. 다시 로그인해 주세요.');
      setErrorDetails(null);
      return;
    }

    setIsSaving(true);
    setError(null);
    setErrorDetails(null);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/booking-blackouts/${holidayDate}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: userEmail,
          reason: holidayReason.trim(),
        }),
      });
      const result = await readBlackoutApiResponse(response);

      if (!response.ok || result.success === false) {
        const message = buildAdminErrorMessage(result, '휴무일 저장에 실패했습니다.');
        const details = buildAdminErrorDetails(result);
        console.error('>>> [BOOKING_BLACKOUTS] SAVE_FAILED:', {
          status: response.status,
          result,
        });
        setError(message);
        setErrorDetails(details || null);
        return;
      }

      setFeedback('휴무일이 저장되었습니다. 예약 화면에 즉시 반영됩니다.');
      setDatabaseLabel(result.databaseId || databaseLabel);
      await loadBlackouts();
    } catch (saveError) {
      console.error('>>> [BOOKING_BLACKOUTS] SAVE_FAILED:', saveError);
      setError('휴무일 저장에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      setErrorDetails(saveError instanceof Error ? saveError.message : String(saveError));
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveBlackout = async (date: string) => {
    if (!userEmail) {
      setError('관리자 이메일을 확인하지 못했습니다. 다시 로그인해 주세요.');
      setErrorDetails(null);
      return;
    }

    setIsSaving(true);
    setError(null);
    setErrorDetails(null);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/booking-blackouts/${date}?email=${encodeURIComponent(userEmail)}`, {
        method: 'DELETE',
      });
      const result = await readBlackoutApiResponse(response);

      if (!response.ok || result.success === false) {
        const message = buildAdminErrorMessage(result, '휴무일 해제에 실패했습니다.');
        const details = buildAdminErrorDetails(result);
        console.error('>>> [BOOKING_BLACKOUTS] DELETE_FAILED:', {
          status: response.status,
          result,
        });
        setError(message);
        setErrorDetails(details || null);
        return;
      }

      if (holidayDate === date) {
        setHolidayDate('');
        setHolidayReason('');
      }

      setFeedback('휴무일이 해제되었습니다.');
      setDatabaseLabel(result.databaseId || databaseLabel);
      await loadBlackouts();
    } catch (deleteError) {
      console.error('>>> [BOOKING_BLACKOUTS] DELETE_FAILED:', deleteError);
      setError('휴무일 해제에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      setErrorDetails(deleteError instanceof Error ? deleteError.message : String(deleteError));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="border border-outline-variant/10 bg-surface-container-lowest p-8">
      <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-start">
        <div className="max-w-xl space-y-3">
          <div className="flex items-center gap-3">
            <CalendarDays size={18} className="text-primary-container" />
            <span className="text-[10px] font-headline font-black uppercase tracking-[0.2em] text-primary-container">
              Booking Operations
            </span>
          </div>
          <h3 className="text-2xl font-headline font-black tracking-tight uppercase">예약 운영 관리</h3>
          <p className="text-sm leading-relaxed text-secondary">
            관리자가 날짜를 휴무일로 등록하면 예약 화면에서 즉시 선택 불가로 표시되고, 서버도 같은 날짜의 예약 저장을
            차단합니다.
          </p>
          {databaseLabel && (
            <p className="text-[11px] text-outline-variant">연결 Firestore DB: {databaseLabel}</p>
          )}
        </div>

        <div className="grid w-full grid-cols-1 gap-6 xl:grid-cols-[minmax(0,360px)_minmax(0,420px)]">
          <div className="space-y-4 border border-outline-variant/10 bg-surface-container p-6">
            <div className="space-y-2">
              <label
                htmlFor="booking-blackout-date"
                className="text-[10px] font-headline font-black uppercase tracking-[0.2em] text-secondary"
              >
                휴무일 날짜
              </label>
              <input
                id="booking-blackout-date"
                type="date"
                value={holidayDate}
                onChange={(event) => {
                  setHolidayDate(event.target.value);
                  setError(null);
                  setErrorDetails(null);
                  setFeedback(null);
                }}
                className="w-full border border-outline-variant/20 bg-surface-container-high px-4 py-3 text-sm text-on-surface focus:border-primary-container focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="booking-blackout-reason"
                className="text-[10px] font-headline font-black uppercase tracking-[0.2em] text-secondary"
              >
                사유 메모
              </label>
              <input
                id="booking-blackout-reason"
                type="text"
                value={holidayReason}
                onChange={(event) => {
                  setHolidayReason(event.target.value);
                  setError(null);
                  setErrorDetails(null);
                  setFeedback(null);
                }}
                placeholder="예: 공장 정기 휴무, 내부 일정"
                className="w-full border border-outline-variant/20 bg-surface-container-high px-4 py-3 text-sm text-on-surface placeholder:text-outline-variant focus:border-primary-container focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={handleSaveBlackout}
                disabled={isSaving || isLoading}
                className="flex-1 bg-primary-container px-5 py-3 text-[11px] font-headline font-black uppercase tracking-[0.15em] text-on-primary-fixed disabled:opacity-50"
              >
                {isSaving ? '저장 중...' : selectedBlackout ? '휴무일 수정' : '휴무일 추가'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setHolidayDate('');
                  setHolidayReason('');
                  setError(null);
                  setErrorDetails(null);
                  setFeedback(null);
                }}
                disabled={isSaving || isLoading}
                className="border border-outline-variant/20 px-5 py-3 text-[11px] font-headline font-black uppercase tracking-[0.15em] text-on-surface disabled:opacity-50"
              >
                입력 초기화
              </button>
            </div>

            {feedback && (
              <div className="border border-primary-container/20 bg-primary-container/10 px-4 py-3 text-xs text-primary-container">
                {feedback}
              </div>
            )}

            {error && (
              <div className="space-y-2 border border-red-500/20 bg-red-500/10 px-4 py-3 text-xs text-red-400">
                <p>{error}</p>
                {errorDetails && <p className="break-all text-[11px] text-red-300">{errorDetails}</p>}
              </div>
            )}
          </div>

          <div className="space-y-4 border border-outline-variant/10 bg-surface-container p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[10px] font-headline font-black uppercase tracking-[0.2em] text-secondary">
                  Active Blackouts
                </p>
                <p className="mt-1 text-sm text-secondary">현재 적용 중인 휴무일 {blackouts.length}건</p>
              </div>
              {(isSaving || isLoading) && <Loader2 size={18} className="animate-spin text-primary-container" />}
            </div>

            <div className="max-h-[280px] space-y-3 overflow-y-auto pr-1">
              {blackouts.length > 0 ? (
                blackouts.map((blackout) => (
                  <div
                    key={blackout.id}
                    className="flex items-start justify-between gap-4 border border-outline-variant/10 bg-surface-container-high px-4 py-4"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setHolidayDate(blackout.date);
                        setHolidayReason(blackout.reason || '');
                        setError(null);
                        setErrorDetails(null);
                        setFeedback(null);
                      }}
                      className="flex-1 text-left"
                    >
                      <p className="text-sm font-bold text-on-surface">{blackout.date}</p>
                      <p className="mt-1 text-xs text-secondary">{blackout.reason || '관리자 휴무일'}</p>
                      {blackout.updatedByEmail && (
                        <p className="mt-2 text-[10px] text-outline-variant">Updated by {blackout.updatedByEmail}</p>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRemoveBlackout(blackout.date)}
                      disabled={isSaving || isLoading}
                      className="inline-flex h-10 w-10 items-center justify-center border border-red-500/20 text-red-400 transition hover:bg-red-500/10 disabled:opacity-40"
                      aria-label={`${blackout.date} 휴무일 해제`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))
              ) : (
                <div className="border border-dashed border-outline-variant/20 px-4 py-8 text-center text-sm text-secondary">
                  아직 등록된 휴무일이 없습니다.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
