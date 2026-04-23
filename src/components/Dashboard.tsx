import { Link, useNavigate } from 'react-router-dom';
import React, { useState, useEffect } from 'react';
import { Download, Search, Filter, LogOut, ChevronRight, ChevronLeft, Calendar, User, Building2, Phone, FileText, ExternalLink, MessageSquare, CheckCircle2, AlertCircle, Clock } from 'lucide-react';
import { db, auth } from '../firebase';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { onAuthStateChanged, signInWithPopup, GoogleAuthProvider, signOut } from 'firebase/auth';
import { updateApplicationStatus } from '../utils/statusUpdater';
import BookingOperationsPanel from './BookingOperationsPanel';
import SEO from './SEO';

interface Application {
  docId: string;
  id: string;
  name: string;
  company: string;
  contact: string;
  email: string;
  productName: string;
  description: string;
  targetPrice: string;
  moq: string;
  referenceUrl: string;
  referenceFileName: string | null;
  referenceFileUrl?: string | null;
  answers: Record<string, number>;
  totalScore: number;
  status: string;
  date: string;
  consultationNotes?: string;
  postStatus?: string;
}

interface Booking {
  id: string;
  applicationId: string;
  date: string;
  time: string;
  status: string;
  amount: number;
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [applications, setApplications] = useState<Application[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selectedApp, setSelectedApp] = useState<Application | null>(null);
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [specSheetIds, setSpecSheetIds] = useState<Set<string>>(new Set());
  const [isGeneratingSpec, setIsGeneratingSpec] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const response = await fetch('/api/admin/check-auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: user.email, uid: user.uid })
          });
          
          if (response.ok) {
            setUser(user);
          } else {
            const data = await response.json();
            alert(data.message || '승인되지 않은 계정입니다.');
            await signOut(auth);
            setUser(null);
            navigate('/login');
          }
        } catch (error) {
          console.error("Auth check error:", error);
          setUser(null);
          navigate('/login');
        }
      } else {
        setUser(null);
        // If not authenticated via Firebase, we only redirect to login if they haven't passed the password gate.
        // This allows users who are already logged into Google to bypass the password gate if they are in the whitelist.
        if (!user) {
          navigate('/login');
        }
      }
      setLoading(false);
    });

    return () => unsubscribeAuth();
  }, [navigate]);

  useEffect(() => {
    if (!user) return;

    const q = query(collection(db, 'applications'), orderBy('createdAt', 'desc'));
    const unsubscribeApps = onSnapshot(q, (snapshot) => {
      const apps = snapshot.docs.map(doc => ({
        docId: doc.id,
        ...doc.data()
      })) as any[];
      setApplications(apps);
      if (apps.length > 0 && !selectedApp) {
        setSelectedApp(apps[0]);
      }
    }, (error) => {
      console.error("Firestore Error (Apps): ", error);
    });

    const bq = query(collection(db, 'bookings'), orderBy('createdAt', 'desc'));
    const unsubscribeBookings = onSnapshot(bq, (snapshot) => {
      const bks = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Booking[];
      setBookings(bks);
    }, (error) => {
      console.error("Firestore Error (Bookings): ", error);
    });

    const unsubscribeSpecSheets = onSnapshot(
      collection(db, 'specSheets'),
      (snapshot) => {
        const ids = new Set<string>();
        snapshot.docs.forEach(d => ids.add(d.id));
        setSpecSheetIds(ids);
      },
      (error) => {
        console.error("Firestore Error (SpecSheets): ", error);
      }
    );

    return () => {
      unsubscribeApps();
      unsubscribeBookings();
      unsubscribeSpecSheets();
    };
  }, [user]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const generateSpecSheet = async (applicationDocId: string) => {
    setIsGeneratingSpec(true);
    try {
      const baseUrl = import.meta.env.VITE_AGENTS_API_URL || 'http://localhost:8080';
      const internalKey = import.meta.env.VITE_INTERNAL_KEY || '';
      const response = await fetch(`${baseUrl}/agent/spec-sheet`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(internalKey ? { 'X-Internal-Key': internalKey } : {}),
        },
        body: JSON.stringify({ applicationId: applicationDocId }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || body?.ok === false) {
        const msg = body?.error || `HTTP ${response.status}`;
        setToast({ message: `스펙시트 생성 실패: ${msg}`, type: 'error' });
        return;
      }
      setToast({ message: '스펙시트 생성 완료!', type: 'success' });
    } catch (err: any) {
      setToast({ message: `스펙시트 생성 실패: ${err?.message || '네트워크 오류'}`, type: 'error' });
    } finally {
      setIsGeneratingSpec(false);
    }
  };

  const handleLogin = async () => {
    const provider = new GoogleAuthProvider();
    try {
      console.log(">>> [DASHBOARD] Starting Google Login...");
      const result = await signInWithPopup(auth, provider);
      console.log(">>> [DASHBOARD] Login successful:", result.user.email);
    } catch (error: any) {
      console.error(">>> [DASHBOARD] Login Error:", error);
      alert(`로그인 중 오류가 발생했습니다: ${error.message || '알 수 없는 오류'}`);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigate('/login');
    } catch (error) {
      console.error("Logout Error: ", error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0E0E0E] flex items-center justify-center">
        <div className="text-primary-container font-headline animate-pulse">LOADING_SYSTEM...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#0E0E0E] flex flex-col items-center justify-center p-8">
        <h1 className="text-4xl font-black text-[#FF7A00] font-headline tracking-widest mb-8 text-center">FACTORY_FIT ADMIN</h1>
        <div className="bg-surface-container p-8 border-l-4 border-primary-container max-w-md w-full mb-8">
          <div className="flex items-center gap-3 mb-6">
            <span className="material-symbols-outlined text-primary-container">verified_user</span>
            <span className="font-headline text-[10px] tracking-[0.2em] text-primary-container uppercase font-bold">Identity Verification Required</span>
          </div>
          <p className="text-secondary text-sm mb-8 leading-relaxed">
            비밀번호 인증이 완료되었습니다. <br/>
            최종 관리자 확인을 위해 <strong>승인된 Google 계정</strong>으로 로그인해 주세요.
          </p>
          <div className="space-y-4">
            <button 
              onClick={handleLogin}
              className="w-full bg-primary-container text-on-primary-fixed px-12 py-4 font-headline font-black tracking-widest uppercase hover:bg-primary-container/80 transition-all flex items-center justify-center gap-3"
            >
              <span className="material-symbols-outlined">login</span>
              GOOGLE_AUTH_PROCEED
            </button>
            <button 
              onClick={handleLogout}
              className="w-full bg-surface-container-high text-secondary px-12 py-3 font-headline font-black tracking-widest uppercase hover:bg-surface-container-highest transition-all flex items-center justify-center gap-3 text-[10px]"
            >
              <span className="material-symbols-outlined text-sm">logout</span>
              CANCEL_AND_RETURN
            </button>
          </div>
        </div>
        <Link to="/" className="text-outline text-[10px] uppercase tracking-widest hover:text-primary-container transition-colors">Return to Home</Link>
      </div>
    );
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case '상담 진행': return 'text-primary-container border-primary-container bg-primary-container/10';
      case '보완 요청': return 'text-secondary border-secondary bg-secondary/10';
      case '미진행': return 'text-error border-error bg-error/10';
      default: return 'text-on-surface border-outline-variant bg-surface-container';
    }
  };

  const questions = [
    { id: 'q1', title: '현재 판매 중인 채널이 있나요?' },
    { id: 'q2', title: '제품 개발의 성격이 무엇인가요?' },
    { id: 'q3', title: '참고 자료(이미지/링크)가 준비되어 있나요?' },
    { id: 'q4', title: '제품 사양(Spec)이 명확한가요?' },
    { id: 'q5', title: '주요 판매 채널을 선택하셨나요?' },
    { id: 'q6', title: '목표 판매가(Target Price)를 설정하셨나요?' },
    { id: 'q7', title: '예상 초도 수량(MOQ)은 어느 정도인가요?' },
    { id: 'q8', title: '현재 프로젝트 진행 단계는?' },
    { id: 'q9', title: '초도 생산 예산(Budget)은 어느 정도인가요?' },
    { id: 'q10', title: '개발 비용(Development Fee) 예산은?' },
  ];

  const filteredApplications = applications.filter(app => {
    const matchesStatus = statusFilter === 'ALL' || app.status === statusFilter;
    const matchesSearch = 
      app.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      app.company.toLowerCase().includes(searchTerm.toLowerCase()) ||
      app.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      app.email.toLowerCase().includes(searchTerm.toLowerCase());
    
    return matchesStatus && matchesSearch;
  });

  const updatePostStatus = async (appId: string, postStatus: string, notes: string) => {
    setIsUpdating(true);
    try {
      await updateApplicationStatus(appId, undefined, postStatus, {
        consultationNotes: notes
      });
    } catch (error) {
      console.error("Update Error: ", error);
    } finally {
      setIsUpdating(false);
    }
  };

  const downloadCSV = () => {
    const headers = ['ID', 'Name', 'Company', 'Email', 'Contact', 'Score', 'Status', 'Post Status', 'Date', 'Notes'];
    const rows = filteredApplications.map(app => [
      app.id,
      app.name,
      app.company,
      app.email,
      app.contact,
      app.totalScore,
      app.status,
      app.postStatus || 'N/A',
      app.date,
      (app.consultationNotes || '').replace(/,/g, ';')
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `factoryfit_applications_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getBookingForApp = (appId: string) => {
    return bookings.find(b => b.applicationId === appId);
  };

  return (
    <div className="bg-surface-container-lowest text-on-surface selection:bg-primary-container selection:text-on-primary-fixed min-h-screen flex flex-col relative">
      <SEO 
        title="관리자 대시보드 | FactoryFit"
        description="FactoryFit 관리자 대시보드입니다."
        canonical="/dashboard"
        noindex={true}
      />
      {/* Mobile menu overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 bg-black/60 z-30 md:hidden" onClick={() => setMobileMenuOpen(false)} />
      )}
      {/* Sidebar Navigation */}
      <aside className={`fixed left-0 top-0 h-full w-64 bg-[#0E0E0E] flex-col z-40 ${mobileMenuOpen ? 'flex' : 'hidden md:flex'}`}>
        <div className="p-8">
          <Link to="/" className="text-xl font-black text-[#FF7A00] font-headline tracking-widest hover:opacity-80 transition-opacity">
            팩토리핏 FactoryFit
          </Link>
          <p className="text-[10px] text-secondary font-headline tracking-[0.2em] mt-1 opacity-60">PRECISION_ADMIN_V2</p>
        </div>
        <nav className="flex-1 px-4 mt-8 space-y-2">
          <a className="flex items-center gap-4 text-[#FF7A00] bg-[#1c1c1c] px-4 py-3 border-l-4 border-[#FF7A00] font-headline text-sm font-bold tracking-widest uppercase transition-all duration-200 ease-in-out" href="#">
            <span className="material-symbols-outlined">dashboard</span>
            Overview
          </a>
          <a className="flex items-center gap-4 text-[#C8C6C5] px-4 py-3 hover:bg-[#131313] hover:text-white font-headline text-sm font-bold tracking-widest uppercase transition-all duration-200 ease-in-out" href="#">
            <span className="material-symbols-outlined">precision_manufacturing</span>
            Production Line
          </a>
          <a className="flex items-center gap-4 text-[#C8C6C5] px-4 py-3 hover:bg-[#131313] hover:text-white font-headline text-sm font-bold tracking-widest uppercase transition-all duration-200 ease-in-out" href="#">
            <span className="material-symbols-outlined">verified</span>
            Quality Control
          </a>
          <a className="flex items-center gap-4 text-[#C8C6C5] px-4 py-3 hover:bg-[#131313] hover:text-white font-headline text-sm font-bold tracking-widest uppercase transition-all duration-200 ease-in-out" href="#">
            <span className="material-symbols-outlined">groups</span>
            Staffing
          </a>
          <a className="flex items-center gap-4 text-[#C8C6C5] px-4 py-3 hover:bg-[#131313] hover:text-white font-headline text-sm font-bold tracking-widest uppercase transition-all duration-200 ease-in-out" href="#">
            <span className="material-symbols-outlined">conveyor_belt</span>
            Logistics
          </a>
          <a className="flex items-center gap-4 text-[#C8C6C5] px-4 py-3 hover:bg-[#131313] hover:text-white font-headline text-sm font-bold tracking-widest uppercase transition-all duration-200 ease-in-out" href="#">
            <span className="material-symbols-outlined">settings</span>
            Settings
          </a>
        </nav>
        <div className="p-4 mt-auto space-y-2 border-t border-outline-variant/10">
          <button className="w-full py-4 bg-primary-container text-on-primary-fixed font-headline font-black tracking-widest text-sm uppercase">
            NEW_BATCH
          </button>
          <a className="flex items-center gap-4 text-[#C8C6C5] px-4 py-3 hover:bg-[#131313] font-headline text-[10px] tracking-widest uppercase" href="#">
            <span className="material-symbols-outlined text-sm">help</span>
            Support
          </a>
          <button 
            onClick={handleLogout}
            className="w-full flex items-center gap-4 text-[#C8C6C5] px-4 py-3 hover:bg-[#131313] font-headline text-[10px] tracking-widest uppercase"
          >
            <span className="material-symbols-outlined text-sm">logout</span>
            Logout
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="md:ml-64 min-h-screen bg-surface flex flex-col relative">
        <header className="sticky top-0 z-30 bg-[#131313] w-full px-4 md:px-12 py-4 md:py-6 flex justify-between items-center border-b border-outline-variant/10">
          <div className="flex items-center gap-4">
            <button className="md:hidden text-[#FF7A00]" onClick={() => setMobileMenuOpen(true)}>
              <span className="material-symbols-outlined">menu</span>
            </button>
            <div className="flex flex-col">
            <h2 className="text-xl md:text-3xl font-headline font-black tracking-tight uppercase text-on-surface">Dashboard</h2>
            <div className="flex items-center gap-2 mt-1">
              <span className="h-1 w-8 bg-primary-container"></span>
              <span className="text-[10px] font-headline tracking-[0.2em] text-secondary uppercase">Active Applications Stream</span>
            </div>
          </div>
          </div>
          <div className="flex items-center gap-4 md:gap-8">
            <div className="relative group hidden md:block">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-secondary text-sm opacity-30">search</span>
              <input 
                className="bg-surface-container-high border-none text-on-surface pl-10 pr-4 py-2 w-64 focus:ring-1 focus:ring-primary-container font-headline text-xs tracking-widest placeholder:opacity-30" 
                placeholder="SEARCH_ID_NAME..." 
                type="text" 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2 md:gap-4">
              <button 
                onClick={downloadCSV}
                className="flex items-center gap-2 bg-surface-container-high hover:bg-surface-container-highest text-secondary hover:text-on-surface px-2 md:px-4 py-2 transition-all border border-outline-variant/10"
              >
                <span className="material-symbols-outlined text-sm">download</span>
                <span className="hidden md:block text-[10px] font-headline font-black tracking-widest uppercase">Export CSV</span>
              </button>
              <button className="material-symbols-outlined text-secondary hover:text-primary transition-colors">notifications</button>
              <button className="material-symbols-outlined text-secondary hover:text-primary transition-colors">settings</button>
              <div className="h-10 w-10 bg-surface-container-highest flex items-center justify-center">
                <img alt="User Profile" className="h-8 w-8 grayscale contrast-125" src={user.photoURL || "https://lh3.googleusercontent.com/aida-public/AB6AXuAASmNZ3ZcN_FEqBk_1Sn8vhXFFOSKdq1IqCxjy5Fuu9y32NAw-u0GjyvfMWSIk9ba5lhV3dcPI8rlkqC1T7QC0y2thEKIsOCEHt7N7oBoQKjbkzx2XOwr-xDAUOmRU3YrcHcHfaiGpTRuvKmatVHni5FWQf6_VgDxzxp_DnH4eIGlvZMB0yCiDzg7MTxyuWL4A_XkHZmyMDSbZPtRFkqcc-HcOXYb9aAy8ho_JvL10ttrTPk3m2jOFFNDbTh7F6b2TjVQaPrezr0M"} referrerPolicy="no-referrer" />
              </div>
            </div>
          </div>
        </header>

        <div className="p-4 md:p-12 space-y-6 md:space-y-12">
          <BookingOperationsPanel userEmail={user?.email || null} />

          {/* Legend Bar / Filters */}
          <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <button 
              onClick={() => setStatusFilter('ALL')}
              className={`text-left p-4 border-l-4 transition-all ${statusFilter === 'ALL' ? 'bg-primary-container/10 border-primary-container shadow-md' : 'bg-surface-container border-outline-variant/30 hover:border-primary-container/50'}`}
            >
              <p className="text-[10px] font-headline font-black tracking-widest text-secondary uppercase mb-1">Total View</p>
              <p className={`font-headline text-sm font-bold uppercase ${statusFilter === 'ALL' ? 'text-primary-container' : 'text-on-surface'}`}>전체 보기</p>
            </button>
            <button 
              onClick={() => setStatusFilter('상담 진행')}
              className={`text-left p-4 border-l-4 transition-all ${statusFilter === '상담 진행' ? 'bg-primary-container/20 border-primary-container shadow-md' : 'bg-surface-container border-primary-container/30 hover:border-primary-container'}`}
            >
              <p className="text-[10px] font-headline font-black tracking-widest text-secondary uppercase mb-1">Pass Status</p>
              <p className="text-primary-container font-headline text-sm font-bold uppercase">70+ 상담 진행</p>
            </button>
            <button 
              onClick={() => setStatusFilter('보완 요청')}
              className={`text-left p-4 border-l-4 transition-all ${statusFilter === '보완 요청' ? 'bg-secondary/20 border-secondary shadow-md' : 'bg-surface-container border-secondary/30 hover:border-secondary'}`}
            >
              <p className="text-[10px] font-headline font-black tracking-widest text-secondary uppercase mb-1">Review Status</p>
              <p className="text-secondary font-headline text-sm font-bold uppercase">45~69 보완 요청</p>
            </button>
            <button 
              onClick={() => setStatusFilter('미진행')}
              className={`text-left p-4 border-l-4 transition-all ${statusFilter === '미진행' ? 'bg-error/20 border-error shadow-md' : 'bg-surface-container border-error/30 hover:border-error'}`}
            >
              <p className="text-[10px] font-headline font-black tracking-widest text-secondary uppercase mb-1">Reject Status</p>
              <p className="text-error font-headline text-sm font-bold uppercase">44- 미진행</p>
            </button>
          </section>

          {/* Table */}
          <div className="bg-surface-container-lowest overflow-hidden border border-outline-variant/10">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container border-b border-outline-variant/10">
                  <th className="px-8 py-5 font-headline text-[11px] font-black tracking-[0.2em] text-secondary uppercase">ID</th>
                  <th className="px-8 py-5 font-headline text-[11px] font-black tracking-[0.2em] text-secondary uppercase">Candidate Info</th>
                  <th className="px-8 py-5 font-headline text-[11px] font-black tracking-[0.2em] text-secondary uppercase text-center">Total Score</th>
                  <th className="px-8 py-5 font-headline text-[11px] font-black tracking-[0.2em] text-secondary uppercase">Status</th>
                  <th className="px-8 py-5 font-headline text-[11px] font-black tracking-[0.2em] text-secondary uppercase">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/5">
                {filteredApplications.length > 0 ? (
                  filteredApplications.map((app) => {
                    const booking = getBookingForApp(app.id);
                    return (
                      <tr 
                        key={app.docId} 
                        className={`hover:bg-surface-container-low transition-colors group cursor-pointer ${selectedApp?.docId === app.docId ? 'bg-primary-container/[0.05]' : ''}`}
                        onClick={() => setSelectedApp(app)}
                      >
                        <td className="px-8 py-6 font-headline text-xs font-bold tracking-widest text-primary-container">{app.id}</td>
                        <td className="px-8 py-6">
                          <div className="flex flex-col">
                            <span className="text-sm font-bold text-on-surface">{app.name} ({app.company})</span>
                            <span className="text-[10px] text-secondary font-mono tracking-tighter mt-1">{app.contact} | {app.email}</span>
                          </div>
                        </td>
                        <td className="px-8 py-6 text-center">
                          <div className="inline-flex flex-col items-center">
                            <span className={`text-xl font-headline font-black ${app.totalScore >= 70 ? 'text-primary-container' : app.totalScore >= 45 ? 'text-secondary' : 'text-error'}`}>
                              {app.totalScore}
                            </span>
                            <div className={`h-[2px] w-full ${app.totalScore >= 70 ? 'bg-primary-container' : app.totalScore >= 45 ? 'bg-secondary' : 'bg-error'}`}></div>
                          </div>
                        </td>
                        <td className="px-8 py-6">
                          <div className="flex flex-col gap-2">
                            <span className={`text-[10px] font-black font-headline px-3 py-1 tracking-widest border-l-2 uppercase w-fit ${getStatusColor(app.status)}`}>
                              {app.status}
                            </span>
                            {booking && (
                              <div className="flex items-center gap-2 px-2 py-1 bg-primary-container/10 border border-primary-container/20 rounded w-fit">
                                <span className="material-symbols-outlined text-[14px] text-primary-container">event_available</span>
                                <span className="text-[10px] font-black text-primary-container tracking-tighter">
                                  {booking.date} {booking.time}
                                </span>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-8 py-6 text-[10px] font-headline text-secondary tracking-widest">{app.date}</td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td className="px-8 py-12 text-center text-secondary font-headline text-sm tracking-widest uppercase" colSpan={5}>
                      No applications found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Detailed Inspection */}
          {selectedApp && (
            <section className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="col-span-12">
                <h3 className="text-xl font-headline font-black tracking-widest uppercase mb-6 flex items-center gap-4">
                  <span className="w-12 h-[2px] bg-primary-container"></span>
                  Detailed Inspection: <span className="text-primary-container">{selectedApp.id}</span>
                </h3>
              </div>
              
              <div className="col-span-8 space-y-8">
                {/* Project Info Card */}
                <div className="bg-surface-container p-8 border-l-4 border-primary-container">
                  <h4 className="text-[10px] font-headline font-black tracking-[0.2em] text-secondary uppercase mb-6">Project Information</h4>
                  <div className="grid grid-cols-2 gap-8">
                    <div>
                      <p className="text-[10px] text-secondary uppercase tracking-widest mb-1">Product Name</p>
                      <p className="text-lg font-bold">{selectedApp.productName}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-secondary uppercase tracking-widest mb-1">Target Price / MOQ</p>
                      <p className="text-lg font-bold">{selectedApp.targetPrice} / {selectedApp.moq}</p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-[10px] text-secondary uppercase tracking-widest mb-1">Description</p>
                      <p className="text-sm leading-relaxed opacity-80">{selectedApp.description}</p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-[10px] text-secondary uppercase tracking-widest mb-1">References</p>
                      <div className="flex flex-wrap gap-4 mt-2">
                        {selectedApp.referenceUrl && (
                          <a href={selectedApp.referenceUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-primary-container underline underline-offset-4 hover:text-primary transition-colors">
                            {selectedApp.referenceUrl}
                          </a>
                        )}
                        {selectedApp.referenceFileName && (
                          <a 
                            href={selectedApp.referenceFileUrl || '#'} 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            className={`text-xs px-3 py-1 flex items-center gap-2 transition-all ${selectedApp.referenceFileUrl ? 'bg-primary-container/20 text-primary-container hover:bg-primary-container/30' : 'bg-surface-container-highest text-secondary cursor-default'}`}
                          >
                            <span className="material-symbols-outlined text-sm">attach_file</span>
                            {selectedApp.referenceFileName}
                            {selectedApp.referenceFileUrl && <span className="material-symbols-outlined text-xs">open_in_new</span>}
                          </a>
                        )}
                        {!selectedApp.referenceUrl && !selectedApp.referenceFileName && (
                          <span className="text-xs text-secondary italic">No references provided</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Question Scores */}
                <div className="space-y-4 max-h-[600px] overflow-y-auto custom-scrollbar pr-4">
                  {questions.map((q) => (
                    <div key={q.id} className="bg-surface-container p-6 border-l-4 border-outline-variant/30 relative">
                      <div className="flex justify-between items-start mb-2">
                        <span className="text-[10px] font-headline font-black tracking-[0.2em] text-secondary uppercase">Question {q.id.replace('q', '')}</span>
                        <span className="bg-surface-container-highest text-on-surface px-2 py-1 text-[10px] font-black">
                          {selectedApp.answers[q.id] || 0} Points
                        </span>
                      </div>
                      <p className="text-sm text-on-surface font-medium">{q.title}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="col-span-4 space-y-6">
                <div className="bg-primary-container p-8 text-on-primary-fixed sticky top-32">
                  <h4 className="font-headline font-black tracking-widest text-sm uppercase mb-6 underline underline-offset-8 decoration-2">Precision Summary</h4>
                  <div className="space-y-4">
                    <div className="flex justify-between border-b border-on-primary-fixed/20 pb-2">
                      <span className="text-[10px] font-headline tracking-widest font-black uppercase">Points Earned</span>
                      <span className="font-headline font-bold">{selectedApp.totalScore} / 100</span>
                    </div>
                    <div className="flex justify-between border-b border-on-primary-fixed/20 pb-2">
                      <span className="text-[10px] font-headline tracking-widest font-black uppercase">Success Rate</span>
                      <span className="font-headline font-bold">{selectedApp.totalScore}%</span>
                    </div>
                  </div>
                  <div className="mt-8 pt-8 border-t border-on-primary-fixed/30">
                    <p className="text-[10px] font-headline font-black tracking-widest uppercase mb-1 opacity-70">Final Decision</p>
                    <p className="text-2xl font-headline font-black tracking-tighter mb-4">{selectedApp.status}</p>
                    
                    {getBookingForApp(selectedApp.id) && (
                      <div className="bg-[#0A0A0A] p-6 border-l-4 border-primary-container shadow-2xl mt-4">
                        <div className="flex items-center gap-3 mb-2">
                          <span className="material-symbols-outlined text-primary-container">event_available</span>
                          <p className="text-[10px] font-bold text-secondary uppercase tracking-widest">Confirmed Consultation Schedule</p>
                        </div>
                        <p className="text-2xl font-headline font-black text-primary-container">
                          {getBookingForApp(selectedApp.id)?.date} <span className="text-on-primary-fixed opacity-50">|</span> {getBookingForApp(selectedApp.id)?.time}
                        </p>
                      </div>
                    )}

                    {/* Post-Consultation Management */}
                    <div className="bg-surface-container-high p-8 mt-8 border-t-4 border-secondary">
                      <h4 className="font-headline font-black tracking-widest text-sm uppercase mb-6 flex items-center gap-3">
                        <span className="material-symbols-outlined text-secondary">assignment_turned_in</span>
                        Consultation Result
                      </h4>
                      
                      <div className="space-y-6">
                        <div>
                          <p className="text-[10px] font-headline font-black tracking-widest text-secondary uppercase mb-3">Post-Consultation Status</p>
                          <div className="grid grid-cols-2 gap-2">
                            {['상담 완료', '후속 상담 필요', '생산 진행 확정', '종료'].map((status) => (
                              <button
                                key={status}
                                onClick={() => updatePostStatus(selectedApp.docId, status, selectedApp.consultationNotes || '')}
                                disabled={isUpdating}
                                className={`px-3 py-2 text-[10px] font-headline font-bold tracking-widest uppercase border transition-all ${
                                  selectedApp.postStatus === status
                                    ? 'bg-secondary text-on-secondary border-secondary'
                                    : 'border-outline-variant/30 text-secondary hover:border-secondary'
                                }`}
                              >
                                {status}
                              </button>
                            ))}
                          </div>
                        </div>

                        {(() => {
                          const booking = getBookingForApp(selectedApp.id);
                          const bookingStatus = booking?.status;
                          const isEligible = bookingStatus === 'confirmed' || bookingStatus === 'bank_transfer_pending';
                          const hasSpec = specSheetIds.has(selectedApp.docId);
                          const disabledReason = !isEligible
                            ? '입금 완료 또는 예약 확정된 신청서만 생성할 수 있습니다.'
                            : '';
                          return (
                            <div>
                              <p className="text-[10px] font-headline font-black tracking-widest text-secondary uppercase mb-3">Spec Sheet Generation</p>
                              <button
                                onClick={() => generateSpecSheet(selectedApp.docId)}
                                disabled={!isEligible || isGeneratingSpec}
                                className={`w-full px-3 py-3 text-[11px] font-headline font-black tracking-widest uppercase border transition-all flex items-center justify-center gap-2 ${
                                  !isEligible
                                    ? 'border-outline-variant/20 text-outline-variant cursor-not-allowed'
                                    : hasSpec
                                      ? 'border-primary-container text-primary-container hover:bg-primary-container hover:text-on-primary-fixed'
                                      : 'bg-primary-container text-on-primary-fixed border-primary-container hover:bg-primary'
                                }`}
                                title={disabledReason || undefined}
                              >
                                {isGeneratingSpec ? (
                                  <>
                                    <span className="material-symbols-outlined text-sm animate-spin">sync</span>
                                    생성 중...
                                  </>
                                ) : hasSpec ? (
                                  <>
                                    <span className="material-symbols-outlined text-sm">refresh</span>
                                    스펙시트 재생성
                                  </>
                                ) : (
                                  <>
                                    <span className="material-symbols-outlined text-sm">description</span>
                                    스펙시트 생성
                                  </>
                                )}
                              </button>
                              {!isEligible && (
                                <p className="mt-2 text-[10px] text-outline-variant tracking-wide">
                                  {disabledReason}
                                </p>
                              )}
                              {isEligible && hasSpec && (
                                <p className="mt-2 text-[10px] text-primary-container tracking-wide">
                                  이미 생성된 스펙시트가 있습니다. 재생성 시 덮어쓰기됩니다.
                                </p>
                              )}
                            </div>
                          );
                        })()}

                        <div>
                          <p className="text-[10px] font-headline font-black tracking-widest text-secondary uppercase mb-3">Consultation Notes</p>
                          <textarea
                            className="w-full bg-surface-container-highest border-none text-on-surface p-4 text-sm font-body leading-relaxed focus:ring-1 focus:ring-secondary min-h-[150px]"
                            placeholder="상담 내용을 기록하세요..."
                            defaultValue={selectedApp.consultationNotes || ''}
                            onBlur={(e) => updatePostStatus(selectedApp.docId, selectedApp.postStatus || '', e.target.value)}
                          ></textarea>
                        </div>

                        {isUpdating && (
                          <div className="flex items-center gap-2 text-secondary animate-pulse">
                            <span className="material-symbols-outlined text-sm spin">sync</span>
                            <span className="text-[10px] font-black tracking-widest uppercase">Saving Changes...</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  <button className="w-full mt-8 py-4 bg-[#0A0A0A] text-[#FF7A00] font-headline font-black tracking-widest text-xs uppercase hover:bg-black/80 transition-all">
                    GENERATE_REPORT
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      </main>

      {toast && (
        <div
          className={`fixed bottom-8 right-8 z-50 flex items-center gap-3 px-6 py-4 border-l-4 shadow-2xl animate-in fade-in slide-in-from-bottom-4 ${
            toast.type === 'success'
              ? 'bg-primary-container text-on-primary-fixed border-primary'
              : 'bg-error/90 text-white border-error'
          }`}
          role="status"
        >
          <span className="material-symbols-outlined text-xl">
            {toast.type === 'success' ? 'check_circle' : 'error'}
          </span>
          <span className="text-sm font-headline font-black tracking-wider uppercase">
            {toast.message}
          </span>
          <button
            onClick={() => setToast(null)}
            className="ml-2 text-xs opacity-70 hover:opacity-100"
            aria-label="닫기"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
