import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { api } from "./api";
import { displayName, formatLeaveTypeName, formatShiftName } from "./format";
import { useI18n, type Lang } from "@/i18n";
import { Avatar } from "@/components/ui";

export const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;
export const GPS_RE = /^(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/;

/* ═══════════════════════════════════════════════════════════════════
   1. REVERSE GEOCODER (lat,lng -> Actual Address in EN / AR)
   ═══════════════════════════════════════════════════════════════════ */
const GEO_STORAGE = "jacop_geo_cache_v1";
const geoMem = new Map<string, string>();
const geoInflight = new Map<string, Promise<string>>();

function readGeoStore(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(GEO_STORAGE) || "{}"); } catch { return {}; }
}
function saveGeoStore(key: string, val: string) {
  try {
    const store = readGeoStore();
    store[key] = val;
    // keep cache bounded
    const keys = Object.keys(store);
    if (keys.length > 200) delete store[keys[0]];
    localStorage.setItem(GEO_STORAGE, JSON.stringify(store));
  } catch { /* ignore quota */ }
}

async function reverseGeocode(lat: string, lng: string, lang: Lang): Promise<string> {
  const key = `${Number(lat).toFixed(5)},${Number(lng).toFixed(5)}:${lang}`;
  if (geoMem.has(key)) return geoMem.get(key)!;
  const stored = readGeoStore()[key];
  if (stored) { geoMem.set(key, stored); return stored; }
  if (geoInflight.has(key)) return geoInflight.get(key)!;

  const p = fetch(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&accept-language=${lang}`,
    { headers: { Accept: "application/json" } }
  )
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      const a = data?.address || {};
      const parts = [
        a.road || a.neighbourhood || a.suburb,
        a.city || a.town || a.village || a.state_district || a.state,
        a.country,
      ].filter(Boolean);
      const addr = parts.length ? parts.join(", ") : data?.display_name || "";
      if (addr) {
        geoMem.set(key, addr);
        saveGeoStore(key, addr);
      }
      return addr;
    })
    .catch(() => "")
    .finally(() => geoInflight.delete(key));

  geoInflight.set(key, p);
  return p;
}

export function GpsAddress({ value }: { value: string }) {
  const { lang, t } = useI18n();
  const m = value.trim().match(GPS_RE);
  const lat = m?.[1] || "";
  const lng = m?.[2] || "";
  const [address, setAddress] = useState<string | null>(null);

  useEffect(() => {
    if (!lat || !lng) return;
    let cancelled = false;
    setAddress(null);
    reverseGeocode(lat, lng, lang).then((addr) => {
      if (!cancelled) setAddress(addr);
    });
    return () => { cancelled = true; };
  }, [lat, lng, lang]);

  if (!m) return <>{value}</>;
  const mapsUrl = `https://www.google.com/maps?q=${lat},${lng}`;

  return (
    <a
      href={mapsUrl}
      target="_blank"
      rel="noreferrer"
      className="group inline-flex items-start gap-2 text-start transition hover:text-gold-300"
    >
      <MapPin size={15} className="mt-0.5 shrink-0 text-gold-400" />
      <span className="leading-snug">
        {address === null ? (
          <span className="inline-block h-3.5 w-36 animate-pulse rounded bg-white/10 align-middle" />
        ) : address ? (
          address
        ) : (
          t("common.none")
        )}
      </span>
    </a>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   2. ENTITY RESOLVER (Mongo ObjectId -> Actual Employee/Entity Name)
   ═══════════════════════════════════════════════════════════════════ */
const entityCache = new Map<string, any>();
const entityInflight = new Map<string, Promise<any>>();
let employeesListCache: { at: number; rows: any[] } | null = null;
let employeesListInflight: Promise<any[]> | null = null;

async function getEmployeesList(): Promise<any[]> {
  if (employeesListCache && Date.now() - employeesListCache.at < 60_000) return employeesListCache.rows;
  if (employeesListInflight) return employeesListInflight;
  employeesListInflight = api
    .get("/employees", { params: { page: 1, limit: 200 } })
    .then(({ data }) => {
      const rows = Array.isArray(data) ? data : data?.data ?? data?.items ?? data?.results ?? data?.employees ?? [];
      employeesListCache = { at: Date.now(), rows: Array.isArray(rows) ? rows : [] };
      return employeesListCache.rows;
    })
    .catch(() => [])
    .finally(() => { employeesListInflight = null; });
  return employeesListInflight;
}

function unwrapEntity(raw: any): any {
  let cur = raw;
  for (let i = 0; i < 4 && cur && typeof cur === "object"; i++) {
    if (Array.isArray(cur)) {
      cur = cur[0];
      continue;
    }
    if (
      cur._id ||
      cur.id ||
      cur.firstName ||
      cur.lastName ||
      cur.fullNameEnglish ||
      cur.fullNameArabic ||
      cur.email ||
      cur.shiftName ||
      cur.shiftNameEnglish ||
      cur.branchNameEnglish ||
      cur.departmentNameEnglish ||
      cur.name ||
      cur.username
    ) {
      break;
    }
    const next = cur.data ?? cur.employee ?? cur.user ?? cur.result ?? cur.record ?? cur.item ?? cur.shift ?? cur.branch ?? cur.department;
    if (!next || next === cur) break;
    cur = next;
  }
  return cur;
}

function endpointsForKey(fieldKey: string): string[] {
  const k = fieldKey.toLowerCase();
  if (k === "employeeid") return ["/employees"];
  if (k === "managerid" || k === "reviewerid" || k === "approverid") return ["/employees", "/users"];
  if (k === "userid" || k === "createdby" || k === "updatedby" || k === "verifiedby") return ["/users", "/employees"];
  if (k === "branchid") return ["/branches"];
  if (k === "departmentid") return ["/departments"];
  if (k === "positionid") return ["/positions"];
  if (k === "shiftid") return ["/shifts"];
  if (k === "leavetypeid") return ["/leave-types"];
  if (k === "companyid") return ["/companies"];
  if (k === "roleid" || k === "roleids") return ["/roles"];
  if (k === "permissionid" || k === "permissionids") return ["/permissions"];
  if (k === "payrollid") return ["/payroll"];
  if (k === "performanceid") return ["/performance"];
  return [];
}

export function isResolvableField(fieldKey: string) {
  return endpointsForKey(fieldKey).length > 0;
}

async function fetchEntity(fieldKey: string, id: string): Promise<any> {
  const endpoints = endpointsForKey(fieldKey);
  if (!endpoints.length) return null;
  const cacheKey = `${endpoints[0]}:${id}`;
  if (entityCache.has(cacheKey)) return entityCache.get(cacheKey);
  if (entityInflight.has(cacheKey)) return entityInflight.get(cacheKey);

  const p = (async () => {
    for (const ep of endpoints) {
      try {
        const { data } = await api.get(`${ep}/${id}`);
        const obj = unwrapEntity(data);
        if (obj && typeof obj === "object" && (obj._id || obj.id || obj.email || obj.firstName || obj.lastName || obj.fullNameEnglish || obj.shiftName || obj.shiftNameEnglish || obj.name || obj.username)) {
          let resolved = obj;
          if (obj.employeeId && typeof obj.employeeId === "object") {
            resolved = { ...obj, ...obj.employeeId };
          } else if (typeof obj.employeeId === "string" && OBJECT_ID_RE.test(obj.employeeId.trim())) {
            try {
              const empRes = await api.get(`/employees/${obj.employeeId.trim()}`);
              const empObj = unwrapEntity(empRes.data);
              if (empObj && typeof empObj === "object") resolved = { ...obj, ...empObj };
            } catch {
              // keep user obj
            }
          }
          entityCache.set(cacheKey, resolved);
          return resolved;
        }
      } catch {
        // try next endpoint
      }
    }

    if (endpoints.includes("/employees")) {
      const emps = await getEmployeesList();
      const match = emps.find((e: any) =>
        [e?._id, e?.id, e?.userId?._id ?? e?.userId, e?.systemTagUserId, e?.employeeNumber, e?.employeeCode]
          .filter(Boolean)
          .some((candidate) => String(candidate).trim() === id)
      );
      if (match) {
        entityCache.set(cacheKey, match);
        return match;
      }
    }

    return null;
  })().finally(() => entityInflight.delete(cacheKey));

  entityInflight.set(cacheKey, p);
  return p;
}

const isPersonField = (k: string) =>
  /^(employeeid|managerid|reviewerid|approverid|userid|createdby|updatedby|verifiedby)$/i.test(k);

export function ResolvedEntity({
  fieldKey,
  value,
  showAvatar = false,
}: {
  fieldKey: string;
  value: any;
  showAvatar?: boolean;
}) {
  const { lang, t } = useI18n();
  const fk = fieldKey.toLowerCase();
  const rawStr = typeof value === "string" ? value.trim() : "";
  const isRawId = Boolean(rawStr) && OBJECT_ID_RE.test(rawStr);
  const objHasFirstLast =
    typeof value === "object" &&
    value !== null &&
    Boolean(String(value.firstName || "").trim() || String(value.lastName || "").trim());
  const objIdToFetch =
    fk === "managerid" &&
    typeof value === "object" &&
    value !== null &&
    !objHasFirstLast &&
    typeof value._id === "string" &&
    OBJECT_ID_RE.test(value._id.trim())
      ? value._id.trim()
      : "";
  const fetchId = isRawId ? rawStr : objIdToFetch;
  const [entity, setEntity] = useState<any>(() => (typeof value === "object" && value && !objIdToFetch ? value : undefined));

  useEffect(() => {
    if (typeof value === "object" && value && !objIdToFetch) {
      setEntity(value);
      return;
    }
    if (!fetchId) {
      setEntity(typeof value === "object" && value ? value : null);
      return;
    }
    let cancelled = false;
    setEntity(undefined);
    fetchEntity(fieldKey, fetchId).then((res) => {
      if (!cancelled) setEntity(res ?? (typeof value === "object" && value ? value : null));
    });
    return () => { cancelled = true; };
  }, [fieldKey, value, fetchId, objIdToFetch]);

  if (entity === undefined && fetchId) {
    return <span className="inline-block h-3.5 w-28 animate-pulse rounded bg-white/10 align-middle" />;
  }

  if (entity && typeof entity === "object") {
    const firstLast = [entity.firstName, entity.lastName]
      .map((s) => String(s || "").trim())
      .filter(Boolean)
      .join(" ");
    const label =
      fk === "shiftid"
        ? formatShiftName(entity, lang)
        : fk === "leavetypeid"
          ? formatLeaveTypeName(entity, lang)
          : fk === "managerid" && firstLast
            ? firstLast
            : displayName(entity, lang);
    if (showAvatar && isPersonField(fieldKey)) {
      return (
        <span className="inline-flex items-center gap-2.5">
          <Avatar src={entity} name={label} size={30} tone="blue" />
          <span className="truncate">{label}</span>
        </span>
      );
    }
    return <>{label}</>;
  }

  // Never show a raw 24-char ObjectId if lookup failed
  if (isRawId) return <span className="text-ice/45">{t("common.none")}</span>;
  return <>{value ? String(value) : t("common.none")}</>;
}
