import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Mail,
  Lock,
  User as UserIcon,
  Loader2,
  LogIn,
  UserPlus,
  KeyRound,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { Logo } from "@/components/logo";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { redirect: string; token?: string; reset?: boolean } => ({
    redirect: (s.redirect as string) || "/",
    token: typeof s.token === "string" && s.token ? s.token : undefined,
    reset: s.reset === true || s.reset === "true" || s.reset === "1" ? true : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in | StudyMart" },
      { name: "description", content: "Sign in or create an account." },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "forgot" | "reset";

function AuthPage() {
  const { signIn, signUp, requestPasswordReset, resetPassword, user } = useAuth();
  const navigate = useNavigate();
  const { redirect: redirectTo, token, reset } = Route.useSearch();
  const [mode, setMode] = useState<Mode>(token ? "reset" : reset ? "forgot" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    if (token) setMode("reset");
  }, [token]);

  if (user && mode !== "reset") {
    navigate({ to: redirectTo as "/" });
    return null;
  }

  const switchMode = (next: Mode) => {
    setMode(next);
    setPassword("");
    setConfirmPassword("");
    setResetSent(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "forgot") {
        const { error } = await requestPasswordReset(email);
        if (error) {
          toast.error(error.message);
        } else {
          setResetSent(true);
          toast.success("Reset link sent if that email has an account");
        }
        return;
      }
      if (mode === "reset") {
        if (!token) {
          toast.error("This reset link is missing its token. Request a new one.");
          return;
        }
        if (password !== confirmPassword) {
          toast.error("Passwords do not match");
          return;
        }
        const { error } = await resetPassword(token, password);
        if (error) {
          toast.error(error.message);
        } else {
          toast.success("Password updated. Sign in with your new password.");
          switchMode("signin");
          navigate({ to: "/auth", search: { redirect: redirectTo } });
        }
        return;
      }
      const { error } =
        mode === "signin"
          ? await signIn(email, password)
          : await signUp(email, password, name);
      if (error) {
        toast.error(error.message);
      } else {
        toast.success(mode === "signin" ? "Welcome back!" : "Account created!");
        navigate({ to: redirectTo as "/" });
      }
    } catch (err) {
      toast.error((err as Error).message || "Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const heading =
    mode === "signin"
      ? "Welcome back"
      : mode === "signup"
        ? "Create account"
        : mode === "forgot"
          ? "Reset password"
          : "Set a new password";
  const subheading =
    mode === "signin"
      ? "Sign in to access your library."
      : mode === "signup"
        ? "Join to buy and access digital products."
        : mode === "forgot"
          ? "Enter your email and we will send you a reset link."
          : "Choose a new password for your account.";

  return (
    <div>
      <header className="flex items-center gap-3 px-5 pb-3 pt-4">
        <Link to="/" className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary">
          <ArrowLeft className="h-[18px] w-[18px]" />
        </Link>
      </header>

      <div className="px-6 pt-4">
        <div className="mb-6 flex items-center gap-3">
          <Logo variant="tile" className="h-12 w-12" />
          <span className="text-xl font-bold tracking-tight">StudyMart</span>
        </div>
        <h1 className="text-3xl font-bold tracking-tight">{heading}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{subheading}</p>

        {mode === "forgot" && resetSent ? (
          <div className="mt-8 rounded-2xl bg-secondary p-4 text-center text-sm">
            <p className="font-semibold">Check your inbox</p>
            <p className="mt-1 text-muted-foreground">
              If an account exists for {email}, a password reset link is on its way.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-8 space-y-3">
            {mode === "signup" && (
              <div className="flex h-12 items-center gap-3 rounded-2xl bg-secondary px-4">
                <UserIcon className="h-[18px] w-[18px] text-muted-foreground" />
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  required
                  autoComplete="name"
                  className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                />
              </div>
            )}
            {mode !== "reset" && (
              <div className="flex h-12 items-center gap-3 rounded-2xl bg-secondary px-4">
                <Mail className="h-[18px] w-[18px] text-muted-foreground" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email"
                  required
                  autoComplete="email"
                  className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                />
              </div>
            )}
            {mode !== "forgot" && (
              <div className="flex h-12 items-center gap-3 rounded-2xl bg-secondary px-4">
                <Lock className="h-[18px] w-[18px] text-muted-foreground" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "reset" ? "New password" : "Password"}
                  required
                  minLength={mode === "reset" ? 8 : 6}
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                />
              </div>
            )}
            {mode === "reset" && (
              <div className="flex h-12 items-center gap-3 rounded-2xl bg-secondary px-4">
                <Lock className="h-[18px] w-[18px] text-muted-foreground" />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                />
              </div>
            )}
            {mode === "signin" && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => switchMode("forgot")}
                  className="text-xs font-semibold text-brand"
                >
                  Forgot password?
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-semibold text-primary-foreground transition-all active:opacity-90 active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Please wait…
                </>
              ) : mode === "signin" ? (
                <>
                  <LogIn className="h-4 w-4" /> Sign in
                </>
              ) : mode === "signup" ? (
                <>
                  <UserPlus className="h-4 w-4" /> Create account
                </>
              ) : mode === "forgot" ? (
                <>
                  <Mail className="h-4 w-4" /> Send reset link
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" /> Set new password
                </>
              )}
            </button>
          </form>
        )}

        <div className="mt-6 text-center text-sm text-muted-foreground">
          {mode === "signin" ? (
            <>
              New here?{" "}
              <button onClick={() => switchMode("signup")} className="font-semibold text-brand">
                Create one
              </button>
            </>
          ) : mode === "signup" ? (
            <>
              Already have an account?{" "}
              <button onClick={() => switchMode("signin")} className="font-semibold text-brand">
                Sign in
              </button>
            </>
          ) : (
            <button onClick={() => switchMode("signin")} className="font-semibold text-brand">
              Back to sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
