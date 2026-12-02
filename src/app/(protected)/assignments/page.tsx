'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import { useAuth } from '@/contexts/AuthContext';
import { logActivity } from '@/lib/firebase/activity-logger';
import { canAssignAssets } from '@/lib/rbac';
import { Asset, AssetAssignment, Campus, Employee } from '@/types';
import { formatDate } from '@/lib/utils';
import { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/data-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Plus, Search, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';

export default function AssignmentsPage() {
  const { userProfile } = useAuth();
  const canAssign = canAssignAssets(userProfile);

  const [assignments, setAssignments] = useState<AssetAssignment[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [assetId, setAssetId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [asgSnap, aSnap, eSnap, cSnap] = await Promise.all([
        getDocs(collection(db, 'asset_assignments')),
        getDocs(query(collection(db, 'assets'), where('isArchived', '==', false))),
        getDocs(query(collection(db, 'employees'), where('isActive', '==', true))),
        getDocs(query(collection(db, 'campuses'), orderBy('code', 'asc'))),
      ]);
      const list = asgSnap.docs
        .map((d) => ({ ...(d.data() as AssetAssignment), id: d.id }))
        .sort((a, b) => (b.assignedDate || '').localeCompare(a.assignedDate || ''));
      setAssignments(list);
      setAssets(aSnap.docs.map((d) => ({ ...(d.data() as Asset), id: d.id })));
      setEmployees(eSnap.docs.map((e) => ({ ...(e.data() as Employee), id: e.id })));
      setCampuses(cSnap.docs.map((c) => ({ ...(c.data() as Campus), id: c.id })));
    } catch {
      toast.error('Không thể tải dữ liệu bàn giao');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const campusMap = useMemo(() => new Map(campuses.map((c) => [c.id, c])), [campuses]);

  const filtered = useMemo(() => {
    return assignments.filter((a) => {
      if (filterStatus && a.assignmentStatus !== filterStatus) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        if (
          !(a.assetCode || '').toLowerCase().includes(q) &&
          !(a.assetName || '').toLowerCase().includes(q) &&
          !(a.employeeName || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [assignments, filterStatus, searchTerm]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    const asset = assets.find((a) => a.id === assetId);
    const emp = employees.find((em) => em.id === employeeId);
    if (!asset || !emp) {
      toast.error('Vui lòng chọn thiết bị và nhân sự');
      return;
    }
    setSaving(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const activeAsg = assignments.find(
        (a) => a.assetId === asset.id && a.assignmentStatus === 'Active'
      );

      await runTransaction(db, async (tx) => {
        if (activeAsg) {
          tx.update(doc(db, 'asset_assignments', activeAsg.id), {
            assignmentStatus: 'Transferred',
            returnedDate: today,
          });
        }
        const newRef = doc(collection(db, 'asset_assignments'));
        tx.set(newRef, {
          assetId: asset.id,
          assetCode: asset.assetCode,
          assetName: asset.assetName,
          employeeId: emp.id,
          employeeName: emp.fullName,
          campusId: emp.campusId || asset.campusId,
          departmentId: emp.departmentId || asset.departmentId || '',
          roomId: asset.roomId || '',
          assignedDate: today,
          assignedBy: userProfile?.displayName || '',
          receivedBy: emp.fullName,
          assignmentStatus: 'Active',
          reason: reason.trim() || 'Bàn giao sử dụng',
          notes: notes.trim(),
          createdAt: serverTimestamp(),
        });
        tx.update(doc(db, 'assets', asset.id), {
          employeeId: emp.id,
          employeeName: emp.fullName,
          assignmentStatus: 'Assigned',
          assignedDate: today,
          assetStatus: 'InUse',
          updatedBy: userProfile?.uid || '',
          updatedAt: serverTimestamp(),
        });
      });

      await logActivity({
        userId: userProfile?.uid || '',
        userName: userProfile?.displayName || '',
        action: activeAsg ? 'TRANSFER_ASSET' : 'ASSIGN_ASSET',
        module: 'assignments',
        targetId: asset.id,
        targetName: asset.assetCode,
        description: `Bàn giao ${asset.assetCode} cho ${emp.fullName}`,
      });

      toast.success('Bàn giao thiết bị thành công');
      setModalOpen(false);
      setAssetId('');
      setEmployeeId('');
      setReason('');
      setNotes('');
      await loadData();
    } catch (err) {
      console.error('Assign error:', err);
      toast.error(
        err instanceof Error ? `Lỗi khi bàn giao: ${err.message}` : 'Lỗi khi bàn giao thiết bị'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReturn = async (asg: AssetAssignment) => {
    const today = new Date().toISOString().slice(0, 10);
    try {
      await runTransaction(db, async (tx) => {
        tx.update(doc(db, 'asset_assignments', asg.id), {
          assignmentStatus: 'Returned',
          returnedDate: today,
        });
        tx.update(doc(db, 'assets', asg.assetId), {
          employeeId: '',
          employeeName: '',
          assignmentStatus: 'Returned',
          assetStatus: 'Spare',
          updatedBy: userProfile?.uid || '',
          updatedAt: serverTimestamp(),
        });
      });
      await logActivity({
        userId: userProfile?.uid || '',
        userName: userProfile?.displayName || '',
        action: 'RETURN_ASSET',
        module: 'assignments',
        targetId: asg.assetId,
        targetName: asg.assetCode || asg.assetId,
        description: `Thu hồi thiết bị ${asg.assetCode || asg.assetId} từ ${asg.employeeName}`,
      });
      toast.success('Đã thu hồi thiết bị');
      await loadData();
    } catch {
      toast.error('Không thể thu hồi thiết bị');
    }
  };

  const columns: ColumnDef<AssetAssignment>[] = [
    {
      accessorKey: 'assetCode',
      header: 'Thiết bị',
      cell: ({ row }) => (
        <Link
          href={`/assets/${row.original.assetId}`}
          className="font-semibold text-[#0145C9] hover:underline"
        >
          {row.original.assetCode || row.original.assetId}
          {row.original.assetName ? ` — ${row.original.assetName}` : ''}
        </Link>
      ),
    },
    {
      accessorKey: 'employeeName',
      header: 'Người sử dụng',
      cell: ({ row }) => (
        <Link
          href={`/employees/${row.original.employeeId}`}
          className="font-medium hover:underline"
        >
          {row.original.employeeName || row.original.employeeId}
        </Link>
      ),
    },
    {
      accessorKey: 'campusId',
      header: 'Cơ sở',
      cell: ({ row }) => campusMap.get(row.original.campusId)?.code || row.original.campusId,
    },
    {
      accessorKey: 'assignedDate',
      header: 'Ngày bàn giao',
      cell: ({ row }) => formatDate(row.original.assignedDate),
    },
    {
      accessorKey: 'returnedDate',
      header: 'Ngày thu hồi',
      cell: ({ row }) => formatDate(row.original.returnedDate),
    },
    {
      accessorKey: 'assignmentStatus',
      header: 'Trạng thái',
      cell: ({ row }) => (
        <Badge
          variant={
            row.original.assignmentStatus === 'Active'
              ? 'success'
              : row.original.assignmentStatus === 'Returned'
              ? 'neutral'
              : 'warning'
          }
        >
          {row.original.assignmentStatus === 'Active'
            ? 'Đang sử dụng'
            : row.original.assignmentStatus === 'Returned'
            ? 'Đã thu hồi'
            : 'Đã chuyển giao'}
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: 'Thao tác',
      cell: ({ row }) =>
        canAssign && row.original.assignmentStatus === 'Active' ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleReturn(row.original)}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Thu hồi
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#10243A]">Bàn giao &amp; Thu hồi thiết bị</h1>
          <p className="text-xs text-slate-500">
            Theo dõi toàn bộ lịch sử cấp phát, chuyển giao và thu hồi tài sản CNTT
          </p>
        </div>
        {canAssign && (
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            Lập phiếu bàn giao
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#E5E7EB] bg-white p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo mã tài sản, tên thiết bị, người sử dụng..."
            className="pl-8"
          />
        </div>
        <div className="w-48">
          <Select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
            <option value="">Tất cả trạng thái</option>
            <option value="Active">Đang sử dụng</option>
            <option value="Transferred">Đã chuyển giao</option>
            <option value="Returned">Đã thu hồi</option>
          </Select>
        </div>
      </div>

      {loading ? <TableSkeleton /> : <DataTable columns={columns} data={filtered} />}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Bàn giao / Chuyển giao thiết bị"
      >
        <form onSubmit={handleAssign} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium">Thiết bị *</label>
            <Select value={assetId} onChange={(e) => setAssetId(e.target.value)} required>
              <option value="">-- Chọn thiết bị --</option>
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.assetCode} - {a.assetName}
                  {a.employeeName ? ` (Đang giao: ${a.employeeName})` : ' (Chưa giao)'}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Người nhận *</label>
            <Select
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              required
            >
              <option value="">-- Chọn nhân sự --</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.employeeCode} - {emp.fullName}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Lý do</label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Cấp mới / Điều chuyển..."
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Ghi chú</label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Đang xử lý...' : 'Xác nhận bàn giao'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
