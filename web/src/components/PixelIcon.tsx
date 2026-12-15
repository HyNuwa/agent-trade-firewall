import type { SVGProps } from "react";
import { ArrowRight } from "pixelarticons/react/ArrowRight.js";
import { Check } from "pixelarticons/react/Check.js";
import { Close } from "pixelarticons/react/Close.js";
import { Code } from "pixelarticons/react/Code.js";
import { Copy } from "pixelarticons/react/Copy.js";
import { CornerUpRight } from "pixelarticons/react/CornerUpRight.js";
import { Cpu } from "pixelarticons/react/Cpu.js";
import { CrossGlyph } from "pixelarticons/react/CrossGlyph.js";
import { ExternalLink } from "pixelarticons/react/ExternalLink.js";
import { Grid3x3 } from "pixelarticons/react/Grid3x3.js";
import { Lock } from "pixelarticons/react/Lock.js";
import { Menu } from "pixelarticons/react/Menu.js";
import { Play } from "pixelarticons/react/Play.js";
import { Search } from "pixelarticons/react/Search.js";
import { ShieldSharp } from "pixelarticons/react/ShieldSharp.js";
import { SlidersHorizontal } from "pixelarticons/react/SlidersHorizontal.js";
import { Sparkles } from "pixelarticons/react/Sparkles.js";
import { Terminal } from "pixelarticons/react/Terminal.js";
import { WarningDiamond } from "pixelarticons/react/WarningDiamond.js";
import { Zap } from "pixelarticons/react/Zap.js";

type PixelIconComponent = (props: SVGProps<SVGSVGElement>) => React.JSX.Element;

const ICONS = {
  arrow: ArrowRight,
  upRight: ExternalLink,
  cornerUpRight: CornerUpRight,
  play: Play,
  terminal: Terminal,
  search: Search,
  check: Check,
  layers: Grid3x3,
  copy: Copy,
  menu: Menu,
  close: Close,
  shield: ShieldSharp,
  lock: Lock,
  zap: Zap,
  sliders: SlidersHorizontal,
  warning: WarningDiamond,
  code: Code,
  cpu: Cpu,
  sparkles: Sparkles,
  cross: CrossGlyph,
} as const satisfies Record<string, PixelIconComponent>;

export type PixelIconName = keyof typeof ICONS;

type PixelIconProps = {
  name: PixelIconName;
  size?: number;
  className?: string;
};

/**
 * Pixel-grid icon adapter backed by pixelarticons (24x24 strict grid).
 * Parent controls provide their own accessible labels.
 */
export function PixelIcon({ name, size = 16, className }: PixelIconProps) {
  const Icon = ICONS[name];
  return (
    <Icon
      aria-hidden="true"
      width={size}
      height={size}
      className={className}
      style={{ flexShrink: 0 }}
    />
  );
}
