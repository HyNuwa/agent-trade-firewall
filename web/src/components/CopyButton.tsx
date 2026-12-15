import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "@phosphor-icons/react";

type CopyButtonProps = {
  text: string;
  label?: string;
  copiedLabel?: string;
  size?: "sm" | "md";
  variant?: "default" | "accent" | "subtle";
  className?: string;
  ariaLabel?: string;
};

export function CopyButton({
  text,
  label = "Copy",
  copiedLabel = "Copied",
  size = "sm",
  variant = "default",
  className = "",
  ariaLabel,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  function markCopied() {
    setCopied(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, 1800);
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      markCopied();
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
        markCopied();
      } finally {
        document.body.removeChild(textarea);
      }
    }
  }

  const iconSize = size === "sm" ? 14 : 16;
  const sizeClass = size === "sm" ? "px-2.5 py-1.5 text-xs" : "px-3.5 py-2 text-sm";
  const variantClass =
    variant === "accent"
      ? "bg-[var(--accent-neon)] text-[var(--text-on-accent)] hover:bg-[var(--accent-emerald-hover)] font-medium"
      : variant === "subtle"
        ? "bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-interactive)] border border-transparent hover:border-[var(--border-subtle)]"
        : "bg-[var(--bg-interactive)] text-[var(--text-primary)] hover:bg-[var(--bg-interactive-hover)] border border-[var(--border-subtle)]";

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={ariaLabel ?? (label || "Copy to clipboard")}
      className={`inline-flex items-center justify-center whitespace-nowrap rounded-md cursor-pointer ${sizeClass} ${variantClass} ${className}`}
    >
      <span className="copy-morph-wrap">
        <span className="copy-morph-layer" data-visible={!copied} aria-hidden={copied}>
          <Copy size={iconSize} weight="regular" />
          {label ? <span>{label}</span> : null}
        </span>
        <span className="copy-morph-layer" data-visible={copied} aria-hidden={!copied}>
          <Check
            size={iconSize}
            weight="bold"
            className={
              variant === "accent"
                ? "text-[var(--text-on-accent)]"
                : "text-[var(--accent-neon)]"
            }
          />
          {label ? <span>{copiedLabel}</span> : null}
        </span>
      </span>
    </button>
  );
}
