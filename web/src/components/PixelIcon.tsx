// Mako's 16-unit pixel glyph library. Controls supply their own accessible label.
const glyphs = {
  arrow: "M8 2h2v2H8zM10 4h2v2h-2zM12 6h2v1h2v2h-2v1h-2V9H1V7h11zM10 10h2v2h-2zM8 12h2v2H8z",
  upRight: "M5 2h9v9h-2V6h-2V4H5zM8 6h2v2H8zM6 8h2v2H6zM4 10h2v2H4zM2 12h2v2H2z",
  play: "M3 1h2v1h2v2h3v2h3v1h2v2h-2v1h-3v2H7v2H5v1H3z",
  terminal: "M1 3h2v2H1zM3 5h2v2H3zM5 7h2v2H5zM3 9h2v2H3zM1 11h2v2H1zM8 11h7v2H8z",
  search: "M3 1h6v2H3zM1 3h2v6H1zM9 3h2v6H9zM3 9h8v2H3zM11 11h2v2h-2zM13 13h2v2h-2z",
  check: "M1 8h2v2H1zM3 10h2v2H3zM5 12h2v2H5zM7 10h2v2H7zM9 8h2v2H9zM11 6h2v2h-2zM13 4h2v2h-2z",
  layers: "M7 1h2v1h2v1h2v1h2v2h-2v1h-2v1H9v1H7V8H5V7H3V6H1V4h2V3h2V2h2zM1 9h2v1h2v1h2v1h2v-1h2v-1h2V9h2v2h-2v1h-2v1H9v1H7v-1H5v-1H3v-1H1z",
  copy: "M1 1h10v2H3v8H1zM5 5h10v10H5zM7 7v6h6V7z",
  menu: "M1 3h14v2H1zM1 7h14v2H1zM1 11h14v2H1z",
  close: "M2 2h2v2H2zM12 2h2v2h-2zM4 4h2v2H4zM10 4h2v2h-2zM6 6h4v4H6zM4 10h2v2H4zM10 10h2v2h-2zM2 12h2v2H2zM12 12h2v2h-2z",
};

export function PixelIcon({ name, size = 16 }: { name: keyof typeof glyphs; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 16 16" fill="currentColor">
      <path fillRule="evenodd" d={glyphs[name]} />
    </svg>
  );
}
