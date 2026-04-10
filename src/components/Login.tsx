import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import SEO from './SEO';
import { auth } from '../firebase';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';

export default function Login() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [serverStatus, setServerStatus] = useState('Checking...');

  React.useEffect(() => {
    fetch('/api/health')
      .then(r => r.json())
      .then(data => setServerStatus(`Online (${data.status})`))
      .catch(() => setServerStatus('Offline or Error'));
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log('>>> [LOGIN] handleLogin triggered');
    setError(null);
    
    try {
      // 1. Password Check
      console.log('>>> [LOGIN] Step 1: Password check starting...');
      const loginResponse = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });

      console.log('>>> [LOGIN] Step 1: Password check response status:', loginResponse.status);

      if (!loginResponse.ok) {
        const data = await loginResponse.json();
        console.warn('>>> [LOGIN] Step 1: Password check failed:', data.message);
        setError(data.message || '비밀번호가 일치하지 않습니다.');
        return;
      }

      // 2. Google Authentication for Email Whitelist
      console.log('>>> [LOGIN] Step 2: Google Auth starting...');
      const provider = new GoogleAuthProvider();
      console.log('>>> [LOGIN] Step 2: Calling signInWithPopup...');
      const result = await signInWithPopup(auth, provider);
      console.log('>>> [LOGIN] Step 2: signInWithPopup success, user:', result.user.email);
      const user = result.user;

      if (!user.email) {
        console.warn('>>> [LOGIN] Step 2: No email in user object');
        setError('이메일 정보를 가져올 수 없습니다.');
        return;
      }

      // 3. Server-side Email Whitelist Check
      console.log('>>> [LOGIN] Step 3: Server-side whitelist check starting...');
      const authCheckResponse = await fetch('/api/admin/check-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user.email, uid: user.uid }),
      });

      console.log('>>> [LOGIN] Step 3: Whitelist check response status:', authCheckResponse.status);

      if (authCheckResponse.ok) {
        console.log('>>> [LOGIN] Success! Navigating to dashboard...');
        navigate('/dashboard');
      } else {
        const data = await authCheckResponse.json();
        console.warn('>>> [LOGIN] Step 3: Whitelist check failed:', data.message);
        setError(data.message || '관리자 권한이 없는 계정입니다.');
      }
    } catch (err: any) {
      console.error('>>> [LOGIN] FATAL ERROR:', err);
      setError(`인증 과정 중 오류가 발생했습니다: ${err.message || '알 수 없는 오류'}`);
    }
  };

  return (
    <div className="font-body text-on-surface selection:bg-primary-container selection:text-on-primary-fixed overflow-x-hidden min-h-screen flex flex-col relative">
      <SEO 
        title="관리자 로그인 | FactoryFit"
        description="FactoryFit 관리자 페이지 로그인입니다."
        canonical="/login"
        noindex={true}
      />
      <div className="grain-overlay fixed inset-0 z-50"></div>
      
      <header className="fixed top-0 left-0 w-full z-40 bg-[#131313] px-5 sm:px-6 py-4 flex justify-between items-center border-b border-white/5">
        <Link to="/" className="text-xl sm:text-2xl font-black tracking-tighter text-[#FF7A00] font-headline uppercase hover:opacity-80 transition-opacity">
          팩토리핏 FactoryFit
        </Link>
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[#FF7A00] text-sm sm:text-base">lock_person</span>
          <span className="font-headline text-[8px] sm:text-[10px] tracking-[0.2em] text-secondary">ENCRYPTED</span>
        </div>
      </header>

      <main className="flex-grow flex items-center justify-center px-5 relative min-h-screen py-24">
        <div className="absolute inset-0 opacity-10 pointer-events-none overflow-hidden hidden sm:block">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 font-headline font-black text-[25vw] leading-none text-white whitespace-nowrap opacity-5 select-none uppercase tracking-tighter">
            PRECISION
          </div>
        </div>

        <div className="w-full max-w-[440px] z-10">
          <div className="bg-surface-container-low p-8 sm:p-12 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-primary-container"></div>
            <div className="space-y-2 mb-10">
              <div className="flex items-center gap-3 mb-4">
                <div className="h-px w-6 sm:w-8 bg-primary-container"></div>
                <span className="font-label text-[9px] sm:text-[10px] uppercase tracking-[0.3em] text-primary-container font-bold">Secure Access Terminal</span>
              </div>
              <h1 className="font-headline text-2xl sm:text-4xl font-bold text-on-surface tracking-tight leading-tight">
                팩토리핏 관리자 시스템
              </h1>
              <p className="text-secondary text-xs sm:text-sm font-light leading-relaxed max-w-[280px]">
                보안 프로토콜에 따라 비밀번호를 입력하여 접근하세요.
              </p>
            </div>

            <form className="space-y-6 sm:space-y-8" onSubmit={handleLogin}>
              <div className="space-y-3">
                <label className="font-label text-[10px] uppercase tracking-widest text-secondary font-semibold ml-1" htmlFor="password">Authentication Key</label>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <span className="material-symbols-outlined text-outline text-lg">lock</span>
                  </div>
                  <input 
                    className={`w-full bg-surface-container-high border-none border-b-2 ${error ? 'border-error' : 'border-transparent'} focus:border-primary-container focus:ring-0 text-on-surface font-headline tracking-[0.5em] py-4 sm:py-5 pl-12 pr-4 transition-all placeholder:text-outline-variant placeholder:tracking-widest placeholder:font-sans placeholder:text-[10px] text-lg sm:text-base appearance-none`} 
                    id="password" 
                    placeholder="ENTER PASSWORD" 
                    type="password" 
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
                {error && (
                  <p className="text-error text-[10px] font-headline tracking-widest uppercase animate-pulse">
                    {error}
                  </p>
                )}
              </div>
              <button className="w-full bg-primary-container text-on-primary-fixed font-headline font-black uppercase py-4 sm:py-5 px-8 flex justify-between items-center group active:scale-[0.97] transition-all touch-manipulation">
                <span className="tracking-[0.15em] text-base sm:text-lg">로그인</span>
                <span className="material-symbols-outlined transition-transform duration-300 group-hover:translate-x-1">arrow_forward</span>
              </button>
            </form>

            <div className="mt-8 sm:mt-10 flex justify-between items-end border-t border-outline-variant/10 pt-6 sm:pt-8">
              <div className="space-y-1">
                <p className="font-label text-[8px] sm:text-[9px] uppercase tracking-tighter text-outline">Server Status</p>
                <p className={`font-headline text-[10px] sm:text-[11px] ${serverStatus.includes('Online') ? 'text-primary-container' : 'text-error'}`}>{serverStatus}</p>
              </div>
              <div className="text-right space-y-1">
                <p className="font-label text-[8px] sm:text-[9px] uppercase tracking-tighter text-outline">Build Version</p>
                <p className="font-headline text-[10px] sm:text-[11px] text-primary-container/50">v1.0.2-20260330-0230-REBUILD1</p>
              </div>
            </div>
          </div>
          <div className="mt-6 flex items-center gap-4 text-outline-variant/30">
            <div className="h-px flex-grow bg-outline-variant/10"></div>
            <span className="font-headline text-[8px] sm:text-[10px] tracking-[0.4em] text-outline/50">SYSTEM_STANDBY</span>
            <div className="h-px flex-grow bg-outline-variant/10"></div>
          </div>
        </div>
      </main>

      <footer className="fixed bottom-0 w-full flex flex-col sm:flex-row justify-between items-center px-6 sm:px-8 py-4 sm:py-6 bg-[#0E0E0E] z-40 border-t border-white/5 gap-3 sm:gap-0">
        <div className="flex items-center gap-4 sm:gap-6">
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-primary-container animate-pulse"></div>
            <span className="font-body text-[8px] sm:text-[10px] uppercase tracking-widest text-[#C8C6C5]">SECURE_SERVER_LINKED</span>
          </div>
          <div className="hidden sm:flex items-center gap-4 border-l border-white/10 ml-2 pl-6">
            <Link to="/terms" className="font-body text-[8px] sm:text-[10px] uppercase tracking-widest text-[#C8C6C5] hover:text-white transition-colors">Terms</Link>
            <Link to="/privacy" className="font-body text-[8px] sm:text-[10px] uppercase tracking-widest text-[#C8C6C5] hover:text-white transition-colors">Privacy</Link>
          </div>
        </div>
        <div className="font-body text-[8px] sm:text-[10px] uppercase tracking-widest text-[#C8C6C5] text-center opacity-70 sm:opacity-100">
          © 2024 팩토리핏 FactoryFit. SECURE ACCESS ONLY.
        </div>
      </footer>
    </div>
  );
}
