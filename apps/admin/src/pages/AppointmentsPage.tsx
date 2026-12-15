import React, { useMemo, useState } from 'react';
import { BookOpen } from 'lucide-react';
import {
  AppointmentsPage as SharedAppointmentsPage,
  type AppointmentsExtraTab,
} from '@famo/feature-appointments';
import { toPersianDigits } from '@famo/ui';
import { RemedialTabPanel } from '../components/RemedialTabPanel';
import type { ToastType, UserRole } from '../types';

interface AdminAppointmentsPageProps {
  showToast: (message: string, type?: ToastType) => void;
  userRole?: UserRole | null;
}

/**
 * Admin Appointments page:
 * - Sheet & List tabs come from `@famo/feature-appointments`
 * - Legacy Remedial tab stays admin-only via `RemedialTabPanel` (excluded from shared package)
 */
export const AppointmentsPage: React.FC<AdminAppointmentsPageProps> = ({
  showToast,
  userRole = null,
}) => {
  const [remedialClassCount, setRemedialClassCount] = useState<number>(0);

  const extraTabs = useMemo<AppointmentsExtraTab[]>(
    () => [
      {
        id: 'remedial',
        label: `رفع اشکال (${toPersianDigits(remedialClassCount)})`,
        icon: <BookOpen className="w-3.5 h-3.5" />,
        render: ({ items }) => (
          <RemedialTabPanel
            items={items}
            showToast={showToast}
            onClassCountChange={setRemedialClassCount}
          />
        ),
      },
    ],
    [remedialClassCount, showToast]
  );

  return (
    <SharedAppointmentsPage
      showToast={showToast}
      extraTabs={extraTabs}
      userRole={userRole}
    />
  );
};

export default AppointmentsPage;
