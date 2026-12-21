import { createFileRoute } from "@tanstack/react-router";

async function handle(request: Request) {
  try {
    const { getAuth } = await import("@/server/auth");
    return await getAuth().handler(request);
  } catch (error) {
    return Response.json(
      { error: (error as Error).message || "Auth is not configured yet." },
      { status: 503 },
    );
  }
}

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => handle(request),
      POST: ({ request }) => handle(request),
    },
  },
});
