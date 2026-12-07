import { FileCheck2 } from 'lucide-react';
import { AdminRegularizationTable } from '@/components/admin/AdminRegularizationTable';

export default function AdminRegularizationsPage() {
  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-12">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <FileCheck2 className="w-6 h-6 text-amber-500 dark:text-[#ffd700]" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground font-serif">
              Regularization Approvals
            </h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1 font-serif">
            Review employee attendance regularization requests, adjust corrected punch times if needed, and approve or reject.
          </p>
        </div>
      </div>

      <AdminRegularizationTable />
    </div>
  );
}
