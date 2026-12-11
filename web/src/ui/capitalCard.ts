import type { ProvincesJson } from "../../../shared/contracts";
import { PROVINCE_BY_TIS } from "../../../shared/provinces";
import { escapeHtml, formatNumber, formatPercent } from "../format";

export const CAPITAL_TITLE = "เมืองหลวงวิศวกร";
export const SCIENCE_SUBTITLE = "วัดจากมูลค่าเพิ่มสาขาไอทีและวิชาชีพ";

export interface CapitalCardModel {
  title: string;
  subtitle: string;
  top: { tis: string; th: string; lq: number; share: number }[];
  gapText: string;
}

export function capitalCardModel(yearIndex: number, data: Pick<ProvincesJson, "years" | "engineerCapital">): CapitalCardModel {
  if (yearIndex < 0) return { title: CAPITAL_TITLE, subtitle: SCIENCE_SUBTITLE, top: [], gapText: "ไม่มีข้อมูลผลิตภัณฑ์มวลรวมจังหวัดในปีนี้" };
  const c = data.engineerCapital[yearIndex] ?? { top: [], gap: null };
  const top = c.top.map((t) => ({ ...t, th: PROVINCE_BY_TIS.get(t.tis)?.th ?? t.tis }));
  const gapText = top.length >= 2 && c.gap != null
    ? `${top[0]!.th} นำ${top[1]!.th}อยู่ ${formatNumber(c.gap, 2)}`
    : top.length ? "ไม่มีจังหวัดอื่นผ่านเกณฑ์" : "ไม่มีจังหวัดผ่านเกณฑ์ในปีนี้";
  return { title: CAPITAL_TITLE, subtitle: SCIENCE_SUBTITLE, top, gapText };
}

export function renderCapitalCard(el: HTMLElement, m: CapitalCardModel, yearBE: number, onPick: (tis: string) => void): void {
  const collapsed = el.classList.contains("collapsed");
  el.innerHTML = `
    <p class="eyebrow">พ.ศ. ${yearBE}</p>
    <h2>${escapeHtml(m.title)}</h2>
    <p class="sub">${escapeHtml(m.subtitle)} · ค่าความกระจุกตัว (LQ)</p>
    <ol>${m.top.map((t, i) => `
      <li><span class="rank">${i + 1}</span>
        <button type="button" data-tis="${t.tis}"><span class="name">${escapeHtml(t.th)}</span>
          <span class="share">ถือ ${formatPercent(t.share)} ของมูลค่าเพิ่มสาขานี้ทั้งประเทศ</span></button>
        <span class="lq num">${formatNumber(t.lq, 2)}</span></li>`).join("")}
    </ol>
    <p class="gap">${escapeHtml(m.gapText)}</p>
    <button type="button" class="icon-btn capital-toggle" aria-expanded="${!collapsed}" aria-label="${collapsed ? "ขยาย" : "ย่อ"}การ์ดเมืองหลวงวิศวกร">${collapsed ? "▾" : "▴"}</button>`;
  el.querySelectorAll<HTMLButtonElement>("li button").forEach((b) => b.addEventListener("click", () => onPick(b.dataset.tis!)));
  el.querySelector(".capital-toggle")!.addEventListener("click", () => {
    el.classList.toggle("collapsed");
    renderCapitalCard(el, m, yearBE, onPick);
  });
}
