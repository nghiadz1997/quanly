'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { UserRole } from '@/types';
import { ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

export function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { firebaseUser, userProfile, loading, authError } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !firebaseUser) {
      router.replace('/login');
    }
  }, [loading, firebaseUser, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FA]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#0145C9] border-t-transparent" />
          <p className="text-sm font-medium text-slate-600">
            Đang xác thực phiên làm việc...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return null;
  }

  if (authError || (userProfile && !userProfile.isActive)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FA] p-4">
        <div className="max-w-md rounded-lg border border-red-200 bg-white p-6 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-red-600" />
          <h2 className="mt-3 text-base font-semibold text-[#10243A]">
            Không thể truy cập hệ thống
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {authError || 'Tài khoản của bạn đã bị khóa hoặc chưa được cấp quyền.'}
          </p>
          <Button className="mt-4" onClick={() => router.replace('/login')}>
            Quay lại đăng nhập
          </Button>
        </div>
      </div>
    );
  }

  if (allowedRoles && userProfile && !allowedRoles.includes(userProfile.role)) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="max-w-md rounded-lg border border-[#E5E7EB] bg-white p-6 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" />
          <h2 className="mt-3 text-base font-semibold text-[#10243A]">
            Không đủ quyền truy cập
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Vai trò hiện tại của bạn không được phép truy cập chức năng này.
          </p>
          <Button
            variant="outline"
            className="mt-4"
            onClick={() => router.push('/dashboard')}
          >
            Về Dashboard
          </Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
