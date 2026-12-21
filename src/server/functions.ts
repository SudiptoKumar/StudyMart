import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

export const apiCall = createServerFn({ method: "POST" })
  .validator((input: { action: string; payload?: Record<string, unknown> }) => input)
  .handler(async ({ data }) => {
    const { handleApi } = await import("./handlers");
    const request = getRequest();
    const result = await handleApi(data.action, data.payload ?? {}, request.headers);
    return JSON.stringify(result ?? null);
  });
