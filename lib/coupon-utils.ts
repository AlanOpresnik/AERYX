import type { TiendanubeCoupon } from "@/lib/tiendanube/types";

/** Utilidades de cupones que sirven en el servidor y en el navegador. */

const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });

export const toNumber = (v: string | number | null | undefined) =>
  v === null || v === undefined || v === "" ? null : Number(v);

export const formatMoney = (n: number) => money.format(n);

/** Fecha de hoy en Argentina, AAAA-MM-DD (las fechas de los cupones son días, sin hora). */
export function todayAR(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
}

export function couponLabel(c: Pick<TiendanubeCoupon, "type" | "value">): string {
  const value = toNumber(c.value) ?? 0;
  if (c.type === "percentage") return `${Number.isInteger(value) ? value : value.toFixed(1)}% off`;
  if (c.type === "absolute") return `${money.format(value)} off`;
  return "Envío gratis";
}

export type CouponStatus = "activo" | "pausado" | "programado" | "vencido" | "agotado";

export function couponStatus(c: TiendanubeCoupon, used: number): CouponStatus {
  const today = todayAR();
  const maxUses = toNumber(c.max_uses);
  if (c.end_date && today > c.end_date.slice(0, 10)) return "vencido";
  if (maxUses !== null && used >= maxUses) return "agotado";
  if (!c.valid) return "pausado";
  if (c.start_date && today < c.start_date.slice(0, 10)) return "programado";
  return "activo";
}
