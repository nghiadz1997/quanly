import {
  collection,
  doc,
  getDocs,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from './client';
import { Asset, Campus, Department, Employee, Room } from '@/types';

export const DEFAULT_CAMPUSES: Omit<Campus, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'cs01',
    code: 'CS01',
    name: 'Cơ sở 1 - Trụ sở chính',
    address: '47 Cao Lỗ, Phường 4, Quận 8, TP.HCM',
    description: 'Trụ sở chính Trường Cao đẳng Bách khoa Nam Sài Gòn',
    manager: 'Phòng QT Thiết bị & CSVC',
    phone: '028 3850 4688',
    isActive: true,
  },
  {
    id: 'cs02',
    code: 'CS02',
    name: 'Cơ sở 2',
    address: 'TP. Hồ Chí Minh',
    description: 'Cơ sở đào tạo 2',
    manager: '',
    phone: '',
    isActive: true,
  },
  {
    id: 'cs03',
    code: 'CS03',
    name: 'Cơ sở 3',
    address: 'TP. Hồ Chí Minh',
    description: 'Cơ sở đào tạo 3',
    manager: '',
    phone: '',
    isActive: true,
  },
  {
    id: 'cs04',
    code: 'CS04',
    name: 'Cơ sở 4',
    address: 'TP. Hồ Chí Minh',
    description: 'Cơ sở đào tạo 4',
    manager: '',
    phone: '',
    isActive: true,
  },
  {
    id: 'cs05',
    code: 'CS05',
    name: 'Cơ sở 5',
    address: 'TP. Hồ Chí Minh',
    description: 'Cơ sở đào tạo 5',
    manager: '',
    phone: '',
    isActive: true,
  },
  {
    id: 'cs06',
    code: 'CS06',
    name: 'Cơ sở 6',
    address: 'TP. Hồ Chí Minh',
    description: 'Cơ sở đào tạo 6',
    manager: '',
    phone: '',
    isActive: true,
  },
  {
    id: 'cs07',
    code: 'CS07',
    name: 'Cơ sở 7',
    address: 'TP. Hồ Chí Minh',
    description: 'Cơ sở đào tạo 7',
    manager: '',
    phone: '',
    isActive: true,
  },
];

export async function initializeDefaultCampuses(): Promise<number> {
  const existing = await getDocs(collection(db, 'campuses'));
  const existingIds = new Set(existing.docs.map((d) => d.id));
  const batch = writeBatch(db);
  let count = 0;

  for (const campus of DEFAULT_CAMPUSES) {
    if (!existingIds.has(campus.id)) {
      batch.set(doc(db, 'campuses', campus.id), {
        ...campus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count++;
    }
  }

  if (count > 0) {
    await batch.commit();
  }
  return count;
}

export async function seedDevelopmentData(userId: string): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Không được phép chạy seed dữ liệu mẫu trên môi trường Production.');
  }

  const batch = writeBatch(db);

  // 1. Campuses
  for (const c of DEFAULT_CAMPUSES) {
    batch.set(
      doc(db, 'campuses', c.id),
      { ...c, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
      { merge: true }
    );
  }

  // 2. Departments
  const departments: Omit<Department, 'createdAt' | 'updatedAt'>[] = [
    {
      id: 'dept-qt',
      code: 'PQTTB',
      name: 'Phòng Quản trị Thiết bị & CSVC',
      campusId: 'cs01',
      departmentType: 'Department',
      manager: 'Nguyễn Văn A',
      isActive: true,
    },
    {
      id: 'dept-cntt',
      code: 'KCNTT',
      name: 'Khoa Công nghệ Thông tin',
      campusId: 'cs01',
      departmentType: 'Faculty',
      manager: 'Trần Thị B',
      isActive: true,
    },
    {
      id: 'dept-daotao',
      code: 'PDT',
      name: 'Phòng Đào tạo',
      campusId: 'cs01',
      departmentType: 'Department',
      manager: 'Lê Văn C',
      isActive: true,
    },
    {
      id: 'dept-cs2-th',
      code: 'TTTH-CS2',
      name: 'Trung tâm Thực hành CS2',
      campusId: 'cs02',
      departmentType: 'Center',
      manager: 'Phạm Minh D',
      isActive: true,
    },
  ];
  for (const d of departments) {
    batch.set(
      doc(db, 'departments', d.id),
      { ...d, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
      { merge: true }
    );
  }

  // 3. Rooms
  const rooms: Omit<Room, 'createdAt' | 'updatedAt'>[] = [
    {
      id: 'room-a101',
      code: 'A101',
      name: 'Phòng Quản trị Thiết bị',
      campusId: 'cs01',
      departmentId: 'dept-qt',
      building: 'Khu A',
      floor: 'Tầng 1',
      roomType: 'Office',
      isActive: true,
    },
    {
      id: 'room-b201',
      code: 'B201',
      name: 'Phòng Lab Tin học 01',
      campusId: 'cs01',
      departmentId: 'dept-cntt',
      building: 'Khu B',
      floor: 'Tầng 2',
      roomType: 'ComputerLab',
      isActive: true,
    },
    {
      id: 'room-cs2-101',
      code: 'CS2-101',
      name: 'Phòng Thực hành Mạng',
      campusId: 'cs02',
      departmentId: 'dept-cs2-th',
      building: 'Khu chính',
      floor: 'Tầng 1',
      roomType: 'ComputerLab',
      isActive: true,
    },
  ];
  for (const r of rooms) {
    batch.set(
      doc(db, 'rooms', r.id),
      { ...r, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
      { merge: true }
    );
  }

  // 4. Employees
  const employees: Omit<Employee, 'createdAt' | 'updatedAt'>[] = [
    {
      id: 'emp-001',
      employeeCode: 'NSG-NV001',
      fullName: 'Nguyễn Minh Tuấn',
      title: 'Chuyên viên IT',
      campusId: 'cs01',
      departmentId: 'dept-qt',
      email: 'tuan.nm@nsg.edu.vn',
      phone: '0909123456',
      isActive: true,
    },
    {
      id: 'emp-002',
      employeeCode: 'NSG-NV002',
      fullName: 'Trần Hoàng Nam',
      title: 'Giảng viên CNTT',
      campusId: 'cs01',
      departmentId: 'dept-cntt',
      email: 'nam.th@nsg.edu.vn',
      phone: '0909654321',
      isActive: true,
    },
    {
      id: 'emp-003',
      employeeCode: 'NSG-NV003',
      fullName: 'Lê Thị Thu Hà',
      title: 'Chuyên viên Đào tạo',
      campusId: 'cs01',
      departmentId: 'dept-daotao',
      email: 'ha.ltt@nsg.edu.vn',
      phone: '0918112233',
      isActive: true,
    },
  ];
  for (const e of employees) {
    batch.set(
      doc(db, 'employees', e.id),
      { ...e, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
      { merge: true }
    );
  }

  // 5. Sample Assets (12 assets)
  const sampleAssets: Omit<Asset, 'createdAt' | 'updatedAt'>[] = [
    {
      id: 'ast-pc-001',
      assetCode: 'NSG-PC-00001',
      assetName: 'Máy tính bộ Dell OptiPlex 7010',
      assetType: 'DesktopComputer',
      manufacturer: 'Dell',
      model: 'OptiPlex 7010 SFF',
      serialNumber: 'DL7010-99182A',
      campusId: 'cs01',
      departmentId: 'dept-qt',
      roomId: 'room-a101',
      employeeId: 'emp-001',
      employeeName: 'Nguyễn Minh Tuấn',
      assignmentStatus: 'Assigned',
      assignedDate: '2025-01-15',
      cpu: 'Intel Core i5-13500',
      cpuManufacturer: 'Intel',
      cpuModel: 'Core i5-13500',
      cpuGeneration: '13th Gen',
      cpuCores: 14,
      cpuThreads: 20,
      ramCapacity: '16GB',
      ramType: 'DDR4',
      ramBus: '3200MHz',
      storageType: 'NVMe',
      storageCapacity: '512GB',
      operatingSystem: 'Windows 11 Pro',
      ipAddress: '10.10.1.25',
      macAddress: '00:1A:2B:3C:4D:01',
      hostname: 'NSG-IT-001',
      purchaseDate: '2024-08-10',
      purchasePrice: 18500000,
      warrantyEnd: '2027-08-10',
      assetStatus: 'InUse',
      conditionStatus: 'Excellent',
      isActive: true,
      isArchived: false,
      createdBy: userId,
    },
    {
      id: 'ast-mon-001',
      assetCode: 'NSG-MON-00001',
      assetName: 'Màn hình Dell P2422H 24 inch',
      assetType: 'Monitor',
      manufacturer: 'Dell',
      model: 'P2422H',
      serialNumber: 'CN-0P2422-1122',
      campusId: 'cs01',
      departmentId: 'dept-qt',
      roomId: 'room-a101',
      employeeId: 'emp-001',
      employeeName: 'Nguyễn Minh Tuấn',
      assignmentStatus: 'Assigned',
      sizeInch: 24,
      resolution: '1920x1080',
      refreshRate: '60Hz',
      panelType: 'IPS',
      ports: 'HDMI, DisplayPort, VGA',
      purchaseDate: '2024-08-10',
      purchasePrice: 4200000,
      warrantyEnd: '2027-08-10',
      assetStatus: 'InUse',
      conditionStatus: 'Excellent',
      isActive: true,
      isArchived: false,
      createdBy: userId,
    },
    {
      id: 'ast-lt-001',
      assetCode: 'NSG-LT-00001',
      assetName: 'Laptop Lenovo ThinkPad E14 Gen 5',
      assetType: 'Laptop',
      manufacturer: 'Lenovo',
      model: 'ThinkPad E14 G5',
      serialNumber: 'PF4X9012',
      campusId: 'cs01',
      departmentId: 'dept-cntt',
      roomId: 'room-b201',
      employeeId: 'emp-002',
      employeeName: 'Trần Hoàng Nam',
      assignmentStatus: 'Assigned',
      cpu: 'Intel Core i7-1355U',
      ramCapacity: '16GB',
      ramType: 'DDR4',
      storageType: 'NVMe',
      storageCapacity: '512GB',
      operatingSystem: 'Windows 11 Pro',
      purchaseDate: '2024-09-01',
      purchasePrice: 22900000,
      warrantyEnd: '2026-09-01',
      assetStatus: 'InUse',
      conditionStatus: 'Good',
      isActive: true,
      isArchived: false,
      createdBy: userId,
    },
    {
      id: 'ast-prn-001',
      assetCode: 'NSG-PRN-00001',
      assetName: 'Máy in HP LaserJet Pro M404dn',
      assetType: 'Printer',
      manufacturer: 'HP',
      model: 'LaserJet Pro M404dn',
      serialNumber: 'VNC3K12345',
      campusId: 'cs01',
      departmentId: 'dept-daotao',
      roomId: 'room-a101',
      printerType: 'Laser trắng đen',
      printerTechnology: 'Laser',
      colorCapability: false,
      duplex: true,
      networkEnabled: true,
      ipAddress: '10.10.1.200',
      tonerModel: 'HP 76A',
      purchaseDate: '2023-05-20',
      purchasePrice: 7800000,
      warrantyEnd: '2025-05-20',
      assetStatus: 'InUse',
      conditionStatus: 'Good',
      isActive: true,
      isArchived: false,
      createdBy: userId,
    },
    {
      id: 'ast-scn-001',
      assetCode: 'NSG-SCN-00001',
      assetName: 'Máy quét Canon imageFORMULA DR-C225 II',
      assetType: 'Scanner',
      manufacturer: 'Canon',
      model: 'DR-C225 II',
      serialNumber: 'CN-DR225-882',
      campusId: 'cs01',
      departmentId: 'dept-daotao',
      scannerType: 'ADF 2 mặt',
      resolution: '600 dpi',
      connectionType: 'USB 2.0',
      purchaseDate: '2024-02-12',
      purchasePrice: 9500000,
      assetStatus: 'InUse',
      conditionStatus: 'Good',
      isActive: true,
      isArchived: false,
      createdBy: userId,
    },
    {
      id: 'ast-net-001',
      assetCode: 'NSG-NET-00001',
      assetName: 'Switch Cisco Catalyst 2960-X 24 Port',
      assetType: 'NetworkDevice',
      manufacturer: 'Cisco',
      model: 'WS-C2960X-24TS-L',
      serialNumber: 'FCW2104B123',
      campusId: 'cs02',
      departmentId: 'dept-cs2-th',
      roomId: 'room-cs2-101',
      ipAddress: '10.20.0.2',
      macAddress: 'A4:93:4C:11:22:33',
      purchaseDate: '2023-11-01',
      purchasePrice: 15000000,
      assetStatus: 'InUse',
      conditionStatus: 'Good',
      isActive: true,
      isArchived: false,
      createdBy: userId,
    },
    {
      id: 'ast-pc-002',
      assetCode: 'NSG-PC-00002',
      assetName: 'Máy tính bộ HP ProDesk 400 G9',
      assetType: 'DesktopComputer',
      manufacturer: 'HP',
      model: 'ProDesk 400 G9',
      serialNumber: '8CG312099X',
      campusId: 'cs02',
      departmentId: 'dept-cs2-th',
      roomId: 'room-cs2-101',
      cpu: 'Intel Core i5-12500',
      ramCapacity: '16GB',
      storageType: 'NVMe',
      storageCapacity: '512GB',
      operatingSystem: 'Windows 11 Pro',
      assetStatus: 'Spare',
      conditionStatus: 'Good',
      isActive: true,
      isArchived: false,
      createdBy: userId,
    },
    {
      id: 'ast-pc-003',
      assetCode: 'NSG-PC-00003',
      assetName: 'Máy tính bộ Asus ExpertCenter D500',
      assetType: 'DesktopComputer',
      manufacturer: 'ASUS',
      model: 'ExpertCenter D500',
      serialNumber: 'AS-D500-4411',
      campusId: 'cs03',
      cpu: 'Intel Core i3-12100',
      ramCapacity: '8GB',
      storageType: 'SSD',
      storageCapacity: '256GB',
      assetStatus: 'Repairing',
      conditionStatus: 'Fair',
      isActive: true,
      isArchived: false,
      createdBy: userId,
    },
  ];

  for (const a of sampleAssets) {
    batch.set(
      doc(db, 'assets', a.id),
      { ...a, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
      { merge: true }
    );
  }

  // Link monitor to PC-001
  batch.set(
    doc(db, 'asset_components', 'comp-001'),
    {
      id: 'comp-001',
      parentAssetId: 'ast-pc-001',
      childAssetId: 'ast-mon-001',
      relationshipType: 'Monitor',
      notes: 'Màn hình chính bàn làm việc IT',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  await batch.commit();
}
