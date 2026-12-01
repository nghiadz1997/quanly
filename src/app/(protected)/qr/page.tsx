'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { collection, getDocs, orderBy, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import { Asset, Campus, Department } from '@/types';
import { ASSET_TYPE_LABELS } from '@/lib/constants';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Printer, Download, Search, CheckSquare, Square, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';

export default function QrManagementPage() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [qrImages, setQrImages] = useState<Record<string, string>>({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const [filterCampus, setFilterCampus] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const [aSnap, cSnap, dSnap] = await Promise.all([
          getDocs(query(collection(db, 'assets'), where('isArchived', '==', false))),
          getDocs(query(collection(db, 'campuses'), orderBy('code', 'asc'))),
          getDocs(collection(db, 'departments')),
        ]);
        const list = aSnap.docs
          .map((d) => ({ ...(d.data() as Asset), id: d.id }))
          .sort((a, b) => a.assetCode.localeCompare(b.assetCode));
        setAssets(list);
        setCampuses(cSnap.docs.map((c) => ({ ...(c.data() as Campus), id: c.id })));
        setDepartments(dSnap.docs.map((d) => ({ ...(d.data() as Department), id: d.id })));

        // Generate QR DataURLs for visible assets
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        const map: Record<string, string> = {};
        await Promise.all(
          list.map(async (a) => {
            map[a.id] = await QRCode.toDataURL(`${origin}/asset/${a.id}`, {
              width: 180,
              margin: 1,
            });
          })
        );
        setQrImages(map);
      } catch {
        toast.error('Không thể tải dữ liệu QR Code');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const campusMap = useMemo(() => new Map(campuses.map((c) => [c.id, c])), [campuses]);
  const deptMap = useMemo(() => new Map(departments.map((d) => [d.id, d])), [departments]);

  const filtered = useMemo(() => {
    return assets.filter((a) => {
      if (filterCampus && a.campusId !== filterCampus) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        if (
          !a.assetCode.toLowerCase().includes(q) &&
          !a.assetName.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [assets, filterCampus, searchTerm]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllFiltered = () => {
    if (selectedIds.size === filtered.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((a) => a.id)));
    }
  };

  const handlePrint = () => {
    if (selectedIds.size === 0) {
      toast.info('Đang in toàn bộ danh sách đang lọc...');
    }
    window.print();
  };

  const labelsToPrint =
    selectedIds.size > 0 ? filtered.filter((a) => selectedIds.has(a.id)) : filtered;

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#10243A]">Quản lý &amp; In tem QR Code</h1>
          <p className="text-xs text-slate-500">
            Mỗi tài sản có 1 mã QR định danh duy nhất (/asset/[id]) — Hỗ trợ in tem hàng loạt trên giấy A4
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={selectAllFiltered}>
            {selectedIds.size === filtered.length && filtered.length > 0 ? (
              <>
                <CheckSquare className="h-4 w-4" />
                Bỏ chọn ({selectedIds.size})
              </>
            ) : (
              <>
                <Square className="h-4 w-4" />
                Chọn tất cả ({filtered.length})
              </>
            )}
          </Button>
          <Button onClick={handlePrint} disabled={labelsToPrint.length === 0}>
            <Printer className="h-4 w-4" />
            In tem QR ({labelsToPrint.length})
          </Button>
        </div>
      </div>

      <div className="no-print flex flex-wrap items-center gap-3 rounded-lg border border-[#E5E7EB] bg-white p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo mã tài sản hoặc tên thiết bị..."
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

      {loading ? (
        <TableSkeleton rows={6} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 print:gap-2">
          {labelsToPrint.map((asset) => {
            const isSelected = selectedIds.has(asset.id);
            const campus = campusMap.get(asset.campusId);
            const dept = asset.departmentId ? deptMap.get(asset.departmentId) : null;

            return (
              <div
                key={asset.id}
                className={`rounded-lg border bg-white p-3 transition-colors print:break-inside-avoid print:border-slate-400 ${
                  isSelected ? 'border-[#0145C9] ring-1 ring-[#0145C9]' : 'border-[#E5E7EB]'
                }`}
              >
                {/* Printable Label Layout */}
                <div className="flex items-center gap-3">
                  <div className="shrink-0">
                    {qrImages[asset.id] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={qrImages[asset.id]}
                        alt={asset.assetCode}
                        className="h-24 w-24 rounded border border-slate-200 p-1"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/nsg-logo.png"
                        alt="NSG"
                        className="h-5 w-5 rounded-full object-contain"
                      />
                      <span className="truncate text-xs font-bold text-[#0145C9]">
                        {asset.assetCode}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs font-semibold text-[#10243A]">
                      {asset.assetName}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      {ASSET_TYPE_LABELS[asset.assetType]}
                    </p>
                    <p className="truncate text-[11px] text-slate-600">
                      {campus?.code || asset.campusId}
                      {dept ? ` • ${dept.name}` : ''}
                    </p>
                  </div>
                </div>

                {/* Screen-only actions */}
                <div className="no-print mt-3 flex items-center justify-between border-t border-[#E5E7EB] pt-2">
                  <button
                    type="button"
                    onClick={() => toggleSelect(asset.id)}
                    className="text-xs font-medium text-slate-600 hover:text-[#0145C9] cursor-pointer"
                  >
                    {isSelected ? 'Đã chọn in' : 'Chọn để in'}
                  </button>
                  <div className="flex items-center gap-1">
                    <a
                      href={qrImages[asset.id]}
                      download={`${asset.assetCode}.png`}
                      title="Tải ảnh QR"
                    >
                      <Button variant="ghost" size="icon">
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                    </a>
                    <Link href={`/asset/${asset.id}`} target="_blank" title="Mở trang QR">
                      <Button variant="ghost" size="icon">
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
