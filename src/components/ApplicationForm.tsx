import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { db, storage, auth as firebaseAuth, firebaseConfig } from '../firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { notifyApplicationSubmitted } from '../utils/statusUpdater';
import SEO from './SEO';

const questions = [
  {
    id: 'q1',
    title: '1. 현재 판매 중인 채널이 있나요?',
    options: [
      { label: '판매 채널 1개 이상 (자사몰, 스마트스토어 등)', score: 8 },
      { label: '아직 없음', score: 4 },
    ],
  },
  {
    id: 'q2',
    title: '2. 제품 개발의 성격이 무엇인가요?',
    options: [
      { label: '기성품 소폭 변형', score: 8 },
      { label: '중간 수준 수정', score: 6 },
      { label: '신규 개발', score: 4 },
      { label: '잘 모르겠음', score: 1 },
    ],
  },
  {
    id: 'q3',
    title: '3. 참고 자료(이미지/링크)가 준비되어 있나요?',
    options: [
      { label: '이미지+링크 모두', score: 15 },
      { label: '둘 중 하나', score: 10 },
      { label: '말로만 설명 가능', score: 3 },
      { label: '없음', score: 0 },
    ],
  },
  {
    id: 'q4',
    title: '4. 제품 사양(Spec)이 명확한가요?',
    options: [
      { label: '명확함', score: 10 },
      { label: '대략적 방향만 있음', score: 7 },
      { label: '아이디어만 있음', score: 3 },
      { label: '잘 모르겠음', score: 1 },
    ],
  },
  {
    id: 'q5',
    title: '5. 주요 판매 채널을 선택하셨나요?',
    options: [
      { label: '판매 채널 선택 완료', score: 7 },
      { label: '아직 미정', score: 2 },
    ],
  },
  {
    id: 'q6',
    title: '6. 목표 판매가(Target Price)를 설정하셨나요?',
    options: [
      { label: '20만원 이상', score: 8 },
      { label: '10만원 ~ 20만원', score: 8 },
      { label: '5만원 ~ 10만원', score: 8 },
      { label: '3만원 미만', score: 8 },
      { label: '아직 미정', score: 2 },
    ],
  },
  {
    id: 'q7',
    title: '7. 예상 초도 수량(MOQ)은 어느 정도인가요?',
    options: [
      { label: '1,000개 이상', score: 9 },
      { label: '500~1,000개', score: 10 },
      { label: '100~500개', score: 8 },
      { label: '100개 미만', score: 2 },
      { label: '아직 미정', score: 2 },
    ],
  },
  {
    id: 'q8',
    title: '8. 현재 프로젝트 진행 단계는?',
    options: [
      { label: '바로 진행 가능', score: 15 },
      { label: '상담 후 결정', score: 10 },
      { label: '가능성만 확인', score: 5 },
      { label: '아이디어 탐색', score: 1 },
    ],
  },
  {
    id: 'q9',
    title: '9. 초도 생산 예산(Budget)은 어느 정도인가요?',
    options: [
      { label: '1,000만원 ~ 3,000만원', score: 8 },
      { label: '500만원 ~ 1,000만원', score: 8 },
      { label: '100만원 ~ 500만원', score: 8 },
      { label: '아직 미정', score: 2 },
    ],
  },
  {
    id: 'q10',
    title: '10. 개발 비용(Development Fee) 예산은?',
    options: [
      { label: '1,000만원 이상', score: 8 },
      { label: '300만원 ~ 1,000만원', score: 8 },
      { label: '30만원 ~ 300만원', score: 8 },
      { label: '아직 미정', score: 2 },
    ],
  },
];

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: firebaseAuth.currentUser?.uid,
      email: firebaseAuth.currentUser?.email,
      emailVerified: firebaseAuth.currentUser?.emailVerified,
      isAnonymous: firebaseAuth.currentUser?.isAnonymous,
      tenantId: firebaseAuth.currentUser?.tenantId,
      providerInfo: firebaseAuth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Removed direct JSON import to use resolved config from src/firebase.ts

export default function ApplicationForm() {
  const navigate = useNavigate();
  const location = useLocation();
  const prefillData = location.state?.prefillData;

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authStatus, setAuthStatus] = useState<'loading' | 'anonymous' | 'signed-in' | 'signed-out'>('loading');
  const [debugInfo, setDebugInfo] = useState({
    lastStep: 'IDLE',
    storage: 'IDLE',
    firestore: 'IDLE',
    route: 'IDLE'
  });

  // Diagnostic Log on Mount
  useEffect(() => {
    console.log('BUILD_MARKER: STORAGE_ROUTE_DEBUG_V1');
    console.log('>>> [DIAGNOSTIC] FIREBASE_PROJECT_ID:', firebaseConfig.projectId);
    console.log('>>> [DIAGNOSTIC] FIREBASE_AUTH_DOMAIN:', firebaseConfig.authDomain);
    console.log('>>> [DIAGNOSTIC] FIREBASE_STORAGE_BUCKET:', firebaseConfig.storageBucket);
    console.log('>>> [DIAGNOSTIC] FIREBASE_APP_ID:', firebaseConfig.appId);
    console.log('>>> [DIAGNOSTIC] CURRENT_ORIGIN:', window.location.origin);
    console.log('>>> [DIAGNOSTIC] CURRENT_HOSTNAME:', window.location.hostname);
    console.log('>>> [DIAGNOSTIC] HAS_DB_INSTANCE:', !!db);
    console.log('>>> [DIAGNOSTIC] HAS_STORAGE_INSTANCE:', !!storage);
  }, []);
  const [formData, setFormData] = useState({
    name: prefillData?.name || '',
    company: prefillData?.company || '',
    contact: prefillData?.contact || '',
    email: prefillData?.email || '',
    productName: prefillData?.productName || '',
    description: prefillData?.description || '',
    targetPrice: prefillData?.targetPrice || '',
    moq: prefillData?.moq || '',
    referenceUrl: prefillData?.referenceUrl || '',
  });
  const [referenceFile, setReferenceFile] = useState<File | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({}); // Stores option index, not score

  useEffect(() => {
    // Ensure user is authenticated (at least anonymously) for storage uploads
    const unsubscribe = onAuthStateChanged(firebaseAuth, (user) => {
      if (!user) {
        setAuthStatus('signed-out');
        console.log('>>> [AUTH] State: signed-out, attempting anonymous sign-in');
        signInAnonymously(firebaseAuth).then(() => {
          console.log('>>> [AUTH] Anonymous sign-in successful');
        }).catch(err => {
          console.error('>>> [AUTH] Anonymous sign-in failed:', err.code, err.message);
          if (err.code === 'auth/admin-restricted-operation') {
            console.warn('>>> [AUTH] Anonymous Auth is disabled in Firebase Console.');
          }
        });
      } else {
        const status = user.isAnonymous ? 'anonymous' : 'signed-in';
        setAuthStatus(status);
        console.log('>>> [AUTH] State:', status);
        console.log('>>> [AUTH] UID:', user.uid.substring(0, 8) + '...');
        console.log('>>> [AUTH] PROVIDERS:', user.providerData.map(p => p.providerId));
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (prefillData) {
      setFormData({
        name: prefillData.name || '',
        company: prefillData.company || '',
        contact: prefillData.contact || '',
        email: prefillData.email || '',
        productName: prefillData.productName || '',
        description: prefillData.description || '',
        targetPrice: prefillData.targetPrice || '',
        moq: prefillData.moq || '',
        referenceUrl: prefillData.referenceUrl || '',
      });
      
      // If prefillData.answers contains scores, we try to map them to indices
      // This is a best-effort mapping since multiple options can have the same score
      if (prefillData.answers) {
        const mappedAnswers: Record<string, number> = {};
        Object.entries(prefillData.answers).forEach(([qId, score]) => {
          const question = questions.find(q => q.id === qId);
          if (question) {
            const idx = question.options.findIndex(opt => opt.score === score);
            if (idx !== -1) mappedAnswers[qId] = idx;
          }
        });
        setAnswers(mappedAnswers);
      }
    }
  }, [prefillData]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const extension = file.name.split('.').pop()?.toLowerCase() || '';
      console.log('>>> [FILE] SELECTED');
      console.log('>>> [FILE] NAME:', file.name.length > 30 ? file.name.substring(0, 30) + '...' : file.name);
      console.log('>>> [FILE] TYPE:', file.type || 'UNKNOWN');
      console.log('>>> [FILE] SIZE:', `${file.size} bytes (${(file.size / (1024 * 1024)).toFixed(2)} MB)`);
      console.log('>>> [FILE] EXTENSION:', extension);
      setReferenceFile(file);
    }
  };

  const handleRadioChange = (questionId: string, index: number) => {
    setAnswers(prev => {
      const newAnswers = { ...prev, [questionId]: index };
      return newAnswers;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log('>>> [SUBMIT] CLICK');
    console.log('>>> [SUBMIT] HANDLER_ENTER');
    
    setIsSubmitting(true);
    setDebugInfo(prev => ({ ...prev, lastStep: 'SUBMIT_START' }));
    
    try {
      console.log('>>> [SUBMIT] FORM_STATE_SNAPSHOT:', {
        formData: { ...formData, email: '***', contact: '***' },
        hasFile: !!referenceFile,
        answersCount: Object.keys(answers).length
      });

      console.log('>>> [SUBMIT] VALIDATION_START');
      // Basic validation check
      if (!formData.name || !formData.email || !formData.productName) {
        console.warn('>>> [SUBMIT] VALIDATION_FAIL: Missing required fields');
        alert('필수 입력 항목(성함, 이메일, 제품명)을 모두 입력해주세요.');
        setIsSubmitting(false);
        return;
      }
      
      // Email regex check (matching firestore rules)
      const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
      if (!emailRegex.test(formData.email)) {
        console.warn('>>> [SUBMIT] VALIDATION_FAIL: Invalid email format', formData.email);
        alert('올바른 이메일 형식을 입력해주세요. (예: example@factoryfit.com)');
        setIsSubmitting(false);
        return;
      }

      if (formData.name.length >= 100) {
        console.warn('>>> [SUBMIT] VALIDATION_FAIL: Name too long');
        alert('성함은 100자 이내로 입력해주세요.');
        setIsSubmitting(false);
        return;
      }

      if (formData.productName.length >= 200) {
        console.warn('>>> [SUBMIT] VALIDATION_FAIL: Product name too long');
        alert('제품명은 200자 이내로 입력해주세요.');
        setIsSubmitting(false);
        return;
      }

      console.log('>>> [SUBMIT] VALIDATION_PASS');

      // 1. Auth Check
      console.log('>>> [SUBMIT] AUTH_START');
      let currentUser = firebaseAuth.currentUser;
      if (!currentUser) {
        console.log('>>> [SUBMIT] No user found, attempting anonymous sign-in');
        try {
          const result = await signInAnonymously(firebaseAuth);
          currentUser = result.user;
          console.log('>>> [SUBMIT] AUTH_SUCCESS:', currentUser.uid.substring(0, 8) + '...');
        } catch (authError: any) {
          console.warn('>>> [SUBMIT] AUTH_FAIL_CONTINUE:', authError.code, authError.message);
          console.log('>>> [SUBMIT] Continuing with unauthenticated submission');
        }
      } else {
        console.log('>>> [SUBMIT] AUTH_SUCCESS (Already logged in):', currentUser.uid.substring(0, 8) + '...');
      }

      // 2. Calculate Score and prepare answers for DB
      const answersForDb: Record<string, number> = {};
      let totalScore = 0;
      
      questions.forEach(q => {
        const selectedIdx = answers[q.id];
        if (selectedIdx !== undefined) {
          const score = q.options[selectedIdx].score;
          answersForDb[q.id] = score;
          totalScore += score;
        }
      });

      // Determine Status
      let status = '상담 진행';
      if (totalScore >= 70) {
        status = '상담 진행';
      } else if (totalScore >= 45) {
        status = '보완 요청';
      } else {
        status = '미진행';
      }

      // 3. Handle File Upload if exists
      let uploadedFileName = null;
      let uploadedFileUrl = null;
      
      if (referenceFile) {
        console.log('>>> [SUBMIT] FILE_CHECK_START');
        const fileSizeMB = (referenceFile.size / (1024 * 1024)).toFixed(2);
        console.log(`>>> [FILE] NAME: ${referenceFile.name}`);
        console.log(`>>> [FILE] TYPE: ${referenceFile.type || 'UNKNOWN'}`);
        console.log(`>>> [FILE] SIZE: ${referenceFile.size} bytes (${fileSizeMB} MB)`);

        // 1. Check file size (max 5MB)
        if (referenceFile.size > 5 * 1024 * 1024) {
          console.warn('>>> [SUBMIT] FILE_CHECK_FAIL: Size limit exceeded');
          alert(`첨부 파일(${referenceFile.name})은 5MB 이하만 업로드할 수 있습니다. (현재: ${fileSizeMB} MB)`);
          setIsSubmitting(false);
          return;
        }

        // 2. Check file type (MIME + Extension fallback)
        const allowedMimeTypes = [
          'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
          'application/pdf', 'application/zip', 'application/x-zip-compressed'
        ];
        const allowedExtensions = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'pdf', 'zip'];
        
        const extension = referenceFile.name.split('.').pop()?.toLowerCase() || '';
        const isMimeAllowed = allowedMimeTypes.includes(referenceFile.type);
        const isExtAllowed = allowedExtensions.includes(extension);

        console.log('>>> [FILE] MIME_ALLOWED:', isMimeAllowed);
        console.log('>>> [FILE] EXT_ALLOWED:', isExtAllowed);

        if (!isMimeAllowed && !isExtAllowed) {
          console.warn('>>> [SUBMIT] FILE_CHECK_FAIL: Invalid file type', {
            type: referenceFile.type,
            ext: extension
          });
          console.log('>>> [FILE] VALIDATION_FAIL_REASON: Unsupported format');
          alert('지원하지 않는 파일 형식입니다. (JPG, PNG, WEBP, HEIC, PDF, ZIP만 가능)');
          setIsSubmitting(false);
          return;
        }

        console.log('>>> [FILE] VALIDATION_PASS');
        console.log('>>> [SUBMIT] FILE_CHECK_PASS');

        try {
          console.log('>>> [STORAGE] START');
          console.log('>>> [STORAGE] BUCKET:', firebaseConfig.storageBucket);
          console.log('>>> [STORAGE] PATH: references/');
          console.log('>>> [STORAGE] FILE_NAME:', referenceFile.name);
          console.log('>>> [STORAGE] FILE_TYPE:', referenceFile.type);
          console.log('>>> [STORAGE] FILE_SIZE:', referenceFile.size);
          
          setDebugInfo(prev => ({ ...prev, lastStep: 'STORAGE_START', storage: 'UPLOADING' }));
          
          // Ensure auth is ready
          if (!firebaseAuth.currentUser) {
            console.log('>>> [STORAGE] AUTH_NOT_READY, attempting anonymous sign-in...');
            try {
              await signInAnonymously(firebaseAuth);
              console.log('>>> [STORAGE] AUTH_SUCCESS:', firebaseAuth.currentUser?.uid);
            } catch (authErr) {
              console.error('>>> [STORAGE] AUTH_FAILED:', authErr);
            }
          }

          // Security: Sanitize filename
          const safeName = `${Date.now()}_${referenceFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
          const fileRef = ref(storage, `references/${safeName}`);
          
          // Explicitly set metadata to satisfy security rules
          const metadata = {
            contentType: referenceFile.type || 'application/octet-stream'
          };
          
          const uploadResult = await uploadBytes(fileRef, referenceFile, metadata);
          console.log('>>> [STORAGE] UPLOAD_SUCCESS');
          
          uploadedFileUrl = await getDownloadURL(uploadResult.ref);
          uploadedFileName = referenceFile.name;
          console.log('>>> [STORAGE] DOWNLOAD_URL_SUCCESS:', uploadedFileUrl.substring(0, 50) + '...');
          setDebugInfo(prev => ({ ...prev, lastStep: 'STORAGE_SUCCESS', storage: 'SUCCESS' }));
        } catch (uploadError: any) {
          console.error('>>> [STORAGE] FAIL_CODE:', uploadError.code);
          console.error('>>> [STORAGE] FAIL_MESSAGE:', uploadError.message);
          console.log('>>> [STORAGE] FAIL_CONTINUE_TO_FIRESTORE');
          setDebugInfo(prev => ({ ...prev, lastStep: 'STORAGE_FAIL', storage: `FAIL: ${uploadError.code}` }));
          alert(`첨부 파일 업로드 중 권한 문제가 발생했습니다 (${uploadError.code}). 파일 없이 신청서 저장을 계속합니다.`);
        }
      }

      // 4. Save to Firestore
      const datePrefix = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const randomSuffix = Math.random().toString(36).substring(2, 8).toUpperCase();
      const applicationId = `FF-${datePrefix}-${randomSuffix}`;
      
      const rawApplicationData = {
        id: applicationId,
        ...formData,
        referenceFileName: uploadedFileName,
        referenceFileUrl: uploadedFileUrl,
        answers: answersForDb,
        totalScore,
        status,
        date: new Date().toLocaleString(),
        createdAt: serverTimestamp(),
      };

      // Sanitize: remove undefined values
      const applicationData = Object.fromEntries(
        Object.entries(rawApplicationData).filter(([_, v]) => v !== undefined)
      );

      console.log('>>> [SUBMIT] SANITIZED_DATA_PREVIEW:', {
        originalKeys: Object.keys(rawApplicationData),
        sanitizedKeys: Object.keys(applicationData),
        removedKeys: Object.keys(rawApplicationData).filter(k => !(k in applicationData))
      });

      console.log('>>> [FIRESTORE] SAVE_START');
      setDebugInfo(prev => ({ ...prev, lastStep: 'FIRESTORE_START', firestore: 'SAVING' }));

      let docRef;
      try {
        docRef = await addDoc(collection(db, 'applications'), applicationData);
        console.log('>>> [FIRESTORE] SAVE_SUCCESS');
        console.log('>>> [FIRESTORE] DOC_ID:', docRef.id);
        setDebugInfo(prev => ({ ...prev, lastStep: 'FIRESTORE_SUCCESS', firestore: 'SAVED' }));
      } catch (saveError: any) {
        console.error('>>> [FIRESTORE] SAVE_FAIL_CODE:', saveError.code);
        console.error('>>> [FIRESTORE] SAVE_FAIL_MESSAGE:', saveError.message);
        setDebugInfo(prev => ({ ...prev, lastStep: 'FIRESTORE_FAIL', firestore: `FAIL: ${saveError.code}` }));
        handleFirestoreError(saveError, OperationType.WRITE, 'applications');
        return; 
      }

      // 5. Send notification email via Server API (Non-blocking)
      console.log('>>> [SUBMIT] NOTIFY_START');
      fetch('/api/application/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicationId: applicationData.id,
          formData: {
            ...formData,
            email: formData.email,
            contact: formData.contact
          },
          totalScore,
          status,
          firestoreId: docRef.id,
          referenceFileName: uploadedFileName,
          referenceFileUrl: uploadedFileUrl
        })
      }).then(res => {
        if (res.ok) console.log('>>> [SUBMIT] NOTIFY_SUCCESS');
        else console.warn('>>> [SUBMIT] NOTIFY_FAIL_CONTINUE: Status', res.status);
      }).catch(notifyError => {
        console.warn('>>> [SUBMIT] NOTIFY_FAIL_CONTINUE:', notifyError);
      });

      // 5-b. Trigger factoryfit-agents webhook (Non-blocking)
      notifyApplicationSubmitted(docRef.id, {
        applicationId: applicationData.id,
        formData: {
          ...formData,
          email: formData.email,
          contact: formData.contact
        },
        totalScore,
        status,
        referenceFileName: uploadedFileName,
        referenceFileUrl: uploadedFileUrl
      }).then(result => {
        console.log('>>> [SUBMIT] AGENTS_WEBHOOK_RESULT:', result);
      }).catch(webhookError => {
        console.warn('>>> [SUBMIT] AGENTS_WEBHOOK_FAIL_CONTINUE:', webhookError);
      });

      const navigateState = { 
        score: totalScore, 
        status, 
        applicationId: applicationData.id as string,
        companyName: formData.company,
        submittedAt: applicationData.date as string
      };

      console.log('>>> [ROUTE] NAVIGATE_START /complete');
      console.log('>>> [ROUTE] NAVIGATE_PAYLOAD_KEYS:', Object.keys(navigateState));
      setDebugInfo(prev => ({ ...prev, lastStep: 'NAVIGATE_START', route: 'NAVIGATING' }));
      
      navigate('/complete', { state: navigateState });
      console.log('>>> [ROUTE] NAVIGATE_DONE /complete');
      setDebugInfo(prev => ({ ...prev, lastStep: 'NAVIGATE_DONE', route: 'DONE' }));
    } catch (error: any) {
      console.error('>>> [SUBMIT] FINAL_ERROR:', error);
      const errorMessage = error.message || '알 수 없는 오류가 발생했습니다.';
      alert(`신청서 저장 중 문제가 발생했습니다: ${errorMessage}\n잠시 후 다시 시도해 주세요.`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-surface-container-lowest text-on-surface selection:bg-primary/30 min-h-screen relative">
      <SEO 
        title="상담 신청 | FactoryFit"
        description="팩토리핏과 함께 중국 제조 프로젝트를 시작하세요. MOQ, 개발비, 샘플 제작, 생산 가능성까지 상담 신청 단계에서 진단합니다."
        canonical="/apply"
      />
      <header className="fixed top-0 left-0 w-full flex justify-between items-center px-6 py-4 z-50 bg-[#0a0a0a]/80 backdrop-blur-lg border-b border-surface-variant/30">
        <Link to="/" className="text-xl md:text-2xl font-black tracking-tighter text-[#FF7A00] uppercase font-headline hover:opacity-80 transition-opacity">
          팩토리핏 FactoryFit
        </Link>
        <nav className="flex items-center gap-4 md:gap-10">
          <a className="hidden lg:block text-[#C8C6C5] font-medium hover:text-[#FF7A00] transition-colors duration-200 font-label text-sm tracking-widest uppercase" href="/">Process</a>
          <a className="hidden lg:block text-[#C8C6C5] font-medium hover:text-[#FF7A00] transition-colors duration-200 font-label text-sm tracking-widest uppercase" href="/#pricing">Pricing</a>
          <a className="hidden lg:block text-[#C8C6C5] font-medium hover:text-[#FF7A00] transition-colors duration-200 font-label text-sm tracking-widest uppercase" href="/#faq">FAQ</a>
          <Link className="text-[#C8C6C5] font-medium hover:text-[#FF7A00] transition-colors duration-200 font-label text-[10px] md:text-sm tracking-widest uppercase" to="/login">ADMIN</Link>
        </nav>
      </header>

      <main className="pt-32 pb-24 px-6 max-w-4xl mx-auto">
        <section className="mb-20 md:mb-32">
          <div className="max-w-3xl">
            <span className="text-primary font-label text-xs md:text-sm tracking-[0.3em] uppercase mb-4 block font-bold">Application Form</span>
            <h1 className="font-headline font-bold text-3xl md:text-6xl lg:text-7xl tracking-tighter leading-[1.1] md:leading-[0.9] mb-6">
              AI 정밀 분석 신청
            </h1>
            <p className="text-secondary text-lg md:text-2xl font-light leading-relaxed max-w-2xl">
              FactoryFit의 AI 엔진이 귀하의 프로젝트를 정밀 분석합니다.<br className="hidden md:block" />데이터 기반의 알고리즘으로 최적의 제조 경로와 준비도를 즉시 도출합니다.
            </p>
          </div>
        </section>

        <form className="space-y-24 md:space-y-40" onSubmit={handleSubmit}>
          {/* Section 01: 담당자 및 업체 정보 */}
          <section className="flex flex-col gap-10">
            <div>
              <span className="font-headline text-primary text-4xl md:text-5xl font-bold block mb-2">01</span>
              <h2 className="font-headline text-2xl md:text-3xl font-bold text-on-surface uppercase tracking-tight mb-1">담당자 및 업체 정보</h2>
              <p className="text-on-surface-variant text-xs font-label tracking-widest opacity-60">PERSONAL & COMPANY INFO</p>
            </div>
            <div className="space-y-16">
              <div className="grid md:grid-cols-2 gap-16">
                <div className="group border-b border-surface-variant/50 pb-4 transition-colors focus-within:border-primary">
                  <label className="block text-primary font-label tracking-widest uppercase mb-4 font-bold text-lg md:text-2xl">성함 / NAME</label>
                  <input className="w-full bg-transparent border-none p-0 text-xl md:text-2xl font-medium placeholder:text-surface-container-highest transition-all focus:ring-0" name="name" placeholder="성함을 입력해주세요" required type="text" value={formData.name} onChange={handleInputChange} />
                </div>
                <div className="group border-b border-surface-variant/50 pb-4 transition-colors focus-within:border-primary">
                  <label className="block text-primary font-label tracking-widest uppercase mb-4 font-bold text-lg md:text-2xl">회사명 / COMPANY</label>
                  <input className="w-full bg-transparent border-none p-0 text-xl md:text-2xl font-medium placeholder:text-surface-container-highest transition-all focus:ring-0" name="company" placeholder="회사명 또는 업체명을 입력해주세요" required type="text" value={formData.company} onChange={handleInputChange} />
                </div>
              </div>
              <div className="grid md:grid-cols-2 gap-16">
                <div className="group border-b border-surface-variant/50 pb-4 transition-colors focus-within:border-primary">
                  <label className="block text-primary font-label tracking-widest uppercase mb-4 font-bold text-lg md:text-2xl">연락처 / CONTACT</label>
                  <input className="w-full bg-transparent border-none p-0 text-xl md:text-2xl font-medium placeholder:text-surface-container-highest transition-all focus:ring-0" name="contact" placeholder="010-0000-0000" required type="tel" value={formData.contact} onChange={handleInputChange} />
                </div>
                <div className="group border-b border-surface-variant/50 pb-4 transition-colors focus-within:border-primary">
                  <label className="block text-primary font-label tracking-widest uppercase mb-4 font-bold text-lg md:text-2xl">이메일 / EMAIL</label>
                  <input className="w-full bg-transparent border-none p-0 text-xl md:text-2xl font-medium placeholder:text-surface-container-highest transition-all focus:ring-0" name="email" placeholder="example@factoryfit.com" required type="email" value={formData.email} onChange={handleInputChange} />
                </div>
              </div>
            </div>
          </section>

          {/* Section 02: 프로젝트 상세 정보 */}
          <section className="flex flex-col gap-10">
            <div>
              <span className="font-headline text-primary text-4xl md:text-5xl font-bold block mb-2">02</span>
              <h2 className="font-headline text-2xl md:text-3xl font-bold text-on-surface uppercase tracking-tight mb-1">프로젝트 상세 정보</h2>
              <p className="text-on-surface-variant text-xs font-label tracking-widest opacity-60">PROJECT DETAILS</p>
            </div>
            <div className="space-y-16">
              <div className="group border-b border-surface-variant/50 pb-4 transition-colors focus-within:border-primary">
                <label className="block text-primary font-label tracking-widest uppercase mb-4 font-bold text-lg md:text-2xl">제품명 및 카테고리 / PRODUCT NAME</label>
                <input className="w-full bg-transparent border-none p-0 text-xl md:text-2xl font-medium placeholder:text-surface-container-highest transition-all focus:ring-0" name="productName" placeholder="예: 무선 가습기, 캠핑용 램프 등" required type="text" value={formData.productName} onChange={handleInputChange} />
              </div>
              <div className="group border-b border-surface-variant/50 pb-4 transition-colors focus-within:border-primary">
                <label className="block text-primary font-label tracking-widest uppercase mb-4 font-bold text-lg md:text-2xl">제품 상세 설명 / DESCRIPTION</label>
                <textarea className="w-full bg-transparent border-none p-0 text-xl md:text-2xl font-medium placeholder:text-surface-container-highest transition-all focus:ring-0 min-h-[120px] resize-none" name="description" placeholder="제품의 핵심 기능, 소재, 사이즈 등 상세 사양을 자유롭게 적어주세요" required value={formData.description} onChange={handleInputChange}></textarea>
              </div>
              <div className="grid md:grid-cols-2 gap-16">
                <div className="group border-b border-surface-variant/50 pb-4 transition-colors focus-within:border-primary">
                  <label className="block text-primary font-label tracking-widest uppercase mb-4 font-bold text-lg md:text-2xl">희망 타겟 단가 / TARGET PRICE</label>
                  <input className="w-full bg-transparent border-none p-0 text-xl md:text-2xl font-medium placeholder:text-surface-container-highest transition-all focus:ring-0" name="targetPrice" placeholder="예: 5,000원 또는 $4.5" required type="text" value={formData.targetPrice} onChange={handleInputChange} />
                </div>
                <div className="group border-b border-surface-variant/50 pb-4 transition-colors focus-within:border-primary">
                  <label className="block text-primary font-label tracking-widest uppercase mb-4 font-bold text-lg md:text-2xl">희망 발주 수량 / INITIAL MOQ</label>
                  <input className="w-full bg-transparent border-none p-0 text-xl md:text-2xl font-medium placeholder:text-surface-container-highest transition-all focus:ring-0" name="moq" placeholder="예: 1,000개" required type="text" value={formData.moq} onChange={handleInputChange} />
                </div>
              </div>
              <div className="space-y-8">
                <div className="group border-b border-surface-variant/50 pb-4 transition-colors focus-within:border-primary">
                  <label className="block text-primary font-label tracking-widest uppercase mb-4 font-bold text-lg md:text-2xl">참고 URL / REFERENCE URL</label>
                  <input className="w-full bg-transparent border-none p-0 text-xl md:text-2xl font-medium placeholder:text-surface-container-highest transition-all focus:ring-0" name="referenceUrl" placeholder="경쟁사 제품 링크나 참고할만한 웹사이트 주소를 입력해주세요" type="url" value={formData.referenceUrl} onChange={handleInputChange} />
                </div>
                <div className="group border-b border-surface-variant/50 pb-4 transition-colors focus-within:border-primary">
                  <label className="block text-primary font-label tracking-widest uppercase mb-4 font-bold text-lg md:text-2xl">참고 파일 / REFERENCE FILE</label>
                  <div className="flex items-center gap-4">
                    <input 
                      className="hidden" 
                      id="file-upload" 
                      type="file" 
                      accept=".jpg,.jpeg,.png,.webp,.heic,.heif,.pdf,.zip,image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf,application/zip,application/x-zip-compressed"
                      onChange={handleFileChange} 
                    />
                    <label className="bg-surface-container-high px-6 py-3 text-sm font-bold cursor-pointer hover:bg-primary/20 transition-colors border border-surface-variant/30" htmlFor="file-upload">
                      {referenceFile ? referenceFile.name : '파일 선택'}
                    </label>
                    {referenceFile && (
                      <button className="text-error text-xs font-bold uppercase tracking-widest" type="button" onClick={() => setReferenceFile(null)}>Remove</button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Section 03: 프로젝트 상세 진단 */}
          <section className="flex flex-col gap-10">
            <div>
              <span className="font-headline text-primary text-4xl md:text-5xl font-bold block mb-2">03</span>
              <h2 className="font-headline text-2xl md:text-3xl font-bold text-on-surface uppercase tracking-tight mb-1">프로젝트 상세 진단</h2>
              <p className="text-on-surface-variant text-xs font-label tracking-widest opacity-60">PROJECT ASSESSMENT</p>
            </div>
            <div className="space-y-24">
              {questions.map((q) => (
                <div key={q.id} className="space-y-8">
                  <label className="block text-primary font-label tracking-widest uppercase font-bold text-lg md:text-2xl mb-6">
                    {q.title}
                  </label>
                  <div className="grid grid-cols-1 gap-4">
                    {q.options.map((option, idx) => {
                      const isChecked = answers[q.id] === idx;
                      const uniqueId = `field_${q.id}_opt_${idx}`;
                      const groupName = `group_${q.id}`;
                      
                      return (
                        <label 
                          key={`${q.id}-${idx}`} 
                          className={`flex items-center p-6 border cursor-pointer transition-all min-h-[80px] ${
                            isChecked 
                              ? 'bg-primary/10 border-primary text-primary shadow-inner ring-2 ring-primary/20' 
                              : 'bg-surface-container-low/30 border-surface-variant/20 hover:border-primary'
                          }`}
                          htmlFor={uniqueId}
                        >
                          <input
                            type="radio"
                            id={uniqueId}
                            name={groupName}
                            checked={isChecked}
                            onChange={() => handleRadioChange(q.id, idx)}
                            className="hidden"
                          />
                          <div className={`w-6 h-6 rounded-full border-2 mr-4 flex items-center justify-center transition-colors ${
                            isChecked ? 'border-primary bg-primary' : 'border-surface-variant/40'
                          }`}>
                            {isChecked && <div className="w-2 h-2 rounded-full bg-on-primary-fixed" />}
                          </div>
                          <span className="font-medium text-lg md:text-xl">{option.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Submit Button */}
          <div className="pt-16 border-t border-surface-variant/30 flex flex-col items-center gap-10">
            <div className="text-secondary text-sm max-w-md leading-relaxed opacity-60 text-center">
              <p>제출하신 정보는 FactoryFit의 개인정보 처리방침에 따라 안전하게 보호됩니다. 제출 즉시 AI 분석 결과를 확인하실 수 있으며, 필요 시 담당 매니저가 추가 안내를 드립니다.</p>
            </div>
            <button className="w-full bg-primary-container text-on-primary-fixed font-headline font-bold text-xl md:text-2xl px-10 md:px-16 py-6 md:py-8 tracking-tighter uppercase hover:scale-[1.02] active:scale-[0.98] transition-all duration-300 flex items-center justify-center gap-4" disabled={isSubmitting} type="submit">
              {isSubmitting ? (
                <div className="w-6 h-6 border-2 border-on-primary-fixed/30 border-t-on-primary-fixed rounded-full animate-spin"></div>
              ) : (
                <span>상담 신청서 제출하기</span>
              )}
            </button>
            <div className="mt-4 text-[8px] text-outline-variant opacity-20 tracking-widest uppercase">
              BUILD MARKER: STORAGE_ROUTE_DEBUG_V1
            </div>

            {/* Debug Panel */}
            <div className="mt-10 p-4 bg-surface-container-high/50 border border-surface-variant/30 rounded-lg text-[10px] font-mono text-on-surface-variant/70 w-full max-w-lg">
              <div className="font-bold mb-2 text-primary/70">DEBUG PANEL (V1)</div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                <div>Project ID:</div><div className="text-on-surface">{firebaseConfig.projectId}</div>
                <div>Auth Status:</div><div className={`font-bold ${authStatus === 'signed-out' ? 'text-error' : 'text-primary'}`}>{authStatus}</div>
                <div className="border-t border-surface-variant/30 mt-1 pt-1">Last Step:</div><div className="border-t border-surface-variant/30 mt-1 pt-1 text-on-surface font-bold">{debugInfo.lastStep}</div>
                <div>Storage:</div><div className="text-on-surface">{debugInfo.storage}</div>
                <div>Firestore:</div><div className="text-on-surface">{debugInfo.firestore}</div>
                <div>Route:</div><div className="text-on-surface">{debugInfo.route}</div>
              </div>
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}
