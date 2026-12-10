import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Banknote, BarChart3, Bell, CalendarCheck, ClipboardCheck, CreditCard, FileSpreadsheet, LayoutDashboard, LogOut, Menu, Package, PieChart, Settings2, UserCircle2, X, ChevronDown } from "lucide-react";
import { useI18n } from "@/i18n";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/components/ui/Toast";
import { Avatar, Logo, LiquidBackground, cx } from "@/components/ui";
import LanguageSwitcher from "@/components/ui/LanguageSwitcher";
import ThemeToggle from "@/components/ui/ThemeToggle";
import NotificationBell from "./NotificationBell";
import { groups, resources } from "@/resources";
import { useNotifications } from "@/context/NotificationContext";

function NavItem({ to, icon: Icon, label, badge, onClick }: { to: string; icon: any; label: string; badge?: number; onClick?: () => void }) {
  return (
    <NavLink to={to} onClick={onClick} end={to === "/"} className={({ isActive }) => cx("group relative flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm transition", isActive ? "bg-gradient-to-r from-gold-400/20 to-transparent text-gold-300 rtl:bg-gradient-to-l" : "text-ice/70 hover:bg-white/7 hover:text-white")}>
      {({ isActive }) => (<>
        {isActive && <i className="absolute inset-y-2 start-0 w-1 rounded-full bg-gradient-to-b from-gold-300 to-gold-600" />}
        <Icon size={18} className={isActive ? "text-gold-300" : "text-ice/50 group-hover:text-gold-300"} />
        <span className="flex-1 truncate">{label}</span>
        {!!badge && <span className="rounded-full bg-rose-500 px-1.5 text-[10px] font-bold">{badge}</span>}
      </>)}
    </NavLink>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { t, l } = useI18n();
  const { unread } = useNotifications();
  const loc = useLocation();
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const attActive = loc.pathname.startsWith("/attendance");
  const [attOpen, setAttOpen] = useState(attActive);
  useEffect(() => { if (attActive) setAttOpen(true); }, [attActive]);
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-4 pt-6"><Logo /></div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-6">
        <NavItem to="/" icon={LayoutDashboard} label={t("nav.dashboard")} onClick={onNavigate} />
        <NavItem to="/assets" icon={Package} label={t("nav.assets")} onClick={onNavigate} />
        <NavItem to="/notifications" icon={Bell} label={t("nav.notifications")} badge={unread} onClick={onNavigate} />
        {groups.map((g) => {
          const list = resources.filter((r) => r.group === g.key);
          const shut = !!closed[g.key];
          return (
            <div key={g.key} className="pt-4">
              <button type="button" onClick={() => setClosed((c) => ({ ...c, [g.key]: !c[g.key] }))} className="flex w-full items-center justify-between px-3.5 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-400/70 hover:text-gold-300">
                {l(g.label)}<ChevronDown size={13} className={cx("transition", shut && "-rotate-90 rtl:rotate-90")} />
              </button>
              {!shut && list.map((r) => {
                if (r.key === "attendance") {
                  return (
                    <div key={r.key} className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => setAttOpen((o) => !o)}
                        className={cx(
                          "group flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm transition",
                          attActive ? "bg-gradient-to-r from-gold-400/15 to-transparent font-medium text-gold-300 rtl:bg-gradient-to-l" : "text-ice/70 hover:bg-white/7 hover:text-white"
                        )}
                      >
                        <CalendarCheck size={18} className={attActive ? "text-gold-300" : "text-ice/50 group-hover:text-gold-300"} />
                        <span className="flex-1 truncate text-start">{l(r.title)}</span>
                        <ChevronDown size={14} className={cx("transition", !attOpen && "-rotate-90 rtl:rotate-90")} />
                      </button>
                      {attOpen && (
                        <div className="space-y-0.5 ps-4">
                          <NavItem to="/attendance" icon={CalendarCheck} label={l(r.title)} onClick={onNavigate} />
                          <NavItem to="/attendance-reports" icon={FileSpreadsheet} label={t("nav.attendanceReports")} onClick={onNavigate} />
                          <NavItem to="/attendance-analytics" icon={BarChart3} label={t("nav.attendanceAnalytics")} onClick={onNavigate} />
                        </div>
                      )}
                    </div>
                  );
                }
                return <NavItem key={r.key} to={r.path} icon={r.icon} label={l(r.title)} onClick={onNavigate} />;
              })}
              {g.key === "payroll" && (
                <div className="pt-4">
                  <button
                    type="button"
                    onClick={() => setClosed((c) => ({ ...c, loan: !c.loan }))}
                    className="flex w-full items-center justify-between px-3.5 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-400/70 hover:text-gold-300"
                  >
                    {t("nav.loanManagement")}
                    <ChevronDown size={13} className={cx("transition", !!closed.loan && "-rotate-90 rtl:rotate-90")} />
                  </button>
                  {!closed.loan && (
                    <>
                      <NavItem to="/loan-dashboard" icon={PieChart} label={t("nav.loanDashboard")} onClick={onNavigate} />
                      <NavItem to="/loan-approvals" icon={ClipboardCheck} label={t("nav.loanApprovals")} onClick={onNavigate} />
                      <NavItem to="/loan-disbursement" icon={Banknote} label={t("nav.loanDisbursement")} onClick={onNavigate} />
                      <NavItem to="/loan-repayment" icon={CreditCard} label={t("nav.loanRepayment")} onClick={onNavigate} />
                      <NavItem to="/loan-config" icon={Settings2} label={t("nav.loanConfig")} onClick={onNavigate} />
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </div>
  );
}

export default function AppLayout() {
  const { t, lang } = useI18n();
  const { user, displayName, logout } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const loc = useLocation();
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => { setDrawer(false); setMenu(false); mainRef.current?.scrollTo(0, 0); }, [loc.pathname]);

  const doLogout = async () => {
    const ok = await toast.confirm({ title: t("auth.logout"), message: t("auth.logoutConfirm"), confirmText: t("auth.logout"), tone: "gold" });
    if (ok) { logout(); nav("/login", { replace: true }); }
  };
  const initials = (displayName || "U").split(" ").map((s) => s[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="min-h-screen">
      <LiquidBackground />
      <aside className="glass fixed inset-y-3 start-3 z-30 hidden w-[272px] overflow-hidden rounded-[28px] lg:block"><Sidebar /></aside>
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/70 backdrop-blur-sm" onClick={() => setDrawer(false)} />
          <aside className="glass-strong absolute inset-y-2 start-2 w-[290px] animate-pop overflow-hidden rounded-[28px]">
            <button onClick={() => setDrawer(false)} className="btn-glass absolute end-3 top-4 z-10 grid h-9 w-9 place-items-center rounded-xl"><X size={16} /></button>
            <Sidebar onNavigate={() => setDrawer(false)} />
          </aside>
        </div>
      )}
      <div className="flex h-screen flex-col overflow-hidden lg:ps-[296px]">
        <header className="relative z-20 flex shrink-0 items-center justify-between gap-3 px-3 pb-2 pt-4 sm:px-5 lg:pe-5 lg:ps-3">
          <button onClick={() => setDrawer(true)} className="btn-glass grid h-11 w-11 place-items-center rounded-2xl lg:hidden"><Menu size={19} /></button>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <LanguageSwitcher />
            <NotificationBell />
            <div className="relative">
              <button onClick={() => setMenu(!menu)} className="btn-glass flex h-11 items-center gap-2.5 rounded-2xl ps-1.5 pe-3.5">
                <Avatar src={user?.employeeId || user} name={displayName || initials} size={32} />
                <span className="hidden max-w-[130px] truncate text-sm sm:block">{displayName}</span>
                <ChevronDown size={14} />
              </button>
              {menu && (
                <div className="glass-strong absolute end-0 z-50 mt-3 w-60 animate-pop rounded-2xl p-1.5">
                  <div className="px-3.5 py-3"><p className="truncate text-sm font-semibold">{displayName}</p><p className="truncate text-xs text-ice/55" dir="ltr">{user?.email}</p></div>
                  <button onClick={() => nav("/profile")} className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm hover:bg-white/8"><UserCircle2 size={17} />{t("nav.profile")}</button>
                  <button onClick={doLogout} className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm text-rose-300 hover:bg-rose-400/10"><LogOut size={17} className="rtl:rotate-180" />{t("auth.logout")}</button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main ref={mainRef} key={lang} className="flex-1 overflow-y-auto px-3 pb-10 pt-2 sm:px-5 lg:pe-5 lg:ps-3"><Outlet /></main>
      </div>
    </div>
  );
}
