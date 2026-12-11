import type { Lens, LensesJson, ProvincesJson } from "../../../shared/contracts";
import { PROVINCE_BY_TIS } from "../../../shared/provinces";
import { SECTORS, YIELDS, type SectorKey } from "../../../shared/sectors";
import { be } from "../app";
import { escapeHtml, formatMillionBaht, formatNumber, formatPercent, NO_DATA_TEXT } from "../format";
import { lensValue } from "../lensValue";
import { CAPITAL_TITLE, SCIENCE_SUBTITLE } from "./capitalCard";

export interface PanelModel {
  tis: string;
  name: string;
  en: string;
  yearBE: number;
  yearNote: string;
  badges: { label: string; ruleText: string; earned: boolean }[];
  yields: { th: string; valueText: string }[];
  sectors: { key: SectorKey; th: string; share: number | null; nationalShare: number | null }[];
  trend: { year: number; lq: number | null }[];
  rank: string;
  lensRows: { th: string; valueText: string }[];
  population: string;
}

const sectorTh = (k: SectorKey) => SECTORS.find((s) => s.key === k)!.th;

function lensValueText(lens: Lens, v: number | string | null | undefined): string {
  if (v == null) return NO_DATA_TEXT;
  if (typeof v === "string") return lens.categories?.find((c) => c.key === v)?.th ?? v;
  const digits = Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2;
  return `${formatNumber(v, digits)} ${lens.unit}`;
}

/** The panel for one province in `year` (CE); a year without GPP data shows no-data rows. */
export function panelModel(tis: string, year: number, data: ProvincesJson, lenses: LensesJson): PanelModel {
  const p = data.provinces[tis]!;
  const prov = PROVINCE_BY_TIS.get(tis);
  const i = data.years.indexOf(year);
  const status = i >= 0 ? data.yearStatus[i] : undefined;
  const badges: PanelModel["badges"] = [];
  if (data.engineerCapital[i]?.top[0]?.tis === tis) {
    badges.push({ label: CAPITAL_TITLE, ruleText: `${SCIENCE_SUBTITLE}: ${data.rules.texts.engineerCapital}`, earned: true });
  }
  const spec = p.specialty[i];
  if (p.yields.gold[i] == null) badges.push({ label: "ไม่มีข้อมูลในปีนี้", ruleText: "สศช. ไม่มีตัวเลขของจังหวัดนี้ในปีที่เลือก", earned: false });
  else badges.push(spec
    ? { label: `ความถนัด: ${sectorTh(spec)}`, ruleText: `LQ ${formatNumber(p.specialtyLq[i], 2)} · ${data.rules.texts.specialty}`, earned: true }
    : { label: "ยังไม่มีความถนัดที่ผ่านเกณฑ์", ruleText: data.rules.texts.specialty, earned: false });

  const gpp = p.yields.gold[i];
  const natGdp = data.national.yields.gold[i];
  const sectors = SECTORS.map((s) => {
    const v = p.sectors[s.key][i], nv = data.national.sectors[s.key][i];
    return {
      key: s.key, th: s.th,
      share: v != null && gpp ? v / gpp : null,
      nationalShare: nv != null && natGdp ? nv / natGdp : null,
    };
  }).sort((a, b) => (b.share ?? -1) - (a.share ?? -1));

  const rank = p.scienceRank[i];
  const total = p.scienceRank.length ? Object.values(data.provinces).filter((x) => x.scienceRank[i] != null).length : 0;
  return {
    tis,
    name: prov?.th ?? tis,
    en: prov?.en ?? "",
    yearBE: be(year),
    yearNote: status === "preliminary" ? "ตัวเลขเบื้องต้น" : status === "revised" ? "ตัวเลขปรับปรุง" : "",
    badges,
    yields: YIELDS.map((y) => ({ th: y.th, valueText: formatMillionBaht(p.yields[y.key][i]) })),
    sectors,
    trend: data.years.map((year, k) => ({ year, lq: p.scienceLq[k] ?? null })),
    rank: rank == null ? NO_DATA_TEXT : `${rank} / ${total}`,
    lensRows: lenses.lenses.map((l) => {
      const v = lensValue(l, tis, year, data.years);
      return { th: l.perYear ? l.th : `${l.th} (สำมะโน ${l.singleYearBE ?? ""})`, valueText: lensValueText(l, v) };
    }),
    population: p.population[i] == null ? NO_DATA_TEXT : `${formatNumber(p.population[i]!)} คน`,
  };
}

/** Polyline segments in SVG space; a null value ends the current segment. */
export function trendSegments(trend: { year: number; lq: number | null }[], w: number, h: number, yMax: number): [number, number][][] {
  const segs: [number, number][][] = [];
  let cur: [number, number][] = [];
  const n = Math.max(1, trend.length - 1);
  trend.forEach((t, k) => {
    if (t.lq == null) {
      if (cur.length) segs.push(cur);
      cur = [];
      return;
    }
    cur.push([(k / n) * w, h - (Math.min(t.lq, yMax) / yMax) * h]);
  });
  if (cur.length) segs.push(cur);
  return segs;
}

function trendSvg(m: PanelModel, yearIndex: number): string {
  const W = 320, H = 110, padL = 26, padB = 16, padT = 6;
  const w = W - padL - 6, h = H - padB - padT;
  const max = Math.max(1.5, ...m.trend.map((t) => t.lq ?? 0)) * 1.1;
  const segs = trendSegments(m.trend, w, h, max);
  const y1 = padT + h - (1 / max) * h;
  const lines = segs.map((s) =>
    s.length === 1
      ? `<circle cx="${(padL + s[0]![0]).toFixed(1)}" cy="${(padT + s[0]![1]).toFixed(1)}" r="2" fill="#e8c983"/>`
      : `<polyline fill="none" stroke="#e8c983" stroke-width="2" points="${s.map(([x, y]) => `${(padL + x).toFixed(1)},${(padT + y).toFixed(1)}`).join(" ")}"/>`).join("");
  const cx = padL + (yearIndex / Math.max(1, m.trend.length - 1)) * w;
  const cur = yearIndex >= 0 ? m.trend[yearIndex]?.lq : null;
  const dot = cur != null ? `<circle cx="${cx.toFixed(1)}" cy="${(padT + h - (Math.min(cur, max) / max) * h).toFixed(1)}" r="4" fill="#fff4d6" stroke="#121c27"/>` : "";
  const first = m.trend[0]?.year, last = m.trend.at(-1)?.year;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="แนวโน้มค่าความกระจุกตัวไอทีและวิชาชีพ พ.ศ. ${first != null ? be(first) : ""} ถึง ${last != null ? be(last) : ""}${m.trend.some((t) => t.lq == null) ? " มีช่วงที่ไม่มีข้อมูล" : ""}">
    <line x1="${padL}" x2="${W - 6}" y1="${y1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="#8f8671" stroke-dasharray="3 3"/>
    <text class="axis" x="${padL - 4}" y="${(y1 + 3).toFixed(1)}" text-anchor="end">1.0</text>
    <text class="axis" x="${padL - 4}" y="${padT + 8}" text-anchor="end">${formatNumber(max, 1)}</text>
    ${yearIndex >= 0 ? `<line x1="${cx.toFixed(1)}" x2="${cx.toFixed(1)}" y1="${padT}" y2="${padT + h}" stroke="rgba(201,164,92,.35)"/>` : ""}
    ${lines}${dot}
    <text class="axis" x="${padL}" y="${H - 3}">${first != null ? be(first) : ""}</text>
    <text class="axis" x="${W - 6}" y="${H - 3}" text-anchor="end">${last != null ? be(last) : ""}</text>
  </svg>`;
}

/** The panel's markup; `yearIndex` is the selected year's place in the GPP years, −1 when it has none. */
export function panelHtml(m: PanelModel, yearIndex: number): string {
  const maxShare = Math.max(0.01, ...m.sectors.map((s) => Math.max(s.share ?? 0, s.nationalShare ?? 0)));
  return `
    <button type="button" class="icon-btn panel-close" aria-label="ปิดรายละเอียดจังหวัด">✕</button>
    <p class="eyebrow">พ.ศ. ${m.yearBE}${m.yearNote ? ` · ${m.yearNote}` : ""}</p>
    <h2>${escapeHtml(m.name)}</h2>
    <p class="en">${escapeHtml(m.en)} · ประชากร ${escapeHtml(m.population)}</p>
    <div class="badges">${m.badges.map((b) => `<div class="badge${b.earned ? "" : " none"}"><strong>${escapeHtml(b.label)}</strong><span>${escapeHtml(b.ruleText)}</span></div>`).join("")}</div>
    <h3>ค่าความกระจุกตัวไอทีและวิชาชีพ</h3>
    <p class="sub">${escapeHtml(SCIENCE_SUBTITLE)}</p>
    <p class="rank-line">อันดับ <strong class="num">${escapeHtml(m.rank)}</strong></p>
    <div class="trend">${trendSvg(m, yearIndex)}</div>
    <h3>ผลผลิต (มูลค่าเพิ่ม)</h3>
    <dl class="kv">${m.yields.map((y) => `<dt>${escapeHtml(y.th)}</dt><dd class="num">${escapeHtml(y.valueText)}</dd>`).join("")}</dl>
    <h3>ทุกเลนส์ในปีนี้</h3>
    <dl class="kv">${m.lensRows.map((r) => `<dt>${escapeHtml(r.th)}</dt><dd class="num">${escapeHtml(r.valueText)}</dd>`).join("")}</dl>
    <h3>สัดส่วน 19 สาขาเทียบทั้งประเทศ</h3>
    <ul class="sectors">${m.sectors.map((s) => `
      <li><span>${escapeHtml(s.th)}</span>
        <span class="bar" aria-hidden="true">${s.share != null ? `<i style="width:${((s.share / maxShare) * 100).toFixed(1)}%"></i>` : ""}${s.nationalShare != null ? `<b style="left:${((s.nationalShare / maxShare) * 100).toFixed(1)}%"></b>` : ""}</span>
        <span class="pct">${formatPercent(s.share)}</span></li>`).join("")}
    </ul>
    <p class="sectors-note">แท่งสีทอง = สัดส่วนในจังหวัด · ขีดตั้ง = สัดส่วนของทั้งประเทศ</p>`;
}

export function renderPanel(el: HTMLElement, m: PanelModel, yearIndex: number, onClose: () => void): void {
  el.innerHTML = panelHtml(m, yearIndex);
  el.querySelector(".panel-close")!.addEventListener("click", onClose);
}
