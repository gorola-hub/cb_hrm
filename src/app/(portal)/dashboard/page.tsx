import { auth } from '@/lib/auth';
import { AdminDashboard } from '@/components/admin/AdminDashboard';
import { EmployeeDashboard } from '@/components/attendance/EmployeeDashboard';

export default async function DashboardPage() {
  const session = await auth();
  const isAdmin = session?.user?.role?.code === 'ADMIN';

  if (isAdmin) {
    return <AdminDashboard />;
  }

  return <EmployeeDashboard />;
}
