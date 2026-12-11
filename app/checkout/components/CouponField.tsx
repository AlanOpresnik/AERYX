"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, TicketPercent, X } from "lucide-react";

export type AppliedCoupon = { code: string; discount: number; label: string; note?: string };
type Line = { variantId: number; quantity: number };

async function checkCoupon(code: string, items: Line[], email: string) {
  const res = await fetch("/api/coupons/validate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, items, email }),
  });
  return (await res.json()) as ({ ok: true } & AppliedCoupon) | { ok: false; message: string };
}

/**
 * "¿Tenés un cupón?" en el resumen del checkout.
 * El descuento lo calcula siempre el servidor; acá solo se muestra.
 */
export function CouponField({
  items,
  email,
  coupon,
  onChange,
}: {
  items: Line[];
  email: string;
  coupon: AppliedCoupon | null;
  onChange: (coupon: AppliedCoupon | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Si cambia el carrito, el descuento se recalcula (o se quita si ya no aplica)
  const itemsKey = items.map((i) => `${i.variantId}x${i.quantity}`).join(",");
  useEffect(() => {
    if (!coupon || !items.length) return;
    let cancelled = false;
    checkCoupon(coupon.code, items, email)
      .then((r) => {
        if (cancelled) return;
        if (r.ok) {
          if (r.discount !== coupon.discount || r.note !== coupon.note) onChange({ code: r.code, discount: r.discount, label: r.label, note: r.note });
        } else {
          onChange(null);
          setOpen(true);
          setCode(coupon.code);
          setError(r.message);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey]);

  const apply = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = code.trim();
    if (!value) {
      setError("Escribí el código del cupón.");
      inputRef.current?.focus();
      return;
    }
    setPending(true);
    setError(null);
    try {
      const r = await checkCoupon(value, items, email);
      if (r.ok) {
        onChange({ code: r.code, discount: r.discount, label: r.label, note: r.note });
        setCode("");
        setOpen(false);
      } else {
        setError(r.message);
        inputRef.current?.focus();
      }
    } catch {
      setError("No pudimos revisar el cupón. Probá de nuevo.");
    } finally {
      setPending(false);
    }
  };

  if (coupon) {
    return (
      <div className="coupon-applied flex items-start justify-between gap-3 border border-emerald-700/25 bg-emerald-50 px-3.5 py-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <TicketPercent className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-900">
              {coupon.code} <span className="font-medium normal-case tracking-normal text-emerald-800">· {coupon.label}</span>
            </p>
            {coupon.note && <p className="mt-0.5 text-xs text-emerald-900/70">{coupon.note}</p>}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            onChange(null);
            setError(null);
          }}
          aria-label={`Quitar el cupón ${coupon.code}`}
          className="-m-1 grid size-7 shrink-0 place-items-center text-emerald-900/60 transition-colors hover:text-emerald-950"
        >
          <X className="size-4" />
        </button>
      </div>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          requestAnimationFrame(() => inputRef.current?.focus());
        }}
        className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-black/60 underline-offset-4 transition-colors hover:text-black hover:underline"
      >
        <TicketPercent className="size-4" aria-hidden />
        ¿Tenés un cupón de descuento?
      </button>
    );
  }

  return (
    <form onSubmit={apply} noValidate className="coupon-open flex flex-col gap-2">
      <label htmlFor="coupon" className="text-[9px] font-bold uppercase tracking-[0.1em] text-black/60">
        Cupón de descuento
      </label>
      <div className="flex gap-2">
        <input
          ref={inputRef}
          id="coupon"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            if (error) setError(null);
          }}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="Ej: AERYX10"
          aria-invalid={!!error}
          aria-describedby={error ? "coupon-error" : undefined}
          className={`min-w-0 flex-1 border bg-white p-3 text-sm uppercase tracking-[0.08em] outline-none transition placeholder:normal-case placeholder:tracking-normal focus:border-black focus:ring-1 focus:ring-black ${
            error ? "border-red-500/60" : "border-black/15"
          }`}
        />
        <button
          type="submit"
          disabled={pending}
          className="flex w-24 shrink-0 items-center justify-center border border-black bg-black text-[10px] font-bold uppercase tracking-[0.16em] text-white transition hover:bg-[#222] active:scale-[0.98] disabled:opacity-60"
        >
          {pending ? <Loader2 className="size-4 animate-spin" aria-label="Revisando" /> : "Aplicar"}
        </button>
      </div>
      {error && (
        <p id="coupon-error" role="alert" className="text-xs text-red-700">
          {error}
        </p>
      )}
    </form>
  );
}
