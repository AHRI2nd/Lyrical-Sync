import { useLayoutEffect, useRef, type ReactNode } from "react";

export function SettingsTabBar({ children }: { children: ReactNode }) {
  return <div className="ls-settings-tabs flex min-w-0 overflow-x-auto overflow-y-hidden border-b border-[var(--ls-border-subtle)] shrink-0">{children}</div>;
}

export function TabBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const button = buttonRef.current;
    const bar = button?.closest<HTMLElement>(".ls-settings-tabs");
    if (!active || !button || !bar) return;
    const tabRect = button.getBoundingClientRect();
    const barRect = bar.getBoundingClientRect();
    const scale = bar.offsetWidth > 0 && barRect.width > 0 ? barRect.width / bar.offsetWidth : 1;
    // Round outward for integer scroll positions, ignoring floating-point noise at whole pixels.
    if (tabRect.left < barRect.left) bar.scrollLeft += Math.floor((tabRect.left - barRect.left) / scale + 1e-6);
    else if (tabRect.right > barRect.right) bar.scrollLeft += Math.ceil((tabRect.right - barRect.right) / scale - 1e-6);
  }, [active]);

  return (
    <button
      ref={buttonRef}
      onClick={onClick}
      aria-pressed={active}
      className={`ls-button ${[
        "ls-settings-tab shrink-0 whitespace-nowrap rounded-none px-3 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px focus-visible:outline-offset-[-2px]",
        active
          ? "text-[var(--ls-accent)] border-transparent border-b-[var(--ls-accent)]"
          : "text-[var(--ls-text-secondary)] border-transparent hover:text-[var(--ls-text)]",
      ].join(" ")}`}
    >
      {children}
    </button>
  );
}
