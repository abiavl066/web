import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { L, Lang } from "@/i18n";
import type { InputKind } from "@/components/ui";
import type { Rule } from "@/lib/validate";

export interface Option { value: string; label: L }

export interface FieldDef {
  name: string;
  label: L;
  kind: InputKind;
  section?: L;
  options?: Option[];
  /** endpoint to load select options from (value = _id) */
  relation?: string;
  rules?: Rule[];
  span?: 1 | 2;
  createOnly?: boolean;
  disabled?: boolean;
  default?: any;
  placeholder?: L;
}

export interface ColumnDef {
  key: string;
  label: L;
  type?: "text" | "date" | "datetime" | "status" | "bool" | "number" | "money" | "rel" | "list" | "enum";
  options?: Option[];
  render?: (row: any, ctx: { lang: Lang; l: (x: L | string) => string; fmtDate: (v?: any, t?: boolean) => string; fmtNum: (v?: number | null) => string }) => ReactNode;
  primary?: boolean;
  avatar?: boolean;
}

export interface ResourceDef {
  key: string;
  path: string;
  endpoint: string;
  title: L;
  singular: L;
  group: "people" | "organization" | "time" | "payroll" | "performance" | "security";
  icon: LucideIcon;
  fields: FieldDef[];
  columns: ColumnDef[];
  readOnly?: boolean;
  statusField?: string;
  statusOptions?: Option[];
  dateFilter?: { from: string; to: string };
  defaultSort?: string;
  auto?: { companyId?: boolean; createdBy?: boolean; updatedBy?: boolean };
  actions?: "leave";
  /** supports /:id/restore & /:id/permanent (soft-delete trash view) */
  trash?: boolean;
  wide?: boolean;
}
