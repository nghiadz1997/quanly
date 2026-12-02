'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import { useAuth } from '@/contexts/AuthContext';
import { logActivity } from '@/lib/firebase/activity-logger';
import { canDeleteAssets, canManageAssets } from '@/lib/rbac';
import { Asset, Campus, Department, Room } from '@/types';
import {
  ASSET_STATUS_COLORS,
  ASSET_STATUS_LABELS,
  ASSET_TYPE_LABELS,
  CONDITION_STATUS_COLORS,
  CONDITION_STATUS_LABELS,
} from '@/lib/constants';
import { exportToExcel, formatDate, formatVND } from '@/lib/utils';
import { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/data-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ConfirmDialog } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/empty-state';
import { TableSkeleton } from '@/components/ui/skeleton';
import {
  Plus,
  Search,
  Download,
  Eye,
  Pencil,
  Trash2,
  Monitor,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';

export default function AssetsPage() {
  const router = useRouter();
  const { userProfile } = useAuth();
  const canEdit = canManageAssets(userProfile);
  const canDelete = canDeleteAssets(userProfile);

  const [assets, setAssets] = useState<Asset[]>([]);
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState('');
  const [filterCampus, setFilterCampus] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<Asset | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [aSnap, cSnap, dSnap, rSnap] = await Promise.all([
        getDocs(query(collection(db, 'assets'), where('isArchived', '==', false))),
        getDocs(query(collection(db, 'campuses'), orderBy('code', 'asc'))),
        getDocs(collection(db, 'departments')),
        getDocs(collection(db, 'rooms')),
      ]);
      const list = aSnap.docs
        .map((d) => ({ ...(d.data() as Asset), id: d.id }))
        .sort((a, b) => a.assetCode.localeCompare(b.assetCode));
      setAssets(list);
      setCampuses(cSnap.docs.map((c) => ({ ...(c.data() as Campus), id: c.id })));
      setDepartments(dSnap.docs.map((d) => ({ ...(d.data() as Department), id: d.id })));
      setRooms(rSnap.docs.map((r) => ({ ...(r.data() as Room), id: r.id })));
    } catch (err) {
      console.error(err);
      toast.error('Không thể tải danh sách tài sản');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const campusMap = useMemo(() => new Map(campuses.map((c) => [c.id, c])), [campuses]);
  const deptMap = useMemo(() => new Map(departments.map((d) => [d.id, d])), [departments]);
  const roomMap = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);

  const filtered = useMemo(() => {
    return assets.filter((a) => {
      if (filterCampus && a.campusId !== filterCampus) return false;
      if (filterType && a.assetType !== filterType) return false;
      if (filterStatus && a.assetStatus !== filterStatus) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const hay = [
          a.assetCode,
          a.assetName,
          a.serialNumber,
          a.model,
          a.manufacturer,
          a.hostname,
          a.ipAddress,
          a.macAddress,
          a.cpu,
          a.employeeName,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [assets, filterCampus, filterType, filterStatus, searchTerm]);

  const handleSoftDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      // Check active component links before archiving
      const [parentLinks, childLinks] = await Promise.all([
        getDocs(
          query(
            collection(db, 'asset_components'),
            where('parentAssetId', '==', deleteTarget.id)
          )
        ),
        getDocs(
          query(
            collection(db, 'asset_components'),
            where('childAssetId', '==', deleteTarget.id)
          )
        ),
      ]);

      if (!parentLinks.empty || !childLinks.empty) {
        toast.error(
          'Thiết bị đang có liên kết với thiết bị khác. Vui lòng gỡ liên kết trước khi lưu trữ/xóa.'
        );
        setDeleting(false);
        setDeleteTarget(null);
        return;
      }

      await updateDoc(doc(db, 'assets', deleteTarget.id), {
        isArchived: true,
        isActive: false,
        updatedBy: userProfile?.uid || '',
        updatedAt: serverTimestamp(),
      });
      await logActivity({
        userId: userProfile?.uid || '',
        userName: userProfile?.displayName || '',
        action: 'DELETE_ASSET',
        module: 'assets',
        targetId: deleteTarget.id,
        targetName: `${deleteTarget.assetCode} - ${deleteTarget.assetName}`,
        description: `Lưu trữ / xóa mềm tài sản ${deleteTarget.assetCode}`,
      });
      toast.success('Đã lưu trữ tài sản (lịch sử được bảo toàn)');
      setDeleteTarget(null);
      await loadData();
    } catch {
      toast.error('Không thể xóa tài sản');
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = async () => {
    await exportToExcel(
      `NSG_TaiSan_CNTT_${new Date().toISOString().slice(0, 10)}`,
      'DanhSachTaiSan',
      [
        { header: 'Mã tài sản', key: 'assetCode', width: 16 },
        { header: 'Tên thiết bị', key: 'assetName', width: 28 },
        { header: 'Loại', key: 'assetType', width: 20 },
        { header: 'Serial Number', key: 'serialNumber', width: 18 },
        { header: 'Cơ sở', key: 'campus', width: 14 },
        { header: 'Phòng ban', key: 'department', width: 22 },
        { header: 'Phòng', key: 'room', width: 16 },
        { header: 'Người sử dụng', key: 'employeeName', width: 22 },
        { header: 'Trạng thái', key: 'status', width: 16 },
        { header: 'Tình trạng', key: 'condition', width: 14 },
        { header: 'Nguyên giá', key: 'price', width: 16 },
        { header: 'Hết bảo hành', key: 'warrantyEnd', width: 14 },
      ],
      filtered.map((a) => ({
        assetCode: a.assetCode,
        assetName: a.assetName,
        assetType: ASSET_TYPE_LABELS[a.assetType],
        serialNumber: a.serialNumber || '',
        campus: campusMap.get(a.campusId)?.code || a.campusId,
        department: a.departmentId ? deptMap.get(a.departmentId)?.name || '' : '',
        room: a.roomId ? roomMap.get(a.roomId)?.code || '' : '',
        employeeName: a.employeeName || '',
        status: ASSET_STATUS_LABELS[a.assetStatus],
        condition: CONDITION_STATUS_LABELS[a.conditionStatus],
        price: a.purchasePrice ? formatVND(a.purchasePrice) : '',
        warrantyEnd: formatDate(a.warrantyEnd),
      }))
    );
    toast.success('Đã xuất file Excel');
  };

  const columns: ColumnDef<Asset>[] = [
    {
      accessorKey: 'assetCode',
      header: 'Mã tài sản',
      cell: ({ row }) => (
        <Link
          href={`/assets/${row.original.id}`}
          className="font-semibold text-[#0145C9] hover:underline"
        >
          {row.original.assetCode}
        </Link>
      ),
    },
    {
      accessorKey: 'assetName',
      header: 'Tên thiết bị',
      cell: ({ row }) => (
        <div className="max-w-[240px]">
          <p className="truncate font-medium">{row.original.assetName}</p>
          <p className="truncate text-[11px] text-slate-500">
            {ASSET_TYPE_LABELS[row.original.assetType]}
            {row.original.serialNumber ? ` • SN: ${row.original.serialNumber}` : ''}
          </p>
        </div>
      ),
    },
    {
      accessorKey: 'campusId',
      header: 'Vị trí',
      cell: ({ row }) => {
        const c = campusMap.get(row.original.campusId);
        const r = row.original.roomId ? roomMap.get(row.original.roomId) : null;
        return (
          <div className="text-xs">
            <p className="font-medium">{c?.code || row.original.campusId}</p>
            <p className="text-[11px] text-slate-500">{r ? `${r.code} - ${r.name}` : '—'}</p>
          </div>
        );
      },
    },
    {
      accessorKey: 'employeeName',
      header: 'Người sử dụng',
      cell: ({ row }) =>
        row.original.employeeName ? (
          <span className="text-xs font-medium">{row.original.employeeName}</span>
        ) : (
          <span className="text-xs text-slate-400">Chưa bàn giao</span>
        ),
    },
    {
      accessorKey: 'assetStatus',
      header: 'Trạng thái',
      cell: ({ row }) => (
        <span
          className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${
            ASSET_STATUS_COLORS[row.original.assetStatus]
          }`}
        >
          {ASSET_STATUS_LABELS[row.original.assetStatus]}
        </span>
      ),
    },
    {
      accessorKey: 'conditionStatus',
      header: 'Tình trạng',
      cell: ({ row }) => (
        <span
          className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${
            CONDITION_STATUS_COLORS[row.original.conditionStatus]
          }`}
        >
          {CONDITION_STATUS_LABELS[row.original.conditionStatus]}
        </span>
      ),
    },
    {
      id: 'actions',
      header: 'Thao tác',
      cell: ({ row }) => (
        <div
          className="flex items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <Link href={`/assets/${row.original.id}`}>
            <Button variant="ghost" size="icon" title="Chi tiết">
              <Eye className="h-3.5 w-3.5" />
            </Button>
          </Link>
          {canEdit && (
            <Link href={`/assets/${row.original.id}/edit`}>
              <Button variant="ghost" size="icon" title="Chỉnh sửa">
                <Pencil className="h-3.5 w-3.5" />
              </Button>
            </Link>
          )}
          {canDelete && (
            <Button
              variant="ghost"
              size="icon"
              title="Lưu trữ / Xóa mềm"
              onClick={() => setDeleteTarget(row.original)}
            >
              <Trash2 className="h-3.5 w-3.5 text-red-600" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#10243A]">Danh mục Tài sản CNTT</h1>
          <p className="text-xs text-slate-500">
            Quản lý tập trung PC, Laptop, Màn hình, Máy in, Máy quét, Thiết bị mạng toàn trường
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href="/NSG-Inventory.bat" download="NSG-Inventory.bat">
            <Button variant="outline">
              <Download className="h-4 w-4" />
              Tải tool quét (.bat)
            </Button>
          </a>
          {canEdit && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#0145C9] bg-blue-50 px-3 py-2 text-xs font-medium text-[#0145C9] hover:bg-blue-100">
              <Upload className="h-4 w-4" />
              Import JSON
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    const text = await file.text();
                    JSON.parse(text);
                    sessionStorage.setItem('nsg_import_json', text);
                    router.push('/assets/new?import=1');
                  } catch {
                    toast.error('File JSON không hợp lệ.');
                  }
                }}
              />
            </label>
          )}
          <Button variant="outline" onClick={handleExport} disabled={filtered.length === 0}>
            <Download className="h-4 w-4" />
            Xuất Excel
          </Button>
          {canEdit && (
            <Link href="/assets/new">
              <Button>
                <Plus className="h-4 w-4" />
                Thêm tài sản
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-lg border border-[#E5E7EB] bg-white p-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm mã TS, tên, serial, IP, CPU, người dùng..."
            className="pl-8"
          />
        </div>
        <Select value={filterCampus} onChange={(e) => setFilterCampus(e.target.value)}>
          <option value="">Tất cả cơ sở</option>
          {campuses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} - {c.name}
            </option>
          ))}
        </Select>
        <Select value={filterType} onChange={(e) => setFilterType(e.target.value)}>
          <option value="">Tất cả loại thiết bị</option>
          {Object.entries(ASSET_TYPE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
          <option value="">Tất cả trạng thái</option>
          {Object.entries(ASSET_STATUS_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </div>

      {loading ? (
        <TableSkeleton />
      ) : assets.length === 0 ? (
        <EmptyState
          icon={Monitor}
          title="Chưa có tài sản nào trong hệ thống"
          description="Bắt đầu thêm thiết bị CNTT đầu tiên để theo dõi cấu hình, vị trí, bàn giao và mã QR."
          action={
            canEdit && (
              <Link href="/assets/new">
                <Button>
                  <Plus className="h-4 w-4" />
                  Tạo thiết bị đầu tiên
                </Button>
              </Link>
            )
          }
        />
      ) : (
        <DataTable
          columns={columns}
          data={filtered}
          onRowClick={(row) => router.push(`/assets/${row.id}`)}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleSoftDelete}
        loading={deleting}
        title="Xác nhận lưu trữ tài sản"
        description={`Tài sản "${deleteTarget?.assetCode} - ${deleteTarget?.assetName}" sẽ được chuyển vào trạng thái lưu trữ (soft delete). Lịch sử bàn giao và bảo trì vẫn được giữ nguyên.`}
        confirmLabel="Lưu trữ"
      />
    </div>
  );
}
