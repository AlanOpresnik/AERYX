"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { createCouponAction, type CouponFormState } from "./actions";

const input =
  "h-11 w-full rounded-xl border bg-transparent px-3.5 text-sm outline-none transition-[border-color] duration-150 placeholder:text-muted-foreground/70 focus:border-foreground/50";

function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("flex flex-col gap-1.5 text-sm", className)}>
      <span className="font-medium">
        {label}
        {hint && <span className="font-normal text-muted-foreground"> · {hint}</span>}
      </span>
      {children}
      {error && <span className="text-xs text-red-300">{error}</span>}
    </label>
  );
}

const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });

export function CouponForm() {
  const [state, action, pending] = useActionState<CouponFormState, FormData>(createCouponAction, { status: "idle" });
  const [code, setCode] = useState("");
  const [type, setType] = useState<"percentage" | "absolute">("percentage");
  const [value, setValue] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const errors = state.status === "error" ? (state.fields ?? {}) : {};
  const border = (key: string) => (errors[key] ? "border-red-400/60" : "border-border");

  useEffect(() => {
    if (state.status !== "saved") return;
    formRef.current?.reset();
    setCode("");
    setValue("");
    setMinPrice("");
    setType("percentage");
  }, [state]);

  const amount = Number(value);
  const summary =
    code && amount > 0
      ? `${code} da ${type === "percentage" ? `${amount}%` : money.format(amount)} de descuento${
          Number(minPrice) > 0 ? ` en compras desde ${money.format(Number(minPrice))}` : ""
        }.`
      : "Completá el código y el descuento.";

  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-5">
      <Field label="Código" hint="lo escribe el cliente" error={errors.code}>
        <input
          name="code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 40))}
          placeholder="AERYX10"
          autoComplete="off"
          spellCheck={false}
          className={cn(input, border("code"), "font-mono uppercase tracking-[0.08em]")}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tipo de descuento">
          <div role="radiogroup" className="grid h-11 grid-cols-2 rounded-xl border border-border p-1">
            {(
              [
                ["percentage", "Porcentaje"],
                ["absolute", "Monto fijo"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={type === key}
                onClick={() => setType(key)}
                className={cn(
                  "rounded-lg text-sm transition-colors duration-150",
                  type === key ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <input type="hidden" name="type" value={type} />
        </Field>
        <Field label={type === "percentage" ? "Porcentaje" : "Monto"} error={errors.value}>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
              {type === "percentage" ? "%" : "$"}
            </span>
            <input
              name="value"
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value.replace(/[^\d.,]/g, ""))}
              placeholder={type === "percentage" ? "10" : "5000"}
              className={cn(input, border("value"), "pl-8 tabular-nums")}
            />
          </div>
        </Field>
        <Field label="Compra mínima" hint="opcional" error={errors.minPrice}>
          <input
            name="minPrice"
            inputMode="numeric"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value.replace(/\D/g, ""))}
            placeholder="Sin mínimo"
            className={cn(input, border("minPrice"), "tabular-nums")}
          />
        </Field>
        <Field label="Usos máximos" hint="vacío = sin límite" error={errors.maxUses}>
          <input name="maxUses" inputMode="numeric" placeholder="Sin límite" className={cn(input, border("maxUses"), "tabular-nums")} />
        </Field>
        <Field label="Desde" hint="vacío = desde ya" error={errors.startsOn}>
          <input type="date" name="startsOn" className={cn(input, border("startsOn"), "[color-scheme:dark]")} />
        </Field>
        <Field label="Hasta (inclusive)" hint="vacío = sin fin" error={errors.endsOn}>
          <input type="date" name="endsOn" className={cn(input, border("endsOn"), "[color-scheme:dark]")} />
        </Field>
      </div>

      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="firstPurchase" className="mt-0.5 size-4 accent-foreground" />
        <span>
          Solo para la primera compra
          <span className="block text-xs text-muted-foreground">Lo puede usar quien no compró nunca con ese mail.</span>
        </span>
      </label>

      <p className="rounded-xl border border-border bg-foreground/[0.03] px-3.5 py-3 text-sm text-muted-foreground">{summary}</p>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-transform duration-150 ease-out active:scale-[0.97] disabled:opacity-60"
        >
          {pending && <Loader2 className="size-4 animate-spin" />}
          Crear cupón
        </button>
        {state.status === "saved" && (
          <span key={state.at} className="inline-flex items-center gap-1.5 text-sm text-emerald-300">
            <Check className="size-4" /> {state.code} creado
          </span>
        )}
        {state.status === "error" && (
          <span role="alert" className="text-sm text-red-300">
            {state.message}
          </span>
        )}
      </div>
    </form>
  );
}
