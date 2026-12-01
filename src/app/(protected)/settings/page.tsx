'use client';

import React, { useEffect, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import { useAuth } from '@/contexts/AuthContext';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { seedDevelopmentData } from '@/lib/firebase/seed';
import { ASSET_PREFIX_DEFAULTS, ASSET_TYPE_LABELS } from '@/lib/constants';
import { AssetType, SystemSettings } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Save, Database, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';

export default function SettingsPage() {
  const { userProfile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [schoolName, setSchoolName] = useState('Trường Cao đẳng Bách khoa Nam Sài Gòn');
  const [unitName, setUnitName] = useState('Phòng Quản trị Thiết bị & Cơ sở vật chất');
  const [primaryColor, setPrimaryColor] = useState('#0145C9');
  const [qrBaseUrl, setQrBaseUrl] = useState('');
  const [prefixes, setPrefixes] = useState<Record<AssetType, string>>(ASSET_PREFIX_DEFAULTS);

  const isDevMode = process.env.NODE_ENV !== 'production';

  useEffect(() => {
    setQrBaseUrl(window.location.origin);
    async function load() {
      try {
        const snap = await getDoc(doc(db, 'settings', 'system'));
        if (snap.exists()) {
          const data = snap.data() as SystemSettings;
          if (data.schoolName) setSchoolName(data.schoolName);
          if (data.unitName) setUnitName(data.unitName);
          if (data.primaryColor) setPrimaryColor(data.primaryColor);
          if (data.qrBaseUrl) setQrBaseUrl(data.qrBaseUrl);
          if (data.assetPrefixes) setPrefixes({ ...ASSET_PREFIX_DEFAULTS, ...data.assetPrefixes });
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await setDoc(
        doc(db, 'settings', 'system'),
        {
          id: 'system',
          schoolName: schoolName.trim(),
          unitName: unitName.trim(),
          primaryColor: primaryColor.trim(),
          qrBaseUrl: qrBaseUrl.trim(),
          assetPrefixes: prefixes,
          defaultAssetStatus: 'Spare',
          printLabelSettings: {
            showLogo: true,
            showDepartment: true,
            labelWidthMm: 70,
            labelHeightMm: 40,
          },
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      toast.success('Đã lưu cấu hình hệ thống');
    } catch {
      toast.error('Lỗi khi lưu cấu hình');
    } finally {
      setSaving(false);
    }
  };

  const handleSeed = async () => {
    if (!isDevMode) return;
    setSeeding(true);
    try {
      await seedDevelopmentData(userProfile?.uid || 'dev');
      toast.success('Đã khởi tạo dữ liệu mẫu cho môi trường Development');
    } catch (err) {
      toast.error((err as Error).message || 'Không thể seed dữ liệu');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <ProtectedRoute allowedRoles={['super_admin', 'admin']}>
      {loading ? (
        <TableSkeleton rows={6} />
      ) : (
        <div className="space-y-5">
          <div>
            <h1 className="text-lg font-bold text-[#10243A]">Cấu hình hệ thống</h1>
            <p className="text-xs text-slate-500">
              Thiết lập thông tin đơn vị, tiền tố mã tài sản tự động và cấu hình QR Code
            </p>
          </div>

          <form onSubmit={handleSave} className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle>Thông tin tổ chức</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Tên trường</label>
                  <Input
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Đơn vị quản trị</label>
                  <Input
                    value={unitName}
                    onChange={(e) => setUnitName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">URL gốc cho QR Code</label>
                  <Input
                    value={qrBaseUrl}
                    onChange={(e) => setQrBaseUrl(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Màu chủ đạo</label>
                  <Input
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Tiền tố cấp mã tài sản tự động</CardTitle>
                <CardDescription>
                  Hệ thống sử dụng Firestore Transaction để cấp mã duy nhất theo tiền tố
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {(Object.keys(ASSET_TYPE_LABELS) as AssetType[]).map((type) => (
                  <div key={type}>
                    <label className="mb-1 block text-xs font-medium">
                      {ASSET_TYPE_LABELS[type]}
                    </label>
                    <Input
                      value={prefixes[type]}
                      onChange={(e) =>
                        setPrefixes((prev) => ({ ...prev, [type]: e.target.value.toUpperCase() }))
                      }
                    />
                  </div>
                ))}
              </CardContent>
            </Card>

            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? 'Đang lưu...' : 'Lưu cấu hình'}
              </Button>
            </div>
          </form>

          {isDevMode && (
            <Card className="border-amber-300 bg-amber-50/40">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-amber-900">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  Dữ liệu mẫu (Chỉ khả dụng ở môi trường Development)
                </CardTitle>
                <CardDescription>
                  Tạo nhanh 7 cơ sở (CS01–CS07), phòng ban, phòng học, nhân sự và 8 thiết bị mẫu để kiểm thử.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button variant="outline" onClick={handleSeed} disabled={seeding}>
                  <Database className="h-4 w-4" />
                  {seeding ? 'Đang khởi tạo...' : 'Khởi tạo dữ liệu mẫu (Dev Only)'}
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </ProtectedRoute>
  );
}
