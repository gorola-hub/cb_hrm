import { auth } from '@/lib/auth';
import { AdminDashboard } from '@/components/admin/AdminDashboard';
import { EmployeeDashboard } from '@/components/attendance/EmployeeDashboard';
import { ALLOWED_ATTENDANCE_ROLES } from '@/lib/constants';
import {
  getUserPermissions,
  HRM_ADMIN_PERMISSIONS,
  HrmPermissionCode,
} from '@/service/permission.service';

export default async function DashboardPage() {
  const session = await auth();
  const roleCode = session?.user?.role?.code?.toUpperCase() ?? '';
  const isAdmin = roleCode === 'ADMIN';

  if (isAdmin) {
    return <AdminDashboard />;
  }

  const isAttendanceEmployee = ALLOWED_ATTENDANCE_ROLES.includes(
    roleCode as (typeof ALLOWED_ATTENDANCE_ROLES)[number]
  );

  if (!isAttendanceEmployee && session?.user?.id) {
    const permissions = await getUserPermissions(session.user.id);
    const hasAdminAccess = permissions.some((p) =>
      HRM_ADMIN_PERMISSIONS.includes(p as HrmPermissionCode)
    );
    if (hasAdminAccess) {
      return <AdminDashboard />;
    }
  }

  return <EmployeeDashboard />;
}
