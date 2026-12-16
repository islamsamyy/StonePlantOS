"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Magic UI-inspired BorderBeam: animated glowing gradient border highlight.
 */
export function BorderBeam({
  className = "",
  durationSec = 8,
}: {
  className?: string;
  durationSec?: number;
}) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 rounded-[inherit] border border-transparent [mask-clip:padding-box,border-box] [mask-composite:intersect] [mask-image:linear-gradient(transparent,transparent),linear-gradient(#000,#000)] ${className}`}
    >
      <div
        style={{
          animationDuration: `${durationSec}s`,
          background:
            "conic-gradient(from 0deg, transparent 0deg 260deg, var(--tertiary) 300deg, var(--primary) 340deg, transparent 360deg)",
        }}
        className="absolute -inset-[100%] animate-spin opacity-65"
      />
    </div>
  );
}

/**
 * Magic UI-inspired MagicCard: cursor-tracking radial spotlight border/surface glow.
 */
export function MagicCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    setPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    });
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setPos((p) => ({ ...p, active: false }))}
      className={`relative overflow-hidden ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: pos.active ? 1 : 0,
          background: `radial-gradient(320px circle at ${pos.x}px ${pos.y}px, color-mix(in srgb, var(--tertiary) 14%, transparent), transparent 70%)`,
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

/**
 * Magic UI-inspired NumberTicker: smooth count-up when scrolled into view.
 */
export function NumberTicker({
  value,
  prefix = "",
  suffix = "",
  decimals = 0,
  className = "",
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [display, setDisplay] = useState(value);
  const hasAnimated = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || hasAnimated.current) return;

    const run = () => {
      if (hasAnimated.current) return;
      hasAnimated.current = true;
      const start = performance.now();
      const duration = 900;
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        setDisplay(value * eased);
        if (progress < 1) requestAnimationFrame(tick);
        else setDisplay(value);
      };
      requestAnimationFrame(tick);
    };

    if (typeof IntersectionObserver === "undefined") {
      run();
      return;
    }

    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          run();
          obs.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [value]);

  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(display);

  return (
    <span ref={ref} className={className} dir="ltr">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/**
 * Magic UI-inspired Marquee: smooth infinite horizontal ticker (always LTR track for seamless loop).
 */
export function MarqueeStrip({
  items,
}: {
  items: { icon: string; text: string }[];
}) {
  const doubled = [...items, ...items];
  return (
    <div
      dir="ltr"
      className="relative overflow-hidden border-y border-outline/30 bg-surface-container-low/80 py-3"
    >
      <div className="pointer-events-none absolute inset-y-0 left-0 w-16 z-10 bg-gradient-to-r from-surface to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-16 z-10 bg-gradient-to-l from-surface to-transparent" />
      <div className="animate-marquee gap-4">
        {doubled.map((item, idx) => (
          <div
            key={`${item.text}-${idx}`}
            className="inline-flex items-center gap-2 rounded-full border border-outline/35 bg-surface px-4 py-1.5 text-xs font-mono font-semibold text-primary shrink-0 shadow-xs"
          >
            <span className="material-symbols-outlined text-[15px] text-tertiary">
              {item.icon}
            </span>
            <span>{item.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
