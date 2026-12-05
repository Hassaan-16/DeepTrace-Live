/** Mix two #rrggbb colors by t in [0,1]. */
export function mixHex(a: string, b: string, t: number): string {
  const clamp = Math.max(0, Math.min(1, t));
  const parse = (hex: string) => {
    const h = hex.replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  };
  const A = parse(a);
  const B = parse(b);
  const r = Math.round(A.r + (B.r - A.r) * clamp);
  const g = Math.round(A.g + (B.g - A.g) * clamp);
  const bl = Math.round(A.b + (B.b - A.b) * clamp);
  return `#${[r, g, bl].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}
