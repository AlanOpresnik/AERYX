"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Descripción recortada a 4 líneas con "Leer más".
 * El botón solo aparece si el texto realmente no entra.
 */
export function ExpandableDescription({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);
  const id = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      if (!open) setOverflows(el.scrollHeight > el.clientHeight + 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [open, text]);

  return (
    <div className="mt-5 max-w-lg">
      <p
        id={id}
        ref={ref}
        className={cn(
          "whitespace-pre-line text-pretty text-[15px] leading-relaxed text-muted-foreground",
          !open && "line-clamp-4",
          // Fundido en la última línea para que se note que sigue
          !open && overflows && "[mask-image:linear-gradient(to_bottom,black_60%,transparent)]",
        )}
      >
        {text}
      </p>
      {(overflows || open) && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={id}
          className="group mt-2 inline-flex items-center gap-1 text-sm font-medium text-foreground underline-offset-4 hover:underline"
        >
          {open ? "Leer menos" : "Leer más"}
          <ChevronDown
            className={cn("size-4 transition-transform duration-200 ease-out", open && "rotate-180")}
          />
        </button>
      )}
    </div>
  );
}
