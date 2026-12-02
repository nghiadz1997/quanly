import { Timestamp } from 'firebase/firestore';

export type UserRole =
  | 'super_admin'
  | 'admin'
  | 'it_staff'
  | 'campus_manager'
  | 'inventory_staff'
  | 'viewer';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  campusIds: string[];
  departmentIds: string[];
  isActive: boolean;
  createdAt?: Timestamp | Date | string | null;
  updatedAt?: Timestamp | Date | string | null;
  lastLoginAt?: Timestamp | Date | string | null;
}

export interface Campus {
  id: string;
  code: string;
  name: string;
  address: string;
  description?: string;
  manager?: string;
  phone?: string;
  isActive: boolean;
  createdAt?: Timestamp | Date | string | null;
  updatedAt?: Timestamp | Date | string | null;
}

export type DepartmentType = 'Faculty' | 'Department' | 'Center' | 'Office' | 'Other';

export interface Department {
  id: string;
  code: string;
  name: string;
  campusId?: string;
  campusIds?: string[];
  departmentType: DepartmentType;
  manager?: string;
  description?: string;
  isActive: boolean;
  createdAt?: Timestamp | Date | string | null;
  updatedAt?: Timestamp | Date | string | null;
}

export type RoomType =
  | 'Office'
  | 'Classroom'
  | 'ComputerLab'
  | 'MeetingRoom'
  | 'Workshop'
  | 'Storage'
  | 'Other';

export interface Room {
  id: string;
  code: string;
  name: string;
  campusId?: string;
  campusIds?: string[];
  departmentId?: string;
  building?: string;
  floor?: string;
  roomType: RoomType;
  description?: string;
  isActive: boolean;
  createdAt?: Timestamp | Date | string | null;
  updatedAt?: Timestamp | Date | string | null;
}

export interface Employee {
  id: string;
  employeeCode: string;
  fullName: string;
  title?: string;
  departmentId: string;
  campusId: string;
  email?: string;
  phone?: string;
  isActive: boolean;
  notes?: string;
  createdAt?: Timestamp | Date | string | null;
  updatedAt?: Timestamp | Date | string | null;
}

export type AssetType =
  | 'DesktopComputer'
  | 'Laptop'
  | 'Monitor'
  | 'Printer'
  | 'Scanner'
  | 'Server'
  | 'NetworkDevice'
  | 'UPS'
  | 'Webcam'
  | 'AudioDevice'
  | 'Keyboard'
  | 'Mouse'
  | 'Other';

export type AssetStatus =
  | 'InUse'
  | 'Spare'
  | 'Repairing'
  | 'Broken'
  | 'LiquidationPending'
  | 'Retired'
  | 'Lost';

export type ConditionStatus = 'Excellent' | 'Good' | 'Fair' | 'Poor' | 'Broken';

export interface StorageDeviceSpec {
  type: 'SSD' | 'HDD' | 'NVMe';
  manufacturer?: string;
  model?: string;
  capacity?: string;
  serial?: string;
  health?: string;
}

export interface Asset {
  id: string;
  // Identification
  assetCode: string;
  assetName: string;
  assetType: AssetType;
  categoryId?: string;
  manufacturer?: string;
  model?: string;
  serialNumber?: string;
  barcode?: string;
  qrCodeUrl?: string;

  // Location
  campusId: string;
  departmentId?: string;
  roomId?: string;
  locationDescription?: string;

  // Assignment
  employeeId?: string;
  employeeName?: string;
  assignmentStatus?: 'Assigned' | 'Unassigned' | 'Returned';
  assignedDate?: string;

  // Hardware specifications (PC / Laptop / Server)
  cpu?: string;
  cpuManufacturer?: string;
  cpuModel?: string;
  cpuGeneration?: string;
  cpuCores?: number;
  cpuThreads?: number;
  motherboard?: string;
  motherboardManufacturer?: string;
  motherboardModel?: string;
  motherboardChipset?: string;
  biosVersion?: string;
  ramCapacity?: string;
  ramType?: string;
  ramBus?: string;
  ramModules?: number;
  ramSlots?: string;
  gpu?: string;
  gpuMemory?: string;
  gpuType?: 'Integrated' | 'Dedicated';
  storageDevices?: StorageDeviceSpec[];
  storageType?: string;
  storageCapacity?: string;
  psu?: string;
  caseModel?: string;
  cooling?: string;
  // Bundled peripherals for PC
  monitorInfo?: string;
  mouse?: string;
  keyboard?: string;
  speaker?: string;
  webcam?: string;
  ups?: string;
  hardwareHistory?: {
    changedAt: string;
    changedBy: string;
    changes: { field: string; oldValue: string; newValue: string }[];
  }[];
  macAddress?: string;
  wifiMacAddress?: string;
  ipAddress?: string;
  connectionType?: string;
  hostname?: string;
  operatingSystem?: string;
  operatingSystemVersion?: string;
  osArchitecture?: string;
  osLicenseStatus?: string;
  officeVersion?: string;
  antivirus?: string;

  // Monitor specific
  sizeInch?: number;
  resolution?: string;
  refreshRate?: string;
  panelType?: string;
  ports?: string;

  // Printer / Scanner specific
  printerType?: string;
  printerTechnology?: 'Laser' | 'Inkjet' | 'Other';
  colorCapability?: boolean;
  duplex?: boolean;
  networkEnabled?: boolean;
  tonerModel?: string;
  drumModel?: string;
  pageCount?: number;
  driverVersion?: string;
  scannerType?: string;

  // Financial & Procurement
  purchaseDate?: string;
  purchasePrice?: number;
  supplier?: string;
  warrantyStart?: string;
  warrantyEnd?: string;
  invoiceNumber?: string;
  fundingSource?: string;

  // Status
  assetStatus: AssetStatus;
  conditionStatus: ConditionStatus;
  isActive: boolean;
  isArchived: boolean;

  // Additional
  description?: string;
  notes?: string;
  images?: string[];
  lastInventoryAt?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: Timestamp | Date | string | null;
  updatedAt?: Timestamp | Date | string | null;
}

export interface AssetComponent {
  id: string;
  parentAssetId: string;
  childAssetId: string;
  relationshipType: string;
  notes?: string;
  createdAt?: Timestamp | Date | string | null;
  updatedAt?: Timestamp | Date | string | null;
}

export interface AssetAssignment {
  id: string;
  assetId: string;
  assetCode?: string;
  assetName?: string;
  employeeId: string;
  employeeName?: string;
  campusId: string;
  departmentId?: string;
  roomId?: string;
  assignedDate: string;
  returnedDate?: string;
  assignedBy?: string;
  receivedBy?: string;
  assignmentStatus: 'Active' | 'Returned' | 'Transferred';
  reason?: string;
  notes?: string;
  createdAt?: Timestamp | Date | string | null;
}

export type TicketPriority = 'Low' | 'Medium' | 'High' | 'Critical';
export type TicketStatus =
  | 'Open'
  | 'Pending'
  | 'InProgress'
  | 'WaitingParts'
  | 'Resolved'
  | 'Unrepairable'
  | 'Closed';

export interface MaintenanceTicket {
  id: string;
  ticketCode: string;
  assetId: string;
  assetCode?: string;
  assetName?: string;
  campusId: string;
  departmentId?: string;
  reportedBy: string;
  assignedTechnician?: string;
  issueTitle: string;
  issueDescription: string;
  priority: TicketPriority;
  ticketStatus: TicketStatus;
  reportedAt: string;
  startedAt?: string;
  completedAt?: string;
  diagnosis?: string;
  solution?: string;
  partsUsed?: string;
  cost?: number;
  images?: string[];
  notes?: string;
  createdAt?: Timestamp | Date | string | null;
  updatedAt?: Timestamp | Date | string | null;
}

export type InventorySessionStatus = 'Draft' | 'InProgress' | 'Completed' | 'Cancelled';
export type InventoryRecordStatus =
  | 'Verified'
  | 'NotFound'
  | 'WrongLocation'
  | 'WrongEmployee'
  | 'Damaged'
  | 'Unverified';

export interface InventorySession {
  id: string;
  sessionCode: string;
  title: string;
  campusIds: string[];
  departmentIds: string[];
  startedAt: string;
  endedAt?: string;
  createdBy: string;
  status: InventorySessionStatus;
  notes?: string;
  createdAt?: Timestamp | Date | string | null;
  updatedAt?: Timestamp | Date | string | null;
}

export interface InventoryRecord {
  id: string;
  sessionId: string;
  assetId: string;
  assetCode?: string;
  assetName?: string;
  campusId?: string;
  expectedLocation: string;
  actualLocation?: string;
  expectedEmployee?: string;
  actualEmployee?: string;
  scannedAt?: string;
  scannedBy?: string;
  condition?: ConditionStatus;
  inventoryStatus: InventoryRecordStatus;
  notes?: string;
}

export interface ActivityLog {
  id: string;
  userId: string;
  userName: string;
  action: string;
  module: string;
  targetId?: string;
  targetName?: string;
  description: string;
  timestamp?: Timestamp | Date | string | null;
  metadata?: Record<string, unknown>;
}

export interface AssetCategory {
  id: string;
  code: string;
  name: string;
  assetType: AssetType;
  prefix: string;
  description?: string;
  isActive: boolean;
}

export interface SystemSettings {
  id: string;
  schoolName: string;
  unitName: string;
  logoUrl?: string;
  primaryColor: string;
  qrBaseUrl: string;
  assetPrefixes: Record<AssetType, string>;
  defaultAssetStatus: AssetStatus;
  printLabelSettings: {
    showLogo: boolean;
    showDepartment: boolean;
    labelWidthMm: number;
    labelHeightMm: number;
  };
  updatedAt?: Timestamp | Date | string | null;
}
