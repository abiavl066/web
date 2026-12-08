# JACOP 360 — HR Admin Panel

React + Vite + TypeScript + Tailwind (v4) + Node.js (Express proxy) admin panel with a **liquid-glass** design
(navy `#071426` + gold `#D9B65E`, matching the JACOP 360 landing page). Fully bilingual (English / العربية, RTL aware).

## Run

```bash
npm install
cp .env.example .env     # VITE_API_URL=https://hr-api.systemstag.com
npm run dev              # http://localhost:5173
```

Production with the Node server (serves `dist/` and proxies `/api` incl. Socket.IO to the HR API, no CORS issues):

```bash
VITE_API_URL=/api npm run build
npm run server           # http://localhost:8080  (HR_API_URL / PORT env vars)
```

## What's inside

| Area | Details |
|---|---|
| API | Same REST API as `hr-dashboard-office-main` (`/auth/login`, `/employees`, `/departments`, `/leave-requests/:id/approval`, …). Bearer token auth, localized error handling. |
| Data | 100% dynamic: every list/table, dashboard tile, chart, relation dropdown loads from the API. |
| Modules | Employees, Contracts, Documents, Branches, Departments, Positions, Shifts, Attendance, Leave Requests (approve/reject), Leave Balances, Leave Types, Payroll, Payroll Items, Allowances, Deductions, Performance, KPIs, Goals, Users, Roles, Permissions, Audit Logs, Notifications, Profile / change password. |
| i18n | `src/i18n` (UI strings) + bilingual labels in `src/resources`. Language dropdown with flags, persisted, flips `dir` automatically. |
| Validation | `src/lib/validate.ts` – rule engine with Arabic/English messages, inline animated errors + summary alert. |
| Alerts | `src/components/ui/Toast.tsx` – liquid toasts (success/error/warning/info) and confirm dialogs, localized, RTL-aware. |
| Notifications | `src/context/NotificationContext.tsx` – REST (`/notifications`), realtime Socket.IO (`/notification` namespace), plus SystemTag-style **in-built system notifications** (localStorage + `jacop:new_notification` event), bell dropdown, desktop notifications. |

## Adding a new module

Add one entry to `src/resources/index.ts` (endpoint, columns, fields with bilingual labels + validation rules).
Route, sidebar entry, table, search, filters, pagination, create/edit/delete, details modal are generated automatically.
