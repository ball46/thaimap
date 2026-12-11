import type { Lens, LensCategory } from "../../../shared/contracts";
import { chipText, colorFor } from "../color";
import { lensValue } from "../lensValue";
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
  categories: (LensCategory & { count: number })[];
  caveat: string;
  singleYearNote: string | null;
  /** for a lens with its own years, when the slider sits outside them */
  yearsNote: string | null;
}

const fmtEnd = (v: number) => formatNumber(v, Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2);

export function legendModel(lens: Lens, year: number, gppYears: readonly number[]): LegendModel {
  const vals = Object.keys(lens.values).map((tis) => lensValue(lens, tis, year, gppYears));
  const own = lens.perYear ? lens.years : undefined;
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
      : `ข้อมูลปีเดียว (สำมะโน ${lens.singleYearBE ?? ""}) ไม่เปลี่ยนตามแถบปี${lens.singleYearBE !== be(year) ? ` ขณะนี้แถบปีอยู่ที่ พ.ศ. ${be(year)}` : ""}`,
    yearsNote: own && !own.includes(year)
      ? `เลนส์นี้มีข้อมูลปี พ.ศ. ${be(own[0]!)}${own.length > 1 ? `–${be(own.at(-1)!)}` : ""}`
      : null,
  };
  if (m.kind === "categorical") {
    const counts = new Map<string, number>();
    for (const v of vals) if (typeof v === "string") counts.set(v, (counts.get(v) ?? 0) + 1);
    m.categories = (lens.categories ?? [])
      .map((c) => ({ ...c, count: counts.get(c.key) ?? 0 }))
      .filter((c) => c.count > 0)
      .sort((a, b) => b.count - a.count);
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

/** The legend's markup; `open` shows the details that phones fold away. */
export function legendHtml(m: LegendModel, open: boolean): string {
  const parts = [`<h2>${escapeHtml(m.title)}</h2>`];
  if (m.subtitle) parts.push(`<p class="sub">${escapeHtml(m.subtitle)}</p>`);
  parts.push(`<p class="unit">หน่วย: ${escapeHtml(m.unit)}</p>`);
  if (m.kind === "categorical") {
    parts.push(`<ul class="swatches">${m.categories
      .map((c) => `<li><span class="chip" style="background:${c.color};color:${chipText(c.color)}">${escapeHtml(c.short)}</span>${escapeHtml(c.th)} <span class="num">(${c.count})</span></li>`)
      .join("")}</ul>`);
  } else if (m.bins.length) {
    const max = Math.max(1, ...m.bins);
    const w = 288 / m.bins.length;
    const bars = m.bins.map((n, i) => {
      const h = n ? Math.max(2, (n / max) * 36) : 0;
      return `<rect x="${(i * w + 0.5).toFixed(1)}" y="${(38 - h).toFixed(1)}" width="${(w - 1).toFixed(1)}" height="${h.toFixed(1)}" fill="${m.binColors[i]}"/>`;
    }).join("");
    const strip = m.binColors.map((c, i) => `<rect x="${(i * w).toFixed(1)}" y="1" width="${(w + 0.6).toFixed(1)}" height="9" fill="${c}"/>`).join("");
    const mid = (h: number) => (m.mid ? `<line x1="144" x2="144" y1="0" y2="${h}" stroke="#efe6d2" stroke-dasharray="2 2" stroke-width="1"/>` : "");
    parts.push(`<svg class="hist" viewBox="0 0 288 40" role="img" aria-label="ฮิสโทแกรมจำนวนจังหวัดตามค่า">${bars}${mid(40)}</svg>`);
    parts.push(`<svg class="strip" viewBox="0 0 288 11" aria-hidden="true">${strip}${mid(11)}</svg>`);
    parts.push(`<div class="ends"><span>${m.ends[0]}</span>${m.mid ? `<span>${escapeHtml(m.mid)}</span>` : ""}<span>${m.ends[1]}</span></div>`);
  }
  if (m.noData) parts.push(`<span class="nodata"><i></i>ไม่มีข้อมูล ${m.noData} จังหวัด</span>`);
  if (m.singleYearNote) parts.push(`<p class="single-year">${escapeHtml(m.singleYearNote)}</p>`);
  if (m.yearsNote) parts.push(`<p class="single-year">${escapeHtml(m.yearsNote)}</p>`);
  parts.push(`<button type="button" class="icon-btn caveat-toggle" aria-expanded="${open}" aria-controls="legend-caveat" aria-label="${open ? "ซ่อน" : "แสดง"}รายละเอียดและข้อควรระวัง">${open ? "▴" : "▾"}</button>`);
  parts.push(`<p class="caveat" id="legend-caveat">${escapeHtml(m.caveat)}</p>`);
  return parts.join("");
}

export function renderLegend(el: HTMLElement, m: LegendModel): void {
  // phones fold the histogram, unit and caveat behind a button; the open state lives on the element across re-renders
  el.innerHTML = legendHtml(m, el.classList.contains("show-caveat"));
  el.querySelector(".caveat-toggle")!.addEventListener("click", () => {
    el.classList.toggle("show-caveat");
    renderLegend(el, m);
  });
}
