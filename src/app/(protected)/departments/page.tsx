'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  addDoc,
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
import { canManageOrganization } from '@/lib/rbac';
import { Campus, Department, DepartmentType } from '@/types';
import { DEPARTMENT_TYPE_LABELS } from '@/lib/constants';
import { belongsToCampus, getCampusIdsList } from '@/lib/utils';
import { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/data-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog, Modal } from '@/components/ui/modal';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Plus, Pencil, Trash2, Search } from 'lucide-react';
import { toast } from 'sonner';

export default function DepartmentsPage() {
  const { userProfile } = useAuth();
  const canEdit = canManageOrganization(userProfile);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCampus, setFilterCampus] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Department | null>(null);
  const [saving, setSaving] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [campusIds, setCampusIds] = useState<string[]>([]);
  const [departmentType, setDepartmentType] = useState<DepartmentType>('Department');
  const [manager, setManager] = useState('');
  const [description, setDescription] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [dSnap, cSnap] = await Promise.all([
        getDocs(query(collection(db, 'departments'), orderBy('name', 'asc'))),
        getDocs(query(collection(db, 'campuses'), orderBy('code', 'asc'))),
      ]);
      setDepartments(
        dSnap.docs
          .map((d) => ({ ...(d.data() as Department), id: d.id }))
          .filter((d) => d.isActive !== false)
      );
      setCampuses(cSnap.docs.map((c) => ({ ...(c.data() as Campus), id: c.id })));
    } catch {
      toast.error('Không thể tải danh sách khoa / phòng ban');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const campusMap = useMemo(
    () => new Map(campuses.map((c) => [c.id, c])),
    [campuses]
  );

  const filtered = useMemo(() => {
    return departments.filter((d) => {
      if (filterCampus && !belongsToCampus(d, filterCampus)) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        if (
          !d.code.toLowerCase().includes(q) &&
          !d.name.toLowerCase().includes(q) &&
          !(d.manager || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [departments, filterCampus, searchTerm]);

  const toggleCampus = (id: string) => {
    setCampusIds((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  const openCreate = () => {
    setEditing(null);
    setCode('');
    setName('');
    setCampusIds([]);
    setDepartmentType('Department');
    setManager('');
    setDescription('');
    setModalOpen(true);
  };

  const openEdit = (dept: Department) => {
    setEditing(dept);
    setCode(dept.code);
    setName(dept.name);
    setCampusIds(getCampusIdsList(dept));
    setDepartmentType(dept.departmentType);
    setManager(dept.manager || '');
    setDescription(dept.description || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) {
      toast.error('Vui lòng điền đầy đủ Mã và Tên đơn vị');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        campusId: campusIds[0] || '',
        campusIds,
        departmentType,
        manager: manager.trim(),
        description: description.trim(),
        isActive: true,
        updatedAt: serverTimestamp(),
      };

      if (editing) {
        await updateDoc(doc(db, 'departments', editing.id), payload);
        await logActivity({
          userId: userProfile?.uid || '',
          userName: userProfile?.displayName || '',
          action: 'UPDATE_DEPARTMENT',
          module: 'departments',
          targetId: editing.id,
          targetName: payload.name,
          description: `Cập nhật phòng ban ${payload.code} - ${payload.name}`,
        });
        toast.success('Đã cập nhật phòng ban');
      } else {
        const ref = await addDoc(collection(db, 'departments'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        await logActivity({
          userId: userProfile?.uid || '',
          userName: userProfile?.displayName || '',
          action: 'CREATE_DEPARTMENT',
          module: 'departments',
          targetId: ref.id,
          targetName: payload.name,
          description: `Thêm phòng ban ${payload.code} - ${payload.name}`,
        });
        toast.success('Đã thêm phòng ban mới');
      }
      setModalOpen(false);
      await loadData();
    } catch {
      toast.error('Lỗi khi lưu phòng ban');
    } finally {
      setSaving(false);
    }
  };

  const handleSoftDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'departments', deleteTarget.id), {
        isActive: false,
        updatedAt: serverTimestamp(),
      });
      await logActivity({
        userId: userProfile?.uid || '',
        userName: userProfile?.displayName || '',
        action: 'DELETE_DEPARTMENT',
        module: 'departments',
        targetId: deleteTarget.id,
        targetName: deleteTarget.name,
        description: `Ngưng kích hoạt phòng ban ${deleteTarget.code} - ${deleteTarget.name}`,
      });
      toast.success('Đã xóa mềm phòng ban');
      setDeleteTarget(null);
      await loadData();
    } catch {
      toast.error('Không thể xóa phòng ban');
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<Department>[] = [
    {
      accessorKey: 'code',
      header: 'Mã đơn vị',
      cell: ({ row }) => <span className="font-semibold text-[#0145C9]">{row.original.code}</span>,
    },
    {
      accessorKey: 'name',
      header: 'Tên Khoa / Phòng ban',
      cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
    },
    {
      accessorKey: 'departmentType',
      header: 'Phân loại',
      cell: ({ row }) => (
        <Badge variant="neutral">{DEPARTMENT_TYPE_LABELS[row.original.departmentType]}</Badge>
      ),
    },
    {
      id: 'campuses',
      header: 'Cơ sở áp dụng',
      cell: ({ row }) => {
        const ids = getCampusIdsList(row.original);
        if (ids.length === 0) {
          return <Badge variant="info">Tất cả cơ sở</Badge>;
        }
        return (
          <div className="flex flex-wrap gap-1">
            {ids.map((cid) => (
              <Badge key={cid} variant="neutral">
                {campusMap.get(cid)?.code || cid}
              </Badge>
            ))}
          </div>
        );
      },
    },
    {
      accessorKey: 'manager',
      header: 'Trưởng đơn vị',
      cell: ({ row }) => row.original.manager || '—',
    },
    {
      id: 'actions',
      header: 'Thao tác',
      cell: ({ row }) =>
        canEdit ? (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => openEdit(row.original)}
              title="Sửa"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDeleteTarget(row.original)}
              title="Xóa mềm"
            >
              <Trash2 className="h-3.5 w-3.5 text-red-600" />
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#10243A]">Khoa / Phòng ban / Trung tâm</h1>
          <p className="text-xs text-slate-500">Quản lý cơ cấu đơn vị trực thuộc từng cơ sở</p>
        </div>
        {canEdit && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Thêm đơn vị
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#E5E7EB] bg-white p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo mã, tên đơn vị, trưởng đơn vị..."
            className="pl-8"
          />
        </div>
        <div className="w-56">
          <Select value={filterCampus} onChange={(e) => setFilterCampus(e.target.value)}>
            <option value="">Tất cả cơ sở</option>
            {campuses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} - {c.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {loading ? (
        <TableSkeleton />
      ) : (
        <DataTable columns={columns} data={filtered} />
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Cập nhật Khoa / Phòng ban' : 'Thêm Khoa / Phòng ban'}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Mã đơn vị *</label>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="KCNTT"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Loại đơn vị *</label>
              <Select
                value={departmentType}
                onChange={(e) => setDepartmentType(e.target.value as DepartmentType)}
              >
                {Object.entries(DEPARTMENT_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Tên đơn vị *</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Khoa Công nghệ Thông tin"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium">
              Đặt tại Cơ sở (Không chọn = Áp dụng cho tất cả cơ sở)
            </label>
            <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto rounded border border-[#E5E7EB] p-2">
              {campuses.map((c) => (
                <label
                  key={c.id}
                  className="flex items-center gap-2 rounded p-1.5 text-xs hover:bg-slate-50 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={campusIds.includes(c.id)}
                    onChange={() => toggleCampus(c.id)}
                  />
                  <span className="truncate">
                    {c.code} - {c.name}
                  </span>
                </label>
              ))}
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Trưởng đơn vị / Phụ trách</label>
            <Input
              value={manager}
              onChange={(e) => setManager(e.target.value)}
              placeholder="Họ và tên"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Mô tả</label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Đang lưu...' : 'Lưu'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleSoftDelete}
        loading={saving}
        title="Xác nhận xóa đơn vị"
        description={`Bạn có chắc muốn ngưng kích hoạt "${deleteTarget?.name}"? Dữ liệu lịch sử liên quan vẫn được giữ nguyên.`}
        confirmLabel="Xóa mềm"
      />
    </div>
  );
}
