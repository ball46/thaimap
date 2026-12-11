import type { Lens } from "../../../shared/contracts";
import { SECTORS, type SectorKey } from "../../../shared/sectors";
import { colorFor, SECTOR_COLORS } from "../color";
import { escapeHtml, formatNumber } from "../format";
import { be } from "../app";

const BINS = 24;

/** Counts per bin over the domain; values outside it fall into the end bins; null is ignored. */
export function histogramBins(values: (number | null)[], domain: [number, number], bins: number): number[] {
  const out = new Array<number>(bins).fill(0);
  const [lo, hi] = domain;
  for (const v of values) {
    if (v == null || !Number.isFinite(v)) continue;
    const t = hi === lo ? 0.5 : (v - lo) / (hi - lo);
    out[Math.min(bins - 1, Math.max(0, Math.floor(t * bins)))]!++;
  }
  return out;
}

export interface LegendModel {
  title: string;
  subtitle: string | null;
  unit: string;
  kind: "continuous" | "categorical";
  bins: number[];
  binColors: string[];
  ends: [string, string];
  mid: string | null;
  noData: number;
  categories: { key: SectorKey; count: number }[];
  caveat: string;
  singleYearNote: string | null;
}

const fmtEnd = (v: number) => formatNumber(v, Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2);

export function legendModel(lens: Lens, yearIndex: number, years: number[]): LegendModel {
  const vals = Object.values(lens.values).map((v) => (lens.perYear ? v[yearIndex] : v[0]) ?? null);
  const noData = vals.filter((v) => v == null).length;
  const m: LegendModel = {
    title: lens.th,
    subtitle: lens.subtitle ?? null,
    unit: lens.unit,
    kind: lens.scale === "categorical" ? "categorical" : "continuous",
    bins: [],
    binColors: [],
    ends: ["", ""],
    mid: null,
    noData,
    categories: [],
    caveat: lens.caveat,
    singleYearNote: lens.perYear
      ? null
      : `ข้อมูลปีเดียว (สำมะโน ${lens.singleYearBE ?? ""}) ไม่เปลี่ยนตามแถบปี${years[yearIndex] != null && lens.singleYearBE !== be(years[yearIndex]!) ? ` ขณะนี้แถบปีอยู่ที่ พ.ศ. ${be(years[yearIndex]!)}` : ""}`,
  };
  if (m.kind === "categorical") {
    const counts = new Map<SectorKey, number>();
    for (const v of vals) if (typeof v === "string") counts.set(v as SectorKey, (counts.get(v as SectorKey) ?? 0) + 1);
    m.categories = [...counts].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
    return m;
  }
  if (!lens.domain) return m;
  const nums = vals.filter((v): v is number => typeof v === "number");
  const [lo, hi] = lens.domain;
  if (lens.scale === "diverging") {
    const pos = nums.filter((v) => v > 0).map(Math.log);
    m.bins = histogramBins(pos, [Math.log(lo), Math.log(hi)], BINS);
    m.binColors = m.bins.map((_, i) => colorFor(lens, Math.exp(Math.log(lo) + ((i + 0.5) / BINS) * (Math.log(hi) - Math.log(lo)))));
    m.mid = "1 = เท่าค่าเฉลี่ยประเทศ";
  } else {
    m.bins = histogramBins(nums, [lo, hi], BINS);
    m.binColors = m.bins.map((_, i) => colorFor(lens, lo + ((i + 0.5) / BINS) * (hi - lo)));
  }
  m.ends = [`≤ ${fmtEnd(lo)}`, `≥ ${fmtEnd(hi)}`];
  return m;
}

const sectorTh = (k: SectorKey) => SECTORS.find((s) => s.key === k)?.th ?? k;

export function renderLegend(el: HTMLElement, m: LegendModel): void {
  const parts = [`<h2>${escapeHtml(m.title)}</h2>`];
  if (m.subtitle) parts.push(`<p class="sub">${escapeHtml(m.subtitle)}</p>`);
  parts.push(`<p class="unit">หน่วย: ${escapeHtml(m.unit)}</p>`);
  if (m.kind === "categorical") {
    parts.push(`<ul class="swatches">${m.categories
      .map((c) => `<li><span class="chip" style="background:${SECTOR_COLORS[c.key]}">${c.key}</span>${escapeHtml(sectorTh(c.key))} <span class="num">(${c.count})</span></li>`)
      .join("")}</ul>`);
  } else if (m.bins.length) {
    const max = Math.max(1, ...m.bins);
    const w = 288 / m.bins.length;
    const bars = m.bins.map((n, i) => {
      const h = n ? Math.max(2, (n / max) * 36) : 0;
      return `<rect x="${(i * w + 0.5).toFixed(1)}" y="${(38 - h).toFixed(1)}" width="${(w - 1).toFixed(1)}" height="${h.toFixed(1)}" fill="${m.binColors[i]}"/>`;
    }).join("");
    const strip = m.binColors.map((c, i) => `<rect x="${(i * w).toFixed(1)}" y="42" width="${(w + 0.6).toFixed(1)}" height="9" fill="${c}"/>`).join("");
    const midMark = m.mid ? `<line x1="144" x2="144" y1="0" y2="53" stroke="#efe6d2" stroke-dasharray="2 2" stroke-width="1"/>` : "";
    parts.push(`<svg viewBox="0 0 288 54" role="img" aria-label="ฮิสโทแกรมจำนวนจังหวัดตามค่า">${bars}${strip}${midMark}</svg>`);
    parts.push(`<div class="ends"><span>${m.ends[0]}</span>${m.mid ? `<span>${escapeHtml(m.mid)}</span>` : ""}<span>${m.ends[1]}</span></div>`);
  }
  if (m.noData) parts.push(`<span class="nodata"><i></i>ไม่มีข้อมูล ${m.noData} จังหวัด</span>`);
  if (m.singleYearNote) parts.push(`<p class="single-year">${escapeHtml(m.singleYearNote)}</p>`);
  // phones fold the caveat behind a button; the open state lives on the legend element across re-renders
  const open = el.classList.contains("show-caveat");
  parts.push(`<button type="button" class="caveat-toggle" aria-expanded="${open}" aria-controls="legend-caveat">ข้อควรระวังในการอ่าน ${open ? "▴" : "▾"}</button>`);
  parts.push(`<p class="caveat" id="legend-caveat">${escapeHtml(m.caveat)}</p>`);
  el.innerHTML = parts.join("");
  el.querySelector(".caveat-toggle")!.addEventListener("click", () => {
    el.classList.toggle("show-caveat");
    renderLegend(el, m);
  });
}
