'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, getFirebaseAnalytics, hasFirebaseConfig } from '@/lib/firebase/client';
import { logActivity } from '@/lib/firebase/activity-logger';
import { UserProfile } from '@/types';

interface AuthContextValue {
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  loading: boolean;
  authError: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const BOOTSTRAP_SUPER_ADMIN_EMAILS = ['trongnghia@nsg.edu.vn'];

function isBootstrapSuperAdmin(email?: string | null): boolean {
  return Boolean(email && BOOTSTRAP_SUPER_ADMIN_EMAILS.includes(email.toLowerCase()));
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const fetchUserProfile = useCallback(async (user: User): Promise<UserProfile | null> => {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    const isSuper = isBootstrapSuperAdmin(user.email);

    if (!snap.exists()) {
      const initialProfile: UserProfile = {
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || (isSuper ? 'Trọng Nghĩa (Super Admin)' : user.email?.split('@')[0] || 'Người dùng'),
        role: isSuper ? 'super_admin' : 'viewer',
        campusIds: [],
        departmentIds: [],
        isActive: true,
      };
      await setDoc(userRef, {
        ...initialProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      });
      return initialProfile;
    }

    const data = snap.data() as UserProfile;
    if (isSuper && (data.role !== 'super_admin' || !data.isActive)) {
      await updateDoc(userRef, {
        role: 'super_admin',
        isActive: true,
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      });
      return { ...data, uid: user.uid, role: 'super_admin', isActive: true };
    }

    if (data.isActive === false) {
      return { ...data, uid: user.uid };
    }

    await updateDoc(userRef, {
      lastLoginAt: serverTimestamp(),
    }).catch(() => {});

    return {
      ...data,
      uid: user.uid,
    };
  }, []);

  useEffect(() => {
    if (!hasFirebaseConfig) {
      setAuthError(
        'Chưa cấu hình biến môi trường Firebase (NEXT_PUBLIC_FIREBASE_API_KEY). Vui lòng thêm Environment Variables trên Vercel và Redeploy.'
      );
      setLoading(false);
      return;
    }
    getFirebaseAnalytics();

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setLoading(true);
      setAuthError(null);
      if (!user) {
        setFirebaseUser(null);
        setUserProfile(null);
        setLoading(false);
        return;
      }

      try {
        const profile = await fetchUserProfile(user);
        if (profile && !profile.isActive) {
          await signOut(auth);
          setFirebaseUser(null);
          setUserProfile(null);
          setAuthError('Tài khoản của bạn đã bị vô hiệu hóa. Vui lòng liên hệ Quản trị viên.');
        } else {
          setFirebaseUser(user);
          setUserProfile(profile);
        }
      } catch (error) {
        console.warn('Error loading user profile:', error);
        setFirebaseUser(user);
        setUserProfile(null);
        setAuthError(
          'Không thể truy cập Firestore (Missing or insufficient permissions). Vui lòng publish file firestore.rules lên Firebase Console.'
        );
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [fetchUserProfile]);

  const login = async (email: string, password: string) => {
    if (!hasFirebaseConfig) {
      throw new Error('FIREBASE_NOT_CONFIGURED');
    }
    setAuthError(null);
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    const profile = await fetchUserProfile(cred.user);
    if (profile && !profile.isActive) {
      await signOut(auth);
      throw new Error('ACCOUNT_DISABLED');
    }
    setFirebaseUser(cred.user);
    setUserProfile(profile);
    await logActivity({
      userId: cred.user.uid,
      userName: profile?.displayName || cred.user.email || 'User',
      action: 'LOGIN',
      module: 'auth',
      targetId: cred.user.uid,
      targetName: cred.user.email || '',
      description: `Đăng nhập hệ thống (${cred.user.email})`,
    });
  };

  const logout = async () => {
    if (firebaseUser) {
      await logActivity({
        userId: firebaseUser.uid,
        userName: userProfile?.displayName || firebaseUser.email || 'User',
        action: 'LOGOUT',
        module: 'auth',
        targetId: firebaseUser.uid,
        targetName: firebaseUser.email || '',
        description: `Đăng xuất hệ thống (${firebaseUser.email})`,
      });
    }
    await signOut(auth);
    setFirebaseUser(null);
    setUserProfile(null);
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const refreshProfile = async () => {
    if (!firebaseUser) return;
    const profile = await fetchUserProfile(firebaseUser);
    setUserProfile(profile);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        userProfile,
        loading,
        authError,
        login,
        logout,
        resetPassword,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
