export const ONE_TIME_PASSWORD_WARNING = 'این رمز فقط یک بار نمایش داده می‌شود';

export const RESET_PASSWORD_MIN_LENGTH = 6;
export const RESET_PASSWORD_MAX_LENGTH = 100;

export type ResetPasswordMode = 'random' | 'custom';

export interface OneTimePasswordPayload {
  /** Transient plain-text password displayed once inside the modal, cleared on close. */
  password: string;
  /** Optional account login identifier (phone / username) displayed alongside the password. */
  username?: string | null;
  /** Human-readable recipient name (student, instructor, or internal manager name). */
  recipientName: string;
  /** Modal heading describing the completed action. */
  title: string;
  /** Optional subtitle for additional context. */
  subtitle?: string;
}

/**
 * Pure transient controller for one-time passwords.
 * Guarantees that secrets exist strictly in memory, never touch Web Storage,
 * and are wiped (`null`) immediately on `close()`.
 */
export interface OneTimePasswordController {
  open(payload: OneTimePasswordPayload): OneTimePasswordPayload;
  getCurrent(): OneTimePasswordPayload | null;
  close(): null;
}

export function createOneTimePasswordController(): OneTimePasswordController {
  let current: OneTimePasswordPayload | null = null;
  return {
    open(payload: OneTimePasswordPayload): OneTimePasswordPayload {
      current = {
        password: String(payload.password),
        username: payload.username ?? null,
        recipientName: payload.recipientName,
        title: payload.title,
        subtitle: payload.subtitle,
      };
      return current;
    },
    getCurrent(): OneTimePasswordPayload | null {
      return current;
    },
    close(): null {
      current = null;
      return null;
    },
  };
}

/**
 * Extracts a one-time plain-text password and optional username defensively from
 * backend account-creation or password-reset responses.
 */
export function extractOneTimePasswordResponse(raw: unknown): {
  password: string | null;
  username: string | null;
} {
  if (!raw || typeof raw !== 'object') {
    return { password: null, username: null };
  }
  const obj = raw as Record<string, unknown>;
  const nestedAccount =
    obj.account && typeof obj.account === 'object'
      ? (obj.account as Record<string, unknown>)
      : obj.user && typeof obj.user === 'object'
        ? (obj.user as Record<string, unknown>)
        : null;

  const passwordCandidates = [
    obj.password,
    obj.initial_password,
    obj.temporary_password,
    obj.temp_password,
    obj.plain_password,
    obj.generated_password,
    obj.new_password,
    nestedAccount?.password,
    nestedAccount?.initial_password,
    nestedAccount?.temporary_password,
  ];

  let password: string | null = null;
  for (const candidate of passwordCandidates) {
    if (typeof candidate === 'string' && candidate.length > 0) {
      password = candidate;
      break;
    }
  }

  const usernameCandidates = [
    obj.username,
    obj.phone,
    nestedAccount?.username,
    nestedAccount?.phone,
  ];

  let username: string | null = null;
  for (const candidate of usernameCandidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      username = candidate.trim();
      break;
    }
  }

  return { password, username };
}

/**
 * Validates the reset-password modal form according to OpenAPI constraints (6..100 chars
 * when a custom password is supplied; empty/omitted for random server generation).
 */
export function validateResetPasswordInput(
  mode: ResetPasswordMode,
  customPassword: string
): { valid: boolean; error?: string; payload?: { password?: string } } {
  if (mode === 'random') {
    return { valid: true, payload: {} };
  }

  const trimmed = customPassword.trim();
  if (!trimmed) {
    return { valid: false, error: 'لطفاً رمز عبور دلخواه را وارد کنید' };
  }
  if (trimmed.length < RESET_PASSWORD_MIN_LENGTH) {
    return {
      valid: false,
      error: `رمز عبور باید حداقل ${RESET_PASSWORD_MIN_LENGTH} کاراکتر باشد`,
    };
  }
  if (trimmed.length > RESET_PASSWORD_MAX_LENGTH) {
    return {
      valid: false,
      error: `رمز عبور نمی‌تواند بیشتر از ${RESET_PASSWORD_MAX_LENGTH} کاراکتر باشد`,
    };
  }

  return { valid: true, payload: { password: trimmed } };
}
