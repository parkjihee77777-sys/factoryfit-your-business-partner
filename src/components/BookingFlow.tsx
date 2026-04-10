import { useEffect, useMemo, useState } from 'react';
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  format,
  getDay,
  isAfter,
  isBefore,
  startOfDay,
  startOfMonth,
} from 'date-fns';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  Receipt,
  ShieldCheck,
  X,
} from 'lucide-react';
import { loadTossPayments } from '@tosspayments/tosspayments-sdk';
import { onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { auth } from '../firebase';

interface BookingFlowProps {
  applicationId: string;
  onComplete: () => void;
}

interface BookingBlackout {
  date: string;
  reason?: string;
}

interface BookingApiResponse {
  success?: boolean;
  error?: string;
  message?: string;
  code?: string;
  hint?: string;
  orderId?: string;
  bookedSlotsByDate?: Record<string, string[]>;
  blackouts?: BookingBlackout[];
  consultationPrice?: number;
  bankTransfer?: {
    enabled?: boolean;
    bankName?: string | null;
    accountNumber?: string | null;
    accountHolder?: string | null;
    notice?: string | null;
    unavailableMessage?: string;
  };
  backend?: {
    ready?: boolean;
    code?: string | null;
    message?: string | null;
    hint?: string | null;
  };
}

interface BookingConfigState {
  consultationPrice: number;
  bankTransfer: {
    enabled: boolean;
    bankName: string | null;
    accountNumber: string | null;
    accountHolder: string | null;
    notice: string | null;
    unavailableMessage: string;
  };
  backend: {
    ready: boolean;
    code: string | null;
    message: string | null;
    hint: string | null;
  };
}

const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];
const NATIONAL_HOLIDAYS = new Set<string>();
const TOSS_CLIENT_KEY = import.meta.env.VITE_TOSS_CLIENT_KEY as string | undefined;
const DEFAULT_CONSULTATION_PRICE = Number(import.meta.env.VITE_CONSULTATION_PRICE) || 70000;
const DEFAULT_BOOKING_BACKEND_UNAVAILABLE_MESSAGE = '예약 서버 연결을 준비 중입니다. 잠시 후 다시 시도해 주세요.';
const DEFAULT_BANK_TRANSFER_NOTICE = '입금자명은 예약자명과 동일하게 입력해 주세요.';
const DEFAULT_BANK_TRANSFER_UNAVAILABLE_MESSAGE =
  '현재 입금 계좌 안내를 준비 중입니다. 잠시 후 다시 확인해 주세요.';

async function readApiResponse(response: Response): Promise<BookingApiResponse> {
  const contentType = response.headers.get('content-type') || '';

  if (!contentType.includes('application/json')) {
    return {
      message: '일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
    };
  }

  try {
    return (await response.json()) as BookingApiResponse;
  } catch {
    return {
      message: '응답을 확인하는 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.',
    };
  }
}

function formatCurrency(value: number) {
  return `${value.toLocaleString()}원`;
}

function formatSchedule(date: Date | null, time: string | null) {
  if (!date || !time) {
    return '예약 일정을 선택해 주세요.';
  }

  return `${format(date, 'yyyy년 M월 d일')} ${time}`;
}

function buildAvailabilityErrorMessage(result: BookingApiResponse, response: Response) {
  if (result.error === 'FIREBASE_ADMIN_UNAVAILABLE') {
    return result.message || DEFAULT_BOOKING_BACKEND_UNAVAILABLE_MESSAGE;
  }

  if (result.error === 'FIREBASE_ADMIN_UNAVAILABLE') {
    return '예약 가능 일정을 불러오는 중입니다. 잠시 후 다시 확인해 주세요.';
  }

  if (result.message) {
    return result.message;
  }

  if (response.status >= 500) {
    return '예약 가능 일정을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
  }

  return '예약 가능한 일정을 확인하지 못했습니다.';
}

function buildBankTransferErrorMessage(result: BookingApiResponse, response: Response) {
  if (result.error === 'FIREBASE_ADMIN_UNAVAILABLE') {
    return result.message || DEFAULT_BOOKING_BACKEND_UNAVAILABLE_MESSAGE;
  }

  switch (result.error) {
    case 'BANK_TRANSFER_CONFIG_MISSING':
      return result.message || DEFAULT_BANK_TRANSFER_UNAVAILABLE_MESSAGE;
    case 'FIREBASE_ADMIN_UNAVAILABLE':
      return '예약 서버 연결을 준비 중입니다. 잠시 후 다시 시도해 주세요.';
    case 'APPLICATION_NOT_FOUND':
      return '예약 정보를 찾지 못했습니다. 처음 화면에서 다시 진행해 주세요.';
    case 'APPLICATION_LOOKUP_FAILED':
      return '예약 정보를 확인하는 중 문제가 발생했습니다.';
    case 'BOOKING_BLACKOUT':
      return result.message || '선택하신 날짜는 예약이 불가능한 일정입니다. 다른 날짜를 선택해 주세요.';
    case 'BOOKING_BLACKOUT_LOOKUP_FAILED':
      return '예약 가능 여부를 확인하는 중 문제가 발생했습니다.';
    case 'BOOKING_CONFLICT':
      return '선택한 시간은 방금 예약 마감되었습니다. 다른 시간을 선택해 주세요.';
    case 'BOOKING_CONFLICT_CHECK_FAILED':
      return '선택한 시간의 예약 가능 여부를 다시 확인해 주세요.';
    case 'BOOKING_SAVE_FAILED':
      return '예약 접수에 실패했습니다. 잠시 후 다시 시도해 주세요.';
    case 'INVALID_INVOICE_DATA':
      return result.message || '증빙 정보가 올바른지 다시 확인해 주세요.';
    default:
      if (result.message) {
        return result.message;
      }
      if (response.status === 409) {
        return '선택하신 일정은 예약이 마감되었습니다. 다른 날짜 또는 시간을 선택해 주세요.';
      }
      if (response.status >= 500) {
        return '예약 접수 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.';
      }
      return '예약 접수에 실패했습니다. 입력한 내용을 다시 확인해 주세요.';
  }
}

function getBlackoutReason(dateKey: string, reasonsByDate: Record<string, string>) {
  if (reasonsByDate[dateKey]) {
    return reasonsByDate[dateKey];
  }

  if (NATIONAL_HOLIDAYS.has(dateKey)) {
    return '휴무일로 예약이 어렵습니다.';
  }

  return null;
}

export default function BookingFlow({ applicationId, onComplete }: BookingFlowProps) {
  const [step, setStep] = useState<'schedule' | 'payment' | 'success'>('schedule');
  const [currentMonth, setCurrentMonth] = useState(() => startOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [invoiceType, setInvoiceType] = useState<'none' | 'cash' | 'tax'>('none');
  const [invoiceData, setInvoiceData] = useState({
    phone: '',
    bizNumber: '',
    bizName: '',
    email: '',
  });
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [bankTransferState, setBankTransferState] = useState<'idle' | 'submitting' | 'error' | 'success'>('idle');
  const [reservedSlotsByDate, setReservedSlotsByDate] = useState<Record<string, string[]>>({});
  const [blackoutReasonsByDate, setBlackoutReasonsByDate] = useState<Record<string, string>>({});
  const [isLoadingAvailability, setIsLoadingAvailability] = useState(false);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const [bookingConfig, setBookingConfig] = useState<BookingConfigState>({
    consultationPrice: DEFAULT_CONSULTATION_PRICE,
    bankTransfer: {
      enabled: false,
      bankName: null,
      accountNumber: null,
      accountHolder: null,
      notice: null,
      unavailableMessage: DEFAULT_BANK_TRANSFER_UNAVAILABLE_MESSAGE,
    },
    backend: {
      ready: false,
      code: null,
      message: null,
      hint: null,
    },
  });
  const [isLoadingBookingConfig, setIsLoadingBookingConfig] = useState(true);
  const [bookingConfigError, setBookingConfigError] = useState<string | null>(null);

  const today = startOfDay(new Date());
  const maxDate = addDays(today, 14);
  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const currentMonthKey = format(currentMonth, 'yyyy-MM');
  const calendarDays = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const blanks = Array.from({ length: getDay(monthStart) });
  const minMonth = startOfMonth(today);
  const maxMonth = startOfMonth(maxDate);
  const selectedDateKey = selectedDate ? format(selectedDate, 'yyyy-MM-dd') : null;
  const selectedDateBlackoutReason = selectedDateKey
    ? getBlackoutReason(selectedDateKey, blackoutReasonsByDate)
    : null;
  const reservedSlotsForSelectedDate = selectedDateKey ? reservedSlotsByDate[selectedDateKey] || [] : [];
  const isSelectedTimeReserved = !!selectedTime && reservedSlotsForSelectedDate.includes(selectedTime);
  const bankTransferEnabled = bookingConfig.bankTransfer.enabled;
  const bookingBackendReady = bookingConfig.backend.ready;
  const timeSlots = useMemo(() => {
    const slots: string[] = [];
    for (let hour = 10; hour <= 17; hour += 1) {
      slots.push(`${String(hour).padStart(2, '0')}:00`);
      slots.push(`${String(hour).padStart(2, '0')}:30`);
    }
    return slots;
  }, []);
  const scheduleSummary = useMemo(() => formatSchedule(selectedDate, selectedTime), [selectedDate, selectedTime]);
  const accountSummary = useMemo(() => {
    const bankName = (bookingConfig.bankTransfer.bankName || "").trim();
    const accountNumber = (bookingConfig.bankTransfer.accountNumber || "").trim();

    if (!bankTransferEnabled || !bankName || !accountNumber) {
      return null;
    }

    // Case-insensitive check to see if accountNumber already contains bankName
    if (accountNumber.toLowerCase().includes(bankName.toLowerCase())) {
      return accountNumber;
    }

    return `${bankName} ${accountNumber}`;
  }, [
    bankTransferEnabled,
    bookingConfig.bankTransfer.accountNumber,
    bookingConfig.bankTransfer.bankName,
  ]);
  const requestGuideMessage = useMemo(() => {
    if (!bookingBackendReady) {
      return bookingConfig.backend.message || DEFAULT_BOOKING_BACKEND_UNAVAILABLE_MESSAGE;
    }

    if (bankTransferState === 'submitting' || isProcessing) {
      return '예약을 접수하고 있습니다. 잠시만 기다려 주세요.';
    }

    if (!bankTransferEnabled) {
      return bookingConfig.bankTransfer.unavailableMessage;
    }

    return '예약 접수 후 안내된 계좌로 상담비를 입금해 주시면 확인 후 예약 확정 안내를 보내드립니다.';
  }, [
    bookingBackendReady,
    bookingConfig.backend.message,
    bankTransferEnabled,
    bookingConfig.bankTransfer.unavailableMessage,
    bankTransferState,
    isProcessing,
  ]);

  const resetPaymentStatus = () => {
    setPaymentError(null);
    setBankTransferState('idle');
  };

  const isDateAvailable = (date: Date) => {
    const day = getDay(date);
    const dateKey = format(date, 'yyyy-MM-dd');

    if (day === 0 || day === 6) {
      return false;
    }
    if (!isAfter(date, today)) {
      return false;
    }
    if (isAfter(date, maxDate)) {
      return false;
    }
    if (getBlackoutReason(dateKey, blackoutReasonsByDate)) {
      return false;
    }
    return true;
  };

  const loadBookingConfig = async () => {
    setIsLoadingBookingConfig(true);
    setBookingConfigError(null);

    try {
      const response = await fetch('/api/booking/public-config');
      const result = await readApiResponse(response);

      if (!response.ok || result.success === false) {
        throw new Error(result.message || DEFAULT_BANK_TRANSFER_UNAVAILABLE_MESSAGE);
      }

      setBookingConfig({
        consultationPrice:
          typeof result.consultationPrice === 'number' ? result.consultationPrice : DEFAULT_CONSULTATION_PRICE,
        bankTransfer: {
          enabled: Boolean(result.bankTransfer?.enabled),
          bankName: result.bankTransfer?.bankName || null,
          accountNumber: result.bankTransfer?.accountNumber || null,
          accountHolder: result.bankTransfer?.accountHolder || null,
          notice: result.bankTransfer?.notice || DEFAULT_BANK_TRANSFER_NOTICE,
          unavailableMessage:
            result.bankTransfer?.unavailableMessage || DEFAULT_BANK_TRANSFER_UNAVAILABLE_MESSAGE,
        },
        backend: {
          ready: result.backend?.ready !== false,
          code: result.backend?.code || null,
          message: result.backend?.message || null,
          hint: result.backend?.hint || null,
        },
      });
    } catch (error) {
      setBookingConfig({
        consultationPrice: DEFAULT_CONSULTATION_PRICE,
        bankTransfer: {
          enabled: false,
          bankName: null,
          accountNumber: null,
          accountHolder: null,
          notice: null,
          unavailableMessage: DEFAULT_BANK_TRANSFER_UNAVAILABLE_MESSAGE,
        },
        backend: {
          ready: false,
          code: null,
          message: error instanceof Error ? error.message : DEFAULT_BOOKING_BACKEND_UNAVAILABLE_MESSAGE,
          hint: null,
        },
      });
      setBookingConfigError(
        error instanceof Error
          ? error.message
          : '입금 안내 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.',
      );
    } finally {
      setIsLoadingBookingConfig(false);
    }
  };

  const loadAvailability = async (monthKey: string) => {
    setIsLoadingAvailability(true);
    setAvailabilityError(null);

    try {
      const response = await fetch(`/api/booking/availability?month=${monthKey}`);
      const result = await readApiResponse(response);

      if (!response.ok || result.success === false) {
        throw new Error(buildAvailabilityErrorMessage(result, response));
      }

      setReservedSlotsByDate(result.bookedSlotsByDate || {});
      setBlackoutReasonsByDate(
        Object.fromEntries(
          (result.blackouts || []).map((blackout) => [blackout.date, blackout.reason || '휴무일로 예약이 어렵습니다.']),
        ),
      );
    } catch (error) {
      setReservedSlotsByDate({});
      setBlackoutReasonsByDate({});
      setAvailabilityError(error instanceof Error ? error.message : '예약 가능 일정을 불러오지 못했습니다.');
    } finally {
      setIsLoadingAvailability(false);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, () => undefined);

    if (!auth.currentUser) {
      signInAnonymously(auth).catch((error) => {
        if (error?.code !== 'auth/admin-restricted-operation') {
          console.warn('>>> [BOOKING_FLOW] Anonymous auth failed:', error);
        }
      });
    }

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    loadBookingConfig();
  }, []);

  useEffect(() => {
    if (isLoadingBookingConfig) {
      return;
    }

    if (!bookingBackendReady) {
      setReservedSlotsByDate({});
      setBlackoutReasonsByDate({});
      setIsLoadingAvailability(false);
      setAvailabilityError(bookingConfig.backend.message || DEFAULT_BOOKING_BACKEND_UNAVAILABLE_MESSAGE);
      return;
    }

    loadAvailability(currentMonthKey);
  }, [bookingBackendReady, bookingConfig.backend.message, currentMonthKey, isLoadingBookingConfig]);

  useEffect(() => {
    if (!selectedDate) {
      return;
    }

    if (selectedDateBlackoutReason) {
      if (selectedTime) {
        setSelectedTime(null);
      }
      setPaymentError(`선택하신 날짜는 예약이 어렵습니다. ${selectedDateBlackoutReason}`);
      setBankTransferState('error');
      return;
    }

    if (selectedTime && reservedSlotsForSelectedDate.includes(selectedTime)) {
      setSelectedTime(null);
      setPaymentError('선택한 시간은 방금 예약 마감되었습니다. 다른 시간을 선택해 주세요.');
      setBankTransferState('error');
    }
  }, [reservedSlotsForSelectedDate, selectedDate, selectedDateBlackoutReason, selectedTime]);

  const handleMonthChange = (direction: 'prev' | 'next') => {
    const nextMonth = startOfMonth(addMonths(currentMonth, direction === 'next' ? 1 : -1));
    if (isBefore(nextMonth, minMonth) || isAfter(nextMonth, maxMonth)) {
      return;
    }

    setCurrentMonth(nextMonth);
    setSelectedDate(null);
    setSelectedTime(null);
    resetPaymentStatus();
  };

  const handleDateSelect = (date: Date) => {
    if (!isDateAvailable(date)) {
      return;
    }

    setSelectedDate(date);
    setSelectedTime(null);
    resetPaymentStatus();
  };

  const handleTimeSelect = (time: string) => {
    if (!selectedDateKey || selectedDateBlackoutReason || reservedSlotsForSelectedDate.includes(time)) {
      return;
    }

    setSelectedTime(time);
    resetPaymentStatus();
  };

  const handleGoToPayment = () => {
    if (!selectedDate || !selectedTime) {
      setPaymentError('예약 날짜와 시간을 먼저 선택해 주세요.');
      setBankTransferState('error');
      return;
    }

    if (selectedDateBlackoutReason) {
      setPaymentError(`선택하신 날짜는 예약이 어렵습니다. ${selectedDateBlackoutReason}`);
      setBankTransferState('error');
      return;
    }

    if (isSelectedTimeReserved) {
      setPaymentError('선택한 시간은 이미 마감되었습니다. 다른 시간을 선택해 주세요.');
      setBankTransferState('error');
      return;
    }

    setStep('payment');
    resetPaymentStatus();
  };

  const validateInvoiceData = () => {
    if (invoiceType === 'cash' && !invoiceData.phone.trim()) {
      return '현금영수증 발행을 위해 휴대폰 번호를 입력해 주세요.';
    }

    if (
      invoiceType === 'tax' &&
      (!invoiceData.bizNumber.trim() || !invoiceData.bizName.trim() || !invoiceData.email.trim())
    ) {
      return '세금계산서 발행을 위해 사업자번호, 상호명, 이메일을 모두 입력해 주세요.';
    }

    return null;
  };

  const handleBankTransfer = async () => {
    if (!bookingBackendReady) {
      setPaymentError(bookingConfig.backend.message || DEFAULT_BOOKING_BACKEND_UNAVAILABLE_MESSAGE);
      setBankTransferState('error');
      return;
    }

    if (!selectedDate || !selectedTime) {
      setPaymentError('예약 날짜와 시간을 먼저 선택해 주세요.');
      setBankTransferState('error');
      return;
    }

    if (!bankTransferEnabled) {
      setPaymentError(bookingConfig.bankTransfer.unavailableMessage);
      setBankTransferState('error');
      return;
    }

    if (selectedDateBlackoutReason) {
      setPaymentError(`선택하신 날짜는 예약이 어렵습니다. ${selectedDateBlackoutReason}`);
      setBankTransferState('error');
      return;
    }

    if (isSelectedTimeReserved) {
      setPaymentError('선택한 시간은 이미 마감되었습니다. 다른 시간을 선택해 주세요.');
      setBankTransferState('error');
      return;
    }

    const invoiceValidationError = validateInvoiceData();
    if (invoiceValidationError) {
      setPaymentError(invoiceValidationError);
      setBankTransferState('error');
      return;
    }

    setIsProcessing(true);
    setBankTransferState('submitting');
    setPaymentError(null);

    try {
      const response = await fetch('/api/booking/bank-transfer', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          applicationId,
          date: format(selectedDate, 'yyyy-MM-dd'),
          time: selectedTime,
          amount: bookingConfig.consultationPrice,
          userEmail: auth.currentUser?.email || 'anonymous',
          userUid: auth.currentUser?.uid || 'anonymous',
          invoiceType,
          invoiceData:
            invoiceType === 'cash'
              ? { phone: invoiceData.phone.trim() }
              : invoiceType === 'tax'
                ? {
                    bizNumber: invoiceData.bizNumber.trim(),
                    bizName: invoiceData.bizName.trim(),
                    email: invoiceData.email.trim(),
                  }
                : null,
        }),
      });

      const result = await readApiResponse(response);
      if (!response.ok || result.success === false) {
        setPaymentError(buildBankTransferErrorMessage(result, response));
        setBankTransferState('error');

        if (result.error === 'BOOKING_CONFLICT' || result.error === 'BOOKING_BLACKOUT') {
          await loadAvailability(format(selectedDate, 'yyyy-MM'));
        }
        return;
      }

      setBankTransferState('success');
      setStep('success');
    } catch (error) {
      setPaymentError(error instanceof Error ? error.message : '예약 접수 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.');
      setBankTransferState('error');
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePayment = async () => {
    if (!bookingBackendReady) {
      setPaymentError(bookingConfig.backend.message || DEFAULT_BOOKING_BACKEND_UNAVAILABLE_MESSAGE);
      return;
    }

    if (!selectedDate || !selectedTime) {
      setPaymentError('예약 날짜와 시간을 먼저 선택해 주세요.');
      return;
    }

    if (!TOSS_CLIENT_KEY) {
      setPaymentError('현재는 무통장입금 예약만 이용하실 수 있습니다.');
      return;
    }

    setIsProcessing(true);
    setPaymentError(null);

    try {
      const response = await fetch('/api/booking/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          applicationId,
          date: format(selectedDate, 'yyyy-MM-dd'),
          time: selectedTime,
          amount: bookingConfig.consultationPrice,
          userEmail: auth.currentUser?.email || 'anonymous',
          userUid: auth.currentUser?.uid || 'anonymous',
        }),
      });

      const result = await readApiResponse(response);
      if (!response.ok || !result.orderId) {
        setPaymentError(buildBankTransferErrorMessage(result, response));
        return;
      }

      const tossPayments = await loadTossPayments(TOSS_CLIENT_KEY);
      const payment = tossPayments.payment({
        customerKey: auth.currentUser?.uid || applicationId,
      });

      await payment.requestPayment({
        method: 'CARD',
        amount: {
          currency: 'KRW',
          value: bookingConfig.consultationPrice,
        },
        orderId: result.orderId,
        orderName: 'FactoryFit 상담 예약',
        successUrl: `${window.location.origin}/payment/success`,
        failUrl: `${window.location.origin}/payment/fail`,
        customerEmail: auth.currentUser?.email || undefined,
        customerName: 'FactoryFit 고객',
      });
    } catch (error) {
      setPaymentError(error instanceof Error ? error.message : '결제 요청에 실패했습니다.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-8">
      {step === 'schedule' && (
        <section className="space-y-6">
          <div className="space-y-3 text-center">
            <p className="text-[11px] font-headline font-black uppercase tracking-[0.18em] text-primary-container">
              Reservation
            </p>
            <h3 className="text-3xl font-headline font-black tracking-tight">상담 일정 선택</h3>
            <p className="mx-auto max-w-2xl text-sm leading-relaxed text-secondary">
              예약 가능한 날짜와 시간을 선택해 주세요. 이미 마감된 시간과 휴무일은 자동으로 선택할 수 없게 표시됩니다.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
            <div className="border border-surface-container-highest bg-surface-container p-6">
              <div className="mb-6 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => handleMonthChange('prev')}
                  disabled={isBefore(startOfMonth(addMonths(currentMonth, -1)), minMonth)}
                  className="inline-flex h-11 w-11 items-center justify-center border border-outline-variant/20 transition hover:bg-surface-bright disabled:opacity-40"
                  aria-label="이전 달"
                >
                  <ChevronLeft size={18} />
                </button>

                <div className="text-center">
                  <p className="text-[11px] font-headline font-black uppercase tracking-[0.18em] text-secondary">
                    Select Date
                  </p>
                  <p className="mt-1 text-xl font-headline font-black">{format(currentMonth, 'yyyy년 M월')}</p>
                </div>

                <button
                  type="button"
                  onClick={() => handleMonthChange('next')}
                  disabled={isAfter(startOfMonth(addMonths(currentMonth, 1)), maxMonth)}
                  className="inline-flex h-11 w-11 items-center justify-center border border-outline-variant/20 transition hover:bg-surface-bright disabled:opacity-40"
                  aria-label="다음 달"
                >
                  <ChevronRight size={18} />
                </button>
              </div>

              {(isLoadingAvailability || isLoadingBookingConfig) && (
                <div className="mb-4 flex items-center gap-2 border border-outline-variant/20 bg-surface-container-high px-4 py-3 text-sm text-secondary">
                  <Loader2 size={16} className="animate-spin text-primary-container" />
                  예약 가능 정보를 불러오고 있습니다.
                </div>
              )}

              {availabilityError && (
                <div className="mb-4 border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
                  {availabilityError}
                </div>
              )}

              <div className="mb-3 grid grid-cols-7 gap-2 text-center text-[11px] font-bold text-secondary">
                {DAY_LABELS.map((day) => (
                  <div key={day}>{day}</div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-2">
                {blanks.map((_, index) => (
                  <div key={`blank-${index}`} className="aspect-square" />
                ))}

                {calendarDays.map((date) => {
                  const dateKey = format(date, 'yyyy-MM-dd');
                  const blackoutReason = getBlackoutReason(dateKey, blackoutReasonsByDate);
                  const isDisabled = !isDateAvailable(date);
                  const isSelected = selectedDateKey === dateKey;
                  const label = blackoutReason ? '휴무' : isDisabled ? '선택 불가' : '예약 가능';

                  return (
                    <button
                      key={dateKey}
                      type="button"
                      onClick={() => handleDateSelect(date)}
                      disabled={isDisabled}
                      className={[
                        'aspect-square border px-1 py-2 text-center transition',
                        isSelected
                          ? 'border-primary-container bg-primary-container text-on-primary-fixed'
                          : blackoutReason
                            ? 'border-amber-500/30 bg-amber-500/10 text-amber-100'
                            : isDisabled
                              ? 'border-outline-variant/10 bg-surface-container-low text-outline-variant'
                              : 'border-outline-variant/20 bg-surface-container text-on-surface hover:border-primary-container hover:bg-surface-bright',
                      ].join(' ')}
                    >
                      <div className="text-sm font-bold">{format(date, 'd')}</div>
                      <div className="mt-1 text-[10px] font-semibold">{label}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4 border border-surface-container-highest bg-surface-container p-6">
              <div className="flex items-center gap-3">
                <Clock size={18} className="text-primary-container" />
                <div>
                  <p className="text-[11px] font-headline font-black uppercase tracking-[0.18em] text-secondary">
                    Select Time
                  </p>
                  <p className="mt-1 text-lg font-headline font-black">
                    {selectedDate ? format(selectedDate, 'M월 d일') : '날짜를 먼저 선택해 주세요.'}
                  </p>
                </div>
              </div>

              {selectedDateBlackoutReason ? (
                <div className="border border-amber-500/30 bg-amber-500/10 px-4 py-4 text-sm text-amber-100">
                  {selectedDateBlackoutReason}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {timeSlots.map((time) => {
                    const isReserved = reservedSlotsForSelectedDate.includes(time);
                    const isSelected = selectedTime === time;

                    return (
                      <button
                        key={time}
                        type="button"
                        onClick={() => handleTimeSelect(time)}
                        disabled={!selectedDate || isReserved || isLoadingAvailability}
                        className={[
                          'min-h-[72px] border px-3 py-3 text-left transition',
                          isSelected
                            ? 'border-primary-container bg-primary-container text-on-primary-fixed'
                            : isReserved
                              ? 'cursor-not-allowed border-red-500/30 bg-red-500/10 text-red-300'
                              : !selectedDate
                                ? 'cursor-not-allowed border-outline-variant/10 bg-surface-container-low text-outline-variant'
                                : 'border-outline-variant/20 bg-surface-container text-on-surface hover:border-primary-container hover:bg-surface-bright',
                        ].join(' ')}
                      >
                        <div className="text-sm font-bold">{time}</div>
                        <div className="mt-1 text-[10px] font-semibold">{isReserved ? '예약 마감' : '선택 가능'}</div>
                      </button>
                    );
                  })}
                </div>
              )}

              {paymentError && (
                <div className="flex items-start justify-between gap-3 border border-red-500/30 bg-red-500/10 px-4 py-4 text-sm text-red-300">
                  <p>{paymentError}</p>
                  <button
                    type="button"
                    onClick={() => setPaymentError(null)}
                    className="shrink-0 text-red-200 transition hover:text-white"
                    aria-label="오류 닫기"
                  >
                    <X size={16} />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={handleGoToPayment}
                disabled={!selectedDate || !selectedTime || !!selectedDateBlackoutReason || isSelectedTimeReserved}
                className="w-full bg-primary-container px-6 py-4 text-sm font-headline font-black uppercase tracking-[0.15em] text-on-primary-fixed transition hover:bg-primary disabled:opacity-50"
              >
                예약 정보 확인하기
              </button>
            </div>
          </div>
        </section>
      )}

      {step === 'payment' && (
        <section className="space-y-6">
          <div className="space-y-3 text-center">
            <p className="text-[11px] font-headline font-black uppercase tracking-[0.18em] text-primary-container">
              Payment
            </p>
            <h3 className="text-3xl font-headline font-black tracking-tight">예약 내용 확인</h3>
            <p className="mx-auto max-w-2xl text-sm leading-relaxed text-secondary">
              예약 일정과 입금 정보를 확인해 주세요. 예약 접수 후 안내된 계좌로 상담비를 입금해 주시면 확인 후 예약 확정 안내를 보내드립니다.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
            <div className="space-y-4 border border-surface-container-highest bg-surface-container p-6">
              <div className="flex items-center gap-3">
                <CalendarDays size={18} className="text-primary-container" />
                <div>
                  <p className="text-[11px] font-headline font-black uppercase tracking-[0.18em] text-secondary">
                    예약 정보
                  </p>
                  <p className="mt-1 text-lg font-headline font-black">{scheduleSummary}</p>
                </div>
              </div>
              <div className="space-y-3 border border-outline-variant/20 bg-surface-container-high px-4 py-4 text-sm text-on-surface">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-secondary">상담비</span>
                  <strong>{formatCurrency(bookingConfig.consultationPrice)}</strong>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-secondary">결제 방식</span>
                  <strong>무통장입금</strong>
                </div>
              </div>

              <div className="space-y-3 border border-primary-container/20 bg-primary-container/10 px-4 py-4 text-sm">
                <div className="flex items-center gap-2 text-primary-container">
                  <ShieldCheck size={16} />
                  <p className="font-bold">입금 계좌 안내</p>
                </div>

                {bankTransferEnabled && accountSummary ? (
                  <>
                    <p className="text-lg font-black text-on-surface">{accountSummary}</p>
                    <p className="text-sm text-on-surface">예금주 {bookingConfig.bankTransfer.accountHolder}</p>
                    <p className="text-xs text-secondary">
                      {bookingConfig.bankTransfer.notice || DEFAULT_BANK_TRANSFER_NOTICE}
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-amber-100">
                    {bookingConfigError || bookingConfig.bankTransfer.unavailableMessage}
                  </p>
                )}
              </div>

              <div className="space-y-2 rounded-sm border border-outline-variant/20 bg-surface-container-high px-4 py-4 text-sm text-secondary">
                <p>1. 아래 버튼으로 예약을 먼저 접수해 주세요.</p>
                <p>2. 예약 접수 후 안내된 계좌로 상담비를 입금해 주시면 확인 후 순차적으로 안내드립니다.</p>
              </div>
            </div>

            <div className="space-y-6 border border-surface-container-highest bg-surface-container p-6">
              <div>
                <div className="flex items-center gap-2">
                  <Receipt size={18} className="text-primary-container" />
                  <p className="text-[11px] font-headline font-black uppercase tracking-[0.18em] text-secondary">
                    증빙 발행
                  </p>
                </div>
                <h4 className="mt-2 text-xl font-headline font-black">필요한 경우에만 선택해 주세요.</h4>
                <p className="mt-2 text-sm text-secondary">
                  현금영수증 또는 세금계산서가 필요하시면 아래 항목을 선택해 주세요.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  ['none', '선택 안 함'],
                  ['cash', '현금영수증'],
                  ['tax', '세금계산서'],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setInvoiceType(value as 'none' | 'cash' | 'tax');
                      resetPaymentStatus();
                    }}
                    className={[
                      'border px-4 py-3 text-sm font-bold transition',
                      invoiceType === value
                        ? 'border-primary-container bg-primary-container text-on-primary-fixed'
                        : 'border-outline-variant/20 bg-surface-container-high text-on-surface hover:border-primary-container',
                    ].join(' ')}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {invoiceType === 'cash' && (
                <div className="space-y-2">
                  <label htmlFor="cash-receipt-phone" className="text-xs font-bold text-secondary">
                    휴대폰 번호
                  </label>
                  <input
                    id="cash-receipt-phone"
                    type="text"
                    value={invoiceData.phone}
                    onChange={(event) => setInvoiceData((prev) => ({ ...prev, phone: event.target.value }))}
                    placeholder="01012345678"
                    className="w-full border border-outline-variant/20 bg-surface-container-high px-4 py-3 text-sm text-on-surface placeholder:text-outline-variant focus:border-primary-container focus:outline-none"
                  />
                </div>
              )}

              {invoiceType === 'tax' && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2 sm:col-span-2">
                    <label htmlFor="tax-biz-number" className="text-xs font-bold text-secondary">
                      사업자번호
                    </label>
                    <input
                      id="tax-biz-number"
                      type="text"
                      value={invoiceData.bizNumber}
                      onChange={(event) => setInvoiceData((prev) => ({ ...prev, bizNumber: event.target.value }))}
                      className="w-full border border-outline-variant/20 bg-surface-container-high px-4 py-3 text-sm text-on-surface focus:border-primary-container focus:outline-none"
                    />
                  </div>
                  <div className="space-y-2">
                    <label htmlFor="tax-biz-name" className="text-xs font-bold text-secondary">
                      상호명
                    </label>
                    <input
                      id="tax-biz-name"
                      type="text"
                      value={invoiceData.bizName}
                      onChange={(event) => setInvoiceData((prev) => ({ ...prev, bizName: event.target.value }))}
                      className="w-full border border-outline-variant/20 bg-surface-container-high px-4 py-3 text-sm text-on-surface focus:border-primary-container focus:outline-none"
                    />
                  </div>
                  <div className="space-y-2">
                    <label htmlFor="tax-email" className="text-xs font-bold text-secondary">
                      이메일
                    </label>
                    <input
                      id="tax-email"
                      type="email"
                      value={invoiceData.email}
                      onChange={(event) => setInvoiceData((prev) => ({ ...prev, email: event.target.value }))}
                      className="w-full border border-outline-variant/20 bg-surface-container-high px-4 py-3 text-sm text-on-surface focus:border-primary-container focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="border border-outline-variant/20 bg-surface-container-high px-4 py-4 text-sm text-secondary">
                {requestGuideMessage}
              </div>

              {paymentError && (
                <div className="flex items-start justify-between gap-3 border border-red-500/30 bg-red-500/10 px-4 py-4 text-sm text-red-300">
                  <p>{paymentError}</p>
                  <button
                    type="button"
                    onClick={() => setPaymentError(null)}
                    className="shrink-0 text-red-200 transition hover:text-white"
                    aria-label="오류 닫기"
                  >
                    <X size={16} />
                  </button>
                </div>
              )}

              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    setStep('schedule');
                    resetPaymentStatus();
                  }}
                  className="flex-1 border border-outline-variant/20 px-6 py-4 text-sm font-headline font-black uppercase tracking-[0.15em] text-on-surface transition hover:bg-surface-bright"
                >
                  일정 다시 선택
                </button>
                <button
                  type="button"
                  onClick={handleBankTransfer}
                  disabled={
                    isProcessing ||
                    !selectedDate ||
                    !selectedTime ||
                    !!selectedDateBlackoutReason ||
                    isSelectedTimeReserved ||
                    !bookingBackendReady ||
                    !bankTransferEnabled
                  }
                  className="flex-1 bg-primary-container px-6 py-4 text-sm font-headline font-black uppercase tracking-[0.15em] text-on-primary-fixed transition hover:bg-primary disabled:opacity-50"
                >
                  {isProcessing ? '예약 접수 중...' : '예약 접수하기'}
                </button>
              </div>

              <button type="button" onClick={handlePayment} className="hidden" aria-hidden="true" tabIndex={-1} />
            </div>
          </div>
        </section>
      )}

      {step === 'success' && (
        <section className="border border-surface-container-highest bg-surface-container p-8 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-primary-container/10">
            <CheckCircle2 size={42} className="text-primary-container" />
          </div>

          <div className="mx-auto mt-6 max-w-2xl space-y-3">
            <p className="text-[11px] font-headline font-black uppercase tracking-[0.18em] text-primary-container">
              Reservation Complete
            </p>
            <h3 className="text-3xl font-headline font-black tracking-tight">예약 접수가 완료되었습니다</h3>
            <p className="text-sm leading-relaxed text-secondary md:text-base">
              아래 안내에 따라 상담비를 입금해 주시면 확인 후 예약 확정 안내를 보내드리겠습니다.
            </p>
          </div>

          <div className="mx-auto mt-8 grid max-w-3xl gap-4 text-left md:grid-cols-2">
            <div className="border border-outline-variant/20 bg-surface-container-high px-5 py-5">
              <p className="text-xs font-black uppercase tracking-[0.15em] text-secondary">예약 일정</p>
              <p className="mt-2 text-lg font-headline font-black text-on-surface">{scheduleSummary}</p>
              <p className="mt-4 text-xs font-black uppercase tracking-[0.15em] text-secondary">상담비</p>
              <p className="mt-2 text-lg font-headline font-black text-on-surface">
                {formatCurrency(bookingConfig.consultationPrice)}
              </p>
            </div>

            <div className="border border-primary-container/20 bg-primary-container/10 px-5 py-5">
              <p className="text-xs font-black uppercase tracking-[0.15em] text-primary-container">입금 안내</p>
              {bankTransferEnabled && accountSummary ? (
                <>
                  <p className="mt-2 text-lg font-headline font-black text-on-surface">{accountSummary}</p>
                  <p className="mt-2 text-sm text-on-surface">예금주 {bookingConfig.bankTransfer.accountHolder}</p>
                  <p className="mt-3 text-sm leading-relaxed text-secondary">
                    {bookingConfig.bankTransfer.notice || DEFAULT_BANK_TRANSFER_NOTICE}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm leading-relaxed text-amber-100">
                  {bookingConfigError || bookingConfig.bankTransfer.unavailableMessage}
                </p>
              )}
            </div>
          </div>

          <div className="mx-auto mt-6 max-w-3xl border border-outline-variant/20 bg-surface-container-high px-5 py-4 text-left text-sm text-secondary">
            <p>예약 접수는 완료된 상태이며, 입금 확인 후 확정 안내를 순차적으로 보내드립니다.</p>
          </div>

          <div className="mt-8">
            <button
              type="button"
              onClick={onComplete}
              className="bg-primary-container px-8 py-4 text-sm font-headline font-black uppercase tracking-[0.15em] text-on-primary-fixed transition hover:bg-primary"
            >
              홈으로 돌아가기
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
