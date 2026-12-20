import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "./db";
import { schema, user as userTable } from "./schema";
import { isAdminEmail } from "./logic";

async function sendResetEmail(email: string, url: string) {
  const apiKey = process.env.BREVO_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    throw new Error("Password reset email is not configured yet.");
  }
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": apiKey,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: "StudyMart", email: from },
      to: [{ email }],
      subject: "Reset your StudyMart password",
      textContent: `Reset your StudyMart password using this link: ${url}\n\nIf you did not ask for this, ignore this email.`,
      htmlContent: `<p>Reset your StudyMart password using this link:</p><p><a href="${url}">Reset password</a></p><p>If you did not ask for this, ignore this email.</p>`,
    }),
  });
  if (!response.ok) {
    throw new Error("Password reset email could not be sent.");
  }
}

function createAuth() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error("Auth is not configured yet. Set BETTER_AUTH_SECRET in Vercel env vars.");
  }
  const baseURL = process.env.BETTER_AUTH_URL || process.env.APP_ORIGIN || undefined;
  return betterAuth({
    database: drizzleAdapter(getDb(), { provider: "pg", schema }),
    secret,
    baseURL,
    trustedOrigins: baseURL ? [baseURL] : undefined,
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
      minPasswordLength: 6,
      sendResetPassword: async ({ user, url }) => {
        await sendResetEmail(user.email, url);
      },
    },
    user: {
      additionalFields: {
        role: { type: "string", required: false, defaultValue: "user", input: false },
      },
    },
    plugins: [tanstackStartCookies()],
  });
}

let authInstance: ReturnType<typeof createAuth> | null = null;

export function getAuth() {
  if (!isDatabaseConfigured()) {
    throw new Error("Database is not configured yet. Set DATABASE_URL in Vercel env vars.");
  }
  if (!authInstance) authInstance = createAuth();
  return authInstance;
}

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  image: string | null;
  role: string;
};

export async function getSessionUser(headers: Headers): Promise<SessionUser | null> {
  if (!isDatabaseConfigured() || !process.env.BETTER_AUTH_SECRET) return null;
  const result = await getAuth().api.getSession({ headers });
  if (!result?.user) return null;
  const sessionUser: SessionUser = {
    id: result.user.id,
    email: result.user.email,
    name: result.user.name,
    image: result.user.image ?? null,
    role: (result.user as { role?: string }).role ?? "user",
  };
  if (sessionUser.role !== "admin" && isAdminEmail(sessionUser.email, process.env.ADMIN_EMAIL)) {
    await getDb()
      .update(userTable)
      .set({ role: "admin", updatedAt: new Date() })
      .where(eq(userTable.id, sessionUser.id));
    sessionUser.role = "admin";
  }
  return sessionUser;
}

export async function requireUser(headers: Headers): Promise<SessionUser> {
  const sessionUser = await getSessionUser(headers);
  if (!sessionUser) throw new Error("Sign in required.");
  return sessionUser;
}

export async function requireAdmin(headers: Headers): Promise<SessionUser> {
  const sessionUser = await requireUser(headers);
  if (sessionUser.role !== "admin") throw new Error("Admin access required.");
  return sessionUser;
}
