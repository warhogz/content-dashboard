/** Font size classes for a big tile number: 3 and 4 digits get smaller so the tile never overflows. */
export function bigNumberClass(value: number, size: "84" | "76" = "84") {
  const digits = String(Math.abs(Math.round(value))).length;
  if (digits >= 4) return "text-[34px] sm:text-[52px]";
  if (digits === 3) return "text-[42px] sm:text-[64px]";
  return size === "76" ? "text-[52px] sm:text-[76px]" : "text-[52px] sm:text-[84px]";
}
