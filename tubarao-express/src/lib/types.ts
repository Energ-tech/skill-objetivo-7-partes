export type AppRole = "admin" | "fleet_manager" | "finance" | "mechanic" | "driver" | "operator";
export type AppModule =
  | "dashboard" | "vehicles" | "drivers" | "tires" | "fines" | "maintenance"
  | "checklists" | "fuel" | "reports" | "users" | "settings" | "audit";
export type AppAction = "view" | "create" | "edit" | "delete";

export type PermissionMap = Record<AppModule, Record<AppAction, boolean>>;

export interface Profile {
  id: string;
  company_id: string;
  branch_id: string | null;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: AppRole;
  active: boolean;
}

export interface Company {
  id: string;
  name: string;
  trade_name: string | null;
  cnpj: string | null;
  is_demo: boolean;
  plan: string;
  settings: Record<string, unknown>;
}

export interface Branch {
  id: string;
  name: string;
  city: string | null;
  state: string | null;
  active: boolean;
}

/** Estado retornado por Server Actions usadas com useActionState. */
export type ActionState = {
  ok?: boolean;
  message?: string;
  errors?: Record<string, string[] | undefined>;
  values?: Record<string, string>;
  redirectTo?: string;
  id?: string;
};
