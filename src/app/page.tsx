'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';

export default function HomePage() {
  const { firebaseUser, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading) {
      if (firebaseUser) {
        router.replace('/dashboard');
      } else {
        router.replace('/login');
      }
    }
  }, [firebaseUser, loading, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F7FA]">
      <div className="flex flex-col items-center gap-3">
        <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#0145C9] border-t-transparent" />
        <p className="text-sm font-medium text-slate-600">Đang chuyển hướng...</p>
      </div>
    </div>
  );
}
