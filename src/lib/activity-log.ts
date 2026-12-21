import { callApi } from "./api";

/**
 * Best-effort activity log writer. Never throws: failures are swallowed
 * so they cannot break the parent admin action.
 */
export async function logActivity(
  action: string,
  entity_type?: string,
  entity_id?: string,
  metadata?: Record<string, unknown>,
): Promise<void> {
  try {
    await callApi("activity.log", {
      action,
      entityType: entity_type ?? null,
      entityId: entity_id ?? null,
      metadata: metadata ?? null,
    });
  } catch {
    // silent
  }
}
