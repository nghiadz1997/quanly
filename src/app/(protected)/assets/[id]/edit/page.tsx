'use client';

import React, { useEffect, useState, use, Suspense } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import { Asset } from '@/types';
import { AssetForm } from '@/components/assets/AssetForm';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { TableSkeleton } from '@/components/ui/skeleton';

function EditAssetInner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [asset, setAsset] = useState<Asset | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const snap = await getDoc(doc(db, 'assets', id));
        if (snap.exists()) {
          setAsset({ ...(snap.data() as Asset), id: snap.id });
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  return (
    <ProtectedRoute allowedRoles={['super_admin', 'admin', 'it_staff', 'campus_manager']}>
      {loading ? (
        <TableSkeleton rows={8} />
      ) : asset ? (
        <AssetForm initialData={asset} isEdit />
      ) : (
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-8 text-center text-sm text-slate-500">
          Không tìm thấy tài sản.
        </div>
      )}
    </ProtectedRoute>
  );
}

export default function EditAssetPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<TableSkeleton rows={8} />}>
      <EditAssetInner params={params} />
    </Suspense>
  );
}
