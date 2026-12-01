'use client';

import React, { useEffect, useState, use, Suspense } from 'react';
import Link from 'next/link';
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import { useAuth } from '@/contexts/AuthContext';
import { logActivity } from '@/lib/firebase/activity-logger';
import { canManageMaintenance } from '@/lib/rbac';
import { MaintenanceTicket, TicketStatus } from '@/types';
import {
  TICKET_PRIORITY_COLORS,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_COLORS,
  TICKET_STATUS_LABELS,
} from '@/lib/constants';
import { formatDate, formatVND } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TableSkeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Save } from 'lucide-react';
import { toast } from 'sonner';

function MaintenanceDetailInner({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { userProfile } = useAuth();
  const canEdit = canManageMaintenance(userProfile);

  const [ticket, setTicket] = useState<MaintenanceTicket | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [ticketStatus, setTicketStatus] = useState<TicketStatus>('Open');
  const [assignedTechnician, setAssignedTechnician] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [solution, setSolution] = useState('');
  const [partsUsed, setPartsUsed] = useState('');
  const [cost, setCost] = useState('0');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const snap = await getDoc(doc(db, 'maintenance_tickets', id));
        if (!snap.exists()) return;
        const data = { ...(snap.data() as MaintenanceTicket), id: snap.id };
        setTicket(data);
        setTicketStatus(data.ticketStatus);
        setAssignedTechnician(data.assignedTechnician || '');
        setDiagnosis(data.diagnosis || '');
        setSolution(data.solution || '');
        setPartsUsed(data.partsUsed || '');
        setCost((data.cost ?? 0).toString());
        setNotes(data.notes || '');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket) return;
    setSaving(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const updates: Record<string, unknown> = {
        ticketStatus,
        assignedTechnician: assignedTechnician.trim(),
        diagnosis: diagnosis.trim(),
        solution: solution.trim(),
        partsUsed: partsUsed.trim(),
        cost: Number(cost) || 0,
        notes: notes.trim(),
        updatedAt: serverTimestamp(),
      };
      if (ticketStatus === 'InProgress' && !ticket.startedAt) {
        updates.startedAt = today;
      }
      if ((ticketStatus === 'Resolved' || ticketStatus === 'Closed') && !ticket.completedAt) {
        updates.completedAt = today;
      }

      await updateDoc(doc(db, 'maintenance_tickets', ticket.id), updates);

      // Sync asset status based on ticket status
      if (ticket.assetId) {
        if (ticketStatus === 'Resolved' || ticketStatus === 'Closed') {
          const assetSnap = await getDoc(doc(db, 'assets', ticket.assetId));
          const hasEmployee = assetSnap.exists() && Boolean(assetSnap.data().employeeId);
          await updateDoc(doc(db, 'assets', ticket.assetId), {
            assetStatus: hasEmployee ? 'InUse' : 'Spare',
            updatedAt: serverTimestamp(),
          });
        } else if (ticketStatus === 'Unrepairable') {
          await updateDoc(doc(db, 'assets', ticket.assetId), {
            assetStatus: 'Broken',
            conditionStatus: 'Broken',
            updatedAt: serverTimestamp(),
          });
        }
      }

      await logActivity({
        userId: userProfile?.uid || '',
        userName: userProfile?.displayName || '',
        action: 'MAINTENANCE_UPDATE',
        module: 'maintenance',
        targetId: ticket.id,
        targetName: ticket.ticketCode,
        description: `Cập nhật phiếu ${ticket.ticketCode} -> ${TICKET_STATUS_LABELS[ticketStatus]}`,
      });

      toast.success('Đã cập nhật phiếu bảo trì');
      setTicket((prev) => (prev ? { ...prev, ...updates } : prev));
    } catch {
      toast.error('Lỗi khi cập nhật phiếu bảo trì');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <TableSkeleton rows={6} />;
  if (!ticket) {
    return (
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-8 text-center text-sm text-slate-500">
        Không tìm thấy phiếu sửa chữa.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/maintenance">
            <Button variant="outline" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-[#10243A] px-2 py-0.5 text-xs font-bold text-white">
                {ticket.ticketCode}
              </span>
              <span
                className={`rounded-md border px-2 py-0.5 text-xs font-medium ${
                  TICKET_STATUS_COLORS[ticketStatus]
                }`}
              >
                {TICKET_STATUS_LABELS[ticketStatus]}
              </span>
              <span
                className={`rounded-md border px-2 py-0.5 text-xs font-medium ${
                  TICKET_PRIORITY_COLORS[ticket.priority]
                }`}
              >
                {TICKET_PRIORITY_LABELS[ticket.priority]}
              </span>
            </div>
            <h1 className="mt-1 text-lg font-bold text-[#10243A]">{ticket.issueTitle}</h1>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Thông tin sự cố</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            <p>
              <span className="text-slate-500">Thiết bị: </span>
              <Link
                href={`/assets/${ticket.assetId}`}
                className="font-semibold text-[#0145C9] hover:underline"
              >
                {ticket.assetCode} - {ticket.assetName}
              </Link>
            </p>
            <p>
              <span className="text-slate-500">Người báo: </span>
              <span>{ticket.reportedBy || '—'}</span>
            </p>
            <p>
              <span className="text-slate-500">Ngày báo: </span>
              <span>{formatDate(ticket.reportedAt)}</span>
            </p>
            <p>
              <span className="text-slate-500">Ngày hoàn thành: </span>
              <span>{formatDate(ticket.completedAt)}</span>
            </p>
            <p>
              <span className="text-slate-500">Chi phí hiện tại: </span>
              <span className="font-semibold">{formatVND(Number(cost))}</span>
            </p>
            <div className="border-t border-[#E5E7EB] pt-2">
              <p className="text-slate-500 mb-1">Mô tả ban đầu:</p>
              <p className="text-[#10243A]">{ticket.issueDescription || 'Không có mô tả'}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Xử lý kỹ thuật &amp; Nghiệm thu</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">Trạng thái phiếu</label>
                  <Select
                    value={ticketStatus}
                    onChange={(e) => setTicketStatus(e.target.value as TicketStatus)}
                    disabled={!canEdit}
                  >
                    {Object.entries(TICKET_STATUS_LABELS).map(([k, v]) => (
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
                    disabled={!canEdit}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Chi phí sửa chữa (VND)</label>
                  <Input
                    type="number"
                    value={cost}
                    onChange={(e) => setCost(e.target.value)}
                    disabled={!canEdit}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">Chẩn đoán nguyên nhân</label>
                <Textarea
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  disabled={!canEdit}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">Biện pháp khắc phục</label>
                <Textarea
                  value={solution}
                  onChange={(e) => setSolution(e.target.value)}
                  disabled={!canEdit}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">Linh kiện thay thế</label>
                <Input
                  value={partsUsed}
                  onChange={(e) => setPartsUsed(e.target.value)}
                  placeholder="VD: Nguồn Huntkey 450W, RAM DDR4 8GB..."
                  disabled={!canEdit}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">Ghi chú thêm</label>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  disabled={!canEdit}
                />
              </div>

              {canEdit && (
                <div className="flex justify-end pt-2">
                  <Button type="submit" disabled={saving}>
                    <Save className="h-4 w-4" />
                    {saving ? 'Đang lưu...' : 'Cập nhật phiếu'}
                  </Button>
                </div>
              )}
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function MaintenanceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<TableSkeleton rows={6} />}>
      <MaintenanceDetailInner params={params} />
    </Suspense>
  );
}
