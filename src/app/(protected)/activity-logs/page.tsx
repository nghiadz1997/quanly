'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import { ActivityLog } from '@/types';
import { formatDateTime } from '@/lib/utils';
import { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/data-table';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Search, History } from 'lucide-react';
import { toast } from 'sonner';

export default function ActivityLogsPage() {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterModule, setFilterModule] = useState('');

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const snap = await getDocs(
          query(collection(db, 'activity_logs'), orderBy('timestamp', 'desc'), limit(200))
        );
        setLogs(snap.docs.map((d) => ({ ...(d.data() as ActivityLog), id: d.id })));
      } catch {
        toast.error('Không thể tải nhật ký hoạt động');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const filtered = useMemo(() => {
    return logs.filter((l) => {
      if (filterModule && l.module !== filterModule) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        if (
          !l.description.toLowerCase().includes(q) &&
          !l.userName.toLowerCase().includes(q) &&
          !(l.targetName || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [logs, filterModule, searchTerm]);

  const columns: ColumnDef<ActivityLog>[] = [
    {
      accessorKey: 'timestamp',
      header: 'Thời gian',
      cell: ({ row }) => (
        <span className="text-xs whitespace-nowrap">{formatDateTime(row.original.timestamp)}</span>
      ),
    },
    {
      accessorKey: 'userName',
      header: 'Người thực hiện',
      cell: ({ row }) => <span className="font-medium text-xs">{row.original.userName}</span>,
    },
    {
      accessorKey: 'module',
      header: 'Phân hệ',
      cell: ({ row }) => <Badge variant="neutral">{row.original.module}</Badge>,
    },
    {
      accessorKey: 'action',
      header: 'Hành động',
      cell: ({ row }) => (
        <span className="font-mono text-[11px] font-semibold text-[#0145C9]">
          {row.original.action}
        </span>
      ),
    },
    {
      accessorKey: 'description',
      header: 'Chi tiết thao tác',
      cell: ({ row }) => <span className="text-xs">{row.original.description}</span>,
    },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold text-[#10243A] flex items-center gap-2">
          <History className="h-5 w-5 text-[#0145C9]" />
          Nhật ký hoạt động hệ thống (Audit Log)
        </h1>
        <p className="text-xs text-slate-500">
          Ghi nhận toàn bộ lịch sử thao tác bất biến (Không cho phép chỉnh sửa hoặc xóa)
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#E5E7EB] bg-white p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo người dùng, đối tượng, mô tả..."
            className="pl-8"
          />
        </div>
        <div className="w-48">
          <Select value={filterModule} onChange={(e) => setFilterModule(e.target.value)}>
            <option value="">Tất cả phân hệ</option>
            <option value="auth">Đăng nhập / Đăng xuất</option>
            <option value="assets">Tài sản CNTT</option>
            <option value="assignments">Bàn giao</option>
            <option value="maintenance">Bảo trì</option>
            <option value="inventory">Kiểm kê</option>
            <option value="campuses">Cơ sở</option>
            <option value="departments">Phòng ban</option>
            <option value="rooms">Phòng</option>
            <option value="employees">Nhân sự</option>
            <option value="users">Tài khoản</option>
          </Select>
        </div>
      </div>

      {loading ? <TableSkeleton /> : <DataTable columns={columns} data={filtered} pageSize={20} />}
    </div>
  );
}
