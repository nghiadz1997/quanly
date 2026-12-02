'use client';

import React, { useEffect, useState, useCallback, use, Suspense } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { db, storage } from '@/lib/firebase/client';
import { useAuth } from '@/contexts/AuthContext';
import { logActivity } from '@/lib/firebase/activity-logger';
import { canAssignAssets, canManageAssets, canManageMaintenance } from '@/lib/rbac';
import {
  ActivityLog,
  Asset,
  AssetAssignment,
  AssetComponent,
  Campus,
  Department,
  Employee,
  InventoryRecord,
  MaintenanceTicket,
  Room,
} from '@/types';
import {
  ASSET_STATUS_COLORS,
  ASSET_STATUS_LABELS,
  ASSET_TYPE_LABELS,
  CONDITION_STATUS_COLORS,
  CONDITION_STATUS_LABELS,
  INVENTORY_RECORD_STATUS_LABELS,
  TICKET_STATUS_COLORS,
  TICKET_STATUS_LABELS,
} from '@/lib/constants';
import { formatDate, formatDateTime, formatVND } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Modal } from '@/components/ui/modal';
import { TableSkeleton } from '@/components/ui/skeleton';
import {
  ArrowLeft,
  Pencil,
  QrCode,
  ArrowLeftRight,
  Wrench,
  Link2,
  Unlink,
  Upload,
  Plus,
  Download,
} from 'lucide-react';
import { toast } from 'sonner';

type TabKey =
  | 'overview'
  | 'specs'
  | 'components'
  | 'assignments'
  | 'maintenance'
  | 'inventory'
  | 'history'
  | 'images';

function AssetDetailInner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { userProfile } = useAuth();
  const canEdit = canManageAssets(userProfile);
  const canAssign = canAssignAssets(userProfile);
  const canMaint = canManageMaintenance(userProfile);

  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [asset, setAsset] = useState<Asset | null>(null);
  const [campus, setCampus] = useState<Campus | null>(null);
  const [department, setDepartment] = useState<Department | null>(null);
  const [room, setRoom] = useState<Room | null>(null);

  const [components, setComponents] = useState<
    (AssetComponent & { linkedAsset?: Asset; direction: 'child' | 'parent' })[]
  >([]);
  const [allAssets, setAllAssets] = useState<Asset[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [assignments, setAssignments] = useState<AssetAssignment[]>([]);
  const [tickets, setTickets] = useState<MaintenanceTicket[]>([]);
  const [inventoryRecords, setInventoryRecords] = useState<InventoryRecord[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);

  const [loading, setLoading] = useState(true);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');

  // Link component modal
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkChildId, setLinkChildId] = useState('');
  const [linkType, setLinkType] = useState('Monitor');
  const [linkNotes, setLinkNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Assign modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignEmployeeId, setAssignEmployeeId] = useState('');
  const [assignReason, setAssignReason] = useState('');
  const [assignNotes, setAssignNotes] = useState('');

  // Upload image
  const [uploading, setUploading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDoc(doc(db, 'assets', id));
      if (!snap.exists()) {
        setAsset(null);
        return;
      }
      const assetData = { ...(snap.data() as Asset), id: snap.id };
      setAsset(assetData);

      const [
        cSnap,
        dSnap,
        rSnap,
        allASnap,
        empSnap,
        childCompSnap,
        parentCompSnap,
        asgSnap,
        tktSnap,
        invSnap,
        logSnap,
      ] = await Promise.all([
        assetData.campusId ? getDoc(doc(db, 'campuses', assetData.campusId)) : null,
        assetData.departmentId ? getDoc(doc(db, 'departments', assetData.departmentId)) : null,
        assetData.roomId ? getDoc(doc(db, 'rooms', assetData.roomId)) : null,
        getDocs(query(collection(db, 'assets'), where('isArchived', '==', false))),
        getDocs(query(collection(db, 'employees'), where('isActive', '==', true))),
        getDocs(query(collection(db, 'asset_components'), where('parentAssetId', '==', id))),
        getDocs(query(collection(db, 'asset_components'), where('childAssetId', '==', id))),
        getDocs(query(collection(db, 'asset_assignments'), where('assetId', '==', id))),
        getDocs(query(collection(db, 'maintenance_tickets'), where('assetId', '==', id))),
        getDocs(query(collection(db, 'inventory_records'), where('assetId', '==', id))),
        getDocs(query(collection(db, 'activity_logs'), where('targetId', '==', id))),
      ]);

      if (cSnap?.exists()) setCampus({ ...(cSnap.data() as Campus), id: cSnap.id });
      if (dSnap?.exists()) setDepartment({ ...(dSnap.data() as Department), id: dSnap.id });
      if (rSnap?.exists()) setRoom({ ...(rSnap.data() as Room), id: rSnap.id });

      const assetsList = allASnap.docs.map((d) => ({ ...(d.data() as Asset), id: d.id }));
      setAllAssets(assetsList);
      const assetMap = new Map(assetsList.map((a) => [a.id, a]));

      const linkedList: (AssetComponent & { linkedAsset?: Asset; direction: 'child' | 'parent' })[] = [
        ...childCompSnap.docs.map((d) => {
          const data = d.data() as AssetComponent;
          return {
            ...data,
            id: d.id,
            linkedAsset: assetMap.get(data.childAssetId),
            direction: 'child' as const,
          };
        }),
        ...parentCompSnap.docs.map((d) => {
          const data = d.data() as AssetComponent;
          return {
            ...data,
            id: d.id,
            linkedAsset: assetMap.get(data.parentAssetId),
            direction: 'parent' as const,
          };
        }),
      ];
      setComponents(linkedList);

      setEmployees(empSnap.docs.map((e) => ({ ...(e.data() as Employee), id: e.id })));
      setAssignments(
        asgSnap.docs
          .map((d) => ({ ...(d.data() as AssetAssignment), id: d.id }))
          .sort((a, b) => (b.assignedDate || '').localeCompare(a.assignedDate || ''))
      );
      setTickets(
        tktSnap.docs
          .map((d) => ({ ...(d.data() as MaintenanceTicket), id: d.id }))
          .sort((a, b) => (b.reportedAt || '').localeCompare(a.reportedAt || ''))
      );
      setInventoryRecords(
        invSnap.docs.map((d) => ({ ...(d.data() as InventoryRecord), id: d.id }))
      );
      setLogs(logSnap.docs.map((d) => ({ ...(d.data() as ActivityLog), id: d.id })));
    } catch (err) {
      console.error(err);
      toast.error('Không thể tải chi tiết tài sản');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenQR = async () => {
    if (!asset) return;
    const url = `${window.location.origin}/asset/${asset.id}`;
    const dataUrl = await QRCode.toDataURL(url, { width: 280, margin: 2 });
    setQrDataUrl(dataUrl);
    setQrModalOpen(true);
  };

  const handleLinkComponent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkChildId || !asset) return;
    setSubmitting(true);
    try {
      const ref = await addDoc(collection(db, 'asset_components'), {
        parentAssetId: asset.id,
        childAssetId: linkChildId,
        relationshipType: linkType,
        notes: linkNotes.trim(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const child = allAssets.find((a) => a.id === linkChildId);
      await logActivity({
        userId: userProfile?.uid || '',
        userName: userProfile?.displayName || '',
        action: 'LINK_COMPONENT',
        module: 'assets',
        targetId: asset.id,
        targetName: asset.assetCode,
        description: `Liên kết ${child?.assetCode || linkChildId} (${linkType}) vào ${asset.assetCode}`,
        metadata: { componentId: ref.id },
      });
      toast.success('Đã liên kết thiết bị');
      setLinkModalOpen(false);
      setLinkChildId('');
      setLinkNotes('');
      await loadData();
    } catch {
      toast.error('Lỗi khi liên kết thiết bị');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlinkComponent = async (compId: string) => {
    try {
      await deleteDoc(doc(db, 'asset_components', compId));
      await logActivity({
        userId: userProfile?.uid || '',
        userName: userProfile?.displayName || '',
        action: 'UNLINK_COMPONENT',
        module: 'assets',
        targetId: id,
        targetName: asset?.assetCode || id,
        description: `Gỡ liên kết thiết bị khỏi ${asset?.assetCode || id}`,
      });
      toast.success('Đã gỡ liên kết (thiết bị vẫn được giữ nguyên)');
      await loadData();
    } catch {
      toast.error('Không thể gỡ liên kết');
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!asset || !assignEmployeeId) return;
    const emp = employees.find((em) => em.id === assignEmployeeId);
    if (!emp) return;

    setSubmitting(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const activeAsg = assignments.find((a) => a.assignmentStatus === 'Active');

      await runTransaction(db, async (tx) => {
        if (activeAsg) {
          tx.update(doc(db, 'asset_assignments', activeAsg.id), {
            assignmentStatus: 'Transferred',
            returnedDate: today,
          });
        }
        const newAsgRef = doc(collection(db, 'asset_assignments'));
        tx.set(newAsgRef, {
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
          reason: assignReason.trim() || 'Bàn giao sử dụng',
          notes: assignNotes.trim(),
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

      toast.success(`Đã bàn giao thiết bị cho ${emp.fullName}`);
      setAssignModalOpen(false);
      setAssignEmployeeId('');
      setAssignReason('');
      setAssignNotes('');
      await loadData();
    } catch (err) {
      console.error(err);
      toast.error('Lỗi khi bàn giao thiết bị');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturnAsset = async () => {
    if (!asset) return;
    const activeAsg = assignments.find((a) => a.assignmentStatus === 'Active');
    const today = new Date().toISOString().slice(0, 10);
    setSubmitting(true);
    try {
      await runTransaction(db, async (tx) => {
        if (activeAsg) {
          tx.update(doc(db, 'asset_assignments', activeAsg.id), {
            assignmentStatus: 'Returned',
            returnedDate: today,
          });
        }
        tx.update(doc(db, 'assets', asset.id), {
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
        targetId: asset.id,
        targetName: asset.assetCode,
        description: `Thu hồi thiết bị ${asset.assetCode} về kho dự phòng`,
      });
      toast.success('Đã thu hồi thiết bị');
      await loadData();
    } catch {
      toast.error('Không thể thu hồi thiết bị');
    } finally {
      setSubmitting(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !asset) return;
    setUploading(true);
    try {
      const fileRef = storageRef(storage, `assets/${asset.id}/${Date.now()}_${file.name}`);
      await uploadBytes(fileRef, file);
      const url = await getDownloadURL(fileRef);
      const nextImages = [...(asset.images || []), url];
      await updateDoc(doc(db, 'assets', asset.id), {
        images: nextImages,
        updatedAt: serverTimestamp(),
      });
      toast.success('Đã tải ảnh lên');
      await loadData();
    } catch (err) {
      console.error(err);
      toast.error('Không thể tải ảnh lên Storage');
    } finally {
      setUploading(false);
    }
  };

  if (loading) return <TableSkeleton rows={8} />;

  if (!asset) {
    return (
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-8 text-center">
        <p className="text-sm font-medium text-slate-600">Không tìm thấy tài sản.</p>
        <Link href="/assets">
          <Button variant="outline" className="mt-4">
            Quay lại danh sách
          </Button>
        </Link>
      </div>
    );
  }

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'overview', label: '1. Tổng quan' },
    { key: 'specs', label: '2. Cấu hình' },
    { key: 'components', label: `3. Thiết bị liên kết (${components.length})` },
    { key: 'assignments', label: `4. Bàn giao (${assignments.length})` },
    { key: 'maintenance', label: `5. Bảo trì (${tickets.length})` },
    { key: 'inventory', label: `6. Kiểm kê (${inventoryRecords.length})` },
    { key: 'history', label: `7. Lịch sử (${logs.length})` },
    { key: 'images', label: `8. Hình ảnh (${asset.images?.length || 0})` },
  ];

  const linkableAssets = allAssets.filter(
    (a) => a.id !== asset.id && !components.some((c) => c.linkedAsset?.id === a.id)
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <Link href="/assets">
              <Button variant="outline" size="icon">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-[#10243A] px-2 py-0.5 text-xs font-bold text-white">
                  {asset.assetCode}
                </span>
                <span
                  className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${
                    ASSET_STATUS_COLORS[asset.assetStatus]
                  }`}
                >
                  {ASSET_STATUS_LABELS[asset.assetStatus]}
                </span>
                <span
                  className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${
                    CONDITION_STATUS_COLORS[asset.conditionStatus]
                  }`}
                >
                  {CONDITION_STATUS_LABELS[asset.conditionStatus]}
                </span>
              </div>
              <h1 className="mt-1.5 text-lg font-bold text-[#10243A]">{asset.assetName}</h1>
              <p className="mt-0.5 text-xs text-slate-500">
                {ASSET_TYPE_LABELS[asset.assetType]} •{' '}
                {campus ? `${campus.code} - ${campus.name}` : asset.campusId}
                {department ? ` • ${department.name}` : ''}
                {room ? ` • Phòng ${room.code}` : ''}
                {asset.employeeName ? ` • Đang giao: ${asset.employeeName}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleOpenQR}>
              <QrCode className="h-4 w-4" />
              QR Code
            </Button>
            {canAssign && (
              <Button variant="outline" size="sm" onClick={() => setAssignModalOpen(true)}>
                <ArrowLeftRight className="h-4 w-4" />
                {asset.employeeId ? 'Chuyển giao' : 'Bàn giao'}
              </Button>
            )}
            {canMaint && (
              <Link href={`/maintenance?assetId=${asset.id}`}>
                <Button variant="outline" size="sm">
                  <Wrench className="h-4 w-4" />
                  Báo sửa chữa
                </Button>
              </Link>
            )}
            {canEdit && (
              <Link href={`/assets/${asset.id}/edit`}>
                <Button size="sm">
                  <Pencil className="h-4 w-4" />
                  Chỉnh sửa
                </Button>
              </Link>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-5 flex gap-1 overflow-x-auto border-t border-[#E5E7EB] pt-3">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                activeTab === tab.key
                  ? 'bg-[#0145C9] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab 1: Overview */}
      {activeTab === 'overview' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Thông tin định danh &amp; Vị trí</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-y-2.5 text-xs">
              <span className="text-slate-500">Mã tài sản:</span>
              <span className="font-semibold">{asset.assetCode}</span>
              <span className="text-slate-500">Loại thiết bị:</span>
              <span>{ASSET_TYPE_LABELS[asset.assetType]}</span>
              <span className="text-slate-500">Hãng / Model:</span>
              <span>
                {[asset.manufacturer, asset.model].filter(Boolean).join(' ') || '—'}
              </span>
              <span className="text-slate-500">Serial Number:</span>
              <span className="font-mono">{asset.serialNumber || '—'}</span>
              <span className="text-slate-500">Cơ sở:</span>
              <span>{campus ? `${campus.code} - ${campus.name}` : asset.campusId}</span>
              <span className="text-slate-500">Khoa / Phòng ban:</span>
              <span>{department?.name || '—'}</span>
              <span className="text-slate-500">Phòng:</span>
              <span>{room ? `${room.code} - ${room.name}` : '—'}</span>
              <span className="text-slate-500">Vị trí chi tiết:</span>
              <span>{asset.locationDescription || '—'}</span>
              <span className="text-slate-500">Người sử dụng:</span>
              <span className="font-medium text-[#0145C9]">
                {asset.employeeName || 'Chưa bàn giao'}
              </span>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Mua sắm &amp; Bảo hành</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-y-2.5 text-xs">
              <span className="text-slate-500">Ngày mua:</span>
              <span>{formatDate(asset.purchaseDate)}</span>
              <span className="text-slate-500">Nguyên giá:</span>
              <span className="font-semibold">{formatVND(asset.purchasePrice)}</span>
              <span className="text-slate-500">Nhà cung cấp:</span>
              <span>{asset.supplier || '—'}</span>
              <span className="text-slate-500">Số hóa đơn:</span>
              <span>{asset.invoiceNumber || '—'}</span>
              <span className="text-slate-500">Nguồn kinh phí:</span>
              <span>{asset.fundingSource || '—'}</span>
              <span className="text-slate-500">Bảo hành từ:</span>
              <span>{formatDate(asset.warrantyStart)}</span>
              <span className="text-slate-500">Hết hạn bảo hành:</span>
              <span>{formatDate(asset.warrantyEnd)}</span>
              <span className="text-slate-500">Ghi chú:</span>
              <span>{asset.notes || asset.description || '—'}</span>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tab 2: Specs */}
      {activeTab === 'specs' && (
        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Thông số kỹ thuật &amp; Cấu hình</CardTitle>
            {canEdit && (
              <div className="flex flex-wrap items-center gap-2">
                <a href="/NSG-Inventory.ps1" download="NSG-Inventory.ps1">
                  <Button size="sm" variant="outline">
                    <Download className="h-3.5 w-3.5" />
                    Tải NSG-Inventory.ps1
                  </Button>
                </a>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#0145C9] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0138a3]">
                  <Upload className="h-3.5 w-3.5" />
                  Đồng bộ JSON cấu hình
                  <input
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file || !asset) return;
                      try {
                        const text = await file.text();
                        const data = JSON.parse(text) as Record<string, unknown>;
                        const fieldMap: { key: keyof Asset; label: string }[] = [
                          { key: 'cpu', label: 'CPU' },
                          { key: 'ramCapacity', label: 'RAM' },
                          { key: 'motherboard', label: 'Mainboard' },
                          { key: 'gpu', label: 'Card màn hình' },
                          { key: 'storageCapacity', label: 'Ổ cứng' },
                          { key: 'ipAddress', label: 'IP' },
                          { key: 'macAddress', label: 'MAC' },
                          { key: 'operatingSystem', label: 'Windows / OS' },
                          { key: 'monitorInfo', label: 'Màn hình' },
                          { key: 'hostname', label: 'Hostname' },
                          { key: 'serialNumber', label: 'Serial Number' },
                        ];
                        const updates: Record<string, unknown> = {};
                        const changes: { field: string; oldValue: string; newValue: string }[] = [];
                        for (const { key, label } of fieldMap) {
                          const incoming = typeof data[key] === 'string' ? data[key].trim() : '';
                          if (!incoming) continue;
                          const current = String(asset[key] || '').trim();
                          if (current !== incoming) {
                            updates[key] = incoming;
                            if (current) {
                              changes.push({ field: label, oldValue: current, newValue: incoming });
                            }
                          }
                        }
                        if (Object.keys(updates).length === 0) {
                          toast.info('Cấu hình máy không có thay đổi nào so với hệ thống.');
                          return;
                        }
                        const nextHistory = [...(asset.hardwareHistory || [])];
                        if (changes.length > 0) {
                          nextHistory.unshift({
                            changedAt: new Date().toISOString(),
                            changedBy: userProfile?.displayName || 'Admin',
                            changes,
                          });
                          updates.hardwareHistory = nextHistory;
                        }
                        await updateDoc(doc(db, 'assets', asset.id), {
                          ...updates,
                          updatedAt: serverTimestamp(),
                        });
                        setAsset((prev) =>
                          prev ? ({ ...prev, ...updates } as Asset) : prev
                        );
                        if (changes.length > 0) {
                          toast.warning(
                            `Phát hiện ${changes.length} thay đổi cấu hình: ${changes
                              .map((c) => `${c.field}: ${c.oldValue} → ${c.newValue}`)
                              .join(', ')}`
                          );
                        } else {
                          toast.success('Đã đồng bộ cấu hình từ file JSON!');
                        }
                      } catch {
                        toast.error('File JSON không hợp lệ hoặc không thể đọc.');
                      }
                    }}
                  />
                </label>
              </div>
            )}
          </CardHeader>
          <CardContent className="space-y-5 text-xs">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <p className="text-slate-500">CPU</p>
                <p className="font-medium">
                  {asset.cpu || [asset.cpuManufacturer, asset.cpuModel].filter(Boolean).join(' ') || '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Bo mạch chủ</p>
                <p className="font-medium">{asset.motherboard || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500">RAM</p>
                <p className="font-medium">
                  {[asset.ramCapacity, asset.ramType, asset.ramBus].filter(Boolean).join(' ') || '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-500">GPU</p>
                <p className="font-medium">
                  {asset.gpu ? `${asset.gpu} (${asset.gpuMemory || asset.gpuType || ''})` : '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Hệ điều hành</p>
                <p className="font-medium">{asset.operatingSystem || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500">Hostname / IP / MAC</p>
                <p className="font-mono">
                  {[asset.hostname, asset.ipAddress, asset.macAddress].filter(Boolean).join(' • ') || '—'}
                </p>
              </div>
              {asset.assetType === 'Monitor' && (
                <>
                  <div>
                    <p className="text-slate-500">Kích thước / Độ phân giải</p>
                    <p className="font-medium">
                      {asset.sizeInch ? `${asset.sizeInch}"` : '—'} • {asset.resolution || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Tấm nền / Tần số / Cổng</p>
                    <p className="font-medium">
                      {[asset.panelType, asset.refreshRate, asset.ports].filter(Boolean).join(' • ') || '—'}
                    </p>
                  </div>
                </>
              )}
              {(asset.assetType === 'Printer' || asset.assetType === 'Scanner') && (
                <>
                  <div>
                    <p className="text-slate-500">Công nghệ / Loại</p>
                    <p className="font-medium">
                      {asset.printerTechnology || asset.scannerType || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Mã mực / Drum</p>
                    <p className="font-medium">
                      {[asset.tonerModel, asset.drumModel].filter(Boolean).join(' / ') || '—'}
                    </p>
                  </div>
                </>
              )}
            </div>

            {asset.storageDevices && asset.storageDevices.length > 0 && (
              <div>
                <h4 className="mb-2 font-semibold text-[#10243A]">Danh sách ổ cứng</h4>
                <table className="w-full border border-[#E5E7EB] text-left">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="p-2">Loại</th>
                      <th className="p-2">Hãng</th>
                      <th className="p-2">Model</th>
                      <th className="p-2">Dung lượng</th>
                      <th className="p-2">Sức khỏe</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {asset.storageDevices.map((d, i) => (
                      <tr key={i}>
                        <td className="p-2 font-medium">{d.type}</td>
                        <td className="p-2">{d.manufacturer || '—'}</td>
                        <td className="p-2">{d.model || '—'}</td>
                        <td className="p-2">{d.capacity || '—'}</td>
                        <td className="p-2">{d.health || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 3: Components */}
      {activeTab === 'components' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Thiết bị liên kết (Monitor, UPS, Máy in, Ngoại vi)</CardTitle>
            {canEdit && (
              <Button size="sm" onClick={() => setLinkModalOpen(true)}>
                <Link2 className="h-4 w-4" />
                Liên kết thiết bị
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {components.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có thiết bị liên kết nào.</p>
            ) : (
              <div className="divide-y divide-[#E5E7EB]">
                {components.map((comp) => (
                  <div key={comp.id} className="flex items-center justify-between py-3 text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant="info">{comp.relationshipType}</Badge>
                        <Link
                          href={`/assets/${comp.linkedAsset?.id || comp.childAssetId}`}
                          className="font-semibold text-[#0145C9] hover:underline"
                        >
                          {comp.linkedAsset?.assetCode || comp.childAssetId} —{' '}
                          {comp.linkedAsset?.assetName || 'Thiết bị'}
                        </Link>
                      </div>
                      {comp.notes && <p className="mt-1 text-slate-500">{comp.notes}</p>}
                    </div>
                    {canEdit && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleUnlinkComponent(comp.id)}
                      >
                        <Unlink className="h-3.5 w-3.5" />
                        Gỡ liên kết
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 4: Assignments */}
      {activeTab === 'assignments' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Lịch sử bàn giao &amp; Thu hồi</CardTitle>
            {canAssign && (
              <div className="flex gap-2">
                {asset.employeeId && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleReturnAsset}
                    disabled={submitting}
                  >
                    Thu hồi về kho
                  </Button>
                )}
                <Button size="sm" onClick={() => setAssignModalOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Bàn giao / Chuyển người
                </Button>
              </div>
            )}
          </CardHeader>
          <CardContent>
            {assignments.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có lịch sử bàn giao.</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E7EB] text-slate-500">
                  <tr>
                    <th className="py-2">Người nhận</th>
                    <th className="py-2">Ngày bàn giao</th>
                    <th className="py-2">Ngày thu hồi</th>
                    <th className="py-2">Trạng thái</th>
                    <th className="py-2">Lý do</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {assignments.map((asg) => (
                    <tr key={asg.id}>
                      <td className="py-2.5 font-medium">{asg.employeeName || asg.employeeId}</td>
                      <td className="py-2.5">{formatDate(asg.assignedDate)}</td>
                      <td className="py-2.5">{formatDate(asg.returnedDate)}</td>
                      <td className="py-2.5">
                        <Badge variant={asg.assignmentStatus === 'Active' ? 'success' : 'neutral'}>
                          {asg.assignmentStatus === 'Active'
                            ? 'Đang giữ'
                            : asg.assignmentStatus === 'Returned'
                            ? 'Đã thu hồi'
                            : 'Đã chuyển giao'}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-slate-600">{asg.reason || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 5: Maintenance */}
      {activeTab === 'maintenance' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Lịch sử bảo trì &amp; Sửa chữa</CardTitle>
            {canMaint && (
              <Link href={`/maintenance?assetId=${asset.id}`}>
                <Button size="sm">
                  <Plus className="h-4 w-4" />
                  Tạo phiếu sửa chữa
                </Button>
              </Link>
            )}
          </CardHeader>
          <CardContent>
            {tickets.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có phiếu sửa chữa nào.</p>
            ) : (
              <div className="divide-y divide-[#E5E7EB]">
                {tickets.map((t) => (
                  <div key={t.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <Link
                        href={`/maintenance/${t.id}`}
                        className="font-semibold text-[#0145C9] hover:underline"
                      >
                        {t.ticketCode} — {t.issueTitle}
                      </Link>
                      <p className="text-slate-500">
                        Ngày báo: {formatDate(t.reportedAt)} • Chi phí: {formatVND(t.cost)}
                      </p>
                    </div>
                    <span
                      className={`rounded-md border px-2 py-0.5 font-medium ${
                        TICKET_STATUS_COLORS[t.ticketStatus]
                      }`}
                    >
                      {TICKET_STATUS_LABELS[t.ticketStatus]}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 6: Inventory */}
      {activeTab === 'inventory' && (
        <Card>
          <CardHeader>
            <CardTitle>Lịch sử kiểm kê</CardTitle>
          </CardHeader>
          <CardContent>
            {inventoryRecords.length === 0 ? (
              <p className="text-xs text-slate-500">Thiết bị chưa có bản ghi kiểm kê nào.</p>
            ) : (
              <div className="divide-y divide-[#E5E7EB]">
                {inventoryRecords.map((rec) => (
                  <div key={rec.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <p className="font-medium">Đợt: {rec.sessionId}</p>
                      <p className="text-slate-500">
                        Người kiểm: {rec.scannedBy || '—'} • Ngày: {formatDateTime(rec.scannedAt)}
                      </p>
                    </div>
                    <Badge variant="neutral">
                      {INVENTORY_RECORD_STATUS_LABELS[rec.inventoryStatus]}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 7: History */}
      {activeTab === 'history' && (
        <Card>
          <CardHeader>
            <CardTitle>Nhật ký thay đổi</CardTitle>
          </CardHeader>
          <CardContent>
            {logs.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có nhật ký hoạt động.</p>
            ) : (
              <div className="divide-y divide-[#E5E7EB]">
                {logs.map((l) => (
                  <div key={l.id} className="py-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#10243A]">{l.description}</span>
                      <span className="text-slate-400">{formatDateTime(l.timestamp)}</span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Thực hiện bởi: {l.userName} ({l.action})
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 8: Images */}
      {activeTab === 'images' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Hình ảnh thiết bị</CardTitle>
            {canEdit && (
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-[#0145C9] px-3 text-xs font-medium text-white hover:bg-[#0136A0]">
                <Upload className="h-3.5 w-3.5" />
                {uploading ? 'Đang tải...' : 'Tải ảnh lên'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleImageUpload}
                  disabled={uploading}
                />
              </label>
            )}
          </CardHeader>
          <CardContent>
            {!asset.images || asset.images.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có hình ảnh nào.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {asset.images.map((url, idx) => (
                  <a
                    key={idx}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="overflow-hidden rounded-lg border border-[#E5E7EB]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={`${asset.assetCode}-${idx}`}
                      className="h-40 w-full object-cover"
                    />
                  </a>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* QR Modal */}
      <Modal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        title={`Mã QR - ${asset.assetCode}`}
        maxWidth="sm"
      >
        <div className="flex flex-col items-center text-center">
          {qrDataUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qrDataUrl} alt={asset.assetCode} className="h-56 w-56 border p-2" />
          )}
          <p className="mt-2 text-sm font-bold text-[#10243A]">{asset.assetCode}</p>
          <p className="text-xs text-slate-500">{asset.assetName}</p>
          <div className="mt-4 flex gap-2">
            <a href={qrDataUrl} download={`${asset.assetCode}.png`}>
              <Button variant="outline" size="sm">
                <Download className="h-4 w-4" />
                Tải ảnh QR
              </Button>
            </a>
            <Link href={`/asset/${asset.id}`} target="_blank">
              <Button size="sm">Mở trang tra cứu QR</Button>
            </Link>
          </div>
        </div>
      </Modal>

      {/* Link Component Modal */}
      <Modal
        open={linkModalOpen}
        onClose={() => setLinkModalOpen(false)}
        title="Liên kết thiết bị ngoại vi"
      >
        <form onSubmit={handleLinkComponent} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium">Loại liên kết</label>
            <Select value={linkType} onChange={(e) => setLinkType(e.target.value)}>
              <option value="Monitor">Màn hình (Monitor)</option>
              <option value="UPS">Bộ lưu điện (UPS)</option>
              <option value="Printer">Máy in</option>
              <option value="Scanner">Máy quét</option>
              <option value="Peripheral">Ngoại vi khác</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Chọn thiết bị liên kết *</label>
            <Select
              value={linkChildId}
              onChange={(e) => setLinkChildId(e.target.value)}
              required
            >
              <option value="">-- Chọn thiết bị --</option>
              {linkableAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.assetCode} - {a.assetName} ({ASSET_TYPE_LABELS[a.assetType]})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Ghi chú</label>
            <Input
              value={linkNotes}
              onChange={(e) => setLinkNotes(e.target.value)}
              placeholder="VD: Màn hình phụ bên trái"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setLinkModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Đang lưu...' : 'Liên kết'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign Modal */}
      <Modal
        open={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        title={asset.employeeId ? 'Chuyển giao thiết bị' : 'Bàn giao thiết bị'}
      >
        <form onSubmit={handleAssignSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium">Người tiếp nhận *</label>
            <Select
              value={assignEmployeeId}
              onChange={(e) => setAssignEmployeeId(e.target.value)}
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
            <label className="mb-1 block text-xs font-medium">Lý do bàn giao</label>
            <Input
              value={assignReason}
              onChange={(e) => setAssignReason(e.target.value)}
              placeholder="Cấp phát mới / Điều chuyển công tác..."
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Ghi chú</label>
            <Textarea
              value={assignNotes}
              onChange={(e) => setAssignNotes(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setAssignModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Đang xử lý...' : 'Xác nhận bàn giao'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function AssetDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<TableSkeleton rows={8} />}>
      <AssetDetailInner params={params} />
    </Suspense>
  );
}
