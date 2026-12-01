'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import { useAuth } from '@/contexts/AuthContext';
import { logActivity } from '@/lib/firebase/activity-logger';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { Campus, UserProfile, UserRole } from '@/types';
import { ROLE_LABELS } from '@/lib/constants';
import { formatDateTime } from '@/lib/utils';
import { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/data-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Pencil, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

export default function UsersPage() {
  const { userProfile: currentUser } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [loading, setLoading] = useState(true);

  const [editing, setEditing] = useState<UserProfile | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('viewer');
  const [campusIds, setCampusIds] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [uSnap, cSnap] = await Promise.all([
        getDocs(collection(db, 'users')),
        getDocs(query(collection(db, 'campuses'), orderBy('code', 'asc'))),
      ]);
      setUsers(uSnap.docs.map((d) => ({ ...(d.data() as UserProfile), uid: d.id })));
      setCampuses(cSnap.docs.map((c) => ({ ...(c.data() as Campus), id: c.id })));
    } catch {
      toast.error('Không thể tải danh sách tài khoản');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openEdit = (u: UserProfile) => {
    setEditing(u);
    setDisplayName(u.displayName);
    setRole(u.role);
    setCampusIds(u.campusIds || []);
    setIsActive(u.isActive !== false);
  };

  const toggleCampus = (id: string) => {
    setCampusIds((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'users', editing.uid), {
        displayName: displayName.trim(),
        role,
        campusIds,
        isActive,
        updatedAt: serverTimestamp(),
      });
      await logActivity({
        userId: currentUser?.uid || '',
        userName: currentUser?.displayName || '',
        action: 'UPDATE_USER_ROLE',
        module: 'users',
        targetId: editing.uid,
        targetName: editing.email,
        description: `Cập nhật phân quyền ${editing.email} -> ${ROLE_LABELS[role]} (${
          isActive ? 'Hoạt động' : 'Vô hiệu hóa'
        })`,
      });
      toast.success('Đã cập nhật phân quyền người dùng');
      setEditing(null);
      await loadData();
    } catch {
      toast.error('Không thể cập nhật người dùng (kiểm tra quyền Super Admin / Admin)');
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<UserProfile>[] = [
    {
      accessorKey: 'displayName',
      header: 'Họ tên / Email',
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-[#10243A]">{row.original.displayName}</p>
          <p className="text-[11px] text-slate-500">{row.original.email}</p>
        </div>
      ),
    },
    {
      accessorKey: 'role',
      header: 'Vai trò (RBAC)',
      cell: ({ row }) => (
        <Badge variant="default">{ROLE_LABELS[row.original.role] || row.original.role}</Badge>
      ),
    },
    {
      accessorKey: 'campusIds',
      header: 'Phạm vi cơ sở',
      cell: ({ row }) =>
        !row.original.campusIds || row.original.campusIds.length === 0
          ? 'Toàn trường'
          : row.original.campusIds.join(', ').toUpperCase(),
    },
    {
      accessorKey: 'isActive',
      header: 'Trạng thái',
      cell: ({ row }) => (
        <Badge variant={row.original.isActive !== false ? 'success' : 'danger'}>
          {row.original.isActive !== false ? 'Hoạt động' : 'Đã khóa'}
        </Badge>
      ),
    },
    {
      accessorKey: 'lastLoginAt',
      header: 'Đăng nhập gần nhất',
      cell: ({ row }) => formatDateTime(row.original.lastLoginAt),
    },
    {
      id: 'actions',
      header: 'Phân quyền',
      cell: ({ row }) => (
        <Button variant="ghost" size="icon" onClick={() => openEdit(row.original)}>
          <Pencil className="h-3.5 w-3.5" />
        </Button>
      ),
    },
  ];

  return (
    <ProtectedRoute allowedRoles={['super_admin', 'admin']}>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-[#10243A] flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#0145C9]" />
              Quản trị Tài khoản &amp; Phân quyền (RBAC)
            </h1>
            <p className="text-xs text-slate-500">
              Cấp vai trò, giới hạn phạm vi cơ sở và khóa/mở tài khoản cán bộ trong hệ thống
            </p>
          </div>
        </div>

        {loading ? <TableSkeleton /> : <DataTable columns={columns} data={users} />}

        <Modal
          open={Boolean(editing)}
          onClose={() => setEditing(null)}
          title={`Phân quyền: ${editing?.email}`}
        >
          <form onSubmit={handleSave} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium">Tên hiển thị</label>
              <Input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Vai trò hệ thống</label>
              <Select value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
                {Object.entries(ROLE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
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
                      checked={campusIds.includes(c.id)}
                      onChange={() => toggleCampus(c.id)}
                    />
                    <span>
                      {c.code} - {c.name}
                    </span>
                  </label>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span>Tài khoản đang hoạt động (Bỏ chọn để vô hiệu hóa)</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setEditing(null)}>
                Hủy
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Đang lưu...' : 'Lưu phân quyền'}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </ProtectedRoute>
  );
}
