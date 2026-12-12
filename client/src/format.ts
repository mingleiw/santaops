import type { Health, ServiceId } from "@shared/types";

export function money(amount: number): string {
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

export function gifts(amount: number): string {
  return amount.toLocaleString("en-US");
}

export function percent(value: number): string {
  return Number.isInteger(value) ? `${value}%` : `${value.toFixed(1)}%`;
}

export function errorPercent(rate: number): string {
  return `${(rate * 100).toFixed(rate >= 0.1 ? 0 : 1)}%`;
}

export function healthColor(health: Health): string {
  if (health === "healthy") return "#3ba56c";
  if (health === "degraded") return "#d9902f";
  return "#c94038";
}

export const SERVICE_LABEL: Record<ServiceId, string> = {
  factory: "Toy Factory",
  "gift-registry": "Gift Registry",
  warehouse: "Warehouse",
  delivery: "Delivery Fleet",
};

export function roleLabel(role: string): string {
  if (role === "chief") return "Chief";
  if (role === "engineering") return "Engineering";
  if (role === "logistics") return "Logistics";
  if (role === "security") return "Security";
  if (role === "mcp-client") return "MCP";
  return role;
}
