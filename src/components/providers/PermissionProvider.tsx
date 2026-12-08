'use client';

import React, { createContext, useContext } from 'react';
import { HRM_ADMIN_PERMISSIONS } from '@/lib/permissions';

interface PermissionsContextValue {
  permissions: string[];
}

const PermissionsContext = createContext<PermissionsContextValue | null>(null);

export function PermissionsProvider({
  permissions,
  children,
}: {
  permissions: string[];
  children: React.ReactNode;
}) {
  return (
    <PermissionsContext.Provider value={{ permissions }}>
      {children}
    </PermissionsContext.Provider>
  );
}

/**
 * Reads live granted permissions from the nearest PermissionsProvider.
 * When rendered outside a provider (isolated unit tests without PermissionsProvider),
 * falls back cleanly using roleCode or full HRM admin permissions.
 */
export function usePermissions(roleCode?: string | null) {
  const ctx = useContext(PermissionsContext);

  const resolvedPermissions: string[] = ctx
    ? ctx.permissions
    : roleCode === undefined || roleCode?.toUpperCase() === 'ADMIN'
      ? [...HRM_ADMIN_PERMISSIONS]
      : [];

  return {
    permissions: resolvedPermissions,
    hasProvider: ctx !== null,
    hasPermission: (code: string) => resolvedPermissions.includes(code),
    hasAnyPermission: (codes: readonly string[]) =>
      codes.some((code) => resolvedPermissions.includes(code)),
  };
}
