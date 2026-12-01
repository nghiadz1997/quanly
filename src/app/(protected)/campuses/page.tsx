'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import { useAuth } from '@/contexts/AuthContext';
import { logActivity } from '@/lib/firebase/activity-logger';
import { initializeDefaultCampuses } from '@/lib/firebase/seed';
import { canManageOrganization } from '@/lib/rbac';
import { Campus, Asset, Department, Room } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/empty-state';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Building2, Plus, Pencil, Power, Sparkles, MapPin, Phone, User } from 'lucide-react';
import { toast } from 'sonner';
import { belongsToCampus } from '@/lib/utils';

export default function CampusesPage() {
  const { userProfile } = useAuth();
  const canEdit = canManageOrganization(userProfile);

  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Campus | null>(null);
  const [saving, setSaving] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [manager, setManager] = useState('');
  const [phone, setPhone] = useState('');
  const [description, setDescription] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cSnap, aSnap, dSnap, rSnap] = await Promise.all([
        getDocs(query(collection(db, 'campuses'), orderBy('code', 'asc'))),
        getDocs(collection(db, 'assets')),
        getDocs(collection(db, 'departments')),
        getDocs(collection(db, 'rooms')),
      ]);
      setCampuses(cSnap.docs.map((d) => ({ ...(d.data() as Campus), id: d.id })));
      setAssets(
        aSnap.docs
          .map((d) => ({ ...(d.data() as Asset), id: d.id }))
          .filter((a) => !a.isArchived)
      );
      setDepartments(dSnap.docs.map((d) => ({ ...(d.data() as Department), id: d.id })));
      setRooms(rSnap.docs.map((d) => ({ ...(d.data() as Room), id: d.id })));
    } catch (err) {
      console.error(err);
      toast.error('Không thể tải danh sách cơ sở');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setCode('');
    setName('');
    setAddress('');
    setManager('');
    setPhone('');
    setDescription('');
    setModalOpen(true);
  };

  const openEdit = (campus: Campus) => {
    setEditing(campus);
    setCode(campus.code);
    setName(campus.name);
    setAddress(campus.address);
    setManager(campus.manager || '');
    setPhone(campus.phone || '');
    setDescription(campus.description || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) {
      toast.error('Vui lòng nhập mã và tên cơ sở');
      return;
    }
    setSaving(true);
    try {
      const docId = editing ? editing.id : code.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      const payload = {
        id: docId,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        address: address.trim(),
        manager: manager.trim(),
        phone: phone.trim(),
        description: description.trim(),
        isActive: editing ? editing.isActive : true,
        updatedAt: serverTimestamp(),
      };

      if (editing) {
        await updateDoc(doc(db, 'campuses', docId), payload);
        await logActivity({
          userId: userProfile?.uid || '',
          userName: userProfile?.displayName || '',
          action: 'UPDATE_CAMPUS',
          module: 'campuses',
          targetId: docId,
          targetName: payload.name,
          description: `Cập nhật cơ sở ${payload.code} - ${payload.name}`,
        });
        toast.success('Đã cập nhật thông tin cơ sở');
      } else {
        await setDoc(doc(db, 'campuses', docId), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        await logActivity({
          userId: userProfile?.uid || '',
          userName: userProfile?.displayName || '',
          action: 'CREATE_CAMPUS',
          module: 'campuses',
          targetId: docId,
          targetName: payload.name,
          description: `Thêm cơ sở mới ${payload.code} - ${payload.name}`,
        });
        toast.success('Đã thêm cơ sở mới');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      console.error(err);
      toast.error('Lỗi khi lưu thông tin cơ sở');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (campus: Campus) => {
    try {
      const nextState = !campus.isActive;
      await updateDoc(doc(db, 'campuses', campus.id), {
        isActive: nextState,
        updatedAt: serverTimestamp(),
      });
      await logActivity({
        userId: userProfile?.uid || '',
        userName: userProfile?.displayName || '',
        action: 'UPDATE_CAMPUS',
        module: 'campuses',
        targetId: campus.id,
        targetName: campus.name,
        description: `${nextState ? 'Kích hoạt' : 'Vô hiệu hóa'} cơ sở ${campus.code}`,
      });
      toast.success(nextState ? 'Đã kích hoạt cơ sở' : 'Đã vô hiệu hóa cơ sở');
      await loadData();
    } catch {
      toast.error('Không thể thay đổi trạng thái cơ sở');
    }
  };

  const handleInitDefault = async () => {
    try {
      const added = await initializeDefaultCampuses();
      if (added > 0) {
        toast.success(`Đã khởi tạo ${added} cơ sở mặc định (CS01 - CS07)`);
        await loadData();
      } else {
        toast.info('Tất cả 7 cơ sở mặc định đã tồn tại');
      }
    } catch {
      toast.error('Không thể khởi tạo cơ sở mặc định');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#10243A]">Quản lý Cơ sở (7 cơ sở)</h1>
          <p className="text-xs text-slate-500">
            Quản lý danh sách cơ sở đào tạo, địa chỉ và thống kê tài sản trực thuộc
          </p>
        </div>
        {canEdit && (
          <div className="flex items-center gap-2">
            {campuses.length < 7 && (
              <Button variant="outline" onClick={handleInitDefault}>
                <Sparkles className="h-4 w-4" />
                Khởi tạo CS01–CS07
              </Button>
            )}
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Thêm cơ sở
            </Button>
          </div>
        )}
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : campuses.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="Chưa có cơ sở nào được cấu hình"
          description="Bạn có thể khởi tạo nhanh 7 cơ sở mặc định (CS01 – CS07) của Trường Cao đẳng Bách khoa Nam Sài Gòn hoặc thêm thủ công."
          action={
            canEdit && (
              <div className="flex gap-2">
                <Button variant="outline" onClick={handleInitDefault}>
                  Khởi tạo 7 cơ sở mặc định
                </Button>
                <Button onClick={openCreate}>Thêm cơ sở</Button>
              </div>
            )
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {campuses.map((campus) => {
            const assetCount = assets.filter((a) => a.campusId === campus.id).length;
            const deptCount = departments.filter(
              (d) => d.isActive && belongsToCampus(d, campus.id)
            ).length;
            const roomCount = rooms.filter(
              (r) => r.isActive && belongsToCampus(r, campus.id)
            ).length;

            return (
              <Card key={campus.id} className={!campus.isActive ? 'opacity-65' : ''}>
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-[#10243A] px-2 py-0.5 text-xs font-bold text-white">
                          {campus.code}
                        </span>
                        <Badge variant={campus.isActive ? 'success' : 'neutral'}>
                          {campus.isActive ? 'Đang hoạt động' : 'Ngưng hoạt động'}
                        </Badge>
                      </div>
                      <h3 className="mt-2 text-sm font-bold text-[#10243A]">{campus.name}</h3>
                    </div>
                    {canEdit && (
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEdit(campus)}
                          title="Chỉnh sửa"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleToggleActive(campus)}
                          title={campus.isActive ? 'Vô hiệu hóa' : 'Kích hoạt'}
                        >
                          <Power className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                    <p className="flex items-start gap-1.5">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>{campus.address || 'Chưa cập nhật địa chỉ'}</span>
                    </p>
                    {campus.manager && (
                      <p className="flex items-center gap-1.5">
                        <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>Phụ trách: {campus.manager}</span>
                      </p>
                    )}
                    {campus.phone && (
                      <p className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{campus.phone}</span>
                      </p>
                    )}
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#E5E7EB] pt-3 text-center">
                    <div>
                      <p className="text-base font-bold text-[#0145C9]">{assetCount}</p>
                      <p className="text-[11px] text-slate-500">Thiết bị</p>
                    </div>
                    <div>
                      <p className="text-base font-bold text-[#10243A]">{deptCount}</p>
                      <p className="text-[11px] text-slate-500">Phòng ban</p>
                    </div>
                    <div>
                      <p className="text-base font-bold text-[#10243A]">{roomCount}</p>
                      <p className="text-[11px] text-slate-500">Phòng</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Cập nhật cơ sở ${editing.code}` : 'Thêm cơ sở mới'}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Mã cơ sở *</label>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="CS01"
                disabled={Boolean(editing)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Số điện thoại</label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="028 xxxx xxxx"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Tên cơ sở *</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Cơ sở 1 - Trụ sở chính"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Địa chỉ</label>
            <Input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Số nhà, đường, quận/huyện, TP.HCM"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Người phụ trách</label>
            <Input
              value={manager}
              onChange={(e) => setManager(e.target.value)}
              placeholder="Họ và tên người phụ trách"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Mô tả</label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ghi chú thêm về cơ sở..."
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Đang lưu...' : 'Lưu thông tin'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
