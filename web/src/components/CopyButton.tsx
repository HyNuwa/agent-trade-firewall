import { useState } from "react";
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

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  }

  const sizeClass = size === "sm" ? "px-2.5 py-1.5 text-xs gap-1.5" : "px-3.5 py-2 text-sm gap-2";
  const variantClass =
    variant === "accent"
      ? "bg-[var(--accent-emerald)] text-[var(--text-on-accent)] hover:bg-[var(--accent-emerald-hover)] font-medium"
      : variant === "subtle"
        ? "bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-interactive)] border border-transparent hover:border-[var(--border-subtle)]"
        : "bg-[var(--bg-interactive)] text-[var(--text-primary)] hover:bg-[var(--bg-interactive-hover)] border border-[var(--border-subtle)]";

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={ariaLabel ?? (label || "Copy to clipboard")}
      className={`inline-flex items-center justify-center whitespace-nowrap rounded-md transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] cursor-pointer ${sizeClass} ${variantClass} ${className}`}
    >
      {copied ? (
        <Check
          size={size === "sm" ? 14 : 16}
          weight="bold"
          className={variant === "accent" ? "text-[var(--text-on-accent)]" : "text-[var(--accent-emerald)]"}
        />
      ) : (
        <Copy size={size === "sm" ? 14 : 16} weight="regular" />
      )}
      {label ? <span>{copied ? copiedLabel : label}</span> : null}
    </button>
  );
}
