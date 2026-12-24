import React from 'react';
import { ImpersonationBanner as SharedImpersonationBanner, type ToastType } from '@famo/ui';
import API from '../lib/api';

interface ImpersonationBannerProps {
  meta?: {
    targetId: number;
    targetRole: string;
    panel: string;
    expiresIn?: number;
    expiresAt?: number;
    targetName?: string | null;
  } | null;
  tokenExp?: number | null;
  onExit: () => Promise<void>;
  onExpired?: () => void;
  showToast: (message: string, type: ToastType) => void;
}

export const ImpersonationBanner: React.FC<ImpersonationBannerProps> = ({
  meta = null,
  tokenExp = null,
  onExit,
  onExpired,
  showToast,
}) => {
  const effectiveMeta = meta ?? API.getImpersonationMeta();
  if (!effectiveMeta) return null;

  const handleExit = async () => {
    try {
      await onExit();
    } catch {
      showToast('خطا در خروج از ورود موقت', 'error');
    }
  };

  const handleExpired = () => {
    if (onExpired) {
      onExpired();
      return;
    }
    showToast('مهلت ورود موقت به پایان رسید', 'error');
    API.clearImpersonationToken();
    window.location.reload();
  };

  return (
    <SharedImpersonationBanner
      meta={effectiveMeta}
      tokenExp={tokenExp}
      onExit={handleExit}
      onExpired={handleExpired}
    />
  );
};
