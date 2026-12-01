'use client';

import React from 'react';
import { AssetForm } from '@/components/assets/AssetForm';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';

export default function NewAssetPage() {
  return (
    <ProtectedRoute allowedRoles={['super_admin', 'admin', 'it_staff', 'campus_manager']}>
      <AssetForm />
    </ProtectedRoute>
  );
}
