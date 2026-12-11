import "server-only";

import { getProducts } from "@/lib/api/server-api";
import type { Product } from "@/lib/interface/ProductInterface";
import { readStoreKey, writeStoreKey } from "@/lib/superadmin-store";
import { tiendanube } from "@/lib/tiendanube/client";
import { couponLabel, formatMoney, todayAR, toNumber as num } from "@/lib/coupon-utils";

/**
 * Cupones de descuento.
 *
 * Los cupones viven en Tiendanube (los crea la admin de la web o Marketing → Cupones).
 * Tiendanube no acepta un código de cupón al crear el pedido, así que la web valida el
 * cupón acá y le pasa al pedido el descuento ya calculado. Como ese descuento no suma
 * usos al cupón original, los usos se cuentan aparte (ver recordCouponUse).
 */

export type CouponLine = { variantId: number; quantity: number };

export type CouponResult =
  | {
      ok: true;
      code: string;
      /** Descuento en pesos sobre los productos */
      discount: number;
      /** "10% off", "$5.000 off" */
      label: string;
      /** Aviso para el cliente, si hace falta (por ejemplo, productos que no entran) */
      note?: string;
    }
  | { ok: false; message: string };

/** Lo que la web agrega al pedido para saber después qué cupón se usó. */
export const COUPON_NOTE_PREFIX = "Cupón web:";

const round2 = (n: number) => Math.round(n * 100) / 100;

export function normalizeCode(code: unknown): string {
  return String(code ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 40);
}

// ---- Usos ----

const USES_KEY = "coupon-uses-v1";
type UsesStore = { counts: Record<string, number>; orders: number[] };

async function readUses(): Promise<UsesStore> {
  const raw = (await readStoreKey(USES_KEY)) as Partial<UsesStore> | undefined;
  return { counts: raw?.counts ?? {}, orders: raw?.orders ?? [] };
}

export async function couponUses(): Promise<Record<string, number>> {
  return (await readUses().catch(() => ({ counts: {} as Record<string, number> }))).counts;
}

/** Suma un uso cuando se paga un pedido con cupón. Ignora repeticiones del mismo pedido. */
export async function recordCouponUse(code: string, orderId: number): Promise<void> {
  const store = await readUses();
  if (store.orders.includes(orderId)) return;
  store.counts[code] = (store.counts[code] ?? 0) + 1;
  // Solo hace falta recordar los últimos pedidos para no contar dos veces el mismo aviso
  store.orders = [orderId, ...store.orders].slice(0, 150);
  await writeStoreKey(USES_KEY, store);
}

/** Lee el cupón que la web anotó en un pedido. */
export function couponFromNote(note: string | null | undefined): string | null {
  const match = String(note ?? "").match(/Cupón web:\s*([A-Z0-9]+)/);
  return match ? match[1] : null;
}

// ---- Validación ----

async function hasPaidOrders(email: string): Promise<boolean> {
  const { items: orders } = await tiendanube
    .getOrdersPage({ q: email, payment_status: "paid", per_page: 5 })
    .catch(() => ({ items: [] as { contact_email?: string; customer?: { email?: string } }[] }));
  return (orders as { contact_email?: string; customer?: { email?: string } }[]).some(
    (o) => (o.contact_email ?? o.customer?.email ?? "").toLowerCase() === email.toLowerCase(),
  );
}

/**
 * Decide si un cupón vale para este carrito y cuánto descuenta.
 * Siempre con precios y productos reales de Tiendanube, nunca con lo que manda el navegador.
 */
export async function evaluateCoupon(
  rawCode: unknown,
  items: CouponLine[],
  email?: string,
): Promise<CouponResult> {
  const code = normalizeCode(rawCode);
  if (!code) return { ok: false, message: "Escribí el código del cupón." };

  const coupon = await tiendanube.findCoupon(code);
  if (!coupon || !coupon.valid) return { ok: false, message: "Ese cupón no existe o ya no está activo." };
  if (coupon.type === "shipping") return { ok: false, message: "Ese cupón es de envío y no se puede usar en la tienda online." };

  const today = todayAR();
  const start = coupon.start_date?.slice(0, 10);
  const end = coupon.end_date?.slice(0, 10);
  if (start && today < start) return { ok: false, message: "Ese cupón todavía no está vigente." };
  if (end && today > end) return { ok: false, message: "Ese cupón ya venció." };

  const maxUses = num(coupon.max_uses);
  if (maxUses !== null) {
    const counted = (await couponUses())[coupon.code.toUpperCase()] ?? 0;
    if (Math.max(counted, coupon.used ?? 0) >= maxUses) return { ok: false, message: "Ese cupón ya alcanzó su límite de usos." };
  }

  // Precios reales de cada línea
  const products = await getProducts();
  const byVariant = new Map<number, { product: Product; price: number; onSale: boolean }>();
  for (const p of products) {
    for (const v of p.variants ?? []) {
      const onSale = v.promotionalPrice !== null && v.promotionalPrice < v.price;
      byVariant.set(v.id, { product: p, price: onSale ? (v.promotionalPrice as number) : v.price, onSale });
    }
  }
  const lines = items
    .map((i) => ({ ...i, info: byVariant.get(Number(i.variantId)) }))
    .filter((l): l is CouponLine & { info: NonNullable<typeof l.info> } => !!l.info && l.quantity > 0);
  const subtotal = lines.reduce((s, l) => s + l.info.price * l.quantity, 0);
  if (subtotal <= 0) return { ok: false, message: "Agregá productos al carrito para usar el cupón." };

  const minPrice = num(coupon.min_price);
  if (minPrice && subtotal < minPrice) {
    return { ok: false, message: `Ese cupón es para compras desde ${formatMoney(minPrice)}.` };
  }

  // Qué productos entran en el descuento
  const productIds = new Set((coupon.products ?? []).map((p) => String(p.id)));
  const categoryIds = new Set((coupon.categories ?? []).map((c) => Number(c.id)));
  let categoryOf = new Map<string, number[]>();
  if (categoryIds.size) {
    const raw = await Promise.all(
      [...new Set(lines.map((l) => l.info.product._id))].map((id) =>
        tiendanube.getProductById(Number(id)).catch(() => null),
      ),
    );
    categoryOf = new Map(
      raw.filter(Boolean).map((p) => [
        String(p!.id),
        ((p!.categories ?? []) as (number | { id: number })[]).map((c) => (typeof c === "object" ? c.id : c)),
      ]),
    );
  }
  const notes: string[] = [];
  const eligible = lines.filter((l) => {
    if (productIds.size && !productIds.has(l.info.product._id)) return false;
    if (categoryIds.size && !(categoryOf.get(l.info.product._id) ?? []).some((c) => categoryIds.has(c))) return false;
    if (!coupon.combines_with_other_discounts && l.info.onSale) return false;
    return true;
  });
  if (!eligible.length) {
    return {
      ok: false,
      message: coupon.combines_with_other_discounts
        ? "Ese cupón no aplica a los productos de tu carrito."
        : "Ese cupón no se combina con productos en oferta.",
    };
  }
  if (eligible.length < lines.length) notes.push("Se aplica solo a algunos productos de tu carrito.");

  if (coupon.first_consumer_purchase) {
    if (email) {
      if (await hasPaidOrders(email)) return { ok: false, message: "Ese cupón es solo para la primera compra." };
    } else {
      notes.push("Es solo para la primera compra.");
    }
  }

  const base = eligible.reduce((s, l) => s + l.info.price * l.quantity, 0);
  const value = num(coupon.value) ?? 0;
  let discount = coupon.type === "percentage" ? (base * Math.min(value, 100)) / 100 : Math.min(value, base);
  const cap = num(coupon.max_discount_amount);
  if (cap && discount > cap) discount = cap;
  discount = round2(discount);
  if (discount <= 0) return { ok: false, message: "Ese cupón no aplica a los productos de tu carrito." };

  return { ok: true, code: coupon.code.toUpperCase(), discount, label: couponLabel(coupon), note: notes.join(" ") || undefined };
}
