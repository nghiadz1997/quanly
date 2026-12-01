import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/contexts/AuthContext';
import { Toaster } from 'sonner';

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin', 'vietnamese'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'NSG IT Asset Management | Trường Cao đẳng Bách khoa Nam Sài Gòn',
  description:
    'Hệ thống Quản trị Tài sản và Thiết bị CNTT tập trung - Phòng Quản trị Thiết bị & Cơ sở vật chất',
  icons: {
    icon: '/nsg-logo.png',
    apple: '/nsg-logo.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={`${inter.variable} h-full`} suppressHydrationWarning>
      <body
        className="min-h-full bg-[#F5F7FA] text-[#10243A] antialiased"
        suppressHydrationWarning
      >
        <AuthProvider>
          {children}
          <Toaster position="top-right" richColors closeButton />
        </AuthProvider>
      </body>
    </html>
  );
}
