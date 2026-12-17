import React, { useEffect, useMemo } from 'react';
import {
  AppointmentsPage as SharedAppointmentsPage,
  type AppointmentsExtraTab,
} from '@famo/feature-appointments';
import type { ToastType, UserRole } from '../types';

interface AdminAppointmentsPageProps {
  showToast: (message: string, type?: ToastType) => void;
  userRole?: UserRole | null;
}

/**
 * Admin Appointments page:
 * - Sheet & List tabs come from `@famo/feature-appointments`
 * - Legacy Remedial tab removed from UI (component kept in package for potential future use)
 */
export const AppointmentsPage: React.FC<AdminAppointmentsPageProps> = ({
  showToast,
  userRole = null,
}) => {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const subtab = params.get('subtab');
    if (subtab === 'remedial') {
      params.delete('subtab');
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  }, []);

  const extraTabs = useMemo<AppointmentsExtraTab[]>(() => [], []);

  return (
    <SharedAppointmentsPage
      showToast={showToast}
      extraTabs={extraTabs}
      userRole={userRole}
    />
  );
};

export default AppointmentsPage;
