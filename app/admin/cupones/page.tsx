import type { Metadata } from "next";
import { requireSuperadmin } from "@/lib/auth/superadmin";
import { couponUses } from "@/lib/coupons";
import { tiendanube } from "@/lib/tiendanube/client";
import { EmptyState, PageHeader, Panel } from "../_components/ui";
import { CouponForm } from "./CouponForm";
import { CouponRow } from "./CouponRow";

export const metadata: Metadata = { title: "Cupones" };
export const dynamic = "force-dynamic";

export default async function CouponsPage() {
  await requireSuperadmin("/admin/cupones");
  const [coupons, uses] = await Promise.all([
    tiendanube.getCoupons().catch((error) => {
      console.error("[Cupones] No se pudieron leer:", error);
      return null;
    }),
    couponUses(),
  ]);

  return (
    <>
      <PageHeader
        title="Cupones"
        description="Códigos de descuento que el cliente escribe en el checkout. Se guardan en Tiendanube."
      />

      <div className="grid gap-3 lg:grid-cols-[1fr_1.1fr] lg:items-start">
        <Panel title="Nuevo cupón">
          <div className="p-5">
            <CouponForm />
          </div>
        </Panel>

        <Panel title={`Tus cupones (${coupons?.length ?? 0})`}>
          {coupons === null ? (
            <EmptyState title="No pudimos leer los cupones">Recargá la página en un momento.</EmptyState>
          ) : coupons.length === 0 ? (
            <EmptyState title="Todavía no hay cupones">
              Creá uno y compartí el código: el cliente lo escribe en el checkout y ve el descuento al instante.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-border">
              {coupons.map((c) => (
                <CouponRow
                  key={`${c.id}-${c.valid}`}
                  coupon={c}
                  used={Math.max(uses[c.code.toUpperCase()] ?? 0, c.used ?? 0)}
                />
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
