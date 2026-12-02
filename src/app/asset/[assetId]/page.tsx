'use client';

import React, { useEffect, useState, use, Suspense } from 'react';
import Link from 'next/link';
import { doc, getDoc, addDoc, collection, serverTimestamp } from 'firebase/firestore';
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
import { AlertTriangle, Archive, LogIn, ShieldCheck, Monitor, MapPin, User, Droplets, CheckCircle2, Send } from 'lucide-react';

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

  // Ink replacement request state
  const [isOutOfInk, setIsOutOfInk] = useState(false);
  const [requesterName, setRequesterName] = useState('');
  const [inkNote, setInkNote] = useState('');
  const [submittingInk, setSubmittingInk] = useState(false);
  const [inkSubmitted, setInkSubmitted] = useState(false);
  const [inkError, setInkError] = useState('');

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

  const handleInkRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!asset || !isOutOfInk) return;
    const isAssigned = Boolean(asset.employeeName?.trim());
    const finalRequesterName = isAssigned
      ? asset.employeeName!.trim()
      : requesterName.trim();

    if (!isAssigned && !finalRequesterName) {
      setInkError('Vui lòng nhập họ tên người báo vì thiết bị chưa được bàn giao.');
      return;
    }

    setSubmittingInk(true);
    setInkError('');
    try {
      await addDoc(collection(db, 'ink_requests'), {
        assetId: asset.id,
        assetName: asset.assetName,
        tonerModel: asset.tonerModel || '',
        campusId: asset.campusId || '',
        campusName: campus?.name || '',
        departmentName: department?.name || '',
        roomName: room?.name || '',
        requesterName: finalRequesterName,
        note: inkNote.trim(),
        status: 'Pending',
        createdAt: serverTimestamp(),
      });
      setInkSubmitted(true);
    } catch {
      setInkError('Không thể gửi yêu cầu. Vui lòng thử lại sau.');
    } finally {
      setSubmittingInk(false);
    }
  };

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
          {isAuthenticated && (
            <Link href={`/assets/${asset.id}`}>
              <Button size="sm">Mở quản trị</Button>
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
          {asset.images && asset.images.length > 0 && (
            <div className="mb-3 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={asset.images[0]}
                alt={asset.assetName}
                className="mx-auto max-h-56 w-full object-contain p-2"
              />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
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

          {(asset.assetType === 'Printer' || asset.tonerModel) && (
            <div className="mt-3 flex items-center justify-between rounded-md border border-blue-200 bg-blue-50 px-3 py-2">
              <div className="flex items-center gap-2">
                <Droplets className="h-4 w-4 text-[#0145C9]" />
                <span className="text-xs font-medium text-slate-700">Mã mực sử dụng:</span>
              </div>
              <span className="rounded bg-[#0145C9] px-2.5 py-0.5 text-xs font-bold text-white">
                {asset.tonerModel || 'Chưa cập nhật'}
              </span>
            </div>
          )}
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
              {campus ? campus.name : '—'}
            </span>
            <span className="text-slate-500">Đơn vị / Khoa:</span>
            <span>{department?.name || '—'}</span>
            <span className="text-slate-500">Phòng:</span>
            <span>{room ? room.name : '—'}</span>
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
            {asset.caseModel && (
              <>
                <span className="text-slate-500">Thùng case:</span>
                <span>{asset.caseModel}</span>
              </>
            )}
            {asset.motherboard && (
              <>
                <span className="text-slate-500">Mainboard:</span>
                <span>{asset.motherboard}</span>
              </>
            )}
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
                <span className="text-slate-500">Ổ cứng:</span>
                <span>{asset.storageCapacity}</span>
              </>
            )}
            {asset.gpu && (
              <>
                <span className="text-slate-500">Card màn hình:</span>
                <span>{asset.gpu}</span>
              </>
            )}
            {asset.monitorInfo && (
              <>
                <span className="text-slate-500">Màn hình:</span>
                <span>{asset.monitorInfo}</span>
              </>
            )}
            {asset.mouse && (
              <>
                <span className="text-slate-500">Chuột:</span>
                <span>{asset.mouse}</span>
              </>
            )}
            {asset.keyboard && (
              <>
                <span className="text-slate-500">Bàn phím:</span>
                <span>{asset.keyboard}</span>
              </>
            )}
            {asset.speaker && (
              <>
                <span className="text-slate-500">Loa:</span>
                <span>{asset.speaker}</span>
              </>
            )}
            {asset.webcam && (
              <>
                <span className="text-slate-500">Webcam:</span>
                <span>{asset.webcam}</span>
              </>
            )}
            {asset.ups && (
              <>
                <span className="text-slate-500">UPS:</span>
                <span>{asset.ups}</span>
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
            {(asset.assetType === 'Printer' || asset.assetType === 'Scanner') && asset.printerType && (
              <>
                <span className="text-slate-500">Loại máy in:</span>
                <span>{asset.printerType}</span>
              </>
            )}
            {(asset.assetType === 'Printer' || asset.assetType === 'Scanner') && asset.printerTechnology && (
              <>
                <span className="text-slate-500">Công nghệ in:</span>
                <span>{asset.printerTechnology}</span>
              </>
            )}
          </div>
        </div>

        {/* Ink Replacement Request Card for Printers */}
        {(asset.assetType === 'Printer' || Boolean(asset.tonerModel)) && (
          <div className="rounded-lg border border-[#E5E7EB] bg-white p-4 shadow-xs space-y-3 text-xs">
            <h2 className="font-semibold text-[#10243A] flex items-center gap-1.5">
              <Droplets className="h-4 w-4 text-[#0145C9]" />
              Báo hết mực / Yêu cầu thay mực
            </h2>

            {inkSubmitted ? (
              <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <p className="font-semibold">Đã gửi yêu cầu thay mực!</p>
                  <p className="mt-0.5 text-[11px]">
                    Thông báo đã được gửi tới bộ phận quản trị IT để xử lý sớm nhất.
                  </p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleInkRequest} className="space-y-3">
                <label className="flex cursor-pointer items-center gap-2.5 rounded-md border border-slate-200 bg-slate-50 p-2.5 hover:bg-slate-100">
                  <input
                    type="checkbox"
                    checked={isOutOfInk}
                    onChange={(e) => setIsOutOfInk(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#0145C9] focus:ring-[#0145C9]"
                  />
                  <span className="font-medium text-[#10243A]">
                    Máy in đã hết mực — Yêu cầu thay mực
                  </span>
                </label>

                {isOutOfInk && (
                  <div className="space-y-2.5 pt-1">
                    {asset.employeeName?.trim() ? (
                      <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600 space-y-1">
                        <p>
                          <span className="font-medium text-slate-700">Người sử dụng:</span>{' '}
                          {asset.employeeName}
                        </p>
                        {(department?.name || room?.name || campus?.name) && (
                          <p>
                            <span className="font-medium text-slate-700">Vị trí mặc định:</span>{' '}
                            {[room?.name, department?.name, campus?.name]
                              .filter(Boolean)
                              .join(' • ')}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Họ tên người báo <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={requesterName}
                          onChange={(e) => setRequesterName(e.target.value)}
                          placeholder="Nhập họ tên của bạn (bắt buộc)"
                          className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-[#0145C9] focus:outline-none"
                        />
                      </div>
                    )}
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">
                        Ghi chú thêm (không bắt buộc)
                      </label>
                      <input
                        type="text"
                        value={inkNote}
                        onChange={(e) => setInkNote(e.target.value)}
                        placeholder="Ví dụ: In bị mờ, cần thay gấp..."
                        className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-[#0145C9] focus:outline-none"
                      />
                    </div>
                    {inkError && <p className="text-[11px] text-red-600">{inkError}</p>}
                    <Button
                      type="submit"
                      size="sm"
                      disabled={submittingInk}
                      className="w-full"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {submittingInk ? 'Đang gửi...' : 'Gửi thông báo thay mực'}
                    </Button>
                  </div>
                )}
              </form>
            )}
          </div>
        )}

        {/* Authenticated-only sensitive information */}
        {isAuthenticated && (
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
