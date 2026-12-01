import {
  AssetStatus,
  AssetType,
  ConditionStatus,
  DepartmentType,
  InventoryRecordStatus,
  InventorySessionStatus,
  RoomType,
  TicketPriority,
  TicketStatus,
  UserRole,
} from '@/types';

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Quản trị tối cao (Super Admin)',
  admin: 'Quản trị viên (Admin)',
  it_staff: 'Nhân viên IT',
  campus_manager: 'Quản lý cơ sở',
  inventory_staff: 'Nhân viên kiểm kê',
  viewer: 'Người xem (Chỉ đọc)',
};

export const ASSET_TYPE_LABELS: Record<AssetType, string> = {
  DesktopComputer: 'Máy tính để bàn (PC)',
  Laptop: 'Laptop',
  Monitor: 'Màn hình (Monitor)',
  Printer: 'Máy in (Printer)',
  Scanner: 'Máy quét (Scanner)',
  Server: 'Máy chủ (Server)',
  NetworkDevice: 'Thiết bị mạng',
  UPS: 'Bộ lưu điện (UPS)',
  Webcam: 'Webcam',
  AudioDevice: 'Thiết bị âm thanh',
  Keyboard: 'Bàn phím',
  Mouse: 'Chuột',
  Other: 'Khác',
};

export const ASSET_PREFIX_DEFAULTS: Record<AssetType, string> = {
  DesktopComputer: 'NSG-PC',
  Laptop: 'NSG-LT',
  Monitor: 'NSG-MON',
  Printer: 'NSG-PRN',
  Scanner: 'NSG-SCN',
  Server: 'NSG-SRV',
  NetworkDevice: 'NSG-NET',
  UPS: 'NSG-UPS',
  Webcam: 'NSG-CAM',
  AudioDevice: 'NSG-AUD',
  Keyboard: 'NSG-KBD',
  Mouse: 'NSG-MSE',
  Other: 'NSG-OTH',
};

export const ASSET_STATUS_LABELS: Record<AssetStatus, string> = {
  InUse: 'Đang sử dụng',
  Spare: 'Dự phòng',
  Repairing: 'Đang sửa chữa',
  Broken: 'Hư hỏng',
  LiquidationPending: 'Chờ thanh lý',
  Retired: 'Ngưng sử dụng',
  Lost: 'Thất lạc',
};

export const ASSET_STATUS_COLORS: Record<AssetStatus, string> = {
  InUse: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Spare: 'bg-blue-50 text-blue-700 border-blue-200',
  Repairing: 'bg-amber-50 text-amber-700 border-amber-200',
  Broken: 'bg-red-50 text-red-700 border-red-200',
  LiquidationPending: 'bg-orange-50 text-orange-700 border-orange-200',
  Retired: 'bg-slate-100 text-slate-700 border-slate-200',
  Lost: 'bg-rose-100 text-rose-800 border-rose-300',
};

export const CONDITION_STATUS_LABELS: Record<ConditionStatus, string> = {
  Excellent: 'Rất tốt (Mới)',
  Good: 'Tốt',
  Fair: 'Trung bình',
  Poor: 'Kém',
  Broken: 'Hư hỏng',
};

export const CONDITION_STATUS_COLORS: Record<ConditionStatus, string> = {
  Excellent: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Good: 'bg-sky-50 text-sky-700 border-sky-200',
  Fair: 'bg-amber-50 text-amber-700 border-amber-200',
  Poor: 'bg-orange-50 text-orange-700 border-orange-200',
  Broken: 'bg-red-50 text-red-700 border-red-200',
};

export const DEPARTMENT_TYPE_LABELS: Record<DepartmentType, string> = {
  Faculty: 'Khoa',
  Department: 'Phòng ban',
  Center: 'Trung tâm',
  Office: 'Văn phòng',
  Other: 'Khác',
};

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  Office: 'Phòng làm việc',
  Classroom: 'Phòng học',
  ComputerLab: 'Phòng máy tính',
  MeetingRoom: 'Phòng họp',
  Workshop: 'Xưởng thực hành',
  Storage: 'Kho thiết bị',
  Other: 'Khác',
};

export const TICKET_PRIORITY_LABELS: Record<TicketPriority, string> = {
  Low: 'Thấp',
  Medium: 'Trung bình',
  High: 'Cao',
  Critical: 'Khẩn cấp',
};

export const TICKET_PRIORITY_COLORS: Record<TicketPriority, string> = {
  Low: 'bg-slate-100 text-slate-700 border-slate-200',
  Medium: 'bg-blue-50 text-blue-700 border-blue-200',
  High: 'bg-amber-50 text-amber-700 border-amber-200',
  Critical: 'bg-red-50 text-red-700 border-red-200',
};

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  Open: 'Mới mở',
  Pending: 'Chờ tiếp nhận',
  InProgress: 'Đang xử lý',
  WaitingParts: 'Chờ linh kiện',
  Resolved: 'Đã khắc phục',
  Unrepairable: 'Không thể sửa',
  Closed: 'Đã đóng',
};

export const TICKET_STATUS_COLORS: Record<TicketStatus, string> = {
  Open: 'bg-blue-50 text-blue-700 border-blue-200',
  Pending: 'bg-slate-100 text-slate-700 border-slate-200',
  InProgress: 'bg-amber-50 text-amber-700 border-amber-200',
  WaitingParts: 'bg-orange-50 text-orange-700 border-orange-200',
  Resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Unrepairable: 'bg-red-50 text-red-700 border-red-200',
  Closed: 'bg-slate-200 text-slate-800 border-slate-300',
};

export const INVENTORY_SESSION_STATUS_LABELS: Record<InventorySessionStatus, string> = {
  Draft: 'Bản nháp',
  InProgress: 'Đang kiểm kê',
  Completed: 'Hoàn thành',
  Cancelled: 'Đã hủy',
};

export const INVENTORY_RECORD_STATUS_LABELS: Record<InventoryRecordStatus, string> = {
  Verified: 'Đã xác nhận',
  NotFound: 'Không tìm thấy',
  WrongLocation: 'Sai vị trí',
  WrongEmployee: 'Sai người sử dụng',
  Damaged: 'Hư hỏng',
  Unverified: 'Chưa kiểm kê',
};

export const INVENTORY_RECORD_STATUS_COLORS: Record<InventoryRecordStatus, string> = {
  Verified: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  NotFound: 'bg-red-50 text-red-700 border-red-200',
  WrongLocation: 'bg-amber-50 text-amber-700 border-amber-200',
  WrongEmployee: 'bg-orange-50 text-orange-700 border-orange-200',
  Damaged: 'bg-rose-50 text-rose-700 border-rose-200',
  Unverified: 'bg-slate-100 text-slate-600 border-slate-200',
};
