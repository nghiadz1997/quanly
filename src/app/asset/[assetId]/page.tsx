'use client';

import React, { useEffect, useState, use, Suspense } from 'react';
import Link from 'next/link';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Asset, Campus, Department, Room } from '@/types';
import {
  ASSET_STATUS_COLORS,
  ASSET_STATUS_LABELS,
  ASSET_TYPE_LABELS,
  CONDITION_STATUS_COLORS,
  CONDITION_STATUS_LABELS,
} from '@/lib/constants';
import { Button } from '@/components/ui/button';
import { AlertTriangle, Archive, LogIn, ShieldCheck, Monitor, MapPin, User } from 'lucide-react';

function PublicAssetLookupInner({
  params,
}: {
  params: Promise<{ assetId: string }>;
}) {
  const { assetId } = use(params);
  const { firebaseUser, userProfile } = useAuth();
  const isAuthenticated = Boolean(firebaseUser && userProfile?.isActive);

  const [asset, setAsset] = useState<Asset | null>(null);
  const [campus, setCampus] = useState<Campus | null>(null);
  const [department, setDepartment] = useState<Department | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const snap = await getDoc(doc(db, 'assets', assetId));
        if (!snap.exists()) {
          setNotFound(true);
          return;
        }
        const data = { ...(snap.data() as Asset), id: snap.id };
        setAsset(data);

        const [cSnap, dSnap, rSnap] = await Promise.all([
          data.campusId ? getDoc(doc(db, 'campuses', data.campusId)) : null,
          data.departmentId ? getDoc(doc(db, 'departments', data.departmentId)) : null,
          data.roomId ? getDoc(doc(db, 'rooms', data.roomId)) : null,
        ]);
        if (cSnap?.exists()) setCampus({ ...(cSnap.data() as Campus), id: cSnap.id });
        if (dSnap?.exists()) setDepartment({ ...(dSnap.data() as Department), id: dSnap.id });
        if (rSnap?.exists()) setRoom({ ...(rSnap.data() as Room), id: rSnap.id });
      } catch {
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [assetId]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FA] p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#0145C9] border-t-transparent" />
          <p className="text-xs font-medium text-slate-600">Đang tra cứu thiết bị...</p>
        </div>
      </div>
    );
  }

  if (notFound || !asset) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FA] p-4">
        <div className="w-full max-w-md rounded-lg border border-[#E5E7EB] bg-white p-6 text-center shadow-sm">
          <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-3 text-base font-bold text-[#10243A]">
            Tài sản không tồn tại
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Mã QR không khớp với bất kỳ thiết bị nào trong hệ thống NSG IT Asset Management.
          </p>
          <Link href="/login">
            <Button className="mt-4 w-full">Đăng nhập hệ thống</Button>
          </Link>
        </div>
      </div>
    );
  }

  const isRetiredOrArchived =
    asset.isArchived ||
    asset.assetStatus === 'Retired' ||
    asset.assetStatus === 'LiquidationPending';

  return (
    <div className="min-h-screen bg-[#F5F7FA] pb-10">
      {/* Mobile-first Header */}
      <header className="bg-[#10243A] px-4 py-3 text-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <div className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/nsg-logo.png"
              alt="NSG Logo"
              className="h-8 w-8 rounded-full bg-white p-0.5 object-contain"
            />
            <div>
              <p className="text-xs font-bold">NSG IT ASSET</p>
              <p className="text-[10px] text-slate-300">Tra cứu thiết bị qua QR</p>
            </div>
          </div>
          {isAuthenticated ? (
            <Link href={`/assets/${asset.id}`}>
              <Button size="sm">Mở quản trị</Button>
            </Link>
          ) : (
            <Link href="/login">
              <Button size="sm" variant="outline" className="border-white/20 bg-white/10 text-white hover:bg-white/20">
                <LogIn className="h-3.5 w-3.5" />
                Đăng nhập
              </Button>
            </Link>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 p-4">
        {isRetiredOrArchived && (
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800">
            <Archive className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">Thiết bị đã ngưng sử dụng / lưu trữ</p>
              <p>Thiết bị này hiện không còn trong trạng thái vận hành chính thức.</p>
            </div>
          </div>
        )}

        {/* Primary Asset Info Card */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4 shadow-xs">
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
          <h1 className="mt-2 text-lg font-bold text-[#10243A]">{asset.assetName}</h1>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
            <Monitor className="h-3.5 w-3.5" />
            {ASSET_TYPE_LABELS[asset.assetType]}
            {asset.manufacturer ? ` • ${asset.manufacturer}` : ''}
            {asset.model ? ` ${asset.model}` : ''}
          </p>
        </div>

        {/* Location & Employee */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4 shadow-xs space-y-2.5 text-xs">
          <h2 className="font-semibold text-[#10243A] flex items-center gap-1.5">
            <MapPin className="h-4 w-4 text-[#0145C9]" />
            Vị trí &amp; Người sử dụng
          </h2>
          <div className="grid grid-cols-2 gap-y-2">
            <span className="text-slate-500">Cơ sở:</span>
            <span className="font-medium">
              {campus ? `${campus.code} - ${campus.name}` : asset.campusId}
            </span>
            <span className="text-slate-500">Đơn vị / Khoa:</span>
            <span>{department?.name || '—'}</span>
            <span className="text-slate-500">Phòng:</span>
            <span>{room ? `${room.code} - ${room.name}` : '—'}</span>
            <span className="text-slate-500">Người sử dụng:</span>
            <span className="font-medium flex items-center gap-1">
              <User className="h-3.5 w-3.5 text-slate-400" />
              {asset.employeeName || 'Chưa bàn giao'}
            </span>
          </div>
        </div>

        {/* Basic Public Specifications */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4 shadow-xs space-y-2.5 text-xs">
          <h2 className="font-semibold text-[#10243A]">Thông số cơ bản</h2>
          <div className="grid grid-cols-2 gap-y-2">
            {asset.cpu && (
              <>
                <span className="text-slate-500">CPU:</span>
                <span>{asset.cpu}</span>
              </>
            )}
            {asset.ramCapacity && (
              <>
                <span className="text-slate-500">RAM:</span>
                <span>
                  {asset.ramCapacity} {asset.ramType || ''}
                </span>
              </>
            )}
            {asset.storageCapacity && (
              <>
                <span className="text-slate-500">Lưu trữ:</span>
                <span>{asset.storageCapacity}</span>
              </>
            )}
            {asset.sizeInch && (
              <>
                <span className="text-slate-500">Kích thước:</span>
                <span>
                  {asset.sizeInch}&quot; ({asset.resolution || '—'})
                </span>
              </>
            )}
            {asset.operatingSystem && (
              <>
                <span className="text-slate-500">Hệ điều hành:</span>
                <span>{asset.operatingSystem}</span>
              </>
            )}
          </div>
        </div>

        {/* Authenticated-only sensitive information */}
        {isAuthenticated ? (
          <div className="rounded-lg border border-emerald-200 bg-white p-4 shadow-xs space-y-2.5 text-xs">
            <h2 className="font-semibold text-emerald-800 flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4" />
              Thông tin kỹ thuật nội bộ (Đã xác thực)
            </h2>
            <div className="grid grid-cols-2 gap-y-2">
              <span className="text-slate-500">Serial Number:</span>
              <span className="font-mono">{asset.serialNumber || '—'}</span>
              <span className="text-slate-500">Hostname:</span>
              <span className="font-mono">{asset.hostname || '—'}</span>
              <span className="text-slate-500">Địa chỉ IP:</span>
              <span className="font-mono">{asset.ipAddress || '—'}</span>
              <span className="text-slate-500">MAC Address:</span>
              <span className="font-mono">{asset.macAddress || '—'}</span>
            </div>
            <div className="pt-2">
              <Link href={`/assets/${asset.id}`}>
                <Button className="w-full" size="sm">
                  Mở hồ sơ quản trị đầy đủ
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200 bg-slate-100/70 p-4 text-center text-xs text-slate-600">
            Thông tin nhạy cảm (Serial, IP, MAC, lịch sử bảo trì, giá mua) được ẩn với khách.
            <div className="mt-2">
              <Link href="/login" className="font-semibold text-[#0145C9] hover:underline">
                Đăng nhập bằng tài khoản cán bộ IT để xem đầy đủ
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function PublicAssetLookupPage({
  params,
}: {
  params: Promise<{ assetId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F5F7FA] p-4">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#0145C9] border-t-transparent" />
        </div>
      }
    >
      <PublicAssetLookupInner params={params} />
    </Suspense>
  );
}
