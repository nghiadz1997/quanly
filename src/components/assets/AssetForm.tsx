'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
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
import { generateAssetCode } from '@/lib/firebase/code-generator';
import {
  Asset,
  AssetStatus,
  AssetType,
  Campus,
  ConditionStatus,
  Department,
  Room,
  StorageDeviceSpec,
} from '@/types';
import {
  ASSET_STATUS_LABELS,
  ASSET_TYPE_LABELS,
  CONDITION_STATUS_LABELS,
} from '@/lib/constants';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Plus, Trash2, Sparkles, Save, ArrowLeft, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { belongsToCampus } from '@/lib/utils';

interface AssetFormProps {
  initialData?: Asset;
  isEdit?: boolean;
}

export function AssetForm({ initialData, isEdit = false }: AssetFormProps) {
  const router = useRouter();
  const { userProfile } = useAuth();

  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [saving, setSaving] = useState(false);
  const [generatingCode, setGeneratingCode] = useState(false);

  // Core identification
  const [assetCode, setAssetCode] = useState(initialData?.assetCode || '');
  const [assetName, setAssetName] = useState(initialData?.assetName || '');
  const [assetType, setAssetType] = useState<AssetType>(
    initialData?.assetType || 'DesktopComputer'
  );
  const [manufacturer, setManufacturer] = useState(initialData?.manufacturer || '');
  const [model, setModel] = useState(initialData?.model || '');
  const [serialNumber, setSerialNumber] = useState(initialData?.serialNumber || '');

  // Location
  const [campusId, setCampusId] = useState(initialData?.campusId || '');
  const [departmentId, setDepartmentId] = useState(initialData?.departmentId || '');
  const [roomId, setRoomId] = useState(initialData?.roomId || '');
  const [locationDescription, setLocationDescription] = useState(
    initialData?.locationDescription || ''
  );

  // Status
  const [assetStatus, setAssetStatus] = useState<AssetStatus>(
    initialData?.assetStatus || 'Spare'
  );
  const [conditionStatus, setConditionStatus] = useState<ConditionStatus>(
    initialData?.conditionStatus || 'Good'
  );

  // PC / Laptop / Server Specs
  const [cpuManufacturer, setCpuManufacturer] = useState(initialData?.cpuManufacturer || '');
  const [cpuModel, setCpuModel] = useState(initialData?.cpuModel || initialData?.cpu || '');
  const [cpuGeneration, setCpuGeneration] = useState(initialData?.cpuGeneration || '');
  const [cpuCores, setCpuCores] = useState(initialData?.cpuCores?.toString() || '');
  const [cpuThreads, setCpuThreads] = useState(initialData?.cpuThreads?.toString() || '');

  const [motherboardManufacturer, setMotherboardManufacturer] = useState(
    initialData?.motherboardManufacturer || ''
  );
  const [motherboardModel, setMotherboardModel] = useState(
    initialData?.motherboardModel || initialData?.motherboard || ''
  );
  const [motherboardChipset, setMotherboardChipset] = useState(
    initialData?.motherboardChipset || ''
  );
  const [biosVersion, setBiosVersion] = useState(initialData?.biosVersion || '');

  const [ramCapacity, setRamCapacity] = useState(initialData?.ramCapacity || '');
  const [ramType, setRamType] = useState(initialData?.ramType || '');
  const [ramBus, setRamBus] = useState(initialData?.ramBus || '');
  const [ramModules, setRamModules] = useState(initialData?.ramModules?.toString() || '');
  const [ramSlots, setRamSlots] = useState(initialData?.ramSlots || '');

  const [gpu, setGpu] = useState(initialData?.gpu || '');
  const [gpuMemory, setGpuMemory] = useState(initialData?.gpuMemory || '');
  const [gpuType, setGpuType] = useState<'Integrated' | 'Dedicated'>(
    initialData?.gpuType || 'Integrated'
  );

  const [storageDevices, setStorageDevices] = useState<StorageDeviceSpec[]>(
    initialData?.storageDevices || []
  );

  const [psu, setPsu] = useState(initialData?.psu || '');
  const [caseModel, setCaseModel] = useState(initialData?.caseModel || '');
  const [cooling, setCooling] = useState(initialData?.cooling || '');
  const [monitorInfo, setMonitorInfo] = useState(initialData?.monitorInfo || '');
  const [mouse, setMouse] = useState(initialData?.mouse || '');
  const [keyboard, setKeyboard] = useState(initialData?.keyboard || '');
  const [speaker, setSpeaker] = useState(initialData?.speaker || '');
  const [webcam, setWebcam] = useState(initialData?.webcam || '');
  const [ups, setUps] = useState(initialData?.ups || '');

  useEffect(() => {
    if (isEdit) return;
    const raw = typeof window !== 'undefined' ? sessionStorage.getItem('nsg_import_json') : null;
    if (!raw) return;
    sessionStorage.removeItem('nsg_import_json');
    try {
      const data = JSON.parse(raw) as Record<string, unknown>;
      const str = (k: string) => {
        const val = data[k];
        return typeof val === 'string' ? val.trim() : '';
      };
      if (str('hostname')) setAssetName(str('hostname'));
      if (str('manufacturer')) setManufacturer(str('manufacturer'));
      if (str('model')) setModel(str('model'));
      if (str('serialNumber')) setSerialNumber(str('serialNumber'));
      if (str('cpu')) setCpuModel(str('cpu'));
      if (str('ramCapacity')) setRamCapacity(str('ramCapacity'));
      if (str('motherboard')) setMotherboardModel(str('motherboard'));
      if (str('gpu')) setGpu(str('gpu'));
      if (str('storageCapacity')) {
        setStorageDevices([{ type: 'SSD', capacity: str('storageCapacity'), model: str('storageCapacity') }]);
      }
      if (str('ipAddress')) setIpAddress(str('ipAddress'));
      if (str('macAddress')) setMacAddress(str('macAddress'));
      if (str('hostname')) setHostname(str('hostname'));
      if (str('operatingSystem')) setOperatingSystem(str('operatingSystem'));
      if (str('monitorInfo')) setMonitorInfo(str('monitorInfo'));
      toast.success('Đã tự động điền thông số từ file JSON!');
    } catch {
      // ignore
    }
  }, [isEdit]);

  const [macAddress, setMacAddress] = useState(initialData?.macAddress || '');
  const [wifiMacAddress, setWifiMacAddress] = useState(initialData?.wifiMacAddress || '');
  const [ipAddress, setIpAddress] = useState(initialData?.ipAddress || '');
  const [connectionType, setConnectionType] = useState(initialData?.connectionType || '');
  const [hostname, setHostname] = useState(initialData?.hostname || '');

  const [operatingSystem, setOperatingSystem] = useState(initialData?.operatingSystem || '');
  const [operatingSystemVersion, setOperatingSystemVersion] = useState(
    initialData?.operatingSystemVersion || ''
  );
  const [osArchitecture, setOsArchitecture] = useState(initialData?.osArchitecture || '64-bit');
  const [osLicenseStatus, setOsLicenseStatus] = useState(
    initialData?.osLicenseStatus || 'Licensed'
  );
  const [officeVersion, setOfficeVersion] = useState(initialData?.officeVersion || '');
  const [antivirus, setAntivirus] = useState(initialData?.antivirus || '');

  // Monitor Specs
  const [sizeInch, setSizeInch] = useState(initialData?.sizeInch?.toString() || '');
  const [resolution, setResolution] = useState(initialData?.resolution || '');
  const [refreshRate, setRefreshRate] = useState(initialData?.refreshRate || '');
  const [panelType, setPanelType] = useState(initialData?.panelType || '');
  const [ports, setPorts] = useState(initialData?.ports || '');

  // Printer / Scanner Specs
  const [printerType, setPrinterType] = useState(initialData?.printerType || '');
  const [printerTechnology, setPrinterTechnology] = useState<'Laser' | 'Inkjet' | 'Other'>(
    initialData?.printerTechnology || 'Laser'
  );
  const [colorCapability, setColorCapability] = useState(Boolean(initialData?.colorCapability));
  const [duplex, setDuplex] = useState(Boolean(initialData?.duplex));
  const [networkEnabled, setNetworkEnabled] = useState(Boolean(initialData?.networkEnabled));
  const [tonerModel, setTonerModel] = useState(initialData?.tonerModel || '');
  const [imageUrl, setImageUrl] = useState(initialData?.images?.[0] || '');
  const [drumModel, setDrumModel] = useState(initialData?.drumModel || '');
  const [pageCount, setPageCount] = useState(initialData?.pageCount?.toString() || '');
  const [driverVersion, setDriverVersion] = useState(initialData?.driverVersion || '');
  const [scannerType, setScannerType] = useState(initialData?.scannerType || '');

  // Financial & Procurement
  const [purchaseDate, setPurchaseDate] = useState(initialData?.purchaseDate || '');
  const [purchasePrice, setPurchasePrice] = useState(
    initialData?.purchasePrice?.toString() || ''
  );
  const [supplier, setSupplier] = useState(initialData?.supplier || '');
  const [warrantyStart, setWarrantyStart] = useState(initialData?.warrantyStart || '');
  const [warrantyEnd, setWarrantyEnd] = useState(initialData?.warrantyEnd || '');
  const [invoiceNumber, setInvoiceNumber] = useState(initialData?.invoiceNumber || '');
  const [fundingSource, setFundingSource] = useState(initialData?.fundingSource || '');

  const [description, setDescription] = useState(initialData?.description || '');
  const [notes, setNotes] = useState(initialData?.notes || '');

  useEffect(() => {
    async function loadRefs() {
      const [cSnap, dSnap, rSnap] = await Promise.all([
        getDocs(query(collection(db, 'campuses'), orderBy('code', 'asc'))),
        getDocs(query(collection(db, 'departments'), orderBy('name', 'asc'))),
        getDocs(query(collection(db, 'rooms'), orderBy('code', 'asc'))),
      ]);
      const cList = cSnap.docs.map((d) => ({ ...(d.data() as Campus), id: d.id }));
      setCampuses(cList);
      if (!initialData?.campusId && cList[0]) {
        setCampusId(cList[0].id);
      }
      setDepartments(
        dSnap.docs
          .map((d) => ({ ...(d.data() as Department), id: d.id }))
          .filter((d) => d.isActive !== false)
      );
      setRooms(
        rSnap.docs
          .map((r) => ({ ...(r.data() as Room), id: r.id }))
          .filter((r) => r.isActive !== false)
      );
    }
    loadRefs();
  }, [initialData?.campusId]);

  const handleGenerateCode = async () => {
    setGeneratingCode(true);
    try {
      const code = await generateAssetCode(assetType);
      setAssetCode(code);
      toast.success(`Đã cấp mã tài sản: ${code}`);
    } catch {
      toast.error('Không thể cấp mã tự động');
    } finally {
      setGeneratingCode(false);
    }
  };

  const addStorageDrive = () => {
    setStorageDevices((prev) => [
      ...prev,
      { type: 'NVMe', manufacturer: '', model: '', capacity: '', serial: '', health: '100%' },
    ]);
  };

  const updateStorageDrive = (index: number, field: keyof StorageDeviceSpec, val: string) => {
    setStorageDevices((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: val } : item))
    );
  };

  const removeStorageDrive = (index: number) => {
    setStorageDevices((prev) => prev.filter((_, i) => i !== index));
  };

  const isPC =
    assetType === 'DesktopComputer' || assetType === 'Laptop' || assetType === 'Server';
  const isMonitor = assetType === 'Monitor';
  const isPrinter = assetType === 'Printer';
  const isScanner = assetType === 'Scanner';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetName.trim() || !campusId) {
      toast.error('Vui lòng nhập Tên thiết bị và Cơ sở');
      return;
    }
    setSaving(true);
    try {
      let finalCode = assetCode.trim().toUpperCase();
      if (!finalCode) {
        finalCode = await generateAssetCode(assetType);
      }

      // Check duplicate assetCode when creating or changing code
      if (!isEdit || finalCode !== initialData?.assetCode) {
        const dupSnap = await getDocs(
          query(
            collection(db, 'assets'),
            where('assetCode', '==', finalCode),
            where('isArchived', '==', false)
          )
        );
        if (!dupSnap.empty) {
          toast.error(`Mã tài sản "${finalCode}" đã tồn tại trong hệ thống!`);
          setSaving(false);
          return;
        }
      }

      const summaryStorage =
        storageDevices.length > 0
          ? storageDevices.map((s) => `${s.type} ${s.capacity}`).join(' + ')
          : initialData?.storageCapacity || '';

      const payload: Record<string, unknown> = {
        assetCode: finalCode,
        assetName: assetName.trim(),
        assetType,
        manufacturer: manufacturer.trim(),
        model: model.trim(),
        serialNumber: serialNumber.trim(),
        campusId,
        departmentId: departmentId || '',
        roomId: roomId || '',
        locationDescription: locationDescription.trim(),
        assetStatus,
        conditionStatus,

        // Hardware
        cpu: [cpuManufacturer, cpuModel].filter(Boolean).join(' ').trim(),
        cpuManufacturer: cpuManufacturer.trim(),
        cpuModel: cpuModel.trim(),
        cpuGeneration: cpuGeneration.trim(),
        cpuCores: cpuCores ? Number(cpuCores) : null,
        cpuThreads: cpuThreads ? Number(cpuThreads) : null,
        motherboard: [motherboardManufacturer, motherboardModel].filter(Boolean).join(' ').trim(),
        motherboardManufacturer: motherboardManufacturer.trim(),
        motherboardModel: motherboardModel.trim(),
        motherboardChipset: motherboardChipset.trim(),
        biosVersion: biosVersion.trim(),
        ramCapacity: ramCapacity.trim(),
        ramType: ramType.trim(),
        ramBus: ramBus.trim(),
        ramModules: ramModules ? Number(ramModules) : null,
        ramSlots: ramSlots.trim(),
        gpu: gpu.trim(),
        gpuMemory: gpuMemory.trim(),
        gpuType,
        storageDevices,
        storageType: storageDevices[0]?.type || initialData?.storageType || '',
        storageCapacity: summaryStorage,
        psu: psu.trim(),
        caseModel: caseModel.trim(),
        cooling: cooling.trim(),
        monitorInfo: monitorInfo.trim(),
        mouse: mouse.trim(),
        keyboard: keyboard.trim(),
        speaker: speaker.trim(),
        webcam: webcam.trim(),
        ups: ups.trim(),
        macAddress: macAddress.trim(),
        wifiMacAddress: wifiMacAddress.trim(),
        ipAddress: ipAddress.trim(),
        connectionType: connectionType.trim(),
        hostname: hostname.trim(),
        operatingSystem: operatingSystem.trim(),
        operatingSystemVersion: operatingSystemVersion.trim(),
        osArchitecture: osArchitecture.trim(),
        osLicenseStatus: osLicenseStatus.trim(),
        officeVersion: officeVersion.trim(),
        antivirus: antivirus.trim(),

        // Monitor
        sizeInch: sizeInch ? Number(sizeInch) : null,
        resolution: resolution.trim(),
        refreshRate: refreshRate.trim(),
        panelType: panelType.trim(),
        ports: ports.trim(),

        // Printer / Scanner
        printerType: printerType.trim(),
        printerTechnology,
        colorCapability,
        duplex,
        networkEnabled,
        tonerModel: tonerModel.trim(),
        images: imageUrl.trim() ? [imageUrl.trim()] : [],
        drumModel: drumModel.trim(),
        pageCount: pageCount ? Number(pageCount) : null,
        driverVersion: driverVersion.trim(),
        scannerType: scannerType.trim(),

        // Financial
        purchaseDate: purchaseDate || '',
        purchasePrice: purchasePrice ? Number(purchasePrice) : null,
        supplier: supplier.trim(),
        warrantyStart: warrantyStart || '',
        warrantyEnd: warrantyEnd || '',
        invoiceNumber: invoiceNumber.trim(),
        fundingSource: fundingSource.trim(),

        description: description.trim(),
        notes: notes.trim(),
        isActive: true,
        isArchived: false,
        updatedBy: userProfile?.uid || '',
        updatedAt: serverTimestamp(),
      };

      if (isEdit && initialData?.id) {
        await updateDoc(doc(db, 'assets', initialData.id), payload);
        await logActivity({
          userId: userProfile?.uid || '',
          userName: userProfile?.displayName || '',
          action: 'UPDATE_ASSET',
          module: 'assets',
          targetId: initialData.id,
          targetName: `${finalCode} - ${assetName.trim()}`,
          description: `Cập nhật thông tin tài sản ${finalCode}`,
        });
        toast.success('Đã cập nhật tài sản');
        router.push(`/assets/${initialData.id}`);
      } else {
        const ref = await addDoc(collection(db, 'assets'), {
          ...payload,
          assignmentStatus: 'Unassigned',
          createdBy: userProfile?.uid || '',
          createdAt: serverTimestamp(),
        });
        await logActivity({
          userId: userProfile?.uid || '',
          userName: userProfile?.displayName || '',
          action: 'CREATE_ASSET',
          module: 'assets',
          targetId: ref.id,
          targetName: `${finalCode} - ${assetName.trim()}`,
          description: `Tạo mới tài sản ${finalCode} (${ASSET_TYPE_LABELS[assetType]})`,
        });
        toast.success(`Đã tạo tài sản ${finalCode}`);
        router.push(`/assets/${ref.id}`);
      }
    } catch (err) {
      console.error(err);
      toast.error(
        err instanceof Error ? `Lỗi khi lưu tài sản: ${err.message}` : 'Lỗi khi lưu tài sản'
      );
    } finally {
      setSaving(false);
    }
  };

  const filteredDepts = departments.filter((d) => !campusId || belongsToCampus(d, campusId));
  const filteredRooms = rooms.filter(
    (r) =>
      (!campusId || belongsToCampus(r, campusId)) &&
      (!departmentId || !r.departmentId || r.departmentId === departmentId)
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button type="button" variant="outline" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-lg font-bold text-[#10243A]">
              {isEdit ? `Chỉnh sửa tài sản ${initialData?.assetCode}` : 'Thêm tài sản CNTT mới'}
            </h1>
            <p className="text-xs text-slate-500">
              Điền đầy đủ thông tin định danh, vị trí, cấu hình phần cứng và bảo hành
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#0145C9] bg-blue-50 px-3 py-2 text-xs font-medium text-[#0145C9] hover:bg-blue-100">
            <Upload className="h-4 w-4" />
            Import JSON cấu hình
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  const text = await file.text();
                  const data = JSON.parse(text) as Record<string, unknown>;
                  const str = (k: string) => {
        const val = data[k];
        return typeof val === 'string' ? val.trim() : '';
      };
                  if (str('hostname') && !assetName) setAssetName(str('hostname'));
                  if (str('manufacturer')) setManufacturer(str('manufacturer'));
                  if (str('model')) setModel(str('model'));
                  if (str('serialNumber')) setSerialNumber(str('serialNumber'));
                  if (str('cpu')) setCpuModel(str('cpu'));
                  if (str('ramCapacity')) setRamCapacity(str('ramCapacity'));
                  if (str('motherboard')) setMotherboardModel(str('motherboard'));
                  if (str('gpu')) setGpu(str('gpu'));
                  if (str('storageCapacity')) {
                    setStorageDevices([{ type: 'SSD', capacity: str('storageCapacity'), model: str('storageCapacity') }]);
                  }
                  if (str('ipAddress')) setIpAddress(str('ipAddress'));
                  if (str('macAddress')) setMacAddress(str('macAddress'));
                  if (str('hostname')) setHostname(str('hostname'));
                  if (str('operatingSystem')) setOperatingSystem(str('operatingSystem'));
                  if (str('monitorInfo')) setMonitorInfo(str('monitorInfo'));
                  toast.success('Đã điền thông số từ file JSON!');
                } catch {
                  toast.error('File JSON không hợp lệ.');
                }
              }}
            />
          </label>
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Hủy
          </Button>
          <Button type="submit" disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? 'Đang lưu...' : isEdit ? 'Lưu thay đổi' : 'Tạo tài sản'}
          </Button>
        </div>
      </div>

      {/* Section 1: Identification */}
      <Card>
        <CardHeader>
          <CardTitle>1. Định danh thiết bị</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Loại thiết bị *</label>
            <Select
              value={assetType}
              onChange={(e) => setAssetType(e.target.value as AssetType)}
              disabled={isEdit}
            >
              {Object.entries(ASSET_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">
              Mã tài sản (Để trống để cấp tự động)
            </label>
            <div className="flex gap-1.5">
              <Input
                value={assetCode}
                onChange={(e) => setAssetCode(e.target.value)}
                placeholder="NSG-PC-00001"
              />
              {!isEdit && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleGenerateCode}
                  disabled={generatingCode}
                  title="Cấp mã tự động"
                >
                  <Sparkles className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Tên thiết bị *</label>
            <Input
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
              placeholder="VD: Máy tính bộ Dell OptiPlex 7010"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Hãng sản xuất</label>
            <Input
              value={manufacturer}
              onChange={(e) => setManufacturer(e.target.value)}
              placeholder="Dell, HP, Lenovo, Cisco..."
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Model</label>
            <Input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="OptiPlex 7010 SFF"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Serial Number (S/N)</label>
            <Input
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder="Số serial nhà sản xuất"
            />
          </div>
        </CardContent>
      </Card>

      {/* Section 2: Location & Status */}
      <Card>
        <CardHeader>
          <CardTitle>2. Vị trí &amp; Trạng thái</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Cơ sở *</label>
            <Select
              value={campusId}
              onChange={(e) => {
                setCampusId(e.target.value);
                setDepartmentId('');
                setRoomId('');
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
              onChange={(e) => {
                setDepartmentId(e.target.value);
                setRoomId('');
              }}
            >
              <option value="">-- Chọn đơn vị --</option>
              {filteredDepts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Phòng</label>
            <Select value={roomId} onChange={(e) => setRoomId(e.target.value)}>
              <option value="">-- Chọn phòng --</option>
              {filteredRooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} - {r.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Trạng thái sử dụng</label>
            <Select
              value={assetStatus}
              onChange={(e) => setAssetStatus(e.target.value as AssetStatus)}
            >
              {Object.entries(ASSET_STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Tình trạng vật lý</label>
            <Select
              value={conditionStatus}
              onChange={(e) => setConditionStatus(e.target.value as ConditionStatus)}
            >
              {Object.entries(CONDITION_STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Vị trí chi tiết</label>
            <Input
              value={locationDescription}
              onChange={(e) => setLocationDescription(e.target.value)}
              placeholder="Bàn số 3, dãy A..."
            />
          </div>
        </CardContent>
      </Card>

      {/* Section 3: PC / Laptop / Server Hardware */}
      {isPC && (
        <Card>
          <CardHeader>
            <CardTitle>3. Cấu hình phần cứng chuyên sâu (PC / Laptop / Server)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* CPU */}
            <div>
              <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Vi xử lý (CPU)
              </h4>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <Input
                  placeholder="Hãng (Intel/AMD)"
                  value={cpuManufacturer}
                  onChange={(e) => setCpuManufacturer(e.target.value)}
                />
                <Input
                  placeholder="Model (Core i5-13500)"
                  value={cpuModel}
                  onChange={(e) => setCpuModel(e.target.value)}
                />
                <Input
                  placeholder="Thế hệ (13th Gen)"
                  value={cpuGeneration}
                  onChange={(e) => setCpuGeneration(e.target.value)}
                />
                <Input
                  type="number"
                  placeholder="Số nhân (Cores)"
                  value={cpuCores}
                  onChange={(e) => setCpuCores(e.target.value)}
                />
                <Input
                  type="number"
                  placeholder="Số luồng (Threads)"
                  value={cpuThreads}
                  onChange={(e) => setCpuThreads(e.target.value)}
                />
              </div>
            </div>

            {/* Motherboard */}
            <div>
              <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Bo mạch chủ (Motherboard)
              </h4>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  placeholder="Hãng (ASUS/Gigabyte/Dell)"
                  value={motherboardManufacturer}
                  onChange={(e) => setMotherboardManufacturer(e.target.value)}
                />
                <Input
                  placeholder="Model (B760M-A)"
                  value={motherboardModel}
                  onChange={(e) => setMotherboardModel(e.target.value)}
                />
                <Input
                  placeholder="Chipset (B760/Q670)"
                  value={motherboardChipset}
                  onChange={(e) => setMotherboardChipset(e.target.value)}
                />
                <Input
                  placeholder="BIOS Version"
                  value={biosVersion}
                  onChange={(e) => setBiosVersion(e.target.value)}
                />
              </div>
            </div>

            {/* RAM */}
            <div>
              <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Bộ nhớ (RAM)
              </h4>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <Input
                  placeholder="Tổng dung lượng (16GB)"
                  value={ramCapacity}
                  onChange={(e) => setRamCapacity(e.target.value)}
                />
                <Input
                  placeholder="Loại DDR (DDR4/DDR5)"
                  value={ramType}
                  onChange={(e) => setRamType(e.target.value)}
                />
                <Input
                  placeholder="Bus (3200MHz)"
                  value={ramBus}
                  onChange={(e) => setRamBus(e.target.value)}
                />
                <Input
                  type="number"
                  placeholder="Số thanh"
                  value={ramModules}
                  onChange={(e) => setRamModules(e.target.value)}
                />
                <Input
                  placeholder="Khe cắm (2/4 slots)"
                  value={ramSlots}
                  onChange={(e) => setRamSlots(e.target.value)}
                />
              </div>
            </div>

            {/* GPU */}
            <div>
              <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Đồ họa (GPU)
              </h4>
              <div className="grid gap-3 sm:grid-cols-3">
                <Select
                  value={gpuType}
                  onChange={(e) => setGpuType(e.target.value as 'Integrated' | 'Dedicated')}
                >
                  <option value="Integrated">Card tích hợp (Integrated)</option>
                  <option value="Dedicated">Card rời (Dedicated)</option>
                </Select>
                <Input
                  placeholder="Model GPU (Intel UHD 770 / RTX 3060)"
                  value={gpu}
                  onChange={(e) => setGpu(e.target.value)}
                />
                <Input
                  placeholder="VRAM (8GB)"
                  value={gpuMemory}
                  onChange={(e) => setGpuMemory(e.target.value)}
                />
              </div>
            </div>

            {/* Storage Array */}
            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Ổ cứng lưu trữ (Hỗ trợ nhiều ổ)
                </h4>
                <Button type="button" variant="outline" size="sm" onClick={addStorageDrive}>
                  <Plus className="h-3.5 w-3.5" />
                  Thêm ổ cứng
                </Button>
              </div>
              {storageDevices.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Chưa thêm ổ cứng nào. Nhấn &quot;Thêm ổ cứng&quot; để khai báo chi tiết từng ổ.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {storageDevices.map((drive, idx) => (
                    <div
                      key={idx}
                      className="grid gap-2 rounded-md border border-[#E5E7EB] bg-slate-50/70 p-3 sm:grid-cols-6"
                    >
                      <Select
                        value={drive.type}
                        onChange={(e) => updateStorageDrive(idx, 'type', e.target.value)}
                      >
                        <option value="NVMe">NVMe</option>
                        <option value="SSD">SSD</option>
                        <option value="HDD">HDD</option>
                      </Select>
                      <Input
                        placeholder="Hãng (Samsung/WD)"
                        value={drive.manufacturer || ''}
                        onChange={(e) => updateStorageDrive(idx, 'manufacturer', e.target.value)}
                      />
                      <Input
                        placeholder="Model"
                        value={drive.model || ''}
                        onChange={(e) => updateStorageDrive(idx, 'model', e.target.value)}
                      />
                      <Input
                        placeholder="Dung lượng (512GB)"
                        value={drive.capacity || ''}
                        onChange={(e) => updateStorageDrive(idx, 'capacity', e.target.value)}
                      />
                      <Input
                        placeholder="Sức khỏe (100%)"
                        value={drive.health || ''}
                        onChange={(e) => updateStorageDrive(idx, 'health', e.target.value)}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeStorageDrive(idx)}
                      >
                        <Trash2 className="h-4 w-4 text-red-600" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Network & OS */}
            <div>
              <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Mạng &amp; Hệ điều hành
              </h4>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  placeholder="Hostname (NSG-IT-001)"
                  value={hostname}
                  onChange={(e) => setHostname(e.target.value)}
                />
                <Input
                  placeholder="Địa chỉ IP"
                  value={ipAddress}
                  onChange={(e) => setIpAddress(e.target.value)}
                />
                <Input
                  placeholder="LAN MAC Address"
                  value={macAddress}
                  onChange={(e) => setMacAddress(e.target.value)}
                />
                <Input
                  placeholder="Wi-Fi MAC Address"
                  value={wifiMacAddress}
                  onChange={(e) => setWifiMacAddress(e.target.value)}
                />
                <Input
                  placeholder="Hệ điều hành (Windows 11 Pro)"
                  value={operatingSystem}
                  onChange={(e) => setOperatingSystem(e.target.value)}
                />
                <Input
                  placeholder="Kiến trúc (64-bit)"
                  value={osArchitecture}
                  onChange={(e) => setOsArchitecture(e.target.value)}
                />
                <Input
                  placeholder="Bản quyền OS"
                  value={osLicenseStatus}
                  onChange={(e) => setOsLicenseStatus(e.target.value)}
                />
                <Input
                  placeholder="Office / Antivirus"
                  value={officeVersion}
                  onChange={(e) => setOfficeVersion(e.target.value)}
                />
                <Input
                  placeholder="Nguồn (PSU)"
                  value={psu}
                  onChange={(e) => setPsu(e.target.value)}
                />
                <Input
                  placeholder="Vỏ case"
                  value={caseModel}
                  onChange={(e) => setCaseModel(e.target.value)}
                />
                <Input
                  placeholder="Tản nhiệt"
                  value={cooling}
                  onChange={(e) => setCooling(e.target.value)}
                />
                <Input
                  placeholder="Antivirus"
                  value={antivirus}
                  onChange={(e) => setAntivirus(e.target.value)}
                />
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-medium text-slate-600">
                Thiết bị ngoại vi đi kèm (Nguyên bộ PC)
              </p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <Input
                  placeholder="Màn hình (VD: Dell 24 inch FHD)"
                  value={monitorInfo}
                  onChange={(e) => setMonitorInfo(e.target.value)}
                />
                <Input
                  placeholder="Chuột (Mouse)"
                  value={mouse}
                  onChange={(e) => setMouse(e.target.value)}
                />
                <Input
                  placeholder="Bàn phím (Keyboard)"
                  value={keyboard}
                  onChange={(e) => setKeyboard(e.target.value)}
                />
                <Input
                  placeholder="Loa (Speaker - nếu có)"
                  value={speaker}
                  onChange={(e) => setSpeaker(e.target.value)}
                />
                <Input
                  placeholder="Webcam (nếu có)"
                  value={webcam}
                  onChange={(e) => setWebcam(e.target.value)}
                />
                <Input
                  placeholder="Bộ lưu điện UPS (nếu có)"
                  value={ups}
                  onChange={(e) => setUps(e.target.value)}
                />
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Section 3B: Monitor */}
      {isMonitor && (
        <Card>
          <CardHeader>
            <CardTitle>3. Thông số Màn hình (Monitor)</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Input
              type="number"
              step="0.1"
              placeholder="Kích thước (inch)"
              value={sizeInch}
              onChange={(e) => setSizeInch(e.target.value)}
            />
            <Input
              placeholder="Độ phân giải (1920x1080)"
              value={resolution}
              onChange={(e) => setResolution(e.target.value)}
            />
            <Input
              placeholder="Tần số quét (60Hz/75Hz)"
              value={refreshRate}
              onChange={(e) => setRefreshRate(e.target.value)}
            />
            <Input
              placeholder="Tấm nền (IPS/VA/TN)"
              value={panelType}
              onChange={(e) => setPanelType(e.target.value)}
            />
            <Input
              placeholder="Cổng kết nối (HDMI, DP, VGA)"
              value={ports}
              onChange={(e) => setPorts(e.target.value)}
            />
          </CardContent>
        </Card>
      )}

      {/* Section 3C: Printer / Scanner */}
      {(isPrinter || isScanner) && (
        <Card>
          <CardHeader>
            <CardTitle>
              3. Thông số {isPrinter ? 'Máy in (Printer)' : 'Máy quét (Scanner)'}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {isPrinter ? (
              <>
                <Input
                  placeholder="Loại máy in"
                  value={printerType}
                  onChange={(e) => setPrinterType(e.target.value)}
                />
                <Select
                  value={printerTechnology}
                  onChange={(e) =>
                    setPrinterTechnology(e.target.value as 'Laser' | 'Inkjet' | 'Other')
                  }
                >
                  <option value="Laser">Laser</option>
                  <option value="Inkjet">Phun màu (Inkjet)</option>
                  <option value="Other">Khác</option>
                </Select>
                <Input
                  placeholder="Mã mực (Toner Model)"
                  value={tonerModel}
                  onChange={(e) => setTonerModel(e.target.value)}
                />
                <Input
                  placeholder="Link ảnh máy in (URL)"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                />
                <Input
                  placeholder="Mã Drum"
                  value={drumModel}
                  onChange={(e) => setDrumModel(e.target.value)}
                />
                <Input
                  type="number"
                  placeholder="Số trang đã in"
                  value={pageCount}
                  onChange={(e) => setPageCount(e.target.value)}
                />
                <Input
                  placeholder="Phiên bản Driver"
                  value={driverVersion}
                  onChange={(e) => setDriverVersion(e.target.value)}
                />
              </>
            ) : (
              <>
                <Input
                  placeholder="Loại máy quét (ADF/Flatbed)"
                  value={scannerType}
                  onChange={(e) => setScannerType(e.target.value)}
                />
                <Input
                  placeholder="Độ phân giải (600 dpi)"
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                />
              </>
            )}
            <Input
              placeholder="Kiểu kết nối (USB / LAN / Wi-Fi)"
              value={connectionType}
              onChange={(e) => setConnectionType(e.target.value)}
            />
            <Input
              placeholder="Địa chỉ IP"
              value={ipAddress}
              onChange={(e) => setIpAddress(e.target.value)}
            />
            {isPrinter && (
              <div className="col-span-full flex flex-wrap gap-6 pt-1 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={colorCapability}
                    onChange={(e) => setColorCapability(e.target.checked)}
                  />
                  In màu
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={duplex}
                    onChange={(e) => setDuplex(e.target.checked)}
                  />
                  In 2 mặt tự động (Duplex)
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={networkEnabled}
                    onChange={(e) => setNetworkEnabled(e.target.checked)}
                  />
                  Kết nối mạng (LAN/Wi-Fi)
                </label>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Section 3D: Network / Other IP/MAC */}
      {!isPC && !isMonitor && !isPrinter && !isScanner && (
        <Card>
          <CardHeader>
            <CardTitle>3. Thông số kết nối &amp; Kỹ thuật</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <Input
              placeholder="Địa chỉ IP"
              value={ipAddress}
              onChange={(e) => setIpAddress(e.target.value)}
            />
            <Input
              placeholder="MAC Address"
              value={macAddress}
              onChange={(e) => setMacAddress(e.target.value)}
            />
            <Input
              placeholder="Kiểu kết nối / Công suất"
              value={connectionType}
              onChange={(e) => setConnectionType(e.target.value)}
            />
          </CardContent>
        </Card>
      )}

      {/* Section 4: Financial & Procurement */}
      <Card>
        <CardHeader>
          <CardTitle>4. Thông tin mua sắm &amp; Bảo hành</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Ngày mua</label>
            <Input
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Nguyên giá (VND)</label>
            <Input
              type="number"
              value={purchasePrice}
              onChange={(e) => setPurchasePrice(e.target.value)}
              placeholder="15000000"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Nhà cung cấp</label>
            <Input
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              placeholder="Công ty..."
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Số hóa đơn</label>
            <Input
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              placeholder="HD-..."
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Bắt đầu bảo hành</label>
            <Input
              type="date"
              value={warrantyStart}
              onChange={(e) => setWarrantyStart(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Hết hạn bảo hành</label>
            <Input
              type="date"
              value={warrantyEnd}
              onChange={(e) => setWarrantyEnd(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium">Nguồn kinh phí</label>
            <Input
              value={fundingSource}
              onChange={(e) => setFundingSource(e.target.value)}
              placeholder="Ngân sách trường / Dự án..."
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium">Mô tả chi tiết</label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Thông tin mô tả thêm..."
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium">Ghi chú nội bộ</label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ghi chú kỹ thuật..."
            />
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
