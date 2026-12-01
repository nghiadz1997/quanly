'use client';

import React, { useEffect, useState, useCallback, useMemo, use, Suspense } from 'react';
import Link from 'next/link';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import { useAuth } from '@/contexts/AuthContext';
import { logActivity } from '@/lib/firebase/activity-logger';
import { canManageInventory } from '@/lib/rbac';
import { InventoryRecord, InventoryRecordStatus, InventorySession } from '@/types';
import {
  INVENTORY_RECORD_STATUS_COLORS,
  INVENTORY_RECORD_STATUS_LABELS,
  INVENTORY_SESSION_STATUS_LABELS,
} from '@/lib/constants';
import { exportToExcel, formatDateTime } from '@/lib/utils';
import { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/data-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { TableSkeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Download, CheckCircle2, Search, QrCode } from 'lucide-react';
import { toast } from 'sonner';

function InventoryDetailInner({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { userProfile } = useAuth();
  const canEdit = canManageInventory(userProfile);

  const [session, setSession] = useState<InventorySession | null>(null);
  const [records, setRecords] = useState<InventoryRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [scanInput, setScanInput] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sSnap, rSnap] = await Promise.all([
        getDoc(doc(db, 'inventory_sessions', id)),
        getDocs(query(collection(db, 'inventory_records'), where('sessionId', '==', id))),
      ]);
      if (sSnap.exists()) {
        setSession({ ...(sSnap.data() as InventorySession), id: sSnap.id });
      }
      setRecords(
        rSnap.docs
          .map((d) => ({ ...(d.data() as InventoryRecord), id: d.id }))
          .sort((a, b) => (a.assetCode || '').localeCompare(b.assetCode || ''))
      );
    } catch {
      toast.error('Không thể tải dữ liệu kiểm kê');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const updateRecordStatus = async (
    rec: InventoryRecord,
    status: InventoryRecordStatus
  ) => {
    try {
      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, 'inventory_records', rec.id), {
        inventoryStatus: status,
        scannedAt: nowIso,
        scannedBy: userProfile?.displayName || '',
      });
      await updateDoc(doc(db, 'assets', rec.assetId), {
        lastInventoryAt: nowIso,
      }).catch(() => {});

      setRecords((prev) =>
        prev.map((r) =>
          r.id === rec.id
            ? {
                ...r,
                inventoryStatus: status,
                scannedAt: nowIso,
                scannedBy: userProfile?.displayName || '',
              }
            : r
        )
      );
      toast.success(
        `${rec.assetCode}: ${INVENTORY_RECORD_STATUS_LABELS[status]}`
      );
    } catch {
      toast.error('Không thể cập nhật trạng thái kiểm kê');
    }
  };

  const handleQuickScan = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = scanInput.trim();
    if (!raw) return;

    // Support both raw assetCode (NSG-PC-00001) or scanned QR URL (/asset/<assetId>)
    const extractedId = raw.includes('/asset/') ? raw.split('/asset/').pop() || '' : '';
    const match = records.find(
      (r) =>
        (r.assetCode || '').toLowerCase() === raw.toLowerCase() ||
        r.assetId === extractedId
    );
    if (!match) {
      toast.error(`Không tìm thấy thiết bị "${raw}" trong đợt kiểm kê này`);
      return;
    }
    await updateRecordStatus(match, 'Verified');
    setScanInput('');
  };

  const handleCompleteSession = async () => {
    if (!session) return;
    try {
      await updateDoc(doc(db, 'inventory_sessions', session.id), {
        status: 'Completed',
        endedAt: new Date().toISOString().slice(0, 10),
        updatedAt: serverTimestamp(),
      });
      await logActivity({
        userId: userProfile?.uid || '',
        userName: userProfile?.displayName || '',
        action: 'INVENTORY_COMPLETE',
        module: 'inventory',
        targetId: session.id,
        targetName: session.sessionCode,
        description: `Hoàn tất đợt kiểm kê ${session.sessionCode}`,
      });
      toast.success('Đã hoàn tất đợt kiểm kê');
      await loadData();
    } catch {
      toast.error('Không thể hoàn tất đợt kiểm kê');
    }
  };

  const handleExport = async () => {
    if (!session) return;
    await exportToExcel(
      `KiemKe_${session.sessionCode}`,
      'KetQuaKiemKe',
      [
        { header: 'Mã tài sản', key: 'assetCode', width: 18 },
        { header: 'Tên thiết bị', key: 'assetName', width: 28 },
        { header: 'Vị trí dự kiến', key: 'expectedLocation', width: 18 },
        { header: 'Người dùng dự kiến', key: 'expectedEmployee', width: 22 },
        { header: 'Trạng thái kiểm kê', key: 'status', width: 20 },
        { header: 'Người kiểm', key: 'scannedBy', width: 20 },
        { header: 'Thời gian kiểm', key: 'scannedAt', width: 20 },
      ],
      records.map((r) => ({
        assetCode: r.assetCode || '',
        assetName: r.assetName || '',
        expectedLocation: r.expectedLocation,
        expectedEmployee: r.expectedEmployee || '',
        status: INVENTORY_RECORD_STATUS_LABELS[r.inventoryStatus],
        scannedBy: r.scannedBy || '',
        scannedAt: formatDateTime(r.scannedAt),
      }))
    );
    toast.success('Đã xuất báo cáo kiểm kê Excel');
  };

  const stats = useMemo(() => {
    const total = records.length;
    const verified = records.filter((r) => r.inventoryStatus === 'Verified').length;
    const unverified = records.filter((r) => r.inventoryStatus === 'Unverified').length;
    const issues = total - verified - unverified;
    return { total, verified, unverified, issues };
  }, [records]);

  const filtered = useMemo(() => {
    return records.filter((r) => !filterStatus || r.inventoryStatus === filterStatus);
  }, [records, filterStatus]);

  const columns: ColumnDef<InventoryRecord>[] = [
    {
      accessorKey: 'assetCode',
      header: 'Mã tài sản',
      cell: ({ row }) => (
        <Link
          href={`/assets/${row.original.assetId}`}
          className="font-semibold text-[#0145C9] hover:underline"
        >
          {row.original.assetCode}
        </Link>
      ),
    },
    {
      accessorKey: 'assetName',
      header: 'Tên thiết bị',
      cell: ({ row }) => <span className="font-medium">{row.original.assetName}</span>,
    },
    {
      accessorKey: 'expectedEmployee',
      header: 'Người sử dụng',
      cell: ({ row }) => row.original.expectedEmployee || 'Chưa bàn giao',
    },
    {
      accessorKey: 'inventoryStatus',
      header: 'Kết quả kiểm kê',
      cell: ({ row }) => (
        <span
          className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${
            INVENTORY_RECORD_STATUS_COLORS[row.original.inventoryStatus]
          }`}
        >
          {INVENTORY_RECORD_STATUS_LABELS[row.original.inventoryStatus]}
        </span>
      ),
    },
    {
      accessorKey: 'scannedAt',
      header: 'Thời gian / Người kiểm',
      cell: ({ row }) =>
        row.original.scannedAt ? (
          <div className="text-xs">
            <p>{formatDateTime(row.original.scannedAt)}</p>
            <p className="text-[11px] text-slate-500">{row.original.scannedBy}</p>
          </div>
        ) : (
          '—'
        ),
    },
    {
      id: 'actions',
      header: 'Cập nhật nhanh',
      cell: ({ row }) =>
        canEdit ? (
          <Select
            value={row.original.inventoryStatus}
            onChange={(e) =>
              updateRecordStatus(row.original, e.target.value as InventoryRecordStatus)
            }
            className="h-8 w-40 text-xs"
          >
            {Object.entries(INVENTORY_RECORD_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        ) : null,
    },
  ];

  if (loading) return <TableSkeleton rows={6} />;
  if (!session) {
    return (
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-8 text-center text-sm text-slate-500">
        Không tìm thấy đợt kiểm kê.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/inventory">
            <Button variant="outline" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-[#10243A] px-2 py-0.5 text-xs font-bold text-white">
                {session.sessionCode}
              </span>
              <Badge variant={session.status === 'Completed' ? 'success' : 'default'}>
                {INVENTORY_SESSION_STATUS_LABELS[session.status]}
              </Badge>
            </div>
            <h1 className="mt-1 text-lg font-bold text-[#10243A]">{session.title}</h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleExport}>
            <Download className="h-4 w-4" />
            Xuất Excel
          </Button>
          {canEdit && session.status !== 'Completed' && (
            <Button onClick={handleCompleteSession}>
              <CheckCircle2 className="h-4 w-4" />
              Hoàn tất đợt
            </Button>
          )}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Tổng cần kiểm</p>
            <p className="mt-1 text-xl font-bold text-[#10243A]">{stats.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Đã xác nhận</p>
            <p className="mt-1 text-xl font-bold text-emerald-600">{stats.verified}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Chưa kiểm kê</p>
            <p className="mt-1 text-xl font-bold text-slate-600">{stats.unverified}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Sai lệch / Hư hỏng</p>
            <p className="mt-1 text-xl font-bold text-red-600">{stats.issues}</p>
          </CardContent>
        </Card>
      </div>

      {/* Quick QR / Asset Code Scanner Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#E5E7EB] bg-white p-3">
        {canEdit && (
          <form onSubmit={handleQuickScan} className="flex flex-1 min-w-[260px] gap-2">
            <div className="relative flex-1">
              <QrCode className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder="Quét mã QR hoặc nhập mã tài sản (VD: NSG-PC-00001) rồi Enter..."
                className="pl-8"
              />
            </div>
            <Button type="submit">Xác nhận</Button>
          </form>
        )}
        <div className="flex items-center gap-2">
          <Search className="h-4 w-4 text-slate-400" />
          <Select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="w-48"
          >
            <option value="">Tất cả trạng thái</option>
            {Object.entries(INVENTORY_RECORD_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <DataTable columns={columns} data={filtered} />
    </div>
  );
}

export default function InventoryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<TableSkeleton rows={6} />}>
      <InventoryDetailInner params={params} />
    </Suspense>
  );
}
