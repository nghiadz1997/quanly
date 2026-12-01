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
import { Asset, Campus, Department, Room, RoomType } from '@/types';
import { ROOM_TYPE_LABELS } from '@/lib/constants';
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

export default function RoomsPage() {
  const { userProfile } = useAuth();
  const canEdit = canManageOrganization(userProfile);

  const [rooms, setRooms] = useState<Room[]>([]);
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterCampus, setFilterCampus] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Room | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Room | null>(null);
  const [saving, setSaving] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [campusIds, setCampusIds] = useState<string[]>([]);
  const [departmentId, setDepartmentId] = useState('');
  const [building, setBuilding] = useState('');
  const [floor, setFloor] = useState('');
  const [roomType, setRoomType] = useState<RoomType>('Office');
  const [description, setDescription] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [rSnap, cSnap, dSnap, aSnap] = await Promise.all([
        getDocs(query(collection(db, 'rooms'), orderBy('code', 'asc'))),
        getDocs(query(collection(db, 'campuses'), orderBy('code', 'asc'))),
        getDocs(query(collection(db, 'departments'), orderBy('name', 'asc'))),
        getDocs(collection(db, 'assets')),
      ]);
      setRooms(
        rSnap.docs
          .map((d) => ({ ...(d.data() as Room), id: d.id }))
          .filter((r) => r.isActive !== false)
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
      toast.error('Không thể tải danh sách phòng');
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
    return rooms.filter((r) => {
      if (filterCampus && !belongsToCampus(r, filterCampus)) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        if (
          !r.code.toLowerCase().includes(q) &&
          !r.name.toLowerCase().includes(q) &&
          !(r.building || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [rooms, filterCampus, searchTerm]);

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
    setDepartmentId('');
    setBuilding('');
    setFloor('');
    setRoomType('Office');
    setDescription('');
    setModalOpen(true);
  };

  const openEdit = (room: Room) => {
    setEditing(room);
    setCode(room.code);
    setName(room.name);
    setCampusIds(getCampusIdsList(room));
    setDepartmentId(room.departmentId || '');
    setBuilding(room.building || '');
    setFloor(room.floor || '');
    setRoomType(room.roomType);
    setDescription(room.description || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) {
      toast.error('Vui lòng nhập Mã phòng và Tên phòng');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        campusId: campusIds[0] || '',
        campusIds,
        departmentId: departmentId || '',
        building: building.trim(),
        floor: floor.trim(),
        roomType,
        description: description.trim(),
        isActive: true,
        updatedAt: serverTimestamp(),
      };

      if (editing) {
        await updateDoc(doc(db, 'rooms', editing.id), payload);
        await logActivity({
          userId: userProfile?.uid || '',
          userName: userProfile?.displayName || '',
          action: 'UPDATE_ROOM',
          module: 'rooms',
          targetId: editing.id,
          targetName: payload.name,
          description: `Cập nhật phòng ${payload.code} - ${payload.name}`,
        });
        toast.success('Đã cập nhật thông tin phòng');
      } else {
        const ref = await addDoc(collection(db, 'rooms'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        await logActivity({
          userId: userProfile?.uid || '',
          userName: userProfile?.displayName || '',
          action: 'CREATE_ROOM',
          module: 'rooms',
          targetId: ref.id,
          targetName: payload.name,
          description: `Thêm phòng mới ${payload.code} - ${payload.name}`,
        });
        toast.success('Đã thêm phòng mới');
      }
      setModalOpen(false);
      await loadData();
    } catch {
      toast.error('Lỗi khi lưu thông tin phòng');
    } finally {
      setSaving(false);
    }
  };

  const handleSoftDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'rooms', deleteTarget.id), {
        isActive: false,
        updatedAt: serverTimestamp(),
      });
      toast.success('Đã xóa mềm phòng');
      setDeleteTarget(null);
      await loadData();
    } catch {
      toast.error('Không thể xóa phòng');
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<Room>[] = [
    {
      accessorKey: 'code',
      header: 'Mã phòng',
      cell: ({ row }) => <span className="font-semibold text-[#0145C9]">{row.original.code}</span>,
    },
    {
      accessorKey: 'name',
      header: 'Tên phòng',
      cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
    },
    {
      accessorKey: 'roomType',
      header: 'Loại phòng',
      cell: ({ row }) => <Badge variant="neutral">{ROOM_TYPE_LABELS[row.original.roomType]}</Badge>,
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
      accessorKey: 'departmentId',
      header: 'Đơn vị quản lý',
      cell: ({ row }) =>
        row.original.departmentId ? deptMap.get(row.original.departmentId)?.name || '—' : '—',
    },
    {
      id: 'location',
      header: 'Khu / Tầng',
      cell: ({ row }) =>
        [row.original.building, row.original.floor].filter(Boolean).join(' • ') || '—',
    },
    {
      id: 'assetCount',
      header: 'Số thiết bị',
      cell: ({ row }) => {
        const count = assets.filter((a) => a.roomId === row.original.id).length;
        return <span className="font-semibold text-[#10243A]">{count}</span>;
      },
    },
    {
      id: 'actions',
      header: 'Thao tác',
      cell: ({ row }) =>
        canEdit ? (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" onClick={() => openEdit(row.original)}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(row.original)}>
              <Trash2 className="h-3.5 w-3.5 text-red-600" />
            </Button>
          </div>
        ) : null,
    },
  ];

  const availableDepts = departments.filter(
    (d) => campusIds.length === 0 || campusIds.some((cid) => belongsToCampus(d, cid))
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#10243A]">Quản lý Phòng làm việc / Phòng máy</h1>
          <p className="text-xs text-slate-500">
            Theo dõi vị trí phòng, khu nhà, tầng và thống kê thiết bị tại từng phòng
          </p>
        </div>
        {canEdit && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Thêm phòng
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#E5E7EB] bg-white p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo mã phòng, tên phòng, khu nhà..."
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
        title={editing ? 'Cập nhật thông tin phòng' : 'Thêm phòng mới'}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Mã phòng *</label>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="B201"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Loại phòng *</label>
              <Select
                value={roomType}
                onChange={(e) => setRoomType(e.target.value as RoomType)}
              >
                {Object.entries(ROOM_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Tên phòng *</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Phòng Lab Tin học 01"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium">
              Đặt tại Cơ sở (Không chọn = Dùng chung tất cả cơ sở)
            </label>
            <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto rounded border border-[#E5E7EB] p-2">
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
            <label className="mb-1 block text-xs font-medium">Khoa / Phòng ban</label>
            <Select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
            >
              <option value="">-- Dùng chung --</option>
              {availableDepts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Tòa nhà / Khu</label>
              <Input
                value={building}
                onChange={(e) => setBuilding(e.target.value)}
                placeholder="Khu B"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Tầng</label>
              <Input
                value={floor}
                onChange={(e) => setFloor(e.target.value)}
                placeholder="Tầng 2"
              />
            </div>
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
        title="Xác nhận xóa phòng"
        description={`Bạn có chắc muốn ngưng kích hoạt phòng "${deleteTarget?.name}"?`}
        confirmLabel="Xóa mềm"
      />
    </div>
  );
}
