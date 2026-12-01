'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { collection, getDocs, orderBy, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import {
  Asset,
  AssetAssignment,
  Campus,
  Department,
  InventoryRecord,
  MaintenanceTicket,
  Room,
} from '@/types';
import {
  ASSET_STATUS_LABELS,
  ASSET_TYPE_LABELS,
  CONDITION_STATUS_LABELS,
  INVENTORY_RECORD_STATUS_LABELS,
  TICKET_STATUS_LABELS,
} from '@/lib/constants';
import { exportToExcel, formatDate, formatVND } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Download, Printer, Search } from 'lucide-react';
import { toast } from 'sonner';

type ReportType =
  | 'all_assets'
  | 'by_campus'
  | 'by_department'
  | 'by_room'
  | 'by_type'
  | 'by_condition'
  | 'by_employee'
  | 'unassigned'
  | 'repairing'
  | 'broken'
  | 'expiring_warranty'
  | 'assignment_history'
  | 'maintenance_history'
  | 'inventory_report'
  | 'by_year'
  | 'procurement';

const REPORT_OPTIONS: { value: ReportType; label: string }[] = [
  { value: 'all_assets', label: '1. Tổng tài sản toàn trường' },
  { value: 'by_campus', label: '2. Tài sản theo cơ sở' },
  { value: 'by_department', label: '3. Tài sản theo phòng ban' },
  { value: 'by_room', label: '4. Tài sản theo phòng' },
  { value: 'by_type', label: '5. Tài sản theo loại thiết bị' },
  { value: 'by_condition', label: '6. Tài sản theo tình trạng' },
  { value: 'by_employee', label: '7. Thiết bị theo người sử dụng' },
  { value: 'unassigned', label: '8. Thiết bị chưa được giao' },
  { value: 'repairing', label: '9. Thiết bị đang sửa chữa' },
  { value: 'broken', label: '10. Thiết bị hư hỏng' },
  { value: 'expiring_warranty', label: '11. Thiết bị sắp hết bảo hành (90 ngày)' },
  { value: 'assignment_history', label: '12. Lịch sử bàn giao' },
  { value: 'maintenance_history', label: '13. Lịch sử bảo trì' },
  { value: 'inventory_report', label: '14. Báo cáo kiểm kê' },
  { value: 'by_year', label: '15. Báo cáo tài sản theo năm mua' },
  { value: 'procurement', label: '16. Báo cáo mua sắm & nguyên giá' },
];

export default function ReportsPage() {
  const [reportType, setReportType] = useState<ReportType>('all_assets');
  const [filterCampus, setFilterCampus] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);

  const [assets, setAssets] = useState<Asset[]>([]);
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [assignments, setAssignments] = useState<AssetAssignment[]>([]);
  const [tickets, setTickets] = useState<MaintenanceTicket[]>([]);
  const [invRecords, setInvRecords] = useState<InventoryRecord[]>([]);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const [aSnap, cSnap, dSnap, rSnap, asgSnap, tSnap, invSnap] = await Promise.all([
          getDocs(query(collection(db, 'assets'), where('isArchived', '==', false))),
          getDocs(query(collection(db, 'campuses'), orderBy('code', 'asc'))),
          getDocs(collection(db, 'departments')),
          getDocs(collection(db, 'rooms')),
          getDocs(collection(db, 'asset_assignments')),
          getDocs(collection(db, 'maintenance_tickets')),
          getDocs(collection(db, 'inventory_records')),
        ]);
        setAssets(aSnap.docs.map((d) => ({ ...(d.data() as Asset), id: d.id })));
        setCampuses(cSnap.docs.map((c) => ({ ...(c.data() as Campus), id: c.id })));
        setDepartments(dSnap.docs.map((d) => ({ ...(d.data() as Department), id: d.id })));
        setRooms(rSnap.docs.map((r) => ({ ...(r.data() as Room), id: r.id })));
        setAssignments(
          asgSnap.docs.map((d) => ({ ...(d.data() as AssetAssignment), id: d.id }))
        );
        setTickets(
          tSnap.docs.map((d) => ({ ...(d.data() as MaintenanceTicket), id: d.id }))
        );
        setInvRecords(
          invSnap.docs.map((d) => ({ ...(d.data() as InventoryRecord), id: d.id }))
        );
      } catch {
        toast.error('Không thể tải dữ liệu báo cáo');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const campusMap = useMemo(() => new Map(campuses.map((c) => [c.id, c])), [campuses]);
  const deptMap = useMemo(() => new Map(departments.map((d) => [d.id, d])), [departments]);
  const roomMap = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);

  const reportData = useMemo(() => {
    const baseAssets = assets.filter((a) => !filterCampus || a.campusId === filterCampus);
    const now = Date.now();
    const in90Days = now + 90 * 24 * 60 * 60 * 1000;

    if (reportType === 'assignment_history') {
      return {
        columns: [
          { header: 'Mã TS', key: 'assetCode', width: 16 },
          { header: 'Tên thiết bị', key: 'assetName', width: 26 },
          { header: 'Người nhận', key: 'employeeName', width: 22 },
          { header: 'Cơ sở', key: 'campus', width: 14 },
          { header: 'Ngày giao', key: 'assignedDate', width: 14 },
          { header: 'Ngày thu hồi', key: 'returnedDate', width: 14 },
          { header: 'Trạng thái', key: 'status', width: 16 },
        ],
        rows: assignments
          .filter((asg) => !filterCampus || asg.campusId === filterCampus)
          .map((asg) => ({
            assetCode: asg.assetCode || asg.assetId,
            assetName: asg.assetName || '',
            employeeName: asg.employeeName || '',
            campus: campusMap.get(asg.campusId)?.code || asg.campusId,
            assignedDate: formatDate(asg.assignedDate),
            returnedDate: formatDate(asg.returnedDate),
            status: asg.assignmentStatus,
          })),
      };
    }

    if (reportType === 'maintenance_history') {
      return {
        columns: [
          { header: 'Mã phiếu', key: 'ticketCode', width: 14 },
          { header: 'Mã TS', key: 'assetCode', width: 16 },
          { header: 'Sự cố', key: 'issueTitle', width: 28 },
          { header: 'Cơ sở', key: 'campus', width: 12 },
          { header: 'Trạng thái', key: 'status', width: 16 },
          { header: 'Chi phí', key: 'cost', width: 16 },
          { header: 'Ngày báo', key: 'reportedAt', width: 14 },
        ],
        rows: tickets
          .filter((t) => !filterCampus || t.campusId === filterCampus)
          .map((t) => ({
            ticketCode: t.ticketCode,
            assetCode: t.assetCode || '',
            issueTitle: t.issueTitle,
            campus: campusMap.get(t.campusId)?.code || t.campusId,
            status: TICKET_STATUS_LABELS[t.ticketStatus],
            cost: formatVND(t.cost),
            reportedAt: formatDate(t.reportedAt),
          })),
      };
    }

    if (reportType === 'inventory_report') {
      return {
        columns: [
          { header: 'Đợt kiểm kê', key: 'sessionId', width: 18 },
          { header: 'Mã TS', key: 'assetCode', width: 16 },
          { header: 'Tên thiết bị', key: 'assetName', width: 26 },
          { header: 'Kết quả', key: 'status', width: 18 },
          { header: 'Người kiểm', key: 'scannedBy', width: 20 },
        ],
        rows: invRecords
          .filter((r) => !filterCampus || r.campusId === filterCampus)
          .map((r) => ({
            sessionId: r.sessionId,
            assetCode: r.assetCode || '',
            assetName: r.assetName || '',
            status: INVENTORY_RECORD_STATUS_LABELS[r.inventoryStatus],
            scannedBy: r.scannedBy || '—',
          })),
      };
    }

    let list = baseAssets;
    if (reportType === 'unassigned') list = baseAssets.filter((a) => !a.employeeId);
    if (reportType === 'repairing') list = baseAssets.filter((a) => a.assetStatus === 'Repairing');
    if (reportType === 'broken') list = baseAssets.filter((a) => a.assetStatus === 'Broken');
    if (reportType === 'by_employee') list = baseAssets.filter((a) => Boolean(a.employeeId));
    if (reportType === 'expiring_warranty') {
      list = baseAssets.filter((a) => {
        if (!a.warrantyEnd) return false;
        const ts = new Date(a.warrantyEnd).getTime();
        return ts >= now && ts <= in90Days;
      });
    }

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      list = list.filter((a) =>
        [a.assetCode, a.assetName, a.serialNumber, a.employeeName]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q)
      );
    }

    return {
      columns: [
        { header: 'Mã tài sản', key: 'assetCode', width: 16 },
        { header: 'Tên thiết bị', key: 'assetName', width: 26 },
        { header: 'Loại', key: 'assetType', width: 18 },
        { header: 'Cơ sở', key: 'campus', width: 12 },
        { header: 'Phòng ban', key: 'department', width: 20 },
        { header: 'Phòng', key: 'room', width: 14 },
        { header: 'Người sử dụng', key: 'employeeName', width: 20 },
        { header: 'Trạng thái', key: 'status', width: 15 },
        { header: 'Tình trạng', key: 'condition', width: 14 },
        { header: 'Ngày mua', key: 'purchaseDate', width: 14 },
        { header: 'Nguyên giá', key: 'price', width: 16 },
        { header: 'Hết bảo hành', key: 'warrantyEnd', width: 14 },
      ],
      rows: list.map((a) => ({
        assetCode: a.assetCode,
        assetName: a.assetName,
        assetType: ASSET_TYPE_LABELS[a.assetType],
        campus: campusMap.get(a.campusId)?.code || a.campusId,
        department: a.departmentId ? deptMap.get(a.departmentId)?.name || '' : '',
        room: a.roomId ? roomMap.get(a.roomId)?.code || '' : '',
        employeeName: a.employeeName || 'Chưa giao',
        status: ASSET_STATUS_LABELS[a.assetStatus],
        condition: CONDITION_STATUS_LABELS[a.conditionStatus],
        purchaseDate: formatDate(a.purchaseDate),
        price: formatVND(a.purchasePrice),
        warrantyEnd: formatDate(a.warrantyEnd),
      })),
    };
  }, [
    reportType,
    assets,
    assignments,
    tickets,
    invRecords,
    filterCampus,
    searchTerm,
    campusMap,
    deptMap,
    roomMap,
  ]);

  const handleExportExcel = async () => {
    const label = REPORT_OPTIONS.find((r) => r.value === reportType)?.label || 'BaoCao';
    await exportToExcel(
      `NSG_BaoCao_${reportType}_${new Date().toISOString().slice(0, 10)}`,
      label.slice(0, 30),
      reportData.columns,
      reportData.rows as Record<string, unknown>[]
    );
    toast.success('Đã xuất báo cáo Excel');
  };

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#10243A]">Báo cáo &amp; Thống kê</h1>
          <p className="text-xs text-slate-500">
            16 mẫu báo cáo quản trị tài sản CNTT theo cơ sở, phòng ban, bảo trì, kiểm kê và mua sắm
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            In báo cáo
          </Button>
          <Button onClick={handleExportExcel} disabled={reportData.rows.length === 0}>
            <Download className="h-4 w-4" />
            Xuất Excel
          </Button>
        </div>
      </div>

      <div className="no-print grid gap-3 rounded-lg border border-[#E5E7EB] bg-white p-3 sm:grid-cols-3">
        <Select
          value={reportType}
          onChange={(e) => setReportType(e.target.value as ReportType)}
        >
          {REPORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </Select>
        <Select value={filterCampus} onChange={(e) => setFilterCampus(e.target.value)}>
          <option value="">Toàn trường (Tất cả cơ sở)</option>
          {campuses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} - {c.name}
            </option>
          ))}
        </Select>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Lọc nhanh trong báo cáo..."
            className="pl-8"
          />
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={8} />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>
              {REPORT_OPTIONS.find((r) => r.value === reportType)?.label} ({reportData.rows.length}{' '}
              bản ghi)
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#E5E7EB] bg-slate-50 text-slate-600">
                  <tr>
                    {reportData.columns.map((col) => (
                      <th key={col.key} className="px-4 py-2.5 font-semibold whitespace-nowrap">
                        {col.header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {reportData.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={reportData.columns.length}
                        className="px-4 py-8 text-center text-slate-500"
                      >
                        Không có dữ liệu phù hợp với điều kiện lọc.
                      </td>
                    </tr>
                  ) : (
                    reportData.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        {reportData.columns.map((col) => (
                          <td key={col.key} className="px-4 py-2.5 whitespace-nowrap">
                            {String((row as Record<string, unknown>)[col.key] ?? '—')}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
