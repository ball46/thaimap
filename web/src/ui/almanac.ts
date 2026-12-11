import type { LensesJson, ProvincesJson, SourcesJson, WorldJson } from "../../../shared/contracts";
import { SECTORS, YIELDS } from "../../../shared/sectors";
import { escapeHtml as e, formatNumber } from "../format";
import { SCIENCE_SUBTITLE } from "./capitalCard";

export interface AlmanacData {
  provinces: ProvincesJson;
  lenses: LensesJson;
  sources: SourcesJson;
  world: Pick<WorldJson, "license">;
}

const READ_HONESTLY = [
  "GPP นับผลผลิตตามที่ตั้งของสถานประกอบการ บริษัทที่มีสำนักงานใหญ่ในกรุงเทพฯ จึงดึงมูลค่าเพิ่มเข้ากรุงเทพฯ โดยเฉพาะสาขาไอที การเงิน และงานวิชาชีพ",
  "ผลผลิตทั้งห้าเป็นมูลค่าเพิ่มเป็นเงินบาท ไม่ใช่จำนวนคน ป้ายเมืองหลวงวิศวกรจึงไม่ได้นับจำนวนวิศวกร (ข้อมูลจำนวนคนทำงานแยกสาขารายจังหวัดยังไม่มีในรูปแบบที่ดึงไปใช้ได้)",
  "ตัวเลขปี 2567 เป็นตัวเลขเบื้องต้น และปี 2563–2566 เป็นตัวเลขปรับปรุง อาจเปลี่ยนเมื่อ สศช. ออกฉบับใหม่",
  "ตัวเลขเป็นราคาประจำปี ยังไม่หักเงินเฟ้อ ค่าความกระจุกตัว (LQ) เทียบสัดส่วนในปีเดียวกัน ระดับราคาจึงหักล้างกันไป",
  "เขตจังหวัดเป็นข้อมูลปี 2560 จาก OpenStreetMap ผ่าน geoBoundaries ไม่ใช่เขตปกครองทางการ และแต่ละช่องหกเหลี่ยมเป็นของจังหวัดที่ครอบจุดกลางช่อง",
  "บึงกาฬตั้งเป็นจังหวัดในปี 2554 ก่อนหน้านั้นไม่มีข้อมูล และตัวเลขของหนองคายก่อนปี 2554 รวมพื้นที่บึงกาฬไว้ด้วย",
];

const SCIENCE_SCOPE = [
  "สาขา J ข้อมูลข่าวสารและการสื่อสาร: สิ่งพิมพ์ การกระจายเสียง โทรคมนาคม และบริการด้านไอที",
  "สาขา M วิชาชีพ วิทยาศาสตร์ และเทคนิค: กฎหมาย บัญชี สำนักงานใหญ่และที่ปรึกษา สถาปัตยกรรมและวิศวกรรม การวิจัยและพัฒนา โฆษณา และสัตวแพทย์",
];

const size = (b: number) => (b >= 1_000_000 ? `${formatNumber(b / 1_048_576, 1)} MB` : `${formatNumber(b / 1024, 0)} KB`);
const date = (iso: string) => new Date(iso).toLocaleDateString("th-TH", { year: "numeric", month: "long", day: "numeric", timeZone: "Asia/Bangkok" });
const sectorLabel = (k: string) => `${k} ${SECTORS.find((s) => s.key === k)?.th ?? ""}`;

export function almanacHtml(d: AlmanacData): string {
  const rules = d.provinces.rules.texts;
  const lic = d.world.license;
  return `
    <button type="button" class="icon-btn almanac-close" aria-label="ปิดอภิธาน">✕</button>
    <p class="eyebrow">อภิธาน</p>
    <h2>ที่มาของทุกตัวเลขบนแผนที่</h2>
    <p class="meta">ทุกตัวเลขมาจากข้อมูลเปิดภาครัฐ ไฟล์ทุกไฟล์มีลายนิ้วมือ (sha256) ให้ตรวจย้อนได้ว่าตรงกับต้นฉบับ</p>

    <h3>อ่านแผนที่อย่างตรงไปตรงมา</h3>
    <ul>${READ_HONESTLY.map((t) => `<li>${e(t)}</li>`).join("")}</ul>

    <h3>กติกาของป้าย</h3>
    <dl class="kv">
      <dt>เมืองหลวงวิศวกร</dt><dd>${e(`${SCIENCE_SUBTITLE}: ${rules.engineerCapital}`)}</dd>
      <dt>ความถนัด</dt><dd>${e(rules.specialty)}</dd>
    </dl>

    <h3>ผลผลิตทั้งห้ามาจากสาขาไหน</h3>
    <table><thead><tr><th>ผลผลิต</th><th>สาขาใน GPP</th></tr></thead><tbody>
      ${YIELDS.map((y) => `<tr><td>${e(y.th)}</td><td>${e(y.sectors === "total" ? "ผลิตภัณฑ์มวลรวมทั้งหมด" : y.sectors.map(sectorLabel).join(" + "))}</td></tr>`).join("")}
    </tbody></table>
    <ul>${SCIENCE_SCOPE.map((t) => `<li>${e(t)}</li>`).join("")}</ul>

    <h3>เลนส์</h3>
    <dl class="kv">${d.lenses.lenses.map((l) => `<dt>${e(l.th)}</dt><dd>${e(l.caveat)}</dd>`).join("")}</dl>

    <h3>แหล่งข้อมูล</h3>
    ${d.sources.map((s) => `
      <section class="source">
        <h4>${e(s.title)}</h4>
        <p class="meta">${e(s.publisher)} · <a href="${e(s.homepage)}" rel="noopener" target="_blank">${e(s.homepage)}</a> · สัญญาอนุญาต: ${e(s.license)}</p>
        <p>${e(s.description)}</p>
        <p class="meta">ใช้ใน: ${e(s.usedFor.join(", "))}</p>
        ${s.caveats.length ? `<ul>${s.caveats.map((c) => `<li>${e(c)}</li>`).join("")}</ul>` : ""}
        ${s.files.length ? `<table><thead><tr><th>ไฟล์</th><th>sha256</th><th>ขนาด</th><th>ดึงข้อมูลเมื่อ</th></tr></thead><tbody>
          ${s.files.map((f) => `<tr><td><a href="${e(f.url)}" rel="noopener" target="_blank">${e(f.file)}</a></td><td><code title="${e(f.sha256)}">${e(f.sha256.slice(0, 12))}</code></td><td class="num">${size(f.bytes)}</td><td>${e(date(f.retrievedAt))}</td></tr>`).join("")}
        </tbody></table>` : `<p class="meta">ยังไม่มีไฟล์ที่ดาวน์โหลดสำเร็จ</p>`}
      </section>`).join("")}

    <h3>ข้อมูลหกเหลี่ยมและสัญญาอนุญาต</h3>
    <p>การแบ่งช่องหกเหลี่ยมให้จังหวัดเป็นข้อมูลอนุพันธ์จากเขตจังหวัดของ OpenStreetMap จึงเผยแพร่ภายใต้ <a href="${e(lic.url)}" rel="noopener" target="_blank">Open Database License (ODbL) 1.0</a>
      ${e(lic.attribution)} · <a href="data/world.json" download>ดาวน์โหลด world.json</a></p>

    <h3>ที่มาของแนวคิด</h3>
    <p>แรงบันดาลใจจาก <a href="https://karpathy.ai/usaciv" rel="noopener" target="_blank">karpathy.ai/usaciv</a> ของ Andrej Karpathy ซึ่งวาดสหรัฐฯ เป็นแผนที่เกมวางแผนจากข้อมูลจริง
      แผนที่นี้เขียนขึ้นใหม่ทั้งหมด ไม่ได้คัดลอกโค้ดหรือภาพ ซอร์สโค้ดใช้สัญญาอนุญาต MIT ฟอนต์ IBM Plex Sans Thai และ Trirong ใช้สัญญาอนุญาต SIL Open Font License 1.1</p>`;
}

/** A click on a modal dialog element itself may land in its padding; only one outside its box is on the backdrop. */
export const isBackdropClick = (r: { left: number; top: number; right: number; bottom: number }, x: number, y: number) =>
  x < r.left || x > r.right || y < r.top || y > r.bottom;

export function renderAlmanac(dialog: HTMLDialogElement, d: AlmanacData): void {
  dialog.innerHTML = almanacHtml(d);
  dialog.querySelector(".almanac-close")!.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (ev) => {
    if (ev.target === dialog && isBackdropClick(dialog.getBoundingClientRect(), ev.clientX, ev.clientY)) dialog.close();
  });
}
