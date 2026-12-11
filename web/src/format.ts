export const NO_DATA_TEXT = "ไม่มีข้อมูล";

export function formatNumber(v: number | null | undefined, digits = 0): string {
  if (v == null || !Number.isFinite(v)) return NO_DATA_TEXT;
  return v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Million-baht figures in the unit a Thai reader would say aloud. */
export function formatMillionBaht(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return NO_DATA_TEXT;
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(2)} ล้านล้านบาท`;
  if (Math.abs(v) >= 1_000) return `${formatNumber(v / 1_000, 1)} พันล้านบาท`;
  return `${formatNumber(v, 1)} ล้านบาท`;
}

export function formatPercent(v: number | null | undefined, digits = 1): string {
  return v == null || !Number.isFinite(v) ? NO_DATA_TEXT : `${formatNumber(v * 100, digits)}%`;
}

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
