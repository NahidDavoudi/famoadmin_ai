function getApiOrigin(): string {
  if (typeof window !== 'undefined') {
    const winEnv = (window as unknown as { FAMO_ENV?: Record<string, string> }).FAMO_ENV || {};
    const apiBase = (winEnv.API_BASE || '').trim();
    if (apiBase.startsWith('http://') || apiBase.startsWith('https://')) {
      return apiBase.replace(/\/api\/v1\/?$/, '').replace(/\/+$/, '');
    }
    if (apiBase.startsWith('/')) {
      return window.location.origin;
    }
    if (window.location.hostname === 'famo.localhost' || window.location.hostname.endsWith('.famo.localhost')) {
      return 'https://api.famo.localhost';
    }
  }
  return 'https://api.famoacademy.ir';
}

/**
 * Resolves an instructor or supporter image URL (DataURL, absolute URL, or relative backend path).
 */
export function resolveEntityImageUrl(rawUrl?: string | null): string | null {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed || trimmed === '-' || trimmed === 'null' || trimmed === 'undefined') {
    return null;
  }
  if (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  const apiOrigin = getApiOrigin();
  if (trimmed.startsWith('/')) {
    return `${apiOrigin}${trimmed}`;
  }
  return `${apiOrigin}/${trimmed}`;
}

/**
 * Converts an uploaded image File into a resized, compressed DataURL (max 320x320 JPEG/WebP)
 * so it can be previewed immediately, sent in JSON/FormData payloads, and persisted reliably.
 */
export function fileToAvatarDataUrl(file: File, maxDimension = 320): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('فایل انتخاب‌شده باید تصویر (JPG، PNG یا WebP) باشد'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('حجم تصویر نباید بیشتر از ۱۰ مگابایت باشد'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('خطا در خواندن فایل تصویر'));
    reader.onload = () => {
      const result = String(reader.result || '');
      if (typeof document === 'undefined' || typeof Image === 'undefined') {
        resolve(result);
        return;
      }

      const img = new Image();
      img.onerror = () => resolve(result);
      img.onload = () => {
        try {
          let { width, height } = img;
          if (width > maxDimension || height > maxDimension) {
            if (width >= height) {
              height = Math.round((height * maxDimension) / width);
              width = maxDimension;
            } else {
              width = Math.round((width * maxDimension) / height);
              height = maxDimension;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(result);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', 0.85);
          resolve(compressed || result);
        } catch {
          resolve(result);
        }
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export const SUPPORTER_AVATARS_STORAGE_KEY = 'famo_supporter_avatars_v1';
export const SUPPORTER_DESCRIPTIONS_STORAGE_KEY = 'famo_supporter_descriptions_v1';

export function getAllLocalSupporterAvatars(): Record<string, string> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(SUPPORTER_AVATARS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function saveLocalSupporterAvatar(id: string | number, avatar: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const map = getAllLocalSupporterAvatars();
    map[String(id)] = avatar;
    localStorage.setItem(SUPPORTER_AVATARS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota
  }
}

export function removeLocalSupporterAvatar(id: string | number): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const map = getAllLocalSupporterAvatars();
    delete map[String(id)];
    localStorage.setItem(SUPPORTER_AVATARS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

export function getAllLocalSupporterDescriptions(): Record<string, string> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(SUPPORTER_DESCRIPTIONS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function saveLocalSupporterDescription(id: string | number, desc: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const map = getAllLocalSupporterDescriptions();
    map[String(id)] = desc;
    localStorage.setItem(SUPPORTER_DESCRIPTIONS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota
  }
}

export function removeLocalSupporterDescription(id: string | number): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const map = getAllLocalSupporterDescriptions();
    delete map[String(id)];
    localStorage.setItem(SUPPORTER_DESCRIPTIONS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore
  }
}
