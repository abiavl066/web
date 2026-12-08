import type { Lang } from "@/i18n";
import { displayName, humanizeValue } from "@/lib/format";

export interface BreakdownItem {
  key: string;
  label: string;
  count: number;
  value?: number;
}

export interface ProductUnit {
  id?: number;
  serialNumber: string;
  assetCode: string;
}

export interface NormalizedAssetSummary {
  totalAssets: number;
  assigned: number;
  available: number;
  maintenance: number;
  retired: number;
  totalValue: number | null;
  currency: string;
  warrantyExpiring: number | null;
  statusBreakdown: BreakdownItem[];
  categoryBreakdown: BreakdownItem[];
  departmentBreakdown: BreakdownItem[];
  conditionBreakdown: BreakdownItem[];
  assets: any[];
}

export interface NormalizedAssignSummary {
  total: number;
  active: number;
  returned: number;
  overdue: number;
  assignments: any[];
}

export const STATUS_COLORS: Record<string, string> = {
  available: "#34d399",
  assigned: "#38bdf8",
  in_use: "#38bdf8",
  maintenance: "#fbbf24",
  under_maintenance: "#fbbf24",
  repair: "#fbbf24",
  retired: "#94a3b8",
  disposed: "#94a3b8",
  damaged: "#fb7185",
  lost: "#f43f5e",
};

export const numOrNull = (v: any): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export const pickNum = (obj: any, keys: string[]): number | null => {
  if (!obj || typeof obj !== "object") return null;
  for (const k of keys) {
    const n = numOrNull(obj[k]);
    if (n !== null) return n;
  }
  return null;
};

export const extractArray = (payload: any): any[] => {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];
  const keys = ["data", "items", "results", "categories", "employees", "assignments", "history", "assets"];
  for (const k of keys) {
    if (Array.isArray(payload[k])) return payload[k];
  }
  if (payload.data && typeof payload.data === "object") {
    for (const k of keys) {
      if (Array.isArray(payload.data[k])) return payload.data[k];
    }
  }
  return [];
};

export function toBreakdown(raw: any, lang: Lang): BreakdownItem[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((item): BreakdownItem | null => {
        if (item == null || typeof item !== "object") return null;
        const rawKey = item.status ?? item.category ?? item.condition ?? item.department ?? item.branch ?? item.name ?? item._id ?? item.key ?? "unknown";
        const key = typeof rawKey === "object" ? String(rawKey._id ?? rawKey.code ?? rawKey.name ?? "unknown") : String(rawKey);
        const label =
          typeof rawKey === "object"
            ? displayName(rawKey, lang)
            : item.label
              ? displayName(item.label, lang)
              : item.categoryName || item.departmentName || item.branchName || item.name
                ? String(item.categoryName || item.departmentName || item.branchName || item.name)
                : humanizeValue(key);
        const count = Number(item.count ?? item.total ?? item.assets ?? item.quantity ?? 0);
        const value = numOrNull(item.totalValue ?? item.value ?? item.cost ?? item.amount) ?? undefined;
        return { key: key.toLowerCase(), label, count, value };
      })
      .filter((x): x is BreakdownItem => Boolean(x));
  }
  if (typeof raw === "object") {
    return Object.entries(raw).map(([k, v]) => {
      if (v && typeof v === "object") {
        const count = Number((v as any).count ?? (v as any).total ?? 0);
        const value = numOrNull((v as any).totalValue ?? (v as any).value) ?? undefined;
        return { key: k.toLowerCase(), label: humanizeValue(k), count, value };
      }
      return { key: k.toLowerCase(), label: humanizeValue(k), count: Number(v ?? 0) };
    });
  }
  return [];
}

export function normalizeAssetSummary(payload: any, lang: Lang): NormalizedAssetSummary {
  if (Array.isArray(payload)) {
    const assets = payload;
    const assigned = assets.filter((a) => ["assigned", "in_use"].includes(String(a.status ?? a.assetStatus ?? "").toLowerCase())).length;
    const available = assets.filter((a) => String(a.status ?? a.assetStatus ?? "").toLowerCase() === "available").length;
    const maintenance = assets.filter((a) => ["maintenance", "under_maintenance", "repair"].includes(String(a.status ?? a.assetStatus ?? "").toLowerCase())).length;
    const retired = assets.filter((a) => ["retired", "disposed", "damaged", "lost"].includes(String(a.status ?? a.assetStatus ?? "").toLowerCase())).length;
    return {
      totalAssets: assets.length,
      assigned,
      available,
      maintenance,
      retired,
      totalValue: null,
      currency: "SAR",
      warrantyExpiring: null,
      statusBreakdown: [
        { key: "assigned", label: humanizeValue("assigned"), count: assigned },
        { key: "available", label: humanizeValue("available"), count: available },
        { key: "maintenance", label: humanizeValue("maintenance"), count: maintenance },
        { key: "retired", label: humanizeValue("retired"), count: retired },
      ].filter((b) => b.count > 0),
      categoryBreakdown: [],
      departmentBreakdown: [],
      conditionBreakdown: [],
      assets,
    };
  }

  const root =
    payload?.data && !Array.isArray(payload.data) && typeof payload.data === "object"
      ? payload.data
      : payload || {};
  const sum = root.summary && typeof root.summary === "object" ? root.summary : root.counts && typeof root.counts === "object" ? root.counts : root;

  const statusBreakdown = toBreakdown(root.statusBreakdown ?? root.byStatus ?? sum.byStatus ?? sum.statusCounts, lang);
  const countFromStatus = (keys: string[]) => statusBreakdown.filter((b) => keys.includes(b.key)).reduce((acc, b) => acc + b.count, 0);

  const assets: any[] =
    [root.assets, root.recentAssets, root.items, root.results, root.records, root.list, root.data, payload?.data, payload?.assets]
      .find((arr) => Array.isArray(arr)) || [];

  const assigned = pickNum(sum, ["assignedAssets", "assigned", "inUseAssets", "inUse", "allocated"]) ?? countFromStatus(["assigned", "in_use"]);
  const available = pickNum(sum, ["availableAssets", "available", "inStock", "unassigned"]) ?? countFromStatus(["available"]);
  const maintenance = pickNum(sum, ["maintenanceAssets", "inMaintenance", "underMaintenance", "maintenance", "repair"]) ?? countFromStatus(["maintenance", "under_maintenance", "repair"]);
  const retired = pickNum(sum, ["retiredAssets", "retired", "disposed", "damaged", "lost", "inactive"]) ?? countFromStatus(["retired", "disposed", "damaged", "lost"]);
  const totalAssets =
    pickNum(sum, ["totalAssets", "total", "totalCount", "count"]) ??
    (statusBreakdown.length ? statusBreakdown.reduce((a, b) => a + b.count, 0) : assigned + available + maintenance + retired || assets.length);

  return {
    totalAssets,
    assigned,
    available,
    maintenance,
    retired,
    totalValue: pickNum(sum, ["totalValue", "totalPurchaseValue", "totalCurrentValue", "assetValue", "netValue", "totalCost"]),
    currency: String(sum.currency ?? root.currency ?? "SAR"),
    warrantyExpiring: pickNum(sum, ["warrantyExpiringSoon", "expiringWarranties", "warrantyExpiring", "maintenanceDue"]),
    statusBreakdown: statusBreakdown.length
      ? statusBreakdown
      : [
        { key: "assigned", label: humanizeValue("assigned"), count: assigned },
        { key: "available", label: humanizeValue("available"), count: available },
        { key: "maintenance", label: humanizeValue("maintenance"), count: maintenance },
        { key: "retired", label: humanizeValue("retired"), count: retired },
      ].filter((b) => b.count > 0),
    categoryBreakdown: toBreakdown(root.categoryBreakdown ?? root.byCategory ?? root.categories, lang),
    departmentBreakdown: toBreakdown(root.departmentBreakdown ?? root.byDepartment ?? root.departments, lang),
    conditionBreakdown: toBreakdown(root.conditionBreakdown ?? root.byCondition ?? root.conditions, lang),
    assets,
  };
}

export function normalizeAssignSummary(payload: any): NormalizedAssignSummary {
  const root =
    payload?.data && !Array.isArray(payload.data) && typeof payload.data === "object"
      ? payload.data
      : payload || {};
  const sum = root.summary && typeof root.summary === "object" ? root.summary : root.counts && typeof root.counts === "object" ? root.counts : root;
  const assignments = extractArray(root.assignments ? root : payload);
  const active = pickNum(sum, ["activeAssignments", "active", "assigned", "inUse"]) ?? assignments.filter((a) => !a.returnedDate && String(a.status || "").toLowerCase() !== "returned").length;
  const returned = pickNum(sum, ["returnedAssignments", "returned"]) ?? assignments.filter((a) => Boolean(a.returnedDate) || String(a.status || "").toLowerCase() === "returned").length;
  const overdue = pickNum(sum, ["overdueAssignments", "overdue"]) ?? 0;
  const total = pickNum(sum, ["totalAssignments", "total", "totalCount", "count"]) ?? assignments.length;

  return { total, active, returned, overdue, assignments };
}
