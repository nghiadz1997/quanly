'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import { useAuth } from '@/contexts/AuthContext';
import { logActivity } from '@/lib/firebase/activity-logger';
import { generateInventoryCode } from '@/lib/firebase/code-generator';
import { canManageInventory } from '@/lib/rbac';
import { Asset, Campus, InventorySession } from '@/types';
import { INVENTORY_SESSION_STATUS_LABELS } from '@/lib/constants';
import { formatDate } from '@/lib/utils';
import { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/data-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Plus, Eye } from 'lucide-react';
import { toast } from 'sonner';

export default function InventorySessionsPage() {
  const { userProfile } = useAuth();
  const canEdit = canManageInventory(userProfile);

  const [sessions, setSessions] = useState<InventorySession[]>([]);
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [selectedCampusIds, setSelectedCampusIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sSnap, cSnap] = await Promise.all([
        getDocs(collection(db, 'inventory_sessions')),
        getDocs(query(collection(db, 'campuses'), orderBy('code', 'asc'))),
      ]);
      setSessions(
        sSnap.docs
          .map((d) => ({ ...(d.data() as InventorySession), id: d.id }))
          .sort((a, b) => (b.startedAt || '').localeCompare(a.startedAt || ''))
      );
      setCampuses(cSnap.docs.map((c) => ({ ...(c.data() as Campus), id: c.id })));
    } catch {
      toast.error('Không thể tải danh sách đợt kiểm kê');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleCampus = (id: string) => {
    setSelectedCampusIds((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('Vui lòng nhập tên đợt kiểm kê');
      return;
    }
    setSaving(true);
    try {
      const sessionCode = await generateInventoryCode();
      const today = new Date().toISOString().slice(0, 10);

      // Load assets matching selected campuses (or all if none selected)
      const assetsSnap = await getDocs(
        query(collection(db, 'assets'), where('isArchived', '==', false))
      );
      const targetAssets = assetsSnap.docs
        .map((d) => ({ ...(d.data() as Asset), id: d.id }))
        .filter(
          (a) =>
            selectedCampusIds.length === 0 || selectedCampusIds.includes(a.campusId)
        );

      const sessionRef = doc(collection(db, 'inventory_sessions'));
      const batch = writeBatch(db);

      batch.set(sessionRef, {
        sessionCode,
        title: title.trim(),
        campusIds: selectedCampusIds,
        departmentIds: [],
        startedAt: today,
        createdBy: userProfile?.displayName || '',
        status: 'InProgress',
        notes: notes.trim(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Create expected inventory_records in batches (up to 450 per batch)
      for (const asset of targetAssets.slice(0, 450)) {
        const recRef = doc(collection(db, 'inventory_records'));
        batch.set(recRef, {
          sessionId: sessionRef.id,
          assetId: asset.id,
          assetCode: asset.assetCode,
          assetName: asset.assetName,
          campusId: asset.campusId,
          expectedLocation: asset.roomId || asset.campusId,
          expectedEmployee: asset.employeeName || '',
          inventoryStatus: 'Unverified',
        });
      }

      await batch.commit();

      await logActivity({
        userId: userProfile?.uid || '',
        userName: userProfile?.displayName || '',
        action: 'INVENTORY_CREATE',
        module: 'inventory',
        targetId: sessionRef.id,
        targetName: sessionCode,
        description: `Tạo đợt kiểm kê ${sessionCode}: ${title.trim()} (${targetAssets.length} thiết bị)`,
      });

      toast.success(`Đã tạo đợt kiểm kê ${sessionCode} với ${targetAssets.length} thiết bị`);
      setModalOpen(false);
      setTitle('');
      setSelectedCampusIds([]);
      setNotes('');
      await loadData();
    } catch (err) {
      console.error(err);
      toast.error('Lỗi khi tạo đợt kiểm kê');
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<InventorySession>[] = [
    {
      accessorKey: 'sessionCode',
      header: 'Mã đợt',
      cell: ({ row }) => (
        <Link
          href={`/inventory/${row.original.id}`}
          className="font-semibold text-[#0145C9] hover:underline"
        >
          {row.original.sessionCode}
        </Link>
      ),
    },
    {
      accessorKey: 'title',
      header: 'Tên đợt kiểm kê',
      cell: ({ row }) => <span className="font-medium">{row.original.title}</span>,
    },
    {
      accessorKey: 'startedAt',
      header: 'Ngày bắt đầu',
      cell: ({ row }) => formatDate(row.original.startedAt),
    },
    {
      accessorKey: 'createdBy',
      header: 'Người tạo',
      cell: ({ row }) => row.original.createdBy || '—',
    },
    {
      accessorKey: 'status',
      header: 'Trạng thái',
      cell: ({ row }) => (
        <Badge
          variant={
            row.original.status === 'Completed'
              ? 'success'
              : row.original.status === 'InProgress'
              ? 'default'
              : 'neutral'
          }
        >
          {INVENTORY_SESSION_STATUS_LABELS[row.original.status]}
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: 'Thực hiện',
      cell: ({ row }) => (
        <Link href={`/inventory/${row.original.id}`}>
          <Button variant="outline" size="sm">
            <Eye className="h-3.5 w-3.5" />
            Kiểm kê
          </Button>
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#10243A]">Kiểm kê tài sản định kỳ</h1>
          <p className="text-xs text-slate-500">
            Tạo đợt kiểm kê theo cơ sở, quét mã QR / nhập mã tài sản, đối chiếu vị trí và xuất Excel
          </p>
        </div>
        {canEdit && (
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            Tạo đợt kiểm kê
          </Button>
        )}
      </div>

      {loading ? <TableSkeleton /> : <DataTable columns={columns} data={sessions} />}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Tạo đợt kiểm kê mới"
      >
        <form onSubmit={handleCreateSession} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium">Tên đợt kiểm kê *</label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Kiểm kê thiết bị CNTT Học kỳ 1 năm 2026"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium">
              Phạm vi cơ sở (Để trống = Toàn trường)
            </label>
            <div className="grid grid-cols-2 gap-2">
              {campuses.map((c) => (
                <label
                  key={c.id}
                  className="flex items-center gap-2 rounded border border-[#E5E7EB] p-2 text-xs cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedCampusIds.includes(c.id)}
                    onChange={() => toggleCampus(c.id)}
                  />
                  <span>
                    {c.code} - {c.name}
                  </span>
                </label>
              ))}
            </div>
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
              {saving ? 'Đang khởi tạo...' : 'Tạo đợt kiểm kê'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
