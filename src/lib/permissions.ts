export const HRM_PERMISSIONS = [
  'attendance:view-all',
  'attendance:edit',
  'attendance:audit-log',
  'shifts:manage',
  'leave:apply',
  'leave:approve',
  'leave:manage-balances',
  'leave:manage-types',
  'leave:audit-log',
] as const;

export type HrmPermissionCode = (typeof HRM_PERMISSIONS)[number];

export const HRM_ADMIN_PERMISSIONS: readonly HrmPermissionCode[] = [
  'attendance:view-all',
  'attendance:edit',
  'attendance:audit-log',
  'shifts:manage',
  'leave:approve',
  'leave:manage-balances',
  'leave:manage-types',
  'leave:audit-log',
];
