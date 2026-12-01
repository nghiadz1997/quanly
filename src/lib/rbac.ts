import { UserProfile, UserRole } from '@/types';

export function isSuperAdmin(user: UserProfile | null): boolean {
  return Boolean(user?.isActive && user.role === 'super_admin');
}

export function isAdminOrAbove(user: UserProfile | null): boolean {
  return Boolean(user?.isActive && (user.role === 'super_admin' || user.role === 'admin'));
}

export function canManageUsers(user: UserProfile | null): boolean {
  return isAdminOrAbove(user);
}

export function canManageSettings(user: UserProfile | null): boolean {
  return isAdminOrAbove(user);
}

export function canManageOrganization(user: UserProfile | null): boolean {
  return Boolean(
    user?.isActive &&
      (['super_admin', 'admin', 'campus_manager'] as UserRole[]).includes(user.role)
  );
}

export function canManageAssets(user: UserProfile | null): boolean {
  return Boolean(
    user?.isActive &&
      (['super_admin', 'admin', 'it_staff', 'campus_manager'] as UserRole[]).includes(user.role)
  );
}

export function canDeleteAssets(user: UserProfile | null): boolean {
  return Boolean(
    user?.isActive && (['super_admin', 'admin'] as UserRole[]).includes(user.role)
  );
}

export function canAssignAssets(user: UserProfile | null): boolean {
  return canManageAssets(user);
}

export function canManageMaintenance(user: UserProfile | null): boolean {
  return Boolean(
    user?.isActive &&
      (['super_admin', 'admin', 'it_staff', 'campus_manager'] as UserRole[]).includes(user.role)
  );
}

export function canManageInventory(user: UserProfile | null): boolean {
  return Boolean(
    user?.isActive &&
      (
        ['super_admin', 'admin', 'it_staff', 'campus_manager', 'inventory_staff'] as UserRole[]
      ).includes(user.role)
  );
}

export function hasCampusAccess(user: UserProfile | null, campusId?: string): boolean {
  if (!user?.isActive) return false;
  if (user.role === 'super_admin' || user.role === 'admin' || user.role === 'it_staff') {
    return true;
  }
  if (!campusId) return true;
  if (!user.campusIds || user.campusIds.length === 0) return true;
  return user.campusIds.includes(campusId);
}
