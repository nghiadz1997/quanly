'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import { useAuth } from '@/contexts/AuthContext';
import { canManageAssets } from '@/lib/rbac';
import { ActivityLog, Asset, Campus, Department, MaintenanceTicket } from '@/types';
import {
  ASSET_STATUS_COLORS,
  ASSET_STATUS_LABELS,
  ASSET_TYPE_LABELS,
  CONDITION_STATUS_LABELS,
} from '@/lib/constants';
import { formatDateTime, formatVND } from '@/lib/utils';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Monitor,
  Laptop,
  Printer,
  ScanLine,
  Network,
  CheckCircle2,
  Package,
  Wrench,
  Archive,
  Plus,
  HardDrive,
  QrCode,
  ClipboardCheck,
  Wallet,
  ShieldAlert,
  Activity,
  Building2,
} from 'lucide-react';

const CHART_COLORS = [
  '#0145C9',
  '#059669',
  '#D97706',
  '#DC2626',
  '#0284C7',
  '#10243A',
  '#64748B',
];

export default function DashboardPage() {
  const { userProfile } = useAuth();
  const canCreate = canManageAssets(userProfile);

  const [assets, setAssets] = useState<Asset[]>([]);
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [tickets, setTickets] = useState<MaintenanceTicket[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [selectedCampus, setSelectedCampus] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const [aSnap, cSnap, dSnap, tSnap, lSnap] = await Promise.all([
          getDocs(query(collection(db, 'assets'), where('isArchived', '==', false))),
          getDocs(query(collection(db, 'campuses'), orderBy('code', 'asc'))),
          getDocs(collection(db, 'departments')),
          getDocs(collection(db, 'maintenance_tickets')),
          getDocs(
            query(
              collection(db, 'activity_logs'),
              orderBy('timestamp', 'desc'),
              limit(8)
            )
          ),
        ]);
        setAssets(aSnap.docs.map((d) => ({ ...(d.data() as Asset), id: d.id })));
        setCampuses(cSnap.docs.map((c) => ({ ...(c.data() as Campus), id: c.id })));
        setDepartments(dSnap.docs.map((d) => ({ ...(d.data() as Department), id: d.id })));
        setTickets(
          tSnap.docs.map((t) => ({ ...(t.data() as MaintenanceTicket), id: t.id }))
        );
        setLogs(lSnap.docs.map((l) => ({ ...(l.data() as ActivityLog), id: l.id })));
      } catch (err) {
        console.warn('Dashboard load warning:', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const filteredAssets = useMemo(() => {
    if (!selectedCampus) return assets;
    return assets.filter((a) => a.campusId === selectedCampus);
  }, [assets, selectedCampus]);

  const kpis = useMemo(() => {
    const countType = (t: Asset['assetType']) =>
      filteredAssets.filter((a) => a.assetType === t).length;
    const countStatus = (s: Asset['assetStatus']) =>
      filteredAssets.filter((a) => a.assetStatus === s).length;

    const total = filteredAssets.length;
    const inUse = countStatus('InUse');
    const totalValue = filteredAssets.reduce((sum, a) => sum + (a.purchasePrice || 0), 0);
    const utilizationRate = total > 0 ? Math.round((inUse / total) * 100) : 0;

    const now = Date.now();
    const in90Days = now + 90 * 24 * 60 * 60 * 1000;
    const expiringWarranty = filteredAssets.filter((a) => {
      if (!a.warrantyEnd) return false;
      const ts = new Date(a.warrantyEnd).getTime();
      return ts >= now && ts <= in90Days;
    }).length;

    const openTickets = tickets.filter(
      (t) =>
        (!selectedCampus || t.campusId === selectedCampus) &&
        t.ticketStatus !== 'Closed' &&
        t.ticketStatus !== 'Resolved'
    ).length;

    return {
      total,
      totalValue,
      utilizationRate,
      expiringWarranty,
      openTickets,
      desktop: countType('DesktopComputer'),
      laptop: countType('Laptop'),
      monitor: countType('Monitor'),
      printer: countType('Printer'),
      scanner: countType('Scanner'),
      network: countType('NetworkDevice'),
      inUse,
      spare: countStatus('Spare'),
      repairing: countStatus('Repairing'),
      broken: countStatus('Broken'),
      retired: countStatus('Retired') + countStatus('LiquidationPending'),
    };
  }, [filteredAssets, tickets, selectedCampus]);

  const byCampusChart = useMemo(() => {
    return campuses.map((c) => ({
      name: c.code,
      count: assets.filter((a) => a.campusId === c.id).length,
    }));
  }, [campuses, assets]);

  const byTypeChart = useMemo(() => {
    const map = new Map<string, number>();
    filteredAssets.forEach((a) => {
      const label = ASSET_TYPE_LABELS[a.assetType];
      map.set(label, (map.get(label) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }, [filteredAssets]);

  const byStatusChart = useMemo(() => {
    const map = new Map<string, number>();
    filteredAssets.forEach((a) => {
      const label = ASSET_STATUS_LABELS[a.assetStatus];
      map.set(label, (map.get(label) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [filteredAssets]);

  const byDeptChart = useMemo(() => {
    const deptMap = new Map(departments.map((d) => [d.id, d.name]));
    const map = new Map<string, number>();
    filteredAssets.forEach((a) => {
      const label = a.departmentId ? deptMap.get(a.departmentId) || 'Khác' : 'Chưa phân đơn vị';
      map.set(label, (map.get(label) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .slice(0, 8);
  }, [filteredAssets, departments]);

  const byConditionChart = useMemo(() => {
    const map = new Map<string, number>();
    filteredAssets.forEach((a) => {
      const label = CONDITION_STATUS_LABELS[a.conditionStatus];
      map.set(label, (map.get(label) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }, [filteredAssets]);

  const repairingList = useMemo(
    () => filteredAssets.filter((a) => a.assetStatus === 'Repairing').slice(0, 5),
    [filteredAssets]
  );
  const brokenList = useMemo(
    () => filteredAssets.filter((a) => a.assetStatus === 'Broken').slice(0, 5),
    [filteredAssets]
  );
  const unassignedList = useMemo(
    () => filteredAssets.filter((a) => !a.employeeId && a.assetStatus !== 'Retired').slice(0, 5),
    [filteredAssets]
  );
  const uninventoriedList = useMemo(
    () => filteredAssets.filter((a) => !a.lastInventoryAt).slice(0, 5),
    [filteredAssets]
  );
  const recentAssets = useMemo(() => filteredAssets.slice(0, 5), [filteredAssets]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    );
  }

  const deviceKpis = [
    { label: 'Máy tính Desktop', value: kpis.desktop, icon: Monitor, color: 'text-[#10243A]' },
    { label: 'Laptop', value: kpis.laptop, icon: Laptop, color: 'text-[#10243A]' },
    { label: 'Màn hình', value: kpis.monitor, icon: Monitor, color: 'text-sky-600' },
    { label: 'Máy in', value: kpis.printer, icon: Printer, color: 'text-slate-700' },
    { label: 'Máy quét', value: kpis.scanner, icon: ScanLine, color: 'text-slate-700' },
    { label: 'Thiết bị mạng', value: kpis.network, icon: Network, color: 'text-indigo-600' },
    { label: 'Đang sử dụng', value: kpis.inUse, icon: CheckCircle2, color: 'text-emerald-600' },
    { label: 'Dự phòng', value: kpis.spare, icon: Package, color: 'text-blue-600' },
    { label: 'Đang sửa chữa', value: kpis.repairing, icon: Wrench, color: 'text-amber-600' },
    { label: 'Hư hỏng', value: kpis.broken, icon: ShieldAlert, color: 'text-red-600' },
    { label: 'Ngưng sử dụng', value: kpis.retired, icon: Archive, color: 'text-slate-500' },
    { label: 'Cơ sở hoạt động', value: campuses.filter((c) => c.isActive).length, icon: Building2, color: 'text-[#0145C9]' },
  ];

  return (
    <div className="space-y-5">
      {/* Executive Header with Official NSG Logo & Mobile Quick Actions */}
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-4 shadow-2xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/nsg-logo.png"
              alt="Logo Trường Cao đẳng Bách khoa Nam Sài Gòn"
              className="h-12 w-12 shrink-0 rounded-full border border-[#E5E7EB] bg-white p-0.5 object-contain"
            />
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-[#10243A] sm:text-lg">
                Dashboard Quản trị Tài sản CNTT
              </h1>
              <p className="truncate text-xs text-slate-500">
                Trường Cao đẳng Bách khoa Nam Sài Gòn — Phòng QT Thiết bị &amp; CSVC
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="w-full sm:w-56">
              <Select
                value={selectedCampus}
                onChange={(e) => setSelectedCampus(e.target.value)}
              >
                <option value="">Toàn trường (7 cơ sở)</option>
                {campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} - {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <Link href="/qr" className="flex-1 sm:flex-none">
              <Button variant="outline" className="w-full">
                <QrCode className="h-4 w-4" />
                <span>QR Code</span>
              </Button>
            </Link>
            <Link href="/inventory" className="flex-1 sm:flex-none">
              <Button variant="outline" className="w-full">
                <ClipboardCheck className="h-4 w-4" />
                <span>Kiểm kê</span>
              </Button>
            </Link>
            {canCreate && (
              <Link href="/assets/new" className="w-full sm:w-auto">
                <Button className="w-full">
                  <Plus className="h-4 w-4" />
                  <span>Thêm thiết bị</span>
                </Button>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Onboarding Banner if database has 0 assets yet */}
      {assets.length === 0 && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50/70 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <HardDrive className="mt-0.5 h-5 w-5 shrink-0 text-[#0145C9]" />
            <div>
              <p className="text-sm font-semibold text-[#10243A]">
                Hệ thống sẵn sàng nhập liệu tài sản thật
              </p>
              <p className="text-xs text-slate-600">
                Cơ sở dữ liệu Firestore hiện chưa có thiết bị nào. Bạn có thể khởi tạo 7 cơ sở hoặc tạo thiết bị đầu tiên ngay.
              </p>
            </div>
          </div>
          {canCreate && (
            <div className="flex w-full gap-2 sm:w-auto">
              <Link href="/campuses" className="flex-1 sm:flex-none">
                <Button variant="outline" size="sm" className="w-full">
                  Cấu hình 7 cơ sở
                </Button>
              </Link>
              <Link href="/assets/new" className="flex-1 sm:flex-none">
                <Button size="sm" className="w-full">
                  Tạo thiết bị đầu tiên
                </Button>
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Top 4 Executive Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="border-l-4 border-l-[#0145C9]">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Tổng thiết bị CNTT</p>
              <HardDrive className="h-4 w-4 text-[#0145C9]" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-[#10243A]">{kpis.total}</p>
            <p className="mt-1 text-[11px] text-slate-500">
              {selectedCampus ? 'Tại cơ sở đang chọn' : 'Trên toàn hệ thống'}
            </p>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-emerald-600">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Tỷ lệ khai thác</p>
              <Activity className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-emerald-700">
              {kpis.utilizationRate}%
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {kpis.inUse} thiết bị đang sử dụng
            </p>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-[#10243A]">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Tổng nguyên giá</p>
              <Wallet className="h-4 w-4 text-[#10243A]" />
            </div>
            <p className="mt-1.5 truncate text-lg font-bold text-[#10243A] sm:text-xl">
              {kpis.totalValue > 0 ? formatVND(kpis.totalValue) : '0 ₫'}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Theo giá mua ghi nhận</p>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-amber-500">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Cảnh báo vận hành</p>
              <Wrench className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-amber-600">
              {kpis.openTickets + kpis.expiringWarranty}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {kpis.openTickets} phiếu sửa • {kpis.expiringWarranty} sắp hết BH
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 12 Device & Status KPI Grid (Mobile 2-col optimized) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {deviceKpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="p-3.5">
                <div className="flex items-center justify-between gap-1">
                  <p className="truncate text-[11px] font-medium text-slate-500">
                    {kpi.label}
                  </p>
                  <Icon className={`h-3.5 w-3.5 shrink-0 ${kpi.color}`} />
                </div>
                <p className={`mt-1 text-xl font-bold ${kpi.color}`}>{kpi.value}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Phân bổ thiết bị theo Cơ sở</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            {byCampusChart.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Chưa có dữ liệu cơ sở
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byCampusChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar
                    dataKey="count"
                    name="Số thiết bị"
                    fill="#0145C9"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Tỷ lệ trạng thái thiết bị</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            {byStatusChart.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Chưa có dữ liệu trạng thái
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={byStatusChart}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={45}
                    outerRadius={75}
                    paddingAngle={2}
                  >
                    {byStatusChart.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Phân loại thiết bị CNTT</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            {byTypeChart.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Chưa có dữ liệu loại thiết bị
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byTypeChart} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis dataKey="name" type="category" width={115} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Số lượng" fill="#10243A" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Thiết bị theo Phòng ban &amp; Tình trạng</CardTitle>
          </CardHeader>
          <CardContent className="grid h-64 grid-cols-1 gap-4 sm:grid-cols-2">
            {byDeptChart.length === 0 && byConditionChart.length === 0 ? (
              <div className="col-span-full flex h-full items-center justify-center text-xs text-slate-400">
                Chưa có dữ liệu phòng ban &amp; tình trạng
              </div>
            ) : (
              <>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byDeptChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="name" tick={{ fontSize: 9 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Phòng ban" fill="#0284C7" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byConditionChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Tình trạng" fill="#059669" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Operational Lists */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <AssetMiniList title="Thiết bị mới cập nhật" items={recentAssets} />
        <AssetMiniList title="Thiết bị đang sửa chữa" items={repairingList} />
        <AssetMiniList title="Thiết bị hư hỏng" items={brokenList} />
        <AssetMiniList title="Thiết bị chưa được cấp phát" items={unassignedList} />
        <AssetMiniList title="Thiết bị chưa kiểm kê" items={uninventoriedList} />

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Lịch sử thao tác gần đây</CardTitle>
            <Link href="/activity-logs" className="text-xs text-[#0145C9] hover:underline">
              Xem tất cả
            </Link>
          </CardHeader>
          <CardContent>
            {logs.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có nhật ký nào.</p>
            ) : (
              <div className="divide-y divide-[#E5E7EB]">
                {logs.map((l) => (
                  <div key={l.id} className="py-2 text-xs">
                    <p className="line-clamp-1 font-medium text-[#10243A]">{l.description}</p>
                    <p className="text-[11px] text-slate-500">
                      {l.userName} • {formatDateTime(l.timestamp)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function AssetMiniList({ title, items }: { title: string; items: Asset[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-xs text-slate-500">Không có thiết bị nào.</p>
        ) : (
          <div className="divide-y divide-[#E5E7EB]">
            {items.map((a) => (
              <div key={a.id} className="flex items-center justify-between py-2 text-xs">
                <div className="min-w-0 pr-2">
                  <Link
                    href={`/assets/${a.id}`}
                    className="block truncate font-semibold text-[#0145C9] hover:underline"
                  >
                    {a.assetCode} — {a.assetName}
                  </Link>
                  <p className="truncate text-[11px] text-slate-500">
                    {ASSET_TYPE_LABELS[a.assetType]}
                    {a.employeeName ? ` • ${a.employeeName}` : ''}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                    ASSET_STATUS_COLORS[a.assetStatus]
                  }`}
                >
                  {ASSET_STATUS_LABELS[a.assetStatus]}
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
