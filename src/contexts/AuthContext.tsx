import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  User,
  ConfirmationResult,
  RecaptchaVerifier,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  createUserWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  BOOTSTRAP_ADMIN_EMAIL,
  OperationType,
  handleFirestoreError,
  testConnection,
} from '../lib/firebase';
import { getAdventureMetrics, getAdventureState } from '../services/adventureService';

const OTP_SESSION_STORAGE_KEY = 'studycloud_otp_session_v1';

export interface OtpGatewayStatus {
  smsGatewayConfigured: boolean;
  provider: string;
  brand: string;
  otpCredits?: number | null;
  gatewayWarning?: string | null;
}

export interface StudentProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  targetClass: string;
  targetExam: string;
  email?: string;
  mobile?: string;
  xp: number;
  level: number;
  rankTitle: string;
  currentStreak: number;
  completedCount: number;
}

export interface SendPhoneOtpParams {
  phoneE164: string;
  recaptchaContainerId?: string;
  mode?: 'login' | 'signup';
  name?: string;
  targetClass?: string;
  targetExam?: string;
}

export interface VerifyPhoneOtpParams {
  otp: string;
  mode?: 'login' | 'signup';
  name?: string;
  targetClass?: string;
  targetExam?: string;
}

interface AuthContextValue {
  user: User | null;
  profile: StudentProfile | null;
  authReady: boolean;
  isAdmin: boolean;
  otpSessionActive: boolean;
  otpProviderInfo: OtpGatewayStatus | null;
  isPhoneOrEmailVerified: boolean;
  isAuthModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  signupWithEmail: (params: {
    name: string;
    email: string;
    mobile: string;
    password: string;
    targetClass?: string;
    targetExam?: string;
  }) => Promise<void>;
  sendPhoneOtp: (
    params: SendPhoneOtpParams
  ) => Promise<{ transport: 'server-sms' | 'firebase-phone'; maskedPhone: string; provider: string }>;
  verifyPhoneOtp: (params: VerifyPhoneOtpParams) => Promise<void>;
  resetPhoneOtpFlow: () => void;
  sendVerificationEmail: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  reloadSession: () => Promise<boolean>;
  updateStudentProfile: (updates: {
    displayName?: string;
    mobile?: string;
    targetClass?: string;
    targetExam?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [otpSessionToken, setOtpSessionToken] = useState<string | null>(null);
  const [otpProviderInfo, setOtpProviderInfo] = useState<OtpGatewayStatus | null>(null);

  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const confirmationResultRef = useRef<ConfirmationResult | null>(null);
  const pendingOtpMetaRef = useRef<{
    phoneE164: string;
    name?: string;
    targetClass?: string;
    targetExam?: string;
    challengeToken?: string;
    transport: 'server-sms' | 'firebase-phone';
  } | null>(null);

  const clearRecaptcha = useCallback(() => {
    if (recaptchaVerifierRef.current) {
      try {
        recaptchaVerifierRef.current.clear();
      } catch {
        // ignore widget disposal errors
      }
      recaptchaVerifierRef.current = null;
    }
    if (typeof document !== 'undefined') {
      const container = document.getElementById('sc-recaptcha-container');
      if (container) container.innerHTML = '';
    }
  }, []);

  const resetPhoneOtpFlow = useCallback(() => {
    confirmationResultRef.current = null;
    pendingOtpMetaRef.current = null;
    clearRecaptcha();
  }, [clearRecaptcha]);

  const syncUserDocuments = useCallback(
    async (
      firebaseUser: User,
      extras?: { name?: string; mobile?: string; targetClass?: string; targetExam?: string }
    ) => {
      const uid = firebaseUser.uid;
      const metrics = getAdventureMetrics(getAdventureState());
      const isFirebaseVerified = Boolean(firebaseUser.emailVerified || firebaseUser.phoneNumber);
      const fallbackPhoneLabel = firebaseUser.phoneNumber
        ? `Scholar ${firebaseUser.phoneNumber.slice(-4)}`
        : 'Study Scholar';
      const fallbackName = (
        extras?.name ||
        firebaseUser.displayName ||
        firebaseUser.email?.split('@')[0] ||
        fallbackPhoneLabel
      )
        .trim()
        .slice(0, 80);

      let adminFlag =
        firebaseUser.emailVerified &&
        (firebaseUser.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

      if (firebaseUser.emailVerified) {
        try {
          const adminSnap = await getDoc(doc(db, 'admins', uid));
          if (adminSnap.exists()) {
            adminFlag = true;
          }
        } catch {
          // non-admin read
        }
      }
      setIsAdmin(adminFlag);

      const publicPath = `users/${uid}`;
      const privatePath = `users/${uid}/private/info`;

      let existingPublic: any = null;
      let existingPrivate: any = null;

      try {
        const pubSnap = await getDoc(doc(db, 'users', uid));
        if (pubSnap.exists()) existingPublic = pubSnap.data();
      } catch (err) {
        if (isFirebaseVerified) {
          try {
            handleFirestoreError(err, OperationType.GET, publicPath);
          } catch {
            // logged
          }
        }
      }

      try {
        const privSnap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
        if (privSnap.exists()) existingPrivate = privSnap.data();
      } catch {
        // private doc might not exist yet
      }

      const resolvedMobile = (
        extras?.mobile ||
        firebaseUser.phoneNumber ||
        existingPrivate?.mobile ||
        ''
      )
        .trim()
        .slice(0, 24);

      const resolvedProfile: StudentProfile = {
        uid,
        displayName: String(existingPublic?.displayName || fallbackName).slice(0, 80),
        photoURL: existingPublic?.photoURL || firebaseUser.photoURL || undefined,
        targetClass: String(extras?.targetClass || existingPublic?.targetClass || 'Class 12').slice(0, 32),
        targetExam: String(extras?.targetExam || existingPublic?.targetExam || 'IIT-JEE').slice(0, 40),
        email: existingPrivate?.email || firebaseUser.email || undefined,
        mobile: resolvedMobile,
        xp: Math.max(Number(existingPublic?.xp || 0), metrics.xp),
        level: Math.max(Number(existingPublic?.level || 1), metrics.level),
        rankTitle: String(existingPublic?.rankTitle || metrics.rank).slice(0, 48),
        currentStreak: Math.max(Number(existingPublic?.currentStreak || 0), metrics.currentStreak),
        completedCount: Math.max(Number(existingPublic?.completedCount || 0), metrics.completedCount),
      };

      setProfile(resolvedProfile);

      if (!isFirebaseVerified) {
        return;
      }

      if (!existingPublic) {
        try {
          await setDoc(doc(db, 'users', uid), {
            uid,
            displayName: resolvedProfile.displayName,
            ...(resolvedProfile.photoURL ? { photoURL: resolvedProfile.photoURL.slice(0, 512) } : {}),
            targetClass: resolvedProfile.targetClass,
            targetExam: resolvedProfile.targetExam,
            xp: resolvedProfile.xp,
            level: resolvedProfile.level,
            rankTitle: resolvedProfile.rankTitle,
            currentStreak: resolvedProfile.currentStreak,
            completedCount: resolvedProfile.completedCount,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          try {
            handleFirestoreError(err, OperationType.WRITE, publicPath);
          } catch {
            // keep UI functional while logging diagnostic payload
          }
        }
      }

      if (!existingPrivate && (firebaseUser.email || resolvedMobile)) {
        try {
          await setDoc(doc(db, 'users', uid, 'private', 'info'), {
            uid,
            ...(firebaseUser.email ? { email: firebaseUser.email.slice(0, 160) } : {}),
            ...(resolvedMobile ? { mobile: resolvedMobile } : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          try {
            localStorage.removeItem('studycloud_pending_mobile');
          } catch {
            // ignore
          }
        } catch (err) {
          try {
            handleFirestoreError(err, OperationType.WRITE, privatePath);
          } catch {
            // keep UI functional while logging diagnostic payload
          }
        }
      }
    },
    []
  );

  // Query backend SMS OTP gateway readiness
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/auth/otp/status');
        const data = await res.json().catch(() => null);
        if (!cancelled && data?.success) {
          setOtpProviderInfo({
            smsGatewayConfigured: Boolean(data.smsGatewayConfigured),
            provider: String(data.provider || 'firebase-phone'),
            brand: String(data.brand || 'StudyClouds'),
            otpCredits: typeof data.otpCredits === 'number' ? data.otpCredits : null,
            gatewayWarning: data.gatewayWarning ? String(data.gatewayWarning) : null,
          });
        }
      } catch {
        // fallback cleanly
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        setOtpSessionToken(null);
        await syncUserDocuments(u);
        setAuthReady(true);
        return;
      }

      // Check StudyClouds SMS OTP session if Firebase session is not active
      let restored = false;
      try {
        const storedToken = localStorage.getItem(OTP_SESSION_STORAGE_KEY);
        if (storedToken) {
          const resp = await fetch('/api/auth/otp/me', {
            headers: { Authorization: `Bearer ${storedToken}` },
          });
          const data = await resp.json().catch(() => null);
          if (resp.ok && data?.success && data.profile) {
            const metrics = getAdventureMetrics(getAdventureState());
            setOtpSessionToken(storedToken);
            setProfile({
              uid: String(data.profile.uid),
              displayName: String(data.profile.displayName || 'Study Scholar'),
              targetClass: String(data.profile.targetClass || 'Class 12'),
              targetExam: String(data.profile.targetExam || 'IIT-JEE'),
              mobile: String(data.profile.mobile || ''),
              xp: Math.max(Number(data.profile.xp || 0), metrics.xp),
              level: Math.max(Number(data.profile.level || 1), metrics.level),
              rankTitle: String(data.profile.rankTitle || metrics.rank),
              currentStreak: Math.max(Number(data.profile.currentStreak || 0), metrics.currentStreak),
              completedCount: Math.max(Number(data.profile.completedCount || 0), metrics.completedCount),
            });
            setIsAdmin(false);
            restored = true;
          } else if (resp.status === 401 || resp.status === 404) {
            localStorage.removeItem(OTP_SESSION_STORAGE_KEY);
          }
        }
      } catch {
        // offline or transient failure
      }

      if (!restored) {
        setOtpSessionToken(null);
        setProfile(null);
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [syncUserDocuments]);

  const loginWithGoogle = async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    await syncUserDocuments(cred.user);
    setIsAuthModalOpen(false);
  };

  const loginWithEmail = async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    await syncUserDocuments(cred.user);
    setIsAuthModalOpen(false);
  };

  const signupWithEmail = async (params: {
    name: string;
    email: string;
    mobile: string;
    password: string;
    targetClass?: string;
    targetExam?: string;
  }) => {
    const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
    if (params.name.trim()) {
      await updateProfile(cred.user, { displayName: params.name.trim().slice(0, 80) });
    }
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // non-fatal if email verification rate limited
    }
    try {
      localStorage.setItem('studycloud_pending_mobile', params.mobile.trim().slice(0, 24));
      localStorage.setItem('studycloud_player_name_v1', params.name.trim().slice(0, 32));
    } catch {
      // ignore
    }
    await syncUserDocuments(cred.user, {
      name: params.name,
      mobile: params.mobile,
      targetClass: params.targetClass,
      targetExam: params.targetExam,
    });
  };

  const sendPhoneOtp = async (
    params: SendPhoneOtpParams
  ): Promise<{ transport: 'server-sms' | 'firebase-phone'; maskedPhone: string; provider: string }> => {
    const cleanPhone = params.phoneE164.trim();

    // 1. Try branded StudyClouds SMS Gateway first if configured on server
    let res: Response | null = null;
    let data: any = null;
    try {
      res = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          name: params.name,
          targetClass: params.targetClass,
          targetExam: params.targetExam,
        }),
      });
      data = await res.json().catch(() => null);
    } catch {
      res = null;
      data = null;
    }

    if (res && res.ok && data?.success) {
      pendingOtpMetaRef.current = {
        phoneE164: cleanPhone,
        name: params.name,
        targetClass: params.targetClass,
        targetExam: params.targetExam,
        challengeToken: data.challengeToken ? String(data.challengeToken) : undefined,
        transport: 'server-sms',
      };
      return {
        transport: 'server-sms',
        maskedPhone: String(data.maskedPhone || cleanPhone),
        provider: String(data.provider || 'sms'),
      };
    }

    const msgStr = String(data?.message || '');
    const shouldFallbackToFirebase =
      !res ||
      res.status === 501 ||
      res.status === 404 ||
      Boolean(data?.providerNotConfigured) ||
      Boolean(data?.fallbackToFirebase) ||
      /20003|authentication error|invalid username|not configured/i.test(msgStr);

    if (!shouldFallbackToFirebase) {
      throw new Error(msgStr || 'Could not send OTP to this mobile number.');
    }

    setOtpProviderInfo({
      smsGatewayConfigured: false,
      provider: 'firebase-phone',
      brand: 'StudyClouds',
      gatewayWarning: msgStr || null,
    });

    // 2. Fallback to Firebase Phone Auth real SMS OTP
    clearRecaptcha();
    const containerId = params.recaptchaContainerId || 'sc-recaptcha-container';
    const containerEl = typeof document !== 'undefined' ? document.getElementById(containerId) : null;
    if (!containerEl) {
      throw new Error('Verification widget is not ready. Please reopen and try again.');
    }

    let confirmation;
    try {
      const verifier = new RecaptchaVerifier(auth, containerEl, { size: 'invisible' });
      recaptchaVerifierRef.current = verifier;
      confirmation = await signInWithPhoneNumber(auth, cleanPhone, verifier);
    } catch (err: any) {
      const code = String(err?.code || '');
      if (
        code.includes('captcha-check-failed') ||
        code.includes('invalid-app-credential') ||
        code.includes('missing-client-identifier')
      ) {
        clearRecaptcha();
        const fallbackVerifier = new RecaptchaVerifier(auth, containerEl, { size: 'normal' });
        recaptchaVerifierRef.current = fallbackVerifier;
        confirmation = await signInWithPhoneNumber(auth, cleanPhone, fallbackVerifier);
      } else {
        throw err;
      }
    }

    confirmationResultRef.current = confirmation;
    pendingOtpMetaRef.current = {
      phoneE164: cleanPhone,
      name: params.name,
      targetClass: params.targetClass,
      targetExam: params.targetExam,
      transport: 'firebase-phone',
    };

    return {
      transport: 'firebase-phone',
      maskedPhone: cleanPhone,
      provider: 'firebase-phone',
    };
  };

  const verifyPhoneOtp = async (params: VerifyPhoneOtpParams): Promise<void> => {
    const pending = pendingOtpMetaRef.current;
    if (!pending) {
      throw new Error('Please request an OTP first.');
    }
    const cleanOtp = params.otp.replace(/\D/g, '').trim();
    if (cleanOtp.length !== 6) {
      throw new Error('Please enter the 6-digit OTP code.');
    }

    if (pending.transport === 'server-sms') {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: pending.phoneE164,
          otp: cleanOtp,
          challengeToken: pending.challengeToken,
          name: params.name || pending.name,
          targetClass: params.targetClass || pending.targetClass,
          targetExam: params.targetExam || pending.targetExam,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data.token || !data.profile) {
        throw new Error(data?.message || 'OTP verification failed. Please check the code.');
      }

      try {
        localStorage.setItem(OTP_SESSION_STORAGE_KEY, String(data.token));
        if (data.profile?.displayName) {
          localStorage.setItem('studycloud_player_name_v1', String(data.profile.displayName).slice(0, 32));
        }
      } catch {
        // ignore storage quota errors
      }

      const metrics = getAdventureMetrics(getAdventureState());
      setOtpSessionToken(String(data.token));
      setProfile({
        uid: String(data.profile.uid),
        displayName: String(data.profile.displayName || 'Study Scholar'),
        targetClass: String(data.profile.targetClass || 'Class 12'),
        targetExam: String(data.profile.targetExam || 'IIT-JEE'),
        mobile: String(data.profile.mobile || pending.phoneE164),
        xp: Math.max(Number(data.profile.xp || 0), metrics.xp),
        level: Math.max(Number(data.profile.level || 1), metrics.level),
        rankTitle: String(data.profile.rankTitle || metrics.rank),
        currentStreak: Math.max(Number(data.profile.currentStreak || 0), metrics.currentStreak),
        completedCount: Math.max(Number(data.profile.completedCount || 0), metrics.completedCount),
      });
      setIsAdmin(false);
      resetPhoneOtpFlow();
      setIsAuthModalOpen(false);
      return;
    }

    // Firebase Phone Auth confirmation
    const confirmation = confirmationResultRef.current;
    if (!confirmation) {
      throw new Error('OTP session expired. Please request a fresh OTP.');
    }

    const cred = await confirmation.confirm(cleanOtp);
    const chosenName = (params.name || pending.name || '').trim().slice(0, 80);
    if (chosenName && !cred.user.displayName) {
      try {
        await updateProfile(cred.user, { displayName: chosenName });
      } catch {
        // non-fatal
      }
    }

    try {
      if (chosenName) {
        localStorage.setItem('studycloud_player_name_v1', chosenName.slice(0, 32));
      }
    } catch {
      // ignore
    }

    await syncUserDocuments(cred.user, {
      name: chosenName || cred.user.displayName || undefined,
      mobile: cred.user.phoneNumber || pending.phoneE164,
      targetClass: params.targetClass || pending.targetClass,
      targetExam: params.targetExam || pending.targetExam,
    });
    resetPhoneOtpFlow();
    setIsAuthModalOpen(false);
  };

  const sendVerificationEmail = async () => {
    if (!auth.currentUser) throw new Error('Please sign in first.');
    await sendEmailVerification(auth.currentUser);
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const reloadSession = async (): Promise<boolean> => {
    if (!auth.currentUser) return Boolean(otpSessionToken);
    await auth.currentUser.reload();
    const refreshed = auth.currentUser;
    setUser(refreshed);
    let pendingMobile = '';
    try {
      pendingMobile = localStorage.getItem('studycloud_pending_mobile') || '';
    } catch {
      // ignore
    }
    await syncUserDocuments(refreshed, pendingMobile ? { mobile: pendingMobile } : undefined);
    return Boolean(refreshed.emailVerified || refreshed.phoneNumber);
  };

  const updateStudentProfile = async (updates: {
    displayName?: string;
    mobile?: string;
    targetClass?: string;
    targetExam?: string;
  }) => {
    const current = auth.currentUser;

    // Update StudyClouds SMS OTP session profile if signed in via server SMS gateway
    if (!current && otpSessionToken) {
      const resp = await fetch('/api/auth/otp/profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${otpSessionToken}`,
        },
        body: JSON.stringify({
          displayName: updates.displayName,
          targetClass: updates.targetClass,
          targetExam: updates.targetExam,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.success) {
        throw new Error(data?.message || 'Could not update profile.');
      }
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              displayName: String(data.profile?.displayName || updates.displayName || prev.displayName),
              targetClass: String(data.profile?.targetClass || updates.targetClass || prev.targetClass),
              targetExam: String(data.profile?.targetExam || updates.targetExam || prev.targetExam),
            }
          : prev
      );
      return;
    }

    if (!current) throw new Error('Sign in required.');
    const nextName = (updates.displayName ?? profile?.displayName ?? current.displayName ?? 'Scholar')
      .trim()
      .slice(0, 80);
    if (updates.displayName && updates.displayName.trim()) {
      await updateProfile(current, { displayName: nextName });
    }
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            displayName: nextName,
            mobile: updates.mobile ?? prev.mobile,
            targetClass: updates.targetClass ?? prev.targetClass,
            targetExam: updates.targetExam ?? prev.targetExam,
          }
        : prev
    );

    if (!current.emailVerified && !current.phoneNumber) return;

    const publicRef = doc(db, 'users', current.uid);
    try {
      const pubSnap = await getDoc(publicRef);
      if (pubSnap.exists()) {
        await updateDoc(publicRef, {
          displayName: nextName,
          ...(updates.targetClass ? { targetClass: updates.targetClass.slice(0, 32) } : {}),
          ...(updates.targetExam ? { targetExam: updates.targetExam.slice(0, 40) } : {}),
          updatedAt: serverTimestamp(),
        });
      } else {
        const metrics = getAdventureMetrics(getAdventureState());
        await setDoc(publicRef, {
          uid: current.uid,
          displayName: nextName,
          ...(current.photoURL ? { photoURL: current.photoURL.slice(0, 512) } : {}),
          targetClass: (updates.targetClass || profile?.targetClass || 'Class 12').slice(0, 32),
          targetExam: (updates.targetExam || profile?.targetExam || 'IIT-JEE').slice(0, 40),
          xp: Math.max(Number(profile?.xp || 0), metrics.xp),
          level: Math.max(Number(profile?.level || 1), metrics.level),
          rankTitle: String(profile?.rankTitle || metrics.rank).slice(0, 48),
          currentStreak: Math.max(Number(profile?.currentStreak || 0), metrics.currentStreak),
          completedCount: Math.max(Number(profile?.completedCount || 0), metrics.completedCount),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${current.uid}`);
    }

    if (updates.mobile !== undefined) {
      const privateRef = doc(db, 'users', current.uid, 'private', 'info');
      const trimmedMobile = updates.mobile.trim().slice(0, 24);
      try {
        const privSnap = await getDoc(privateRef);
        if (privSnap.exists()) {
          if (trimmedMobile) {
            await updateDoc(privateRef, {
              mobile: trimmedMobile,
              updatedAt: serverTimestamp(),
            });
          }
        } else if (current.email || trimmedMobile || current.phoneNumber) {
          const fallbackMobile = trimmedMobile || current.phoneNumber || '';
          await setDoc(privateRef, {
            uid: current.uid,
            ...(current.email ? { email: current.email.slice(0, 160) } : {}),
            ...(fallbackMobile ? { mobile: fallbackMobile.slice(0, 24) } : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${current.uid}/private/info`);
      }
    }
  };

  const logout = async () => {
    try {
      localStorage.removeItem(OTP_SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
    setOtpSessionToken(null);
    resetPhoneOtpFlow();
    if (auth.currentUser) {
      await signOut(auth);
    }
    setProfile(null);
    setIsAdmin(false);
  };

  const getIdToken = async (): Promise<string | null> => {
    if (auth.currentUser) {
      try {
        return await auth.currentUser.getIdToken();
      } catch {
        return null;
      }
    }
    return otpSessionToken;
  };

  const otpSessionActive = Boolean(otpSessionToken);
  const isPhoneOrEmailVerified = Boolean(user?.emailVerified || user?.phoneNumber || otpSessionActive);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        isAdmin,
        otpSessionActive,
        otpProviderInfo,
        isPhoneOrEmailVerified,
        isAuthModalOpen,
        openAuthModal: () => setIsAuthModalOpen(true),
        closeAuthModal: () => setIsAuthModalOpen(false),
        loginWithGoogle,
        loginWithEmail,
        signupWithEmail,
        sendPhoneOtp,
        verifyPhoneOtp,
        resetPhoneOtpFlow,
        sendVerificationEmail,
        resetPassword,
        reloadSession,
        updateStudentProfile,
        logout,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
