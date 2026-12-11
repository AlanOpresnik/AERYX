import { NextResponse } from "next/server";
import { evaluateCoupon } from "@/lib/coupons";

export const dynamic = "force-dynamic";

/** El checkout pregunta si un cupón vale para el carrito y cuánto descuenta. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const items = Array.isArray(body?.items) ? body.items.slice(0, 50) : [];
  try {
    const result = await evaluateCoupon(
      body?.code,
      items.map((i: { variantId?: unknown; quantity?: unknown }) => ({
        variantId: Number(i?.variantId),
        quantity: Number(i?.quantity),
      })),
      typeof body?.email === "string" && body.email.includes("@") ? body.email.trim() : undefined,
    );
    return NextResponse.json(result);
  } catch (error) {
    console.error("[Cupones] Error validando:", error);
    return NextResponse.json({ ok: false, message: "No pudimos revisar el cupón. Probá de nuevo." }, { status: 500 });
  }
}
