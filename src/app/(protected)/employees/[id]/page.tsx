'use client';

import React, { useEffect, useState, use, Suspense } from 'react';
import Link from 'next/link';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import { Asset, AssetAssignment, Campus, Department, Employee } from '@/types';
import { ASSET_STATUS_LABELS, ASSET_TYPE_LABELS } from '@/lib/constants';
import { formatDate } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TableSkeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Mail, Phone, Building2, Network, Monitor } from 'lucide-react';

function EmployeeDetailInner({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [campus, setCampus] = useState<Campus | null>(null);
  const [department, setDepartment] = useState<Department | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [assignments, setAssignments] = useState<AssetAssignment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const empSnap = await getDoc(doc(db, 'employees', id));
        if (!empSnap.exists()) {
          setEmployee(null);
          return;
        }
        const empData = { ...(empSnap.data() as Employee), id: empSnap.id };
        setEmployee(empData);

        const [cSnap, dSnap, aSnap, asgSnap] = await Promise.all([
          empData.campusId ? getDoc(doc(db, 'campuses', empData.campusId)) : null,
          empData.departmentId ? getDoc(doc(db, 'departments', empData.departmentId)) : null,
          getDocs(
            query(
              collection(db, 'assets'),
              where('employeeId', '==', id),
              where('isArchived', '==', false)
            )
          ),
          getDocs(query(collection(db, 'asset_assignments'), where('employeeId', '==', id))),
        ]);

        if (cSnap?.exists()) setCampus({ ...(cSnap.data() as Campus), id: cSnap.id });
        if (dSnap?.exists()) setDepartment({ ...(dSnap.data() as Department), id: dSnap.id });
        setAssets(aSnap.docs.map((d) => ({ ...(d.data() as Asset), id: d.id })));
        setAssignments(
          asgSnap.docs.map((d) => ({ ...(d.data() as AssetAssignment), id: d.id }))
        );
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  if (loading) return <TableSkeleton rows={6} />;

  if (!employee) {
    return (
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-8 text-center">
        <p className="text-sm font-medium text-slate-600">Không tìm thấy hồ sơ nhân sự.</p>
        <Link href="/employees">
          <Button variant="outline" className="mt-4">
            Quay lại danh sách
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/employees">
            <Button variant="outline" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-lg font-bold text-[#10243A]">{employee.fullName}</h1>
            <p className="text-xs text-slate-500">
              {employee.employeeCode} • {employee.title || 'Cán bộ / Nhân viên'}
            </p>
          </div>
        </div>
        <Badge variant="default">{assets.length} thiết bị đang sử dụng</Badge>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Thông tin nhân sự</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            <p className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-slate-400" />
              <span>Cơ sở: {campus ? `${campus.code} - ${campus.name}` : '—'}</span>
            </p>
            <p className="flex items-center gap-2">
              <Network className="h-4 w-4 text-slate-400" />
              <span>Phòng ban: {department?.name || '—'}</span>
            </p>
            <p className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-slate-400" />
              <span>Email: {employee.email || '—'}</span>
            </p>
            <p className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-slate-400" />
              <span>Điện thoại: {employee.phone || '—'}</span>
            </p>
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Danh sách thiết bị đang sử dụng ({assets.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {assets.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có thiết bị nào được bàn giao.</p>
            ) : (
              <div className="divide-y divide-[#E5E7EB]">
                {assets.map((a) => (
                  <div key={a.id} className="flex items-center justify-between py-2.5">
                    <div className="flex items-center gap-2.5">
                      <Monitor className="h-4 w-4 text-[#0145C9]" />
                      <div>
                        <Link
                          href={`/assets/${a.id}`}
                          className="text-xs font-semibold text-[#0145C9] hover:underline"
                        >
                          {a.assetCode} — {a.assetName}
                        </Link>
                        <p className="text-[11px] text-slate-500">
                          {ASSET_TYPE_LABELS[a.assetType]} • SN: {a.serialNumber || '—'}
                        </p>
                      </div>
                    </div>
                    <Badge variant="neutral">{ASSET_STATUS_LABELS[a.assetStatus]}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Lịch sử bàn giao ({assignments.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {assignments.length === 0 ? (
            <p className="text-xs text-slate-500">Chưa có lịch sử bàn giao.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E7EB] text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">Thiết bị</th>
                    <th className="py-2 pr-4">Ngày bàn giao</th>
                    <th className="py-2 pr-4">Ngày thu hồi</th>
                    <th className="py-2 pr-4">Trạng thái</th>
                    <th className="py-2">Lý do / Ghi chú</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {assignments.map((asg) => (
                    <tr key={asg.id}>
                      <td className="py-2.5 pr-4 font-medium">
                        <Link href={`/assets/${asg.assetId}`} className="text-[#0145C9] hover:underline">
                          {asg.assetCode || asg.assetId} {asg.assetName ? `- ${asg.assetName}` : ''}
                        </Link>
                      </td>
                      <td className="py-2.5 pr-4">{formatDate(asg.assignedDate)}</td>
                      <td className="py-2.5 pr-4">{formatDate(asg.returnedDate)}</td>
                      <td className="py-2.5 pr-4">
                        <Badge variant={asg.assignmentStatus === 'Active' ? 'success' : 'neutral'}>
                          {asg.assignmentStatus === 'Active'
                            ? 'Đang giữ'
                            : asg.assignmentStatus === 'Returned'
                            ? 'Đã thu hồi'
                            : 'Đã chuyển giao'}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-slate-600">{asg.reason || asg.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function EmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<TableSkeleton rows={6} />}>
      <EmployeeDetailInner params={params} />
    </Suspense>
  );
}
