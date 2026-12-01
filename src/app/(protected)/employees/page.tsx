'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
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
import { canManageAssets } from '@/lib/rbac';
import { Asset, Campus, Department, Employee } from '@/types';
import { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/data-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog, Modal } from '@/components/ui/modal';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Plus, Pencil, Trash2, Search, Eye } from 'lucide-react';
import { toast } from 'sonner';
import { belongsToCampus } from '@/lib/utils';

export default function EmployeesPage() {
  const { userProfile } = useAuth();
  const canEdit = canManageAssets(userProfile);

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterCampus, setFilterCampus] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [saving, setSaving] = useState(false);

  const [employeeCode, setEmployeeCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [title, setTitle] = useState('');
  const [campusId, setCampusId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [eSnap, cSnap, dSnap, aSnap] = await Promise.all([
        getDocs(query(collection(db, 'employees'), orderBy('fullName', 'asc'))),
        getDocs(query(collection(db, 'campuses'), orderBy('code', 'asc'))),
        getDocs(query(collection(db, 'departments'), orderBy('name', 'asc'))),
        getDocs(collection(db, 'assets')),
      ]);
      setEmployees(
        eSnap.docs
          .map((d) => ({ ...(d.data() as Employee), id: d.id }))
          .filter((e) => e.isActive !== false)
      );
      setCampuses(cSnap.docs.map((c) => ({ ...(c.data() as Campus), id: c.id })));
      setDepartments(
        dSnap.docs
          .map((d) => ({ ...(d.data() as Department), id: d.id }))
          .filter((d) => d.isActive !== false)
      );
      setAssets(
        aSnap.docs
          .map((a) => ({ ...(a.data() as Asset), id: a.id }))
          .filter((a) => !a.isArchived)
      );
    } catch {
      toast.error('Không thể tải danh sách nhân sự');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const campusMap = useMemo(() => new Map(campuses.map((c) => [c.id, c])), [campuses]);
  const deptMap = useMemo(() => new Map(departments.map((d) => [d.id, d])), [departments]);

  const filtered = useMemo(() => {
    return employees.filter((emp) => {
      if (filterCampus && emp.campusId !== filterCampus) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        if (
          !emp.employeeCode.toLowerCase().includes(q) &&
          !emp.fullName.toLowerCase().includes(q) &&
          !(emp.email || '').toLowerCase().includes(q) &&
          !(emp.phone || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [employees, filterCampus, searchTerm]);

  const openCreate = () => {
    setEditing(null);
    setEmployeeCode('');
    setFullName('');
    setTitle('');
    setCampusId(campuses[0]?.id || '');
    setDepartmentId('');
    setEmail('');
    setPhone('');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (emp: Employee) => {
    setEditing(emp);
    setEmployeeCode(emp.employeeCode);
    setFullName(emp.fullName);
    setTitle(emp.title || '');
    setCampusId(emp.campusId);
    setDepartmentId(emp.departmentId);
    setEmail(emp.email || '');
    setPhone(emp.phone || '');
    setNotes(emp.notes || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeCode.trim() || !fullName.trim() || !campusId) {
      toast.error('Vui lòng nhập Mã NV, Họ tên và Cơ sở');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        employeeCode: employeeCode.trim().toUpperCase(),
        fullName: fullName.trim(),
        title: title.trim(),
        campusId,
        departmentId: departmentId || '',
        email: email.trim(),
        phone: phone.trim(),
        notes: notes.trim(),
        isActive: true,
        updatedAt: serverTimestamp(),
      };

      if (editing) {
        await updateDoc(doc(db, 'employees', editing.id), payload);
        await logActivity({
          userId: userProfile?.uid || '',
          userName: userProfile?.displayName || '',
          action: 'UPDATE_EMPLOYEE',
          module: 'employees',
          targetId: editing.id,
          targetName: payload.fullName,
          description: `Cập nhật nhân sự ${payload.employeeCode} - ${payload.fullName}`,
        });
        toast.success('Đã cập nhật hồ sơ nhân sự');
      } else {
        const ref = await addDoc(collection(db, 'employees'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        await logActivity({
          userId: userProfile?.uid || '',
          userName: userProfile?.displayName || '',
          action: 'CREATE_EMPLOYEE',
          module: 'employees',
          targetId: ref.id,
          targetName: payload.fullName,
          description: `Thêm nhân sự ${payload.employeeCode} - ${payload.fullName}`,
        });
        toast.success('Đã thêm nhân sự mới');
      }
      setModalOpen(false);
      await loadData();
    } catch {
      toast.error('Lỗi khi lưu thông tin nhân sự');
    } finally {
      setSaving(false);
    }
  };

  const handleSoftDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'employees', deleteTarget.id), {
        isActive: false,
        updatedAt: serverTimestamp(),
      });
      toast.success('Đã ngưng kích hoạt nhân sự');
      setDeleteTarget(null);
      await loadData();
    } catch {
      toast.error('Không thể xóa nhân sự');
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<Employee>[] = [
    {
      accessorKey: 'employeeCode',
      header: 'Mã NV',
      cell: ({ row }) => (
        <Link
          href={`/employees/${row.original.id}`}
          className="font-semibold text-[#0145C9] hover:underline"
        >
          {row.original.employeeCode}
        </Link>
      ),
    },
    {
      accessorKey: 'fullName',
      header: 'Họ và tên',
      cell: ({ row }) => (
        <div>
          <p className="font-medium">{row.original.fullName}</p>
          {row.original.title && (
            <p className="text-[11px] text-slate-500">{row.original.title}</p>
          )}
        </div>
      ),
    },
    {
      accessorKey: 'campusId',
      header: 'Cơ sở',
      cell: ({ row }) => campusMap.get(row.original.campusId)?.code || row.original.campusId,
    },
    {
      accessorKey: 'departmentId',
      header: 'Phòng ban',
      cell: ({ row }) => deptMap.get(row.original.departmentId)?.name || '—',
    },
    {
      id: 'contact',
      header: 'Liên hệ',
      cell: ({ row }) => (
        <div className="text-xs">
          <p>{row.original.email || '—'}</p>
          <p className="text-slate-500">{row.original.phone || ''}</p>
        </div>
      ),
    },
    {
      id: 'assignedCount',
      header: 'Thiết bị đang dùng',
      cell: ({ row }) => {
        const count = assets.filter((a) => a.employeeId === row.original.id).length;
        return <Badge variant={count > 0 ? 'default' : 'neutral'}>{count} thiết bị</Badge>;
      },
    },
    {
      id: 'actions',
      header: 'Thao tác',
      cell: ({ row }) => (
        <div className="flex items-center gap-1">
          <Link href={`/employees/${row.original.id}`}>
            <Button variant="ghost" size="icon" title="Xem hồ sơ">
              <Eye className="h-3.5 w-3.5" />
            </Button>
          </Link>
          {canEdit && (
            <>
              <Button variant="ghost" size="icon" onClick={() => openEdit(row.original)}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setDeleteTarget(row.original)}
              >
                <Trash2 className="h-3.5 w-3.5 text-red-600" />
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  const availableDepts = departments.filter((d) => !campusId || belongsToCampus(d, campusId));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#10243A]">Nhân sự sử dụng thiết bị</h1>
          <p className="text-xs text-slate-500">
            Quản lý danh sách cán bộ, giảng viên, nhân viên và thiết bị đang được bàn giao
          </p>
        </div>
        {canEdit && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Thêm nhân sự
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#E5E7EB] bg-white p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo mã NV, họ tên, email, SĐT..."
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

      {loading ? <TableSkeleton /> : <DataTable columns={columns} data={filtered} />}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Cập nhật nhân sự' : 'Thêm nhân sự mới'}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Mã nhân viên *</label>
              <Input
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value)}
                placeholder="NSG-NV001"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Chức danh</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Giảng viên / Chuyên viên"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Họ và tên *</label>
            <Input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nguyễn Văn A"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Cơ sở *</label>
              <Select
                value={campusId}
                onChange={(e) => {
                  setCampusId(e.target.value);
                  setDepartmentId('');
                }}
                required
              >
                <option value="">-- Chọn cơ sở --</option>
                {campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} - {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Khoa / Phòng ban</label>
              <Select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
              >
                <option value="">-- Chọn phòng ban --</option>
                {availableDepts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Email</label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ten@nsg.edu.vn"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Số điện thoại</label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09xx xxx xxx"
              />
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
        title="Xác nhận xóa nhân sự"
        description={`Bạn có chắc muốn ngưng kích hoạt nhân sự "${deleteTarget?.fullName}"?`}
      />
    </div>
  );
}
