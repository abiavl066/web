import { useState } from "react";
import { Link } from "react-router-dom";
import { KeyRound, Lock, Mail, ShieldCheck, Building2 } from "lucide-react";
import { useI18n } from "@/i18n";
import { useAuth } from "@/context/AuthContext";
import { Avatar, Card, Field, SubmitButton } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { validate } from "@/lib/validate";
import { useToast } from "@/components/ui/Toast";
import { useNotifications } from "@/context/NotificationContext";
import { displayName } from "@/lib/format";

export function ProfilePage() {
  const { t, lang } = useI18n();
  const { user, displayName: me } = useAuth();
  const toast = useToast();
  const { notify } = useNotifications();
  const [v, setV] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const set = (k: string, x: string) => { setV({ ...v, [k]: x }); setErrors({ ...errors, [k]: "" }); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate([
      { name: "currentPassword", label: { en: "Current password", ar: "كلمة المرور الحالية" }, rules: [{ type: "required" }] },
      { name: "newPassword", label: { en: "New password", ar: "كلمة المرور الجديدة" }, rules: [{ type: "required" }, { type: "strongPassword" }] },
      { name: "confirm", label: { en: "Confirm password", ar: "تأكيد كلمة المرور" }, rules: [{ type: "required" }] },
    ], v, lang);
    if (!errs.newPassword && v.newPassword === v.currentPassword) errs.newPassword = lang === "ar" ? "يجب أن تختلف كلمة المرور الجديدة عن الحالية" : "New password must differ from the current one";
    if (!errs.confirm && v.confirm !== v.newPassword) errs.confirm = t("v.match");
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setLoading(true);
    try {
      await api.patch("/users/change-password", { currentPassword: v.currentPassword, newPassword: v.newPassword });
      toast.success(t("profile.passwordChanged"));
      notify({ title: { en: "Password changed", ar: "تم تغيير كلمة المرور" }, message: { en: "Your account password was updated.", ar: "تم تحديث كلمة مرور حسابك." }, type: "security" });
      setV({ currentPassword: "", newPassword: "", confirm: "" });
    } catch (err) { toast.error(errorMessage(err, lang)); } finally { setLoading(false); }
  };

  const company = displayName(user?.companyId, lang);
  const rows = [[Mail, t("auth.email"), user?.email], [ShieldCheck, t("profile.role"), (user?.roleIds || []).map((r: any) => displayName(r, lang)).join(", ") || user?.role || "—"], [Building2, t("profile.company"), company]] as const;

  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl font-extrabold">{t("profile.title")}</h1>
      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="p-7 lg:col-span-2">
          <div className="flex flex-col items-center text-center">
            <Avatar src={user?.employeeId || user} name={me} size={96} className="shadow-[0_20px_50px_-15px_rgba(217,182,94,.7)]" />
            <h2 className="mt-4 font-display text-xl font-bold">{me}</h2>
            <p className="text-sm text-ice/55" dir="ltr">{user?.email}</p>
          </div>
          <dl className="mt-7 space-y-3">
            {rows.map(([Icon, label, val]) => (
              <div key={label} className="glass flex items-center gap-3 rounded-2xl px-4 py-3"><Icon size={18} className="text-gold-400" /><div className="min-w-0"><dt className="text-[11px] uppercase tracking-wider text-gold-400/70">{label}</dt><dd className="truncate text-sm">{val || "—"}</dd></div></div>
            ))}
          </dl>
          <Link to="/notifications" className="mt-5 block text-center text-sm text-gold-300">{t("nav.notifications")}</Link>
        </Card>
        <Card className="p-7 lg:col-span-3">
          <h2 className="mb-5 flex items-center gap-2.5 font-display text-lg font-bold"><KeyRound size={20} className="text-gold-400" />{t("profile.changePassword")}</h2>
          <form onSubmit={submit} noValidate className="space-y-5">
            <Field kind="password" label={t("profile.currentPassword")} value={v.currentPassword} onChange={(x) => set("currentPassword", x)} error={errors.currentPassword} icon={<Lock size={17} />} autoComplete="current-password" />
            <Field kind="password" label={t("auth.newPassword")} value={v.newPassword} onChange={(x) => set("newPassword", x)} error={errors.newPassword} icon={<Lock size={17} />} showStrength autoComplete="new-password" />
            <Field kind="password" label={t("auth.confirmPassword")} value={v.confirm} onChange={(x) => set("confirm", x)} error={errors.confirm} icon={<Lock size={17} />} autoComplete="new-password" />
            <SubmitButton loading={loading} loadingText={t("common.saving")}>{t("common.save")}</SubmitButton>
          </form>
        </Card>
      </div>
    </div>
  );
}

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <div className="grid min-h-[60vh] place-items-center text-center">
      <div>
        <p className="gold-text font-display text-8xl font-extrabold">404</p>
        <h1 className="mt-3 font-display text-2xl font-bold">{t("notfound.title")}</h1>
        <p className="mt-1 text-ice/60">{t("notfound.sub")}</p>
        <Link to="/" className="btn-gold mt-6 inline-block rounded-2xl px-6 py-3 text-sm">{t("notfound.home")}</Link>
      </div>
    </div>
  );
}
