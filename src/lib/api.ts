import { apiCall } from "@/server/functions";

export async function callApi<T>(action: string, payload?: unknown): Promise<T> {
  const result = await apiCall({
    data: {
      action,
      payload: (payload ?? {}) as Record<string, unknown>,
    },
  });
  return JSON.parse(result) as T;
}
