'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, Mail, Eye, EyeOff, ShieldCheck, AlertCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { toast } from 'sonner';

const loginSchema = z.object({
  email: z.string().email('Email không hợp lệ'),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const { firebaseUser, loading, login, resetPassword } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetting, setResetting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  useEffect(() => {
    if (!loading && firebaseUser) {
      router.replace('/dashboard');
    }
  }, [firebaseUser, loading, router]);

  const onSubmit = async (values: LoginFormValues) => {
    setErrorMessage(null);
    try {
      await login(values.email, values.password);
      toast.success('Đăng nhập thành công');
      router.replace('/dashboard');
    } catch (err: unknown) {
      const code = (err as { code?: string; message?: string })?.code || '';
      const msg = (err as { message?: string })?.message || '';
      if (msg === 'ACCOUNT_DISABLED') {
        setErrorMessage('Tài khoản đã bị vô hiệu hóa. Vui lòng liên hệ Quản trị viên.');
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setErrorMessage('Email hoặc mật khẩu không chính xác.');
      } else if (code === 'auth/too-many-requests') {
        setErrorMessage('Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ít phút.');
      } else if (code === 'auth/user-disabled') {
        setErrorMessage('Tài khoản đã bị khóa trên hệ thống xác thực.');
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMessage('Phương thức đăng nhập Email/Password chưa được bật trên Firebase Authentication.');
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMessage('Domain hiện tại chưa được thêm vào Authorized domains trên Firebase Authentication.');
      } else if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
        setErrorMessage('Lỗi phân quyền Firestore (permission-denied). Vui lòng publish file firestore.rules lên Firebase Console.');
      } else {
        setErrorMessage(
          `Đăng nhập thất bại (${code || msg || 'Lỗi không xác định'}). Vui lòng kiểm tra cấu hình Firebase và thử lại.`
        );
      }
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim()) {
      toast.error('Vui lòng nhập địa chỉ email');
      return;
    }
    setResetting(true);
    try {
      await resetPassword(resetEmail);
      toast.success('Đã gửi email khôi phục mật khẩu. Vui lòng kiểm tra hộp thư.');
      setResetOpen(false);
      setResetEmail('');
    } catch {
      toast.error('Không thể gửi email khôi phục. Vui lòng kiểm tra lại địa chỉ email.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F5F7FA] px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        {/* Header Brand */}
        <div className="mb-6 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/nsg-logo.png"
            alt="Logo Trường Cao đẳng Bách khoa Nam Sài Gòn"
            className="mx-auto mb-3 h-24 w-24 rounded-full bg-white p-1 object-contain shadow-sm border border-[#E5E7EB]"
          />
          <h1 className="text-xl font-bold tracking-tight text-[#10243A]">
            NSG IT ASSET MANAGEMENT
          </h1>
          <p className="mt-1 text-xs font-medium uppercase tracking-wider text-slate-500">
            Trường Cao đẳng Bách khoa Nam Sài Gòn
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Phòng Quản trị Thiết bị &amp; Cơ sở vật chất
          </p>
        </div>

        {/* Login Card */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center gap-2 border-b border-[#E5E7EB] pb-3">
            <ShieldCheck className="h-5 w-5 text-[#0145C9]" />
            <div>
              <h2 className="text-sm font-semibold text-[#10243A]">
                Đăng nhập hệ thống quản trị
              </h2>
              <p className="text-xs text-slate-500">
                Chỉ dành cho cán bộ được cấp tài khoản nội bộ
              </p>
            </div>
          </div>

          {errorMessage && (
            <div className="mb-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#10243A]">
                Email công vụ
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  type="email"
                  placeholder="ten.canbo@nsg.edu.vn"
                  className="pl-9"
                  autoComplete="email"
                  {...register('email')}
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-medium text-[#10243A]">
                  Mật khẩu
                </label>
                <button
                  type="button"
                  onClick={() => setResetOpen(true)}
                  className="text-xs font-medium text-[#0145C9] hover:underline cursor-pointer"
                >
                  Quên mật khẩu?
                </button>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  className="pl-9 pr-9"
                  autoComplete="current-password"
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label="Hiện/ẩn mật khẩu"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
              )}
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </Button>
          </form>

          <p className="mt-4 text-center text-[11px] text-slate-400">
            Hệ thống không hỗ trợ tự đăng ký tài khoản công khai. Liên hệ Phòng Quản trị Thiết bị để được cấp quyền.
          </p>
        </div>
      </div>

      {/* Reset Password Modal */}
      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Khôi phục mật khẩu"
        description="Nhập email tài khoản của bạn để nhận liên kết đặt lại mật khẩu."
        maxWidth="sm"
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#10243A]">
              Địa chỉ Email
            </label>
            <Input
              type="email"
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              placeholder="ten.canbo@nsg.edu.vn"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResetOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={resetting}>
              {resetting ? 'Đang gửi...' : 'Gửi email khôi phục'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
