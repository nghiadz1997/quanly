'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Monitor,
  Building2,
  Network,
  DoorOpen,
  Users,
  ArrowLeftRight,
  Wrench,
  ClipboardCheck,
  QrCode,
  BarChart3,
  ShieldCheck,
  History,
  Settings,
  Search,
  Bell,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  X,
  AlertTriangle,
} from 'lucide-react';
import { collection, getDocs, limit, query, where, onSnapshot, doc, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Asset } from '@/types';
import { ASSET_STATUS_LABELS, ASSET_TYPE_LABELS, ROLE_LABELS } from '@/lib/constants';
import { canManageUsers, canManageSettings } from '@/lib/rbac';
import { cn } from '@/lib/utils';

interface NavItem {
  href: string;
  label: string;
  icon: React.ElementType;
  adminOnly?: boolean;
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Tổng quan',
    items: [
      { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { href: '/assets', label: 'Tài sản CNTT', icon: Monitor },
      { href: '/qr', label: 'Quản lý QR Code', icon: QrCode },
    ],
  },
  {
    title: 'Vận hành & Nghiệp vụ',
    items: [
      { href: '/assignments', label: 'Bàn giao thiết bị', icon: ArrowLeftRight },
      { href: '/maintenance', label: 'Bảo trì & Sửa chữa', icon: Wrench },
      { href: '/inventory', label: 'Kiểm kê định kỳ', icon: ClipboardCheck },
      { href: '/reports', label: 'Báo cáo & Thống kê', icon: BarChart3 },
    ],
  },
  {
    title: 'Tổ chức & Nhân sự',
    items: [
      { href: '/campuses', label: 'Cơ sở (7 cơ sở)', icon: Building2 },
      { href: '/departments', label: 'Khoa / Phòng ban', icon: Network },
      { href: '/rooms', label: 'Phòng làm việc / Lab', icon: DoorOpen },
      { href: '/employees', label: 'Nhân sự sử dụng', icon: Users },
    ],
  },
  {
    title: 'Quản trị hệ thống',
    items: [
      { href: '/users', label: 'Tài khoản & Phân quyền', icon: ShieldCheck, adminOnly: true },
      { href: '/activity-logs', label: 'Nhật ký hoạt động', icon: History },
      { href: '/settings', label: 'Cấu hình hệ thống', icon: Settings, adminOnly: true },
    ],
  },
];

const BREADCRUMB_MAP: Record<string, string> = {
  dashboard: 'Dashboard',
  assets: 'Tài sản CNTT',
  new: 'Thêm mới',
  edit: 'Chỉnh sửa',
  campuses: 'Cơ sở',
  departments: 'Khoa / Phòng ban',
  rooms: 'Phòng làm việc',
  employees: 'Nhân sự',
  assignments: 'Bàn giao thiết bị',
  maintenance: 'Bảo trì & Sửa chữa',
  inventory: 'Kiểm kê định kỳ',
  qr: 'Quản lý QR Code',
  reports: 'Báo cáo',
  users: 'Quản trị tài khoản',
  'activity-logs': 'Nhật ký hoạt động',
  settings: 'Cấu hình hệ thống',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { userProfile, logout } = useAuth();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<Asset[]>([]);
  const [searching, setSearching] = useState(false);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [alerts, setAlerts] = useState<
    { id: string; title: string; sub: string; href: string; isInk?: boolean; inkDocId?: string }[]
  >([]);

  const breadcrumbs = useMemo(() => {
    const segments = pathname.split('/').filter(Boolean);
    return segments.map((seg, idx) => ({
      label: BREADCRUMB_MAP[seg] || seg,
      href: '/' + segments.slice(0, idx + 1).join('/'),
      isLast: idx === segments.length - 1,
    }));
  }, [pathname]);

  // Load real operational notifications (broken/repairing assets + real-time ink requests)
  useEffect(() => {
    let active = true;
    let assetAlerts: { id: string; title: string; sub: string; href: string; isInk?: boolean }[] = [];
    let inkAlerts: { id: string; title: string; sub: string; href: string; isInk: boolean; inkDocId: string }[] = [];

    const syncAlerts = () => {
      if (!active) return;
      setAlerts([...inkAlerts, ...assetAlerts]);
    };

    async function loadAssetAlerts() {
      try {
        const q = query(
          collection(db, 'assets'),
          where('isArchived', '==', false),
          where('assetStatus', 'in', ['Repairing', 'Broken']),
          limit(6)
        );
        const snap = await getDocs(q);
        assetAlerts = snap.docs.map((d) => {
          const data = d.data() as Asset;
          return {
            id: d.id,
            title: `${data.assetCode} - ${data.assetName}`,
            sub: `Trạng thái: ${ASSET_STATUS_LABELS[data.assetStatus]}`,
            href: `/assets/${d.id}`,
          };
        });
        syncAlerts();
      } catch {
        // Ignore if index or permissions pending
      }
    }

    loadAssetAlerts();

    const inkQuery = query(
      collection(db, 'ink_requests'),
      where('status', '==', 'Pending'),
      limit(10)
    );
    const unsubscribeInk = onSnapshot(
      inkQuery,
      (snap) => {
        inkAlerts = snap.docs.map((d) => {
          const data = d.data() as {
            assetId: string;
            assetName: string;
            tonerModel?: string;
            roomName?: string;
            campusName?: string;
            requesterName?: string;
          };
          return {
            id: `ink-${d.id}`,
            inkDocId: d.id,
            isInk: true,
            title: `Hết mực: ${data.assetName}`,
            sub: `${data.tonerModel ? `Mã mực: ${data.tonerModel} • ` : ''}${data.roomName || data.campusName || 'Quét QR'}${data.requesterName ? ` (${data.requesterName})` : ''}`,
            href: `/assets/${data.assetId}`,
          };
        });
        syncAlerts();
      },
      () => {
        // Ignore permission errors if rules not deployed yet
      }
    );

    return () => {
      active = false;
      unsubscribeInk();
    };
  }, []);

  // Global Search across Firestore assets
  useEffect(() => {
    const term = searchTerm.trim().toLowerCase();
    if (term.length < 2) {
      setSearchResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const snap = await getDocs(
          query(collection(db, 'assets'), where('isArchived', '==', false), limit(150))
        );
        const matches = snap.docs
          .map((d) => ({ ...(d.data() as Asset), id: d.id }))
          .filter((a) => {
            const hay = [
              a.assetCode,
              a.assetName,
              a.serialNumber,
              a.hostname,
              a.cpu,
              a.cpuModel,
              a.model,
              a.macAddress,
              a.ipAddress,
              a.employeeName,
              a.locationDescription,
            ]
              .filter(Boolean)
              .join(' ')
              .toLowerCase();
            return hay.includes(term);
          })
          .slice(0, 8);
        setSearchResults(matches);
      } catch (err) {
        console.error('Global search error:', err);
      } finally {
        setSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [searchTerm]);

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  return (
    <div className="flex min-h-screen bg-[#F5F7FA] text-[#10243A]">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Left Fixed Sidebar */}
      <aside
        className={cn(
          'no-print fixed inset-y-0 left-0 z-50 flex flex-col border-r border-[#1e3a5f] bg-[#10243A] text-slate-200 transition-all duration-200',
          collapsed ? 'w-16' : 'w-64',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Brand Header */}
        <div className="flex h-14 items-center justify-between border-b border-white/10 px-3.5">
          <Link href="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/nsg-logo.png"
              alt="NSG Logo"
              className="h-8 w-8 shrink-0 rounded-full bg-white p-0.5 object-contain"
            />
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-xs font-bold tracking-wide text-white">
                  NSG IT ASSET
                </p>
                <p className="truncate text-[10px] text-slate-400">
                  Cao đẳng Bách khoa NSG
                </p>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Đóng menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4">
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter((item) => {
              if (!item.adminOnly) return true;
              if (item.href === '/users') return canManageUsers(userProfile);
              if (item.href === '/settings') return canManageSettings(userProfile);
              return false;
            });
            if (visibleItems.length === 0) return null;

            return (
              <div key={group.title}>
                {!collapsed && (
                  <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {group.title}
                  </p>
                )}
                <ul className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      pathname === item.href || pathname.startsWith(`${item.href}/`);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setMobileOpen(false)}
                          title={collapsed ? item.label : undefined}
                          className={cn(
                            'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors',
                            isActive
                              ? 'bg-[#0145C9] text-white'
                              : 'text-slate-300 hover:bg-white/10 hover:text-white',
                            collapsed && 'justify-center px-0'
                          )}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        {/* Collapse Button */}
        <div className="hidden border-t border-white/10 p-2 lg:block">
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="flex w-full items-center justify-center gap-2 rounded-md py-1.5 text-xs text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4" />
                <span>Thu gọn menu</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div
        className={cn(
          'flex min-w-0 flex-1 flex-col transition-all duration-200',
          collapsed ? 'lg:pl-16' : 'lg:pl-64'
        )}
      >
        {/* Top Header */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[#E5E7EB] bg-white px-4 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Mở menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Breadcrumb */}
            <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-xs sm:flex">
              <Link href="/dashboard" className="text-slate-500 hover:text-[#0145C9]">
                NSG ITAM
              </Link>
              {breadcrumbs.map((bc) => (
                <React.Fragment key={bc.href}>
                  <span className="text-slate-300">/</span>
                  {bc.isLast ? (
                    <span className="font-semibold text-[#10243A] truncate max-w-[180px]">
                      {bc.label}
                    </span>
                  ) : (
                    <Link href={bc.href} className="text-slate-500 hover:text-[#0145C9]">
                      {bc.label}
                    </Link>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          {/* Right Controls: Global Search, Notifications, Profile */}
          <div className="flex items-center gap-3">
            {/* Global Search */}
            <div className="relative w-48 sm:w-72 md:w-80">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onFocus={() => setShowSearchDropdown(true)}
                onBlur={() => setTimeout(() => setShowSearchDropdown(false), 200)}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setShowSearchDropdown(true);
                }}
                placeholder="Tìm mã TS, serial, IP, CPU, nhân viên..."
                className="h-9 w-full rounded-md border border-[#E5E7EB] bg-slate-50 pl-8 pr-3 text-xs text-[#10243A] placeholder:text-slate-400 focus:border-[#0145C9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0145C9]/20"
              />
              {showSearchDropdown && searchTerm.trim().length >= 2 && (
                <div className="absolute right-0 mt-1.5 w-80 sm:w-96 rounded-lg border border-[#E5E7EB] bg-white shadow-lg z-50">
                  <div className="border-b border-[#E5E7EB] px-3 py-2 text-[11px] font-semibold text-slate-500">
                    {searching ? 'Đang tìm kiếm...' : `Kết quả tìm kiếm (${searchResults.length})`}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#E5E7EB]">
                    {searchResults.length === 0 && !searching ? (
                      <div className="p-4 text-center text-xs text-slate-500">
                        Không tìm thấy thiết bị phù hợp.
                      </div>
                    ) : (
                      searchResults.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onMouseDown={() => {
                            setShowSearchDropdown(false);
                            setSearchTerm('');
                            router.push(`/assets/${item.id}`);
                          }}
                          className="flex w-full items-start justify-between gap-2 px-3 py-2.5 text-left hover:bg-slate-50 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#0145C9]">
                              {item.assetCode} — {item.assetName}
                            </p>
                            <p className="truncate text-[11px] text-slate-500">
                              {ASSET_TYPE_LABELS[item.assetType]}
                              {item.serialNumber ? ` • SN: ${item.serialNumber}` : ''}
                              {item.employeeName ? ` • ${item.employeeName}` : ''}
                            </p>
                          </div>
                          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                            {ASSET_STATUS_LABELS[item.assetStatus]}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Notification Area */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifications((p) => !p)}
                className="relative rounded-md border border-[#E5E7EB] bg-white p-2 text-slate-600 hover:bg-slate-50 cursor-pointer"
                aria-label="Thông báo"
              >
                <Bell className="h-4 w-4" />
                {alerts.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white">
                    {alerts.length}
                  </span>
                )}
              </button>
              {showNotifications && (
                <div className="absolute right-0 mt-1.5 w-80 rounded-lg border border-[#E5E7EB] bg-white shadow-lg z-50">
                  <div className="flex items-center justify-between border-b border-[#E5E7EB] px-3 py-2">
                    <span className="text-xs font-semibold text-[#10243A]">
                      Cảnh báo thiết bị
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowNotifications(false)}
                      className="text-xs text-slate-400 hover:text-slate-600"
                    >
                      Đóng
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#E5E7EB]">
                    {alerts.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-500">
                        Không có thiết bị lỗi hoặc đang sửa chữa.
                      </div>
                    ) : (
                      alerts.map((al) => (
                        <div
                          key={al.id}
                          className={`flex items-start justify-between gap-2 px-3 py-2.5 hover:bg-slate-50 ${
                            al.isInk ? 'bg-red-50/50' : ''
                          }`}
                        >
                          <Link
                            href={al.href}
                            onClick={() => setShowNotifications(false)}
                            className="flex min-w-0 flex-1 items-start gap-2.5"
                          >
                            <AlertTriangle
                              className={`mt-0.5 h-4 w-4 shrink-0 ${
                                al.isInk ? 'text-red-600' : 'text-amber-500'
                              }`}
                            />
                            <div className="min-w-0">
                              <p
                                className={`truncate text-xs font-medium ${
                                  al.isInk ? 'text-red-700' : 'text-[#10243A]'
                                }`}
                              >
                                {al.title}
                              </p>
                              <p className="text-[11px] text-slate-500">{al.sub}</p>
                            </div>
                          </Link>
                          {al.isInk && al.inkDocId && (
                            <button
                              type="button"
                              onClick={async (e) => {
                                e.stopPropagation();
                                try {
                                  await updateDoc(doc(db, 'ink_requests', al.inkDocId!), {
                                    status: 'Completed',
                                  });
                                } catch {
                                  // ignore
                                }
                              }}
                              className="shrink-0 rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                            >
                              Đã thay
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile & Logout */}
            <div className="flex items-center gap-2 border-l border-[#E5E7EB] pl-3">
              <div className="hidden text-right md:block">
                <p className="text-xs font-semibold text-[#10243A]">
                  {userProfile?.displayName || 'Người dùng'}
                </p>
                <p className="text-[11px] text-slate-500">
                  {userProfile ? ROLE_LABELS[userProfile.role] : '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Đăng xuất"
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Đăng xuất</span>
              </button>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
