"use server";

import { revalidatePath } from "next/cache";
import { checkSuperadmin } from "@/lib/auth/superadmin";
import { normalizeCode } from "@/lib/coupons";
import { tiendanube } from "@/lib/tiendanube/client";

export type CouponFormState =
  | { status: "idle" }
  | { status: "saved"; code: string; at: number }
  | { status: "error"; message: string; fields?: Record<string, string> };

type Result = { ok: true } | { ok: false; error: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function failure(error: unknown): string {
  console.error("[Cupones]", error);
  return "No se pudo guardar en Tiendanube. Probá de nuevo en un momento.";
}

export async function createCouponAction(_prev: CouponFormState, form: FormData): Promise<CouponFormState> {
  const access = await checkSuperadmin();
  if (!access.ok) return { status: "error", message: access.error };

  const get = (k: string) => String(form.get(k) ?? "").trim();
  const code = normalizeCode(get("code"));
  const type = get("type") === "absolute" ? "absolute" : "percentage";
  const value = Number(get("value").replace(",", "."));
  const minPrice = get("minPrice") ? Number(get("minPrice")) : null;
  const maxUses = get("maxUses") ? Number(get("maxUses")) : null;
  const startsOn = get("startsOn");
  const endsOn = get("endsOn");

  const fields: Record<string, string> = {};
  if (code.length < 3) fields.code = "Usá al menos 3 letras o números, sin espacios.";
  if (!Number.isFinite(value) || value <= 0) fields.value = "Poné cuánto descuenta.";
  else if (type === "percentage" && value > 100) fields.value = "Un porcentaje no puede pasar de 100.";
  if (minPrice !== null && (!Number.isFinite(minPrice) || minPrice < 0)) fields.minPrice = "Monto inválido.";
  if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) fields.maxUses = "Poné un número entero, 1 o más.";
  if (startsOn && !DATE.test(startsOn)) fields.startsOn = "Fecha inválida.";
  if (endsOn && !DATE.test(endsOn)) fields.endsOn = "Fecha inválida.";
  if (startsOn && endsOn && endsOn < startsOn) fields.endsOn = "Termina antes de empezar.";
  if (Object.keys(fields).length) return { status: "error", message: "Revisá los campos marcados.", fields };

  try {
    if (await tiendanube.findCoupon(code)) {
      return { status: "error", message: "Revisá los campos marcados.", fields: { code: "Ya existe un cupón con ese código." } };
    }
    await tiendanube.createCoupon({
      code,
      type,
      value: value.toFixed(2),
      valid: true,
      max_uses: maxUses,
      min_price: minPrice,
      start_date: startsOn || null,
      end_date: endsOn || null,
      first_consumer_purchase: form.get("firstPurchase") === "on",
    });
    revalidatePath("/admin/cupones");
    return { status: "saved", code, at: Date.now() };
  } catch (error) {
    return { status: "error", message: failure(error) };
  }
}

async function run(fn: () => Promise<unknown>): Promise<Result> {
  const access = await checkSuperadmin();
  if (!access.ok) return { ok: false, error: access.error };
  try {
    await fn();
    revalidatePath("/admin/cupones");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: failure(error) };
  }
}

export async function setCouponActive(id: number, valid: boolean): Promise<Result> {
  return run(() => tiendanube.updateCoupon(id, { valid }));
}

export async function deleteCouponAction(id: number): Promise<Result> {
  return run(() => tiendanube.deleteCoupon(id));
}
