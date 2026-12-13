import React, { useEffect, useState } from 'react';
import {
  X,
  Mail,
  Lock,
  User,
  ShieldAlert,
  Loader2,
  CheckCircle2,
  KeyRound,
  AlertCircle,
  RefreshCw,
  ArrowLeft,
  ChevronDown,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { FIREBASE_PROJECT_ID } from '../lib/firebase';
import { STUDY_CLOUD_LOGO } from './Sidebar';

const COUNTRY_CODES = [
  { code: '+91', label: 'IN +91' },
  { code: '+1', label: 'US +1' },
  { code: '+44', label: 'UK +44' },
  { code: '+971', label: 'UAE +971' },
  { code: '+977', label: 'NP +977' },
  { code: '+880', label: 'BD +880' },
];

export const AuthModal: React.FC = () => {
  const {
    user,
    otpProviderInfo,
    isAuthModalOpen,
    closeAuthModal,
    loginWithGoogle,
    loginWithEmail,
    signupWithEmail,
    sendPhoneOtp,
    verifyPhoneOtp,
    resetPhoneOtpFlow,
    sendVerificationEmail,
    resetPassword,
    reloadSession,
  } = useAuth();

  const [view, setView] = useState<'phone' | 'email-login' | 'email-signup' | 'reset'>('phone');
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpTransport, setOtpTransport] = useState<'server-sms' | 'firebase-phone'>('firebase-phone');
  const [sentPhoneDisplay, setSentPhoneDisplay] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [targetClass, setTargetClass] = useState('Class 12');
  const [targetExam, setTargetExam] = useState('IIT-JEE');
  const [showProfileFields, setShowProfileFields] = useState(false);
  const [showTermsNote, setShowTermsNote] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedHost, setCopiedHost] = useState(false);

  const currentHost =
    typeof window !== 'undefined' ? window.location.hostname : '';
  const needsConsoleSetup = Boolean(
    error && /Firebase Console|Authorized domains|operation-not-allowed/i.test(error)
  );

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  if (!isAuthModalOpen) return null;

  const cleanDigits = phoneNumber.replace(/\D/g, '').replace(/^0+/, '');
  const isPhoneReady = cleanDigits.length >= (countryCode === '+91' ? 10 : 8);

  const formatAuthError = (err: any): string => {
    const code = String(err?.code || '');
    const raw = String(err?.message || 'Authentication failed');
    if (code.includes('operation-not-allowed') || raw.includes('operation-not-allowed')) {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      const gwNote = otpProviderInfo?.gatewayWarning ? `${otpProviderInfo.gatewayWarning} ` : '';
      return `${gwNote}Mobile SMS OTP ke liye Firebase Console (${FIREBASE_PROJECT_ID} -> Authentication -> Sign-in method -> Phone) ON karein aur "${host}" ko Authorized domains me add karein (ya MSG91 OTP credits recharge karein). Tab tak neeche "Continue with Google" ya Email use kar sakte hain.`;
    }
    if (code.includes('invalid-phone-number')) {
      return 'Invalid mobile number format. Enter a valid 10-digit mobile number.';
    }
    if (code.includes('invalid-verification-code')) {
      return 'Incorrect 6-digit OTP code. Please check your SMS and try again.';
    }
    if (code.includes('code-expired') || code.includes('session-expired')) {
      return 'OTP has expired. Please tap Resend OTP.';
    }
    if (code.includes('captcha-check-failed')) {
      return 'Verification challenge failed. Please complete the reCAPTCHA box and try again.';
    }
    if (code.includes('too-many-requests')) {
      return 'Too many OTP attempts right now. Please pause a couple of minutes before trying again.';
    }
    if (code.includes('invalid-credential') || code.includes('wrong-password')) {
      return 'Invalid email or password. Try again or tap Forgot Password.';
    }
    if (code.includes('email-already-in-use')) {
      return 'An account with this email already exists. Please sign in instead.';
    }
    if (code.includes('weak-password')) {
      return 'Password must be at least 6 characters long.';
    }
    if (code.includes('popup-closed-by-user')) {
      return 'Google sign-in popup was closed before completing login.';
    }
    if (code.includes('unauthorized-domain') || code.includes('invalid-app-credential')) {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return `Domain "${host}" ko Firebase Console (${FIREBASE_PROJECT_ID} -> Authentication -> Settings -> Authorized domains) me add karein aur Phone Sign-In ON karein taaki SMS OTP deliver ho sake.`;
    }
    return raw;
  };

  const buildE164Phone = (): string => {
    const digits = phoneNumber.replace(/\D/g, '').replace(/^0+/, '');
    if (phoneNumber.trim().startsWith('+')) {
      return `+${digits}`;
    }
    return `${countryCode}${digits}`;
  };

  const handleClose = () => {
    resetPhoneOtpFlow();
    setOtpSent(false);
    setOtpCode('');
    setError(null);
    setNotice(null);
    setShowTermsNote(false);
    closeAuthModal();
  };

  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await loginWithGoogle();
    } catch (err: any) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSendPhoneOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setNotice(null);

    const e164 = buildE164Phone();
    if (!/^\+[1-9]\d{7,14}$/.test(e164) || !isPhoneReady) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }

    setLoading(true);
    try {
      const result = await sendPhoneOtp({
        phoneE164: e164,
        recaptchaContainerId: 'sc-recaptcha-container',
        mode: name.trim() ? 'signup' : 'login',
        name: name.trim() || undefined,
        targetClass,
        targetExam,
      });
      setOtpSent(true);
      setOtpTransport(result.transport);
      setSentPhoneDisplay(result.maskedPhone);
      setResendCooldown(30);
      setNotice(
        result.transport === 'server-sms'
          ? `6-digit SMS OTP sent to ${result.maskedPhone} from StudyClouds.`
          : `6-digit verification SMS sent to ${result.maskedPhone} via Phone Verification.`
      );
    } catch (err: any) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await verifyPhoneOtp({
        otp: otpCode,
        mode: name.trim() ? 'signup' : 'login',
        name: name.trim() || undefined,
        targetClass,
        targetExam,
      });
      setOtpSent(false);
      setOtpCode('');
    } catch (err: any) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      if (view === 'email-login') {
        await loginWithEmail(email, password);
      } else if (view === 'email-signup') {
        if (!name.trim()) throw new Error('Full name is required.');
        if (!mobile.trim()) throw new Error('Mobile number is required.');
        await signupWithEmail({ name, email, mobile, password, targetClass, targetExam });
        setNotice(
          'Account created! A verification link has been sent to your email. Please verify your email and tap "Refresh Session".'
        );
      } else {
        await resetPassword(email);
        setNotice('Password reset link sent to your email inbox.');
      }
    } catch (err: any) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      onClick={handleClose}
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[430px] overflow-hidden rounded-t-[28px] sm:rounded-[28px] bg-white text-[#111827] shadow-2xl"
      >
        {/* Top-Right Close Icon */}
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close login modal"
          className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 transition"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="max-h-[90dvh] overflow-y-auto px-6 pt-8 pb-6 space-y-5">
          {/* Email Unverified Warning (if applicable) */}
          {user && !user.emailVerified && !user.phoneNumber && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 space-y-2.5 text-xs">
              <div className="flex items-start gap-2 text-amber-900 font-bold">
                <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                <span>Verify your email ({user.email}) to unlock cloud saving, live chat &amp; tests.</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    setLoading(true);
                    try {
                      const ok = await reloadSession();
                      if (ok) {
                        setNotice('Email verified successfully!');
                        handleClose();
                      } else {
                        setError('Email is still unverified. Check spam folder or resend.');
                      }
                    } finally {
                      setLoading(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#4F46E5] px-3 py-1.5 font-bold text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>I Verified — Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setLoading(true);
                    try {
                      await sendVerificationEmail();
                      setNotice('Verification email resent!');
                    } catch (e: any) {
                      setError(e?.message || 'Could not resend verification email.');
                    } finally {
                      setLoading(false);
                    }
                  }}
                  className="rounded-xl border border-amber-300 bg-white px-3 py-1.5 font-semibold text-amber-900"
                >
                  Resend Email
                </button>
              </div>
            </div>
          )}

          {/* Scalloped Yellow Seal Illustration with Study Cloud Emblem (Matching Screenshot 1) */}
          <div className="flex justify-center pt-1">
            <div className="relative flex h-[126px] w-[126px] items-center justify-center">
              <svg viewBox="0 0 140 140" className="h-full w-full" aria-hidden="true">
                {/* Soft cream/yellow scalloped seal */}
                <path
                  d="M70 6 C78 6, 84 14, 92 16 C100 18, 108 13, 114 19 C120 25, 117 34, 121 41 C125 48, 134 52, 134 60 C134 68, 126 73, 126 81 C126 89, 132 97, 127 104 C122 111, 113 111, 107 117 C101 123, 100 132, 92 134 C84 136, 78 128, 70 128 C62 128, 56 136, 48 134 C40 132, 39 123, 33 117 C27 111, 18 111, 13 104 C8 97, 14 89, 14 81 C14 73, 6 68, 6 60 C6 52, 15 48, 19 41 C23 34, 20 25, 26 19 C32 13, 40 18, 48 16 C56 14, 62 6, 70 6 Z"
                  fill="#FEF5BE"
                  stroke="#1F2937"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
                {/* Smartphone outline inside seal */}
                <rect
                  x="43"
                  y="30"
                  width="54"
                  height="88"
                  rx="7"
                  fill="#FFFBEB"
                  stroke="#1F2937"
                  strokeWidth="2.2"
                />
                {/* Top speaker notch */}
                <line
                  x1="63"
                  y1="37"
                  x2="77"
                  y2="37"
                  stroke="#1F2937"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                {/* Bottom two yellow OTP highlight bars */}
                <rect x="53" y="83" width="34" height="7" rx="3.5" fill="#FBBF24" />
                <rect x="53" y="95" width="34" height="7" rx="3.5" fill="#FBBF24" />
              </svg>
              {/* Centered circular Study Cloud emblem inside smartphone */}
              <div className="absolute top-[41px] flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-[#111827] ring-2 ring-[#1F2937] shadow-sm">
                <img
                  src={STUDY_CLOUD_LOGO}
                  alt="Study Cloud"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 font-medium leading-relaxed space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                <span>{error}</span>
              </div>
              {needsConsoleSetup && currentHost && (
                <div className="flex flex-wrap items-center gap-2 pt-1 pl-6">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(currentHost).catch(() => {});
                      setCopiedHost(true);
                      window.setTimeout(() => setCopiedHost(false), 2000);
                    }}
                    className="rounded-lg border border-red-300 bg-white px-2.5 py-1 text-[11px] font-bold text-red-800 hover:bg-red-100 transition"
                  >
                    {copiedHost ? 'Domain Copied!' : `Copy Domain: ${currentHost}`}
                  </button>
                  <a
                    href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700 transition"
                  >
                    Open Firebase Console
                  </a>
                </div>
              )}
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 font-medium leading-relaxed">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{notice}</span>
            </div>
          )}

          {view === 'phone' ? (
            !otpSent ? (
              <form onSubmit={handleSendPhoneOtp} className="space-y-4">
                {/* Headline + Yellow 3-Dot OTP Pill */}
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-['Sora'] text-[18px] sm:text-[19px] font-bold tracking-tight text-[#111827]">
                    Please enter your Mobile Number
                  </h2>
                  <span
                    aria-hidden="true"
                    className="inline-flex items-center gap-1 rounded-full border border-[#B45309]/70 bg-[#FDE047] px-2.5 py-1 shadow-[0_1px_0_rgba(180,83,9,0.2)]"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-white" />
                    <span className="h-1.5 w-1.5 rounded-full bg-white" />
                    <span className="h-1.5 w-1.5 rounded-full bg-white" />
                  </span>
                </div>

                {/* Single Clean Bordered Mobile Input Row */}
                <div className="space-y-1.5">
                  <div className="flex items-center rounded-xl border border-slate-300 bg-white px-3 py-1 transition focus-within:border-[#4F46E5] focus-within:ring-2 focus-within:ring-[#4F46E5]/15">
                    <div className="relative flex items-center shrink-0">
                      <select
                        aria-label="Country code"
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="appearance-none bg-transparent py-2.5 pr-5 text-sm font-semibold text-[#111827] focus:outline-none cursor-pointer tabular-nums"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-0.5 h-3.5 w-3.5 text-slate-600" />
                    </div>

                    <input
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      maxLength={15}
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value.replace(/[^\d+\s-]/g, ''))}
                      placeholder="E.g 9877654335"
                      className="min-w-0 flex-1 bg-transparent pl-3 py-2.5 text-sm font-medium text-[#111827] placeholder:text-slate-400 focus:outline-none tabular-nums"
                    />
                  </div>
                  <p className="text-xs text-slate-500">Enter a 10-digit mobile number</p>
                </div>

                {otpProviderInfo?.gatewayWarning && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-[11px] font-medium text-amber-900 leading-relaxed">
                    {otpProviderInfo.gatewayWarning}
                  </div>
                )}

                {/* Required reCAPTCHA container when falling back to Firebase Phone Auth */}
                <div id="sc-recaptcha-container" className="flex justify-center overflow-x-auto" />

                {/* Get OTP CTA */}
                <button
                  type="submit"
                  disabled={loading || !isPhoneReady}
                  className={`flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold text-white transition ${
                    isPhoneReady
                      ? 'bg-[#4F46E5] hover:bg-[#4338CA] shadow-md active:scale-[0.99]'
                      : 'bg-[#8C939D] cursor-not-allowed'
                  } disabled:opacity-80`}
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Get OTP</span>
                </button>

                {/* Discreet Secondary Login Options */}
                <div className="pt-1 flex flex-wrap items-center justify-center gap-3 text-xs font-semibold text-slate-600">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleGoogle}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-slate-800 transition"
                  >
                    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                    <span>Google Login</span>
                  </button>
                  <span className="text-slate-300" aria-hidden="true">|</span>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setNotice(null);
                      setView('email-login');
                    }}
                    className="hover:text-[#4F46E5] transition"
                  >
                    Email &amp; Password
                  </button>
                </div>
              </form>
            ) : (
              /* Step 2: Verify 6-Digit OTP + Optional Student Name */
              <form onSubmit={handleVerifyPhoneOtp} className="space-y-4">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-['Sora'] text-lg font-bold text-[#111827]">
                      Verify Mobile OTP
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        resetPhoneOtpFlow();
                        setOtpSent(false);
                        setOtpCode('');
                        setError(null);
                        setNotice(null);
                      }}
                      className="text-xs font-bold text-[#4F46E5] hover:underline"
                    >
                      Change Number
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">
                    OTP sent to <span className="font-semibold text-slate-800">{sentPhoneDisplay}</span> ·{' '}
                    {otpTransport === 'server-sms' ? 'from StudyClouds' : 'Phone SMS'}
                  </p>
                </div>

                <div>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit OTP"
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-center text-base font-bold tracking-[0.35em] text-[#111827] tabular-nums focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/15"
                  />
                </div>

                {/* Optional profile setup toggle */}
                <div>
                  <button
                    type="button"
                    onClick={() => setShowProfileFields((p) => !p)}
                    className="text-xs font-semibold text-[#4F46E5] hover:underline"
                  >
                    {showProfileFields
                      ? 'Hide student profile details'
                      : '+ Add your Name & Exam Goal (for New Signup)'}
                  </button>

                  {showProfileFields && (
                    <div className="mt-2.5 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <input
                        type="text"
                        maxLength={80}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your Name (e.g. Anku)"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-[#111827] focus:border-[#4F46E5] focus:outline-none"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={targetClass}
                          onChange={(e) => setTargetClass(e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-[#111827]"
                        >
                          <option value="Class 9">Class 9</option>
                          <option value="Class 10">Class 10</option>
                          <option value="Class 11">Class 11</option>
                          <option value="Class 12">Class 12</option>
                          <option value="Dropper">Dropper</option>
                        </select>
                        <select
                          value={targetExam}
                          onChange={(e) => setTargetExam(e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-[#111827]"
                        >
                          <option value="IIT-JEE">IIT-JEE</option>
                          <option value="NEET">NEET</option>
                          <option value="CBSE Boards">CBSE Boards</option>
                          <option value="UPSC">UPSC</option>
                          <option value="SSC / Govt">SSC / Govt</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loading || otpCode.length < 6}
                  className={`flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold text-white transition ${
                    otpCode.length === 6
                      ? 'bg-[#4F46E5] hover:bg-[#4338CA] shadow-md'
                      : 'bg-[#8C939D] cursor-not-allowed'
                  } disabled:opacity-80`}
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Verify &amp; Continue</span>
                </button>

                <div className="flex items-center justify-between text-xs pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      resetPhoneOtpFlow();
                      setOtpSent(false);
                      setOtpCode('');
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-slate-800"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={loading || resendCooldown > 0}
                    onClick={() => void handleSendPhoneOtp()}
                    className="font-bold text-[#4F46E5] disabled:text-slate-400 tabular-nums"
                  >
                    {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : 'Resend OTP'}
                  </button>
                </div>
              </form>
            )
          ) : (
            /* Secondary Email / Google View */
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setView('phone');
                    setError(null);
                    setNotice(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#4F46E5] hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Mobile OTP Login</span>
                </button>
                <div className="flex items-center gap-2 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setView('email-login')}
                    className={view === 'email-login' ? 'text-[#4F46E5]' : 'text-slate-500'}
                  >
                    Login
                  </button>
                  <span className="text-slate-300">·</span>
                  <button
                    type="button"
                    onClick={() => setView('email-signup')}
                    className={view === 'email-signup' ? 'text-[#4F46E5]' : 'text-slate-500'}
                  >
                    Sign Up
                  </button>
                  <span className="text-slate-300">·</span>
                  <button
                    type="button"
                    onClick={() => setView('reset')}
                    className={view === 'reset' ? 'text-[#4F46E5]' : 'text-slate-500'}
                  >
                    Reset
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogle}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-bold text-[#111827] hover:border-[#4F46E5] transition disabled:opacity-60"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              <form onSubmit={handleEmailSubmit} className="space-y-3">
                {view === 'email-signup' && (
                  <>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Full Student Name"
                        className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-[#111827] focus:border-[#4F46E5] focus:outline-none"
                      />
                    </div>
                    <input
                      type="tel"
                      required
                      maxLength={24}
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="Mobile Number (e.g. +91 9876543210)"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#111827] focus:border-[#4F46E5] focus:outline-none"
                    />
                  </>
                )}

                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    maxLength={160}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email Address"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-[#111827] focus:border-[#4F46E5] focus:outline-none"
                  />
                </div>

                {view !== 'reset' && (
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password (min 6 characters)"
                      className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-[#111827] focus:border-[#4F46E5] focus:outline-none"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] py-3 text-sm font-bold text-white shadow-md transition disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : view === 'reset' ? (
                    <KeyRound className="h-4 w-4" />
                  ) : null}
                  <span>
                    {view === 'email-login'
                      ? 'Sign In'
                      : view === 'email-signup'
                      ? 'Create Account'
                      : 'Send Password Reset Email'}
                  </span>
                </button>
              </form>
            </div>
          )}

          {/* Security Notice & Legal Footer matching Screenshot 1 */}
          <div className="pt-3 space-y-3 border-t border-slate-100">
            <div className="flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-[#2563EB]" />
              <span>
                Never share your <strong className="font-bold text-slate-800">login details</strong> on
                unauthorised apps or websites
              </span>
            </div>

            <div className="text-center text-[11px] text-slate-500">
              By continuing you agree to our{' '}
              <button
                type="button"
                onClick={() => setShowTermsNote((prev) => !prev)}
                className="font-semibold text-slate-800 underline decoration-slate-300 hover:text-[#4F46E5]"
              >
                Terms of use &amp; Privacy Policy
              </button>
            </div>

            {showTermsNote && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 leading-relaxed space-y-2">
                <p>
                  Your mobile number and profile are used solely to secure your Study Cloud session, sync study progress, and save test scores. We never sell student numbers or share OTPs with third parties.
                </p>
                <div className="flex flex-wrap items-center gap-2.5 pt-1 border-t border-slate-200 font-semibold text-slate-700">
                  <a href="/privacy-policy.html" target="_blank" rel="noopener noreferrer" className="hover:text-[#4F46E5] underline">
                    Privacy Policy
                  </a>
                  <a href="/disclaimer.html" target="_blank" rel="noopener noreferrer" className="hover:text-[#4F46E5] underline">
                    Disclaimer
                  </a>
                  <a href="/terms-and-conditions.html" target="_blank" rel="noopener noreferrer" className="hover:text-[#4F46E5] underline">
                    Terms &amp; Conditions
                  </a>
                  <span className="ml-auto text-[10px] text-slate-500">
                    &copy; 2026 Study Cloud
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
