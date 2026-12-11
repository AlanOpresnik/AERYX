import { NextRequest, NextResponse, after } from "next/server";
import crypto from "crypto";
import {
  revalidateProducts,
  revalidateOrders,
  revalidateCategories,
} from "@/lib/tiendanube/cache";
import { tiendanube } from "@/lib/tiendanube/client";
import { couponFromNote, recordCouponUse } from "@/lib/coupons";

export const dynamic = "force-dynamic";

function verifySignature(rawBody: string, signature: string): boolean {
  const secret = process.env.TIENDANUBE_CLIENT_SECRET;
  if (!secret) {
    console.error("[Webhook] TIENDANUBE_CLIENT_SECRET not configured");
    return false;
  }

  const calculated = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  try {
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(calculated),
    );
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("x-linkedstore-hmac-sha256");

    // Verify webhook signature
    // Sin firma válida no se procesa (antes, sin el header se salteaba la verificación)
    if (!signature || !verifySignature(rawBody, signature)) {
      console.error("[Webhook] Invalid signature");
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    const payload = JSON.parse(rawBody);
    const event = payload.event as string;

    console.log(`[Webhook] Received event: ${event}`);

    // Revalidate caches based on event type
    if (event?.startsWith("product/")) {
      revalidateProducts();
      console.log("[Webhook] Revalidated products cache");
    } else if (event?.startsWith("order/")) {
      revalidateOrders();
      console.log("[Webhook] Revalidated orders cache");
      // Pedido pagado con cupón de la web: suma un uso (después de responder, Tiendanube espera < 3 s)
      if (event === "order/paid" && payload.id) {
        after(async () => {
          try {
            const order = (await tiendanube.getOrderById(Number(payload.id))) as unknown as {
              id: number;
              owner_note?: string | null;
              note?: string | null;
            };
            const code = couponFromNote(order.owner_note) ?? couponFromNote(order.note);
            if (code) await recordCouponUse(code, order.id);
          } catch (error) {
            console.error("[Webhook] No se pudo contar el uso del cupón:", error);
          }
        });
      }
    } else if (event?.startsWith("category/")) {
      revalidateCategories();
      console.log("[Webhook] Revalidated categories cache");
    }

    // Respond quickly (Tiendanube requires < 3 seconds)
    return NextResponse.json({ received: true }, { status: 200 });
  } catch (error) {
    console.error("[Webhook] Error processing webhook:", error);
    return NextResponse.json({ received: true }, { status: 200 });
  }
}
