import { useState, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, CalendarCheck, Lock, Mail, Wallet, Radio } from "lucide-react";
import { useI18n } from "@/i18n";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/components/ui/Toast";
import { Field, LiquidBackground, Logo, SubmitButton } from "@/components/ui";
import LanguageSwitcher from "@/components/ui/LanguageSwitcher";
import ThemeToggle from "@/components/ui/ThemeToggle";
import { api, errorMessage } from "@/lib/api";
import { validate } from "@/lib/validate";
import { addSystemNotification } from "@/context/NotificationContext";

function Shell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const { t } = useI18n();
  const feats = [[Radio, t("auth.feature1")], [CalendarCheck, t("auth.feature2")], [Wallet, t("auth.feature3")]] as const;
  return (
    <div className="relative grid min-h-screen lg:grid-cols-2">
      <LiquidBackground />
      <div className="absolute end-5 top-5 z-20 flex items-center gap-2.5"><ThemeToggle /><LanguageSwitcher /></div>
      <section className="hidden p-5 lg:flex">
        <div className="auth-banner relative flex flex-1 flex-col justify-between overflow-hidden rounded-[32px] border border-gold-400/25 p-10 shadow-[0_30px_80px_-24px_rgba(7,20,38,0.65)]">
          <img
            src="/hr-auth-banner.jpg"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-transform duration-700"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#071426]/95 via-[#071426]/35 to-[#071426]/65" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#071426]/60 via-transparent to-transparent rtl:bg-gradient-to-l" />

          <div className="relative z-10"><Logo size={46} /></div>

          <div className="relative z-10 max-w-xl">
            <h1 className="font-display text-4xl font-extrabold leading-[1.12] tracking-tight text-white xl:text-5xl">
              {t("auth.hero1")}<br /><span className="gold-text">{t("auth.hero2")}</span>
            </h1>
            <p className="mt-4 text-base leading-relaxed text-[#dce7fa]/80 xl:text-lg">{t("auth.heroSub")}</p>
            <div className="mt-7 flex flex-wrap gap-2.5">
              {feats.map(([Icon, label]) => (
                <div key={label} className="auth-pill flex items-center gap-2.5 rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm text-white backdrop-blur-md">
                  <Icon size={17} className="text-[#e5c572]" />
                  {label}
                </div>
              ))}
            </div>
            <p className="mt-8 text-xs text-[#dce7fa]/45">© {new Date().getFullYear()} JACOP 360</p>
          </div>
        </div>
      </section>
      <section className="grid place-items-center p-5 pt-20 sm:p-10">
        <div className="glass-strong w-full max-w-md animate-pop rounded-[32px] p-7 sm:p-9">
          <div className="mb-7 lg:hidden"><Logo /></div>
          <h2 className="font-display text-2xl font-extrabold">{title}</h2>
          <p className="mb-7 mt-1.5 text-sm text-ice/60">{subtitle}</p>
          {children}
        </div>
      </section>
    </div>
  );
}

export function LoginPage() {
  const { t, lang } = useI18n();
  const { login, isAuthenticated } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [v, setV] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  if (isAuthenticated) return <Navigate to="/" replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate([
      { name: "email", label: { en: "Email", ar: "البريد الإلكتروني" }, rules: [{ type: "required" }, { type: "email" }] },
      { name: "password", label: { en: "Password", ar: "كلمة المرور" }, rules: [{ type: "required" }, { type: "min", n: 6 }] },
    ], v, lang);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setLoading(true);
    try {
      const u = await login(v.email, v.password);
      const name = u.firstName || u.username || u.email?.split("@")[0] || "";
      toast.success(t("auth.loginOk", { name }));
      addSystemNotification({ title: { en: "Signed in", ar: "تم تسجيل الدخول" }, message: { en: "New session started on this device.", ar: "بدأت جلسة جديدة على هذا الجهاز." }, type: "auth" });
      nav("/", { replace: true });
    } catch (err) {
      setErrors({ password: errorMessage(err, lang).split("\n")[0] });
      toast.error(errorMessage(err, lang));
    } finally { setLoading(false); }
  };

  return (
    <Shell title={t("auth.welcome")} subtitle={t("auth.subtitle")}>
      <form onSubmit={submit} noValidate className="space-y-5">
        <Field kind="email" label={t("auth.email")} value={v.email} onChange={(x) => { setV({ ...v, email: x }); setErrors({ ...errors, email: "" }); }} error={errors.email} icon={<Mail size={17} />} autoComplete="username" placeholder="name@company.com" />
        <Field kind="password" label={t("auth.password")} value={v.password} onChange={(x) => { setV({ ...v, password: x }); setErrors({ ...errors, password: "" }); }} error={errors.password} icon={<Lock size={17} />} autoComplete="current-password" placeholder="••••••••" />
        <div className="text-end"><Link to="/forgot-password" className="text-sm text-gold-300 hover:text-gold-400">{t("auth.forgot")}</Link></div>
        <SubmitButton loading={loading} loadingText={t("auth.signingIn")} className="w-full">{t("auth.signin")}</SubmitButton>
      </form>
    </Shell>
  );
}

export function ForgotPasswordPage() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate([{ name: "email", label: { en: "Email", ar: "البريد الإلكتروني" }, rules: [{ type: "required" }, { type: "email" }] }], { email }, lang);
    setError(errs.email || "");
    if (errs.email) return;
    setLoading(true);
    try {
      await api.post("/auth/forgot-password", { email: email.trim() });
      setSent(true);
      toast.success(t("auth.linkSent"));
    } catch (err) { toast.error(errorMessage(err, lang)); } finally { setLoading(false); }
  };

  return (
    <Shell title={t("auth.forgotTitle")} subtitle={t("auth.forgotSub")}>
      <form onSubmit={submit} noValidate className="space-y-5">
        <Field kind="email" label={t("auth.email")} value={email} onChange={(x) => { setEmail(x); setError(""); }} error={error} icon={<Mail size={17} />} />
        <SubmitButton loading={loading} loadingText={t("common.saving")} disabled={sent} className="w-full">{sent ? "✓" : t("auth.sendLink")}</SubmitButton>
        <Link to="/login" className="flex items-center justify-center gap-2 text-sm text-ice/70 hover:text-white"><ArrowLeft size={15} className="rtl:rotate-180" />{t("auth.back")}</Link>
      </form>
    </Shell>
  );
}

export function ResetPasswordPage() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const nav = useNavigate();
  const { token: paramToken } = useParams();
  const [sp] = useSearchParams();
  const token = paramToken || sp.get("token") || "";
  const [v, setV] = useState({ newPassword: "", confirm: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate([
      { name: "newPassword", label: { en: "New password", ar: "كلمة المرور الجديدة" }, rules: [{ type: "required" }, { type: "strongPassword" }] },
      { name: "confirm", label: { en: "Confirm password", ar: "تأكيد كلمة المرور" }, rules: [{ type: "required" }] },
    ], v, lang);
    if (!errs.confirm && v.confirm !== v.newPassword) errs.confirm = t("v.match");
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setLoading(true);
    try {
      await api.post("/auth/reset-password", { token, newPassword: v.newPassword });
      toast.success(t("auth.resetOk"));
      nav("/login", { replace: true });
    } catch (err) { toast.error(errorMessage(err, lang)); } finally { setLoading(false); }
  };

  return (
    <Shell title={t("auth.resetTitle")} subtitle={t("auth.resetSub")}>
      <form onSubmit={submit} noValidate className="space-y-5">
        <Field kind="password" label={t("auth.newPassword")} value={v.newPassword} onChange={(x) => { setV({ ...v, newPassword: x }); setErrors({ ...errors, newPassword: "" }); }} error={errors.newPassword} icon={<Lock size={17} />} showStrength autoComplete="new-password" />
        <Field kind="password" label={t("auth.confirmPassword")} value={v.confirm} onChange={(x) => { setV({ ...v, confirm: x }); setErrors({ ...errors, confirm: "" }); }} error={errors.confirm} icon={<Lock size={17} />} autoComplete="new-password" />
        <SubmitButton loading={loading} loadingText={t("common.saving")} className="w-full">{t("auth.resetBtn")}</SubmitButton>
        <Link to="/login" className="flex items-center justify-center gap-2 text-sm text-ice/70 hover:text-white"><ArrowLeft size={15} className="rtl:rotate-180" />{t("auth.back")}</Link>
      </form>
    </Shell>
  );
}
