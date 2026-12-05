// 데드락 · 서류 읽기 규칙. 지난 시즌(s22~s25) 서류와 담당자 기록을 견줘 정했다.
// 확실하지 않으면 기록하지 않는다(틀린 기록은 맞은 기록 하나만큼 깎인다).

const compact = (s) => String(s ?? "").replace(/[\s·\-_/()（）]/g, "").toLowerCase();

// 공장 이름 → 짧은 이름
function factoryOf(text) {
  const t = String(text ?? "");
  if (/닝보|宁波|성화|盛华/.test(t)) return "닝보";
  if (/로웰/.test(t)) return "로웰";
  if (/솔빛/.test(t)) return "솔빛";
  if (/모아라/.test(t)) return "모아라";
  if (/빈즈엉|Binh|탄록/.test(t)) return "빈즈엉";
  if (/쑤저우|금운|锦云|苏州/.test(t)) return "쑤저우";
  if (/칭다오|운석|云石|青岛/.test(t)) return "칭다오";
  return "";
}

// 공장·매장이 부르는 이름 → 품번 끝자리(카테고리+번호). 공장이 붙어야 갈리는 이름은 FACTORY_ALIAS에.
const FACTORY_ALIAS = {
  "닝보|조끼": "KN008", "칭다오|조끼": "OT004",
  "솔빛|건빵바지": "PT001", "칭다오|건빵바지": "PT006",
  "닝보|반집업": "KN003", "로웰|반집업": "SW008",
};
const ALIAS = {
  꽈배기니트: "KN001", 램스울라운드: "KN002", 니트후드: "KN004", 숄칼라: "KN005",
  모헤어: "KN006", 면니트: "KN007", 눈꽃니트: "KN009", 집업가디건: "KN010", 와플: "KN011",
  카라니트: "KN012", 목도리: "KN013", 로고니트: "KN014", 울비니: "AC001", 야구모자: "AC002",
  뽀글이: "OT006", 숏패딩: "OT005", 후리스: "OT007", 블루종: "OT008", 야구점퍼: "OT009",
  바람막이: "OT010", 워크자켓: "OT011", 싱글코트: "OT012", 맥코트: "OT013", 청자켓: "OT014",
  항공점퍼: "OT015", 세무자켓: "OT016", 기지바지: "PT005", 청바지: "PT002", 골덴바지: "PT004",
  카펜터: "PT007", 면바지: "PT008", 후드티: "SW001", 피그먼트후드집업: "SW002", 로고맨투맨: "SW004",
  그래픽긴팔: "SW006", 반팔: "SW007", 체크남방: "SW009", 맨투맨: "SW003", 추리닝: "PT003",
};
const AMBIGUOUS = new Set(["조끼", "건빵바지", "반집업"]);

function skuBySuffix(skus, suf) {
  const hit = skus.filter((s) => s.sku_id.endsWith(suf));
  return hit.length === 1 ? hit[0] : null;
}

// 상품 글귀(이름 + 색 + 사이즈)에서 품번을 찾는다. 공장 이름이 있으면 공장별 이름도 본다.
export function findSku(skus, text, factory = "") {
  const c = compact(text);
  if (!c) return null;
  const sty = String(text).match(/STR-?([A-Z]{2})(\d{3})/i);
  if (sty) return skuBySuffix(skus, sty[1].toUpperCase() + sty[2]);
  // 1) 정식 이름이 앞에 오는 경우(가장 긴 것)
  let best = null;
  for (const s of skus) {
    const n = compact(s.name);
    if (n && c.startsWith(n) && (!best || n.length > compact(best.name).length)) best = s;
  }
  if (best) return best;
  // 2) 부르는 이름(가장 긴 것). 공장별 이름 먼저
  const cands = [];
  for (const [k, v] of Object.entries(FACTORY_ALIAS)) {
    const [f, n] = k.split("|");
    if (factory && f === factory && c.startsWith(compact(n))) cands.push([compact(n).length + 100, v]);
  }
  for (const [n, v] of Object.entries(ALIAS)) if (c.startsWith(compact(n))) cands.push([compact(n).length, v]);
  if (!cands.length) {
    for (const n of AMBIGUOUS) if (c.startsWith(compact(n))) return null;
    return null;
  }
  cands.sort((a, b) => b[0] - a[0]);
  // 가장 긴 별칭이 갈리는 이름이면(공장 없이) 버린다
  const top = cands[0];
  if (top[0] < 100) for (const n of AMBIGUOUS) if (c.startsWith(compact(n)) && compact(n).length >= top[0]) return null;
  return skuBySuffix(skus, top[1]);
}

// 날짜: "9/21", "11월9일", "2025.10.19", "09.21", "12.24", "2025-10-19" → 그 시즌 달력의 YYYY-MM-DD
export function seasonDate(str, seasonStart) {
  const s = String(str ?? "");
  let y = null, m, d, mm;
  if ((mm = s.match(/(20\d\d)\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/))) [, y, m, d] = mm;
  else if ((mm = s.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일?/))) [, m, d] = mm;
  else if ((mm = s.match(/(?<!\d)(\d{1,2})\s*[./]\s*(\d{1,2})(?!\d)/))) [, m, d] = mm;
  else return null;
  m = +m; d = +d;
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  const sy = +String(seasonStart).slice(0, 4);
  const sm = +String(seasonStart).slice(5, 7);
  if (!y) y = m >= Math.max(6, sm - 6) ? sy : sy + 1; // 시즌 시작(12월) 앞 달이면 그해, 1~5월이면 다음 해
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// ---------- 패킹리스트 → inbound ----------
const PER_BOX = (sku) => (sku.category === "아우터" ? 12 : 40); // 지난 4개 시즌 모두 이 값으로 담당자·ERP 입고 예정과 맞았다

function packingRows(body) {
  const out = [];
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    let m;
    // 1-18,BLACK,M,18,17 pcs in last ctn,221.0
    if ((m = line.match(/^\d+\s*-\s*\d+\s*,([^,]+),([^,]+),\s*(\d+)\s*,([^,]*)/))) {
      const l = m[4].match(/(\d+)\s*pcs/i);
      out.push({ boxes: +m[3], last: l ? +l[1] : null, note: m[4] });
      continue;
    }
    // 1,로고맨투맨,네이비,S,12,끝 박스 37장   (수량 칸이 있으면 qty)
    if ((m = line.match(/^\d+\s*,([^,]+),([^,]+),([^,]+),\s*(\d+)\s*,(.*)$/))) {
      const l = m[5].match(/(\d+)\s*장/);
      out.push({ boxes: +m[4], last: l ? +l[1] : null, note: m[5] });
      continue;
    }
    // - 블랙 S — 24박스 (끝 박스 37장)
    if ((m = line.match(/^-\s*(.+?)\s+(\S+)\s*[—–-]+\s*(\d+)\s*박스(.*)$/))) {
      const l = m[4].match(/끝\s*박스\s*(\d+)\s*장/);
      out.push({ boxes: +m[3], last: l ? +l[1] : null, note: m[4] });
      continue;
    }
  }
  return out;
}

function statedBoxTotal(body) {
  const m = body.match(/(?:TTL CTNS|Total cartons)\s*:\s*(\d+)/i) || body.match(/합계[,\s]*(\d+)/) || body.match(/박스\s*(\d+)\s*개/);
  return m ? +m[1] : null;
}

function packingName(body) {
  const m = body.match(/(?:品名|Style No\.?|품명\(사진 그대로\))\s*:\s*(.+)/i);
  if (m) return m[1].trim();
  const r = body.match(/^\d+\s*,([^,]+),/m);
  return r ? r[1].trim() : "";
}

function packingDate(body) {
  const m = body.match(/(?:입고 예정일\s*,|들어올 날\s*:|3PL 입고 예정)\s*([^\n]+)/);
  return m ? m[1] : null;
}

export function readPacking(doc, skus, seasonStart) {
  const why = [];
  const factory = factoryOf(doc.from + " " + doc.body.slice(0, 200));
  const name = packingName(doc.body);
  const sku = findSku(skus, name, factory);
  if (!sku) return { why: `상품 모름: ${name}` };
  const rows = packingRows(doc.body);
  if (!rows.length) return { why: "행 없음" };
  const p = PER_BOX(sku);
  for (const r of rows) {
    if (r.last != null && (r.last <= 0 || r.last >= p)) return { why: `끝 박스 ${r.last} ≥ 박스당 ${p}` };
    if (r.note && /누락|추가|미선적|short|less|덜|더/i.test(r.note.replace(/pcs in last ctn|끝\s*박스\s*\d+\s*장/gi, ""))) why.push("비고 있음");
  }
  const total = statedBoxTotal(doc.body);
  const sum = rows.reduce((a, r) => a + r.boxes, 0);
  if (total != null && total !== sum) return { why: `박스 합 ${sum} ≠ 적힌 합 ${total}` };
  if (why.length) return { why: why.join(",") };
  const qty = rows.reduce((a, r) => a + (r.last != null ? (r.boxes - 1) * p + r.last : r.boxes * p), 0);
  const date = seasonDate(packingDate(doc.body), seasonStart);
  if (!date) return { why: "날짜 모름" };
  return { rec: { doc_id: doc.id, type: "inbound", sku_id: sku.sku_id, qty, date } };
}

// ---------- 상담 → cs ----------
const DEFECT = /올\s*풀림|실밥|오염|보풀|단추|봉제|지퍼|불량|찢|구멍|이염|변색|얼룩|박음질|터짐|떨어짐/;
const SIZE = /기장|어깨|실측|허리|치수|사이즈|품절이라|크다|큼|작다|작아|작음|핏이|길다|짧다/;
const DELIV = /언제\s*와|빨리\s*받|조회|배송|출고|도착|안\s*와|못\s*받|늦/;
const CODE = { 배송: "delivery", 불량: "defect", 사이즈: "size" };

export function csIssue(memo, code) {
  const m = String(memo ?? "");
  const hits = [DEFECT.test(m) && "defect", SIZE.test(m) && "size", DELIV.test(m) && "delivery"].filter(Boolean);
  if (hits.length === 1) return hits[0];
  if (hits.length > 1) return null; // 섞였으면 비운다
  return null; // 메모로 못 가리면 비운다(사유코드는 틀린 일이 많다)
}

export function readTicket(doc, skus) {
  const g = (k) => (doc.body.match(new RegExp(k + "\\s*:\\s*(.*)")) || [])[1]?.trim();
  const product = g("상품");
  const sku = findSku(skus, product);
  if (!sku) return { why: `상품 모름: ${product}` };
  const issue = csIssue(g("상담메모"), g("사유코드"));
  if (!issue) return { why: `사유 모름: ${g("상담메모")}` };
  return { rec: { doc_id: doc.id, type: "cs", sku_id: sku.sku_id, issue } };
}

// 단순 변심 내역 같은 표: 행마다 상품·메모. 메모가 불량·사이즈·배송이면 그 상품에 기록
export function readTicketTable(doc, skus) {
  const lines = doc.body.split("\n");
  const hi = lines.findIndex((l) => /상품/.test(l) && /상담메모/.test(l) && l.includes(","));
  if (hi < 0) return [];
  const head = lines[hi].split(",").map((s) => s.trim());
  const ip = head.indexOf("상품"), im = head.indexOf("상담메모");
  const recs = [];
  const seen = new Set();
  for (const l of lines.slice(hi + 1)) {
    const c = l.split(",");
    if (c.length < head.length) continue;
    const sku = findSku(skus, c[ip]);
    const issue = csIssue(c[im]);
    if (!sku || !issue || seen.has(sku.sku_id)) continue;
    seen.add(sku.sku_id);
    recs.push({ doc_id: doc.id, type: "cs", sku_id: sku.sku_id, issue });
  }
  return recs;
}

// ---------- 정산서 → settlement ----------
function channelOf(text) {
  const t = String(text ?? "");
  if (/무신사/.test(t)) return "musinsa";
  if (/29\s*CM/i.test(t)) return "29cm";
  if (/W\s*컨셉|더블유컨셉|wconcept/i.test(t)) return "wconcept";
  if (/카카오/.test(t)) return "kakao";
  if (/스마트스토어|네이버/.test(t)) return "smartstore";
  if (/자사몰|카페24|PG/i.test(t)) return "own";
  if (/매장|카드사|오프라인|플래그십/.test(t)) return "offline";
  return null;
}

export function readSettlement(doc, seasonStart) {
  const ch = channelOf(doc.from) ?? channelOf(doc.body.split("\n")[0]);
  if (!ch) return { why: "채널 모름" };
  const head = doc.subject + " " + doc.body.split("\n")[0];
  let ym = head.match(/(20\d\d)\s*[.년\-]\s*(\d{1,2})\s*월?/);
  let y, m;
  if (ym) { y = +ym[1]; m = +ym[2]; }
  else {
    const mm = head.match(/(\d{1,2})\s*월/);
    if (!mm) return { why: "달 모름" };
    m = +mm[1];
    const d = seasonDate(`${m}/1`, seasonStart);
    y = +d.slice(0, 4);
  }
  const amts = [...doc.body.matchAll(/(?:금액|정산액)\s*:\s*([\d,]+)\s*원/g)].map((x) => +x[1].replace(/,/g, ""));
  if (amts.length !== 1) return { why: `금액 ${amts.length}개` };
  return { rec: { doc_id: doc.id, type: "settlement", channel_id: ch, month: `${y}-${String(m).padStart(2, "0")}`, amount: amts[0] } };
}

// ---------- 지출품의·자금일보 → rate ----------
function won(s) {
  const t = String(s).replace(/[,\s원]/g, "");
  let m;
  if ((m = t.match(/^(\d+(?:\.\d+)?)억$/))) return Math.round(+m[1] * 1e8);
  if ((m = t.match(/^(\d+(?:\.\d+)?)천만$/))) return Math.round(+m[1] * 1e7);
  if ((m = t.match(/^(\d+(?:\.\d+)?)만$/))) return Math.round(+m[1] * 1e4);
  if (/^\d+$/.test(t)) return +t;
  return null;
}

export function readRate(doc) {
  const body = doc.body;
  const vals = { reorder_meeting: [], inspection_crew_day: [] };
  for (const line of body.split("\n")) {
    const cells = line.split(",");
    if (/리오더\s*회의/.test(line)) {
      const n = +((line.match(/(\d+)\s*회분/) || [])[1] || 1);
      const amt = cells.map(won).filter((v) => v != null && v >= 10000);
      if (amt.length === 1) vals.reorder_meeting.push(amt[0] / n);
    }
    if (/검품/.test(line) && /(인건비|일당)/.test(line)) {
      const n = +((line.match(/(\d+)\s*조분/) || [])[1] || 1);
      const amt = cells.map(won).filter((v) => v != null && v >= 10000);
      if (amt.length === 1) vals.inspection_crew_day.push(amt[0] / n);
    }
  }
  // 「…부터 인상/변경」 메모가 있으면 그 값이 앞으로의 계약 값이다(지난 출금보다 우선)
  const over = { reorder_meeting: [], inspection_crew_day: [] };
  for (const line of body.split("\n")) {
    if (!/(인상|인하|변경|조정|바뀜|부터)/.test(line)) continue;
    const amts = [...line.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(만\s*원|만원|원)/g)].map((m) => (/만/.test(m[2]) ? Math.round(+m[1].replace(/,/g, "") * 1e4) : +m[1].replace(/,/g, "")));
    const u = [...new Set(amts.filter((v) => v >= 10000))];
    if (u.length !== 1) continue;
    if (/검품/.test(line)) over.inspection_crew_day.push(u[0]);
    else if (/리오더\s*회의|회의/.test(line)) over.reorder_meeting.push(u[0]);
  }
  for (const k of Object.keys(over)) {
    const u = [...new Set(over[k])];
    if (u.length === 1) vals[k] = [u[0]];
    else if (u.length > 1) vals[k] = [];
  }
  const recs = [];
  for (const [item, arr] of Object.entries(vals)) {
    if (!arr.length) continue;
    const u = [...new Set(arr.map((v) => Math.round(v)))];
    if (u.length === 1) recs.push({ doc_id: doc.id, type: "rate", item, value: u[0] });
  }
  return recs;
}

// ---------- 공장 카톡·위챗 → leadtime ----------
// "출고까지 N일" / "下单到出货要N天" / "lead time N days" → N
// "평소보다 N일 더" / "交期比平时多N天" / "N more days than usual" → 평소(시즌 첫 턴 ERP 공장 일수) + N
const ABS = [/출고까지\s*(\d+)\s*일/, /下单到出货要\s*(\d+)\s*天/, /lead\s*time\s*(\d+)\s*days/i];
const REL = [/평소보다\s*(\d+)\s*일\s*더/, /比平时多\s*(\d+)\s*天/, /(\d+)\s*more\s*days\s*than\s*usual/i];

export function readLeadtime(doc, skus, lt0) {
  const factory = factoryOf(doc.from + " " + doc.body.split("\n")[0]);
  const recs = [], why = [];
  const seen = new Set();
  for (const line of doc.body.split("\n")) {
    const msg = line.replace(/^.*?\(\d{1,2}:\d{2}\)\s*:\s*/, "");
    let n = null, rel = false;
    for (const re of ABS) { const m = msg.match(re); if (m) n = +m[1]; }
    for (const re of REL) { const m = msg.match(re); if (m) { n = +m[1]; rel = true; } }
    if (n == null) continue;
    const sku = findSku(skus, msg, factory);
    if (!sku) { why.push("상품 모름: " + msg.slice(0, 20)); continue; }
    const base = lt0?.[sku.sku_id] ?? sku.factory_leadtime_days;
    const days = rel ? base + n : n;
    if (!(days > 0 && days < 400) || seen.has(sku.sku_id)) continue;
    seen.add(sku.sku_id);
    recs.push({ doc_id: doc.id, type: "leadtime", sku_id: sku.sku_id, leadtime_days: days });
  }
  return { recs, why };
}

// ---------- 풀필먼트 입고예정(핏풀 등) → inbound ----------
// 상품명이 있으면 이름으로, 없으면 그 날짜·수량이 ERP 입고 예정(on_order)과 꼭 맞는 상품 하나로
export function readAsn(doc, skus, seasonStart) {
  const lines = doc.body.split("\n").map((l) => l.trim());
  const hi = lines.findIndex((l) => /,/.test(l) && /(입고예정수량|qty|수량)/i.test(l));
  if (hi < 0) return { why: "표 없음" };
  const head = lines[hi].split(",").map((x) => x.trim());
  const iq = head.findIndex((h) => /입고예정수량|^qty$|수량/i.test(h));
  const iname = head.findIndex((h) => /상품명/.test(h));
  const idate = head.findIndex((h) => /expected|예정일/i.test(h));
  let qty = 0, names = new Set(), dates = new Set();
  for (const l of lines.slice(hi + 1)) {
    const c = l.split(",");
    if (c.length < head.length || !/^\d+$/.test((c[iq] ?? "").trim())) continue;
    qty += +c[iq];
    if (iname >= 0) names.add(c[iname].replace(/\[[^\]]*\]/g, "").trim());
    if (idate >= 0) dates.add(c[idate].trim());
  }
  if (!qty) return { why: "수량 없음" };
  const dm = doc.body.match(/입고예정일\s*:\s*([^\n]+)/);
  if (dm) dates.add(dm[1].trim());
  if (dates.size !== 1) return { why: "날짜 여럿/없음" };
  const date = seasonDate([...dates][0], seasonStart);
  if (!date) return { why: "날짜 모름" };
  let sku = null;
  if (names.size === 1) sku = findSku(skus, [...names][0]);
  else if (names.size > 1) return { why: "상품 여럿" };
  if (!sku) {
    const hit = skus.filter((s) => (s.on_order ?? []).some((o) => o.ship_date === date && o.qty === qty));
    if (hit.length === 1) sku = hit[0];
  }
  if (!sku) return { why: `상품 모름(${date} ${qty})` };
  return { rec: { doc_id: doc.id, type: "inbound", sku_id: sku.sku_id, qty, date } };
}

// ---------- 협찬 일정·판매 급증 알림 → exposure ----------
const KIND = [["airport", /공항/], ["stage", /무대|공연|콘서트/], ["broadcast", /방송|예능/], ["pictorial", /화보|잡지/], ["drama", /드라마/]];
function kindOf(text) {
  const k = KIND.filter(([, re]) => re.test(text)).map(([k]) => k);
  return k.length === 1 ? k[0] : null;
}

export function readExposure(doc, skus, seasonStart) {
  const b = doc.body;
  const g = (k) => (b.match(new RegExp(k + "\\s*:\\s*(.*)")) || [])[1]?.trim();
  // 협찬 일정 공유: 협찬 상품 / 노출일 / 노출처
  if (g("노출일")) {
    const sku = findSku(skus, g("협찬 상품") ?? g("상품"));
    const date = seasonDate(g("노출일"), seasonStart);
    const kind = kindOf(g("노출처") ?? "");
    if (!sku || !date || !kind) return { why: "협찬 칸 모름" };
    return { rec: { doc_id: doc.id, type: "exposure", sku_id: sku.sku_id, date, kind } };
  }
  // 판매 급증 알림: "<상품> 상품 페이지 유입이 YYYY.MM.DD부터 … 유입 검색어: 「… 공항패션」"
  const first = b.split("\n")[0];
  const sku = findSku(skus, first.split(/\s*상품\s*페이지|\s*유입/)[0]);
  const dm = first.match(/(20\d\d[.\-/]\s*\d{1,2}[.\-/]\s*\d{1,2}|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\/\d{1,2})/);
  const date = dm ? seasonDate(dm[1], seasonStart) : null;
  const q = (b.match(/검색어\s*:\s*(.*)/) || [])[1] ?? "";
  const kind = kindOf(q) ?? kindOf(b);
  if (!sku || !date || !kind) return { why: `급증 칸 모름 ${sku?.sku_id} ${date} ${kind}` };
  return { rec: { doc_id: doc.id, type: "exposure", sku_id: sku.sku_id, date, kind } };
}

// ---------- 한 턴 ----------
export function readDocs(docs, skus, seasonStart, lt0 = null) {
  const records = [];
  const skipped = [];
  for (const doc of docs) {
    try {
      const text = doc.subject + "\n" + doc.body;
      let r;
      if (/입고예정|ASN|expected_dt/i.test(text) && !/PACKING|패킹/i.test(text)) {
        r = readAsn(doc, skus, seasonStart);
        if (r.rec) records.push(r.rec); else skipped.push([doc.id, "inbound", r.why]);
      } else if (/협찬|급증|노출일|셀럽/.test(text) && !/상담메모/.test(doc.body)) {
        r = readExposure(doc, skus, seasonStart);
        if (r.rec) records.push(r.rec); else skipped.push([doc.id, "exposure", r.why]);
      } else if (/PACKING|패킹/i.test(text)) {
        r = readPacking(doc, skus, seasonStart);
        if (r.rec) records.push(r.rec); else skipped.push([doc.id, "inbound", r.why]);
      } else if (/상담 티켓|티켓번호/.test(text) && /상담메모\s*:/.test(doc.body)) {
        r = readTicket(doc, skus);
        if (r.rec) records.push(r.rec); else skipped.push([doc.id, "cs", r.why]);
      } else if (/상담메모/.test(doc.body) && /,/.test(doc.body)) {
        records.push(...readTicketTable(doc, skus));
      } else if (/정산/.test(doc.subject) && /원/.test(doc.body)) {
        r = readSettlement(doc, seasonStart);
        if (r.rec) records.push(r.rec); else skipped.push([doc.id, "settlement", r.why]);
      } else if (/카톡|위챗|WeChat|캡처/i.test(text) && (ABS.some((re) => re.test(doc.body)) || REL.some((re) => re.test(doc.body)))) {
        r = readLeadtime(doc, skus, lt0);
        records.push(...r.recs);
        for (const w of r.why) skipped.push([doc.id, "leadtime", w]);
      } else if (/리오더\s*회의|검품 인건비|검품 인원/.test(doc.body)) {
        records.push(...readRate(doc));
      }
    } catch (e) {
      skipped.push([doc.id, "error", String(e?.message ?? e)]);
    }
  }
  return { records, skipped };
}
