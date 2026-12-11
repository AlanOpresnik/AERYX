"use client";

import { useState, useTransition } from "react";
import { Check, Copy, Trash2 } from "lucide-react";
import { couponLabel, couponStatus, formatMoney, toNumber } from "@/lib/coupon-utils";
import type { TiendanubeCoupon } from "@/lib/tiendanube/types";
import { cn } from "@/lib/utils";
import { deleteCouponAction, setCouponActive } from "./actions";

const STATUS = {
  activo: { label: "Activo", className: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200" },
  programado: { label: "Programado", className: "border-sky-400/30 bg-sky-400/10 text-sky-200" },
  pausado: { label: "Pausado", className: "border-border bg-foreground/5 text-muted-foreground" },
  vencido: { label: "Vencido", className: "border-border bg-foreground/5 text-muted-foreground" },
  agotado: { label: "Agotado", className: "border-amber-400/30 bg-amber-400/10 text-amber-200" },
};

const fmt = (d: string) =>
  new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${d.slice(0, 10)}T12:00:00Z`),
  );

function details(c: TiendanubeCoupon, used: number): string[] {
  const out: string[] = [];
  const max = toNumber(c.max_uses);
  out.push(max !== null ? `${used} de ${max} usos` : `${used} ${used === 1 ? "uso" : "usos"}`);
  const min = toNumber(c.min_price);
  if (min) out.push(`Desde ${formatMoney(min)}`);
  if (c.start_date && c.end_date) out.push(`Del ${fmt(c.start_date)} al ${fmt(c.end_date)}`);
  else if (c.end_date) out.push(`Hasta el ${fmt(c.end_date)}`);
  else if (c.start_date) out.push(`Desde el ${fmt(c.start_date)}`);
  if (c.first_consumer_purchase) out.push("Primera compra");
  if (c.products?.length || c.categories?.length) out.push("Solo algunos productos");
  return out;
}

export function CouponRow({ coupon: c, used }: { coupon: TiendanubeCoupon; used: number }) {
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const status = couponStatus(c, used);
  const badge = STATUS[status];
  const webOnly = c.type !== "shipping";

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "No se pudo completar.");
    });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(c.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  return (
    <li className={cn("flex flex-col gap-3 p-5 sm:flex-row sm:items-start", pending && "opacity-60")}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={copy}
            title="Copiar código"
            className="inline-flex items-center gap-1.5 rounded-lg font-mono text-sm font-medium tracking-[0.06em] hover:text-foreground/80"
          >
            {c.code}
            {copied ? <Check className="size-3.5 text-emerald-300" /> : <Copy className="size-3.5 text-muted-foreground" />}
          </button>
          <span className="text-sm text-muted-foreground">{couponLabel(c)}</span>
          <span className={cn("rounded-full border px-2.5 py-0.5 text-xs font-medium", badge.className)}>{badge.label}</span>
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">{details(c, used).join(" · ")}</p>
        {!webOnly && (
          <p className="mt-1.5 text-xs text-amber-200/80">Los cupones de envío no se pueden usar en el checkout de la web.</p>
        )}
        {error && (
          <p role="alert" className="mt-2 text-xs text-red-300">
            {error}
          </p>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1">
        {confirming ? (
          <>
            <span className="mr-1 text-xs text-muted-foreground">¿Borrar {c.code}?</span>
            <button
              type="button"
              onClick={() => run(() => deleteCouponAction(c.id))}
              disabled={pending}
              className="h-8 rounded-full bg-red-400/90 px-3 text-xs font-medium text-[#070707]"
            >
              Sí, borrar
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground">
              No
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => run(() => setCouponActive(c.id, !c.valid))}
              disabled={pending || status === "vencido"}
              className="h-8 rounded-full border border-border px-3 text-xs transition-colors hover:border-foreground/30 disabled:opacity-40"
            >
              {c.valid ? "Pausar" : "Activar"}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(true)}
              aria-label="Borrar"
              title="Borrar"
              className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-red-400/10 hover:text-red-300"
            >
              <Trash2 className="size-4" />
            </button>
          </>
        )}
      </div>
    </li>
  );
}
