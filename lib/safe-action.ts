import { requireRole, type UserProfile, type UserRole } from "./auth";
import type { ActionResult } from "./platform-config";

/**
 * Wraps a Server Action with role enforcement and uniform ActionResult error handling.
 */
export async function safeAction<
  T = unknown,
  R extends ActionResult<T> = ActionResult<T>,
>(
  roles: UserRole[],
  fn: (userId: string, profile: UserProfile) => Promise<R>,
  fallbackMessage = "Operation failed."
): Promise<R> {
  try {
    const profile = await requireRole(roles);
    return await fn(profile.id, profile);
  } catch (err) {
    const message = err instanceof Error ? err.message : fallbackMessage;
    return { ok: false, message } as R;
  }
}
