import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import AppLayout from "@/components/layout/AppLayout";
import { ForgotPasswordPage, LoginPage, ResetPasswordPage } from "@/pages/AuthPages";
import Dashboard from "@/pages/Dashboard";
import AttendanceReportsPage from "@/pages/AttendanceReportsPage";
import AttendanceAnalyticsPage from "@/pages/AttendanceAnalyticsPage";
import AssetSummaryPage from "@/pages/AssetSummaryPage";
import LoanApprovalsPage from "@/pages/LoanApprovalsPage";
import LoanConfigPage from "@/pages/LoanConfigPage";
import LoanDashboardPage from "@/pages/LoanDashboardPage";
import LoanDisbursementPage from "@/pages/LoanDisbursementPage";
import LoanRepaymentPage from "@/pages/LoanRepaymentPage";
import NotificationsPage from "@/pages/NotificationsPage";
import { NotFoundPage, ProfilePage } from "@/pages/ProfilePage";
import ResourcePage from "@/resources/ResourcePage";
import { resources } from "@/resources";
import { useEffect } from "react";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/i18n";

function Protected({ children }: { children: JSX.Element }) {
  const { isAuthenticated } = useAuth();
  const loc = useLocation();
  return isAuthenticated ? children : <Navigate to="/login" replace state={{ from: loc }} />;
}

export default function App() {
  const toast = useToast();
  const { t } = useI18n();
  useEffect(() => {
    const h = () => toast.warning(t("auth.sessionExpired"));
    window.addEventListener("jacop:session-expired", h);
    return () => window.removeEventListener("jacop:session-expired", h);
  }, [toast, t]);

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
      <Route element={<Protected><AppLayout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="attendance-reports" element={<AttendanceReportsPage />} />
        <Route path="attendance-analytics" element={<AttendanceAnalyticsPage />} />
        <Route path="assets" element={<AssetSummaryPage />} />
        <Route path="loan-dashboard" element={<LoanDashboardPage />} />
        <Route path="loan-approvals" element={<LoanApprovalsPage />} />
        <Route path="loan-disbursement" element={<LoanDisbursementPage />} />
        <Route path="loan-repayment" element={<LoanRepaymentPage />} />
        <Route path="loan-config" element={<LoanConfigPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="profile" element={<ProfilePage />} />
        {resources.map((r) => <Route key={r.key} path={r.path.slice(1)} element={<ResourcePage def={r} />} />)}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
