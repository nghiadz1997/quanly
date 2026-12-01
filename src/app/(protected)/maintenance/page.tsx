'use client';

import React, { useEffect, useState, useCallback, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  addDoc,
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
import { generateTicketCode } from '@/lib/firebase/code-generator';
import { canManageMaintenance } from '@/lib/rbac';
import { Asset, Campus, MaintenanceTicket, TicketPriority, TicketStatus } from '@/types';
import {
  TICKET_PRIORITY_COLORS,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_COLORS,
  TICKET_STATUS_LABELS,
} from '@/lib/constants';
import { formatDate, formatVND } from '@/lib/utils';
import { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/data-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Modal } from '@/components/ui/modal';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Plus, Search, Eye } from 'lucide-react';
import { toast } from 'sonner';

function MaintenanceContent() {
  const searchParams = useSearchParams();
  const preselectedAssetId = searchParams.get('assetId') || '';

  const { userProfile } = useAuth();
  const canEdit = canManageMaintenance(userProfile);

  const [tickets, setTickets] = useState<MaintenanceTicket[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const [modalOpen, setModalOpen] = useState(Boolean(preselectedAssetId));
  const [assetId, setAssetId] = useState(preselectedAssetId);
  const [issueTitle, setIssueTitle] = useState('');
  const [issueDescription, setIssueDescription] = useState('');
  const [priority, setPriority] = useState<TicketPriority>('Medium');
  const [assignedTechnician, setAssignedTechnician] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tSnap, aSnap, cSnap] = await Promise.all([
        getDocs(collection(db, 'maintenance_tickets')),
        getDocs(query(collection(db, 'assets'), where('isArchived', '==', false))),
        getDocs(query(collection(db, 'campuses'), orderBy('code', 'asc'))),
      ]);
      setTickets(
        tSnap.docs
          .map((d) => ({ ...(d.data() as MaintenanceTicket), id: d.id }))
          .sort((a, b) => (b.reportedAt || '').localeCompare(a.reportedAt || ''))
      );
      setAssets(aSnap.docs.map((d) => ({ ...(d.data() as Asset), id: d.id })));
      setCampuses(cSnap.docs.map((c) => ({ ...(c.data() as Campus), id: c.id })));
    } catch {
      toast.error('Không thể tải danh sách phiếu sửa chữa');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const campusMap = useMemo(() => new Map(campuses.map((c) => [c.id, c])), [campuses]);

  const filtered = useMemo(() => {
    return tickets.filter((t) => {
      if (filterStatus && t.ticketStatus !== filterStatus) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        if (
          !t.ticketCode.toLowerCase().includes(q) &&
          !(t.assetCode || '').toLowerCase().includes(q) &&
          !t.issueTitle.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [tickets, filterStatus, searchTerm]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    const asset = assets.find((a) => a.id === assetId);
    if (!asset || !issueTitle.trim()) {
      toast.error('Vui lòng chọn thiết bị và nhập tiêu đề sự cố');
      return;
    }
    setSaving(true);
    try {
      const ticketCode = await generateTicketCode();
      const today = new Date().toISOString().slice(0, 10);
      const ref = await addDoc(collection(db, 'maintenance_tickets'), {
        ticketCode,
        assetId: asset.id,
        assetCode: asset.assetCode,
        assetName: asset.assetName,
        campusId: asset.campusId,
        departmentId: asset.departmentId || '',
        reportedBy: userProfile?.displayName || '',
        assignedTechnician: assignedTechnician.trim(),
        issueTitle: issueTitle.trim(),
        issueDescription: issueDescription.trim(),
        priority,
        ticketStatus: 'Open' as TicketStatus,
        reportedAt: today,
        cost: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Mark asset as Repairing
      await updateDoc(doc(db, 'assets', asset.id), {
        assetStatus: 'Repairing',
        updatedAt: serverTimestamp(),
      });

      await logActivity({
        userId: userProfile?.uid || '',
        userName: userProfile?.displayName || '',
        action: 'MAINTENANCE_CREATE',
        module: 'maintenance',
        targetId: ref.id,
        targetName: `${ticketCode} (${asset.assetCode})`,
        description: `Tạo phiếu sửa chữa ${ticketCode} cho ${asset.assetCode}: ${issueTitle.trim()}`,
      });

      toast.success(`Đã tạo phiếu sửa chữa ${ticketCode}`);
      setModalOpen(false);
      setAssetId('');
      setIssueTitle('');
      setIssueDescription('');
      setAssignedTechnician('');
      await loadData();
    } catch {
      toast.error('Lỗi khi tạo phiếu sửa chữa');
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<MaintenanceTicket>[] = [
    {
      accessorKey: 'ticketCode',
      header: 'Mã phiếu',
      cell: ({ row }) => (
        <Link
          href={`/maintenance/${row.original.id}`}
          className="font-semibold text-[#0145C9] hover:underline"
        >
          {row.original.ticketCode}
        </Link>
      ),
    },
    {
      accessorKey: 'assetCode',
      header: 'Thiết bị',
      cell: ({ row }) => (
        <div>
          <p className="font-medium">{row.original.assetCode}</p>
          <p className="text-[11px] text-slate-500">{row.original.assetName}</p>
        </div>
      ),
    },
    {
      accessorKey: 'issueTitle',
      header: 'Sự cố',
      cell: ({ row }) => <span className="font-medium">{row.original.issueTitle}</span>,
    },
    {
      accessorKey: 'campusId',
      header: 'Cơ sở',
      cell: ({ row }) => campusMap.get(row.original.campusId)?.code || row.original.campusId,
    },
    {
      accessorKey: 'priority',
      header: 'Ưu tiên',
      cell: ({ row }) => (
        <span
          className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${
            TICKET_PRIORITY_COLORS[row.original.priority]
          }`}
        >
          {TICKET_PRIORITY_LABELS[row.original.priority]}
        </span>
      ),
    },
    {
      accessorKey: 'ticketStatus',
      header: 'Trạng thái',
      cell: ({ row }) => (
        <span
          className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${
            TICKET_STATUS_COLORS[row.original.ticketStatus]
          }`}
        >
          {TICKET_STATUS_LABELS[row.original.ticketStatus]}
        </span>
      ),
    },
    {
      accessorKey: 'cost',
      header: 'Chi phí',
      cell: ({ row }) => formatVND(row.original.cost),
    },
    {
      accessorKey: 'reportedAt',
      header: 'Ngày báo',
      cell: ({ row }) => formatDate(row.original.reportedAt),
    },
    {
      id: 'actions',
      header: 'Chi tiết',
      cell: ({ row }) => (
        <Link href={`/maintenance/${row.original.id}`}>
          <Button variant="ghost" size="icon">
            <Eye className="h-4 w-4" />
          </Button>
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#10243A]">Bảo trì &amp; Sửa chữa thiết bị</h1>
          <p className="text-xs text-slate-500">
            Tiếp nhận sự cố, phân công kỹ thuật viên, theo dõi linh kiện thay thế và chi phí
          </p>
        </div>
        {canEdit && (
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            Tạo phiếu sửa chữa
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#E5E7EB] bg-white p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm mã phiếu, mã thiết bị, nội dung sự cố..."
            className="pl-8"
          />
        </div>
        <div className="w-48">
          <Select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(TICKET_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {loading ? <TableSkeleton /> : <DataTable columns={columns} data={filtered} />}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Tạo phiếu bảo trì / sửa chữa"
      >
        <form onSubmit={handleCreateTicket} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium">Thiết bị gặp sự cố *</label>
            <Select value={assetId} onChange={(e) => setAssetId(e.target.value)} required>
              <option value="">-- Chọn thiết bị --</option>
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.assetCode} - {a.assetName}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Tiêu đề sự cố *</label>
            <Input
              value={issueTitle}
              onChange={(e) => setIssueTitle(e.target.value)}
              placeholder="VD: Máy không lên nguồn / Lỗi kẹt giấy"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Mức độ ưu tiên</label>
              <Select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TicketPriority)}
              >
                {Object.entries(TICKET_PRIORITY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Kỹ thuật viên xử lý</label>
              <Input
                value={assignedTechnician}
                onChange={(e) => setAssignedTechnician(e.target.value)}
                placeholder="Tên kỹ thuật viên"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Mô tả chi tiết</label>
            <Textarea
              value={issueDescription}
              onChange={(e) => setIssueDescription(e.target.value)}
              placeholder="Mô tả hiện tượng, thời điểm phát sinh..."
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Đang tạo...' : 'Tạo phiếu'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function MaintenancePage() {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <MaintenanceContent />
    </Suspense>
  );
}
