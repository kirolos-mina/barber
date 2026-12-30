/* ============================================================
   حلاقة النخبة — طابور رقمي لحلاقين (منطق مشترك)
   التخزين حاليًا محلي على الجهاز (localStorage) — نسخة تجريبية.
   ============================================================ */
(function (global) {
  "use strict";

  var CONFIG = {
    shopName: "حلاقة النخبة",
    area: "الإسكندرية",
    phone: "",
    avgMinutes: 20,
    freeEvery: 10,
    birthdayOff: 20,
    defaultOpen: "11:00",
    adminPass: "2468",
    seedDemo: true,

    // الحلاقين — أسماء مؤقتة للعرض، بتتبدل بأسماء الحلاقين الحقيقيين
    barbers: [
      { id: "b1", name: "شنوده", tag: "شعر ودقن" },
      { id: "b2", name: "محمد", tag: "شعر + أطفال" }
    ],

    hours: {
      0: [660, 1380], 1: [660, 1380], 2: [660, 1380], 3: [660, 1380],
      4: [660, 1380], 5: [840, 1380], 6: [660, 1380]
    },

    services: [
      { id: "hair",  name: "حلاقة شعر",       price: 80,  mins: 30, desc: "قص وتصفيف بالمقص والماكينة" },
      { id: "combo", name: "حلاقة + دقن",      price: 120, mins: 45, desc: "الباقة الكاملة: شعر ودقن" },
      { id: "beard", name: "دقن وتحديد",       price: 60,  mins: 20, desc: "تحديد الدقن بالموس" },
      { id: "kids",  name: "حلاقة أطفال",      price: 60,  mins: 25, desc: "لتحت ١٢ سنة، بهدوء وبطء" },
      { id: "care",  name: "ماسك وتنظيف بشرة", price: 100, mins: 30, desc: "تنظيف وماسك مرطب" }
    ]
  };

  var WEEKDAYS = ["الأحد", "الاتنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  var MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
                "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

  var K_STATE = "barber.queues.v2";     // { date: { b1:{open,openedAt}, b2:{...} } }
  var K_ENTRIES = "barber.entries.v2";  // [ entry ]
  var K_CUST = "barber.customers.v2";   // { phone: {name, birth, cuts, lastVisit} }
  var K_SEED = "barber.seeded.v3";

  /* ---------- helpers ---------- */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function dateKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parseKey(k) { var p = k.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function weekdayOf(k) { return parseKey(k).getDay(); }
  function isClosed(k) { return !CONFIG.hours[weekdayOf(k)]; }
  function dayLabel(k) { var d = parseKey(k); return WEEKDAYS[d.getDay()] + " " + d.getDate() + " " + MONTHS[d.getMonth()]; }
  function fmtTime(mins) {
    var h = Math.floor(mins / 60), m = mins % 60, s = h < 12 ? "ص" : "م", h12 = h % 12;
    if (h12 === 0) h12 = 12;
    return h12 + ":" + pad(m) + " " + s;
  }
  function fmtHHMM(hhmm) { var p = String(hhmm).split(":"); return fmtTime(+p[0] * 60 + (+p[1] || 0)); }
  function normalizePhone(p) { return String(p || "").replace(/\D/g, ""); }
  function validPhone(p) { return /^01\d{9}$/.test(normalizePhone(p)); }
  function todayKey() { return dateKey(new Date()); }

  function read(key, fb) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fb; } catch (e) { return fb; }
  }
  function write(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }

  function entries() { var e = read(K_ENTRIES, []); return Array.isArray(e) ? e : []; }
  function customers() { return read(K_CUST, {}); }

  function barberById(id) {
    for (var i = 0; i < CONFIG.barbers.length; i++) if (CONFIG.barbers[i].id === id) return CONFIG.barbers[i];
    return CONFIG.barbers[0];
  }

  /* ---------- queue state (per day, per barber) ---------- */
  function queueOf(date, barber) {
    var s = read(K_STATE, {});
    var day = s[date] || {};
    return day[barber] || { open: false, openedAt: "" };
  }
  function openQueue(date, barber, time) {
    var s = read(K_STATE, {});
    s[date] = s[date] || {};
    s[date][barber] = { open: true, openedAt: time || CONFIG.defaultOpen };
    write(K_STATE, s);
  }
  function closeQueue(date, barber) {
    var s = read(K_STATE, {});
    var cur = queueOf(date, barber);
    s[date] = s[date] || {};
    s[date][barber] = { open: false, openedAt: cur.openedAt || "", closedAt: "now" };
    write(K_STATE, s);
  }

  /* ---------- customers / loyalty (مفتاحها رقم الموبايل) ---------- */
  function customerOf(phone) { return customers()[normalizePhone(phone)] || null; }

  function upsertCustomer(name, phone, birth) {
    var all = customers(), key = normalizePhone(phone);
    var c = all[key] || { name: name, birth: birth || "", cuts: 0, lastVisit: "" };
    if (name) c.name = name;
    if (birth) c.birth = birth;
    all[key] = c;
    write(K_CUST, all);
    return c;
  }
  function loyaltyOf(phone) {
    var c = customerOf(phone);
    var cuts = c ? (c.cuts || 0) : 0;
    var cycle = cuts % CONFIG.freeEvery;
    return {
      cuts: cuts,
      paidInCycle: cycle,
      remaining: CONFIG.freeEvery - 1 - cycle,
      freeNow: cycle === CONFIG.freeEvery - 1,
      freeEvery: CONFIG.freeEvery
    };
  }

  /* ---------- birthday ---------- */
  function isBirthday(birth, when) {
    if (!birth) return false;
    var b = String(birth).split("-");
    if (b.length < 3) return false;
    var d = when || new Date();
    return +b[1] === d.getMonth() + 1 && +b[2] === d.getDate();
  }
  function birthLabel(birth) {
    if (!birth) return "";
    var b = String(birth).split("-");
    if (b.length < 3) return "";
    return +b[2] + " " + MONTHS[+b[1] - 1];
  }

  /* ---------- queue entries ---------- */
  function dayEntries(date, barber) {
    return entries()
      .filter(function (e) { return e.date === date && (!barber || e.barber === barber); })
      .sort(function (a, b) { return a.number - b.number; });
  }
  function waiting(date, barber) {
    return dayEntries(date, barber).filter(function (e) { return e.status === "waiting"; });
  }
  function ticketOf(phone, date, barber) {
    var key = normalizePhone(phone);
    var list = dayEntries(date || todayKey(), barber).filter(function (e) {
      return e.phone === key && e.status === "waiting";
    });
    return list.length ? list[list.length - 1] : null;
  }
  function ticketsOf(phone, date) {
    var key = normalizePhone(phone);
    return dayEntries(date || todayKey()).filter(function (e) {
      return e.phone === key && e.status === "waiting";
    });
  }
  function positionOf(entry) {
    var w = waiting(entry.date, entry.barber);
    for (var i = 0; i < w.length; i++) if (w[i].id === entry.id) return i + 1;
    return 0;
  }
  function aheadOf(entry) { var p = positionOf(entry); return p > 0 ? p - 1 : 0; }
  function etaOf(entry) { return aheadOf(entry) * CONFIG.avgMinutes; }

  function takeTicket(data) {
    var date = data.date || todayKey();
    var barber = data.barber || CONFIG.barbers[0].id;
    var q = queueOf(date, barber);
    if (!q.open) return { ok: false, code: "closed", error: "طابور " + barberById(barber).name + " مقفول دلوقتي." };

    var phone = normalizePhone(data.phone);
    if (!validPhone(phone)) return { ok: false, code: "phone", error: "رقم الموبايل مش صح — 11 رقم ويبدأ بـ 01." };
    var name = String(data.name || "").trim();
    if (name.length < 2) return { ok: false, code: "name", error: "اكتب اسمك (حرفين على الأقل)." };

    var existing = ticketOf(phone, date, barber);
    if (existing) return { ok: true, entry: existing, again: true };

    var all = entries();
    var nums = all.filter(function (e) { return e.date === date && e.barber === barber; })
                  .map(function (e) { return e.number; });
    var next = nums.length ? Math.max.apply(null, nums) + 1 : 1;

    var cust = upsertCustomer(name, phone, data.birth);
    var loy = loyaltyOf(phone);

    var entry = {
      id: "q" + Date.now() + Math.floor(Math.random() * 999),
      date: date,
      barber: barber,
      number: next,
      name: name,
      phone: phone,
      birth: cust.birth || "",
      cuts: cust.cuts || 0,
      free: loy.freeNow,
      birthday: isBirthday(cust.birth),
      status: "waiting",
      joinedAt: new Date().toISOString(),
      doneAt: ""
    };
    all.push(entry);
    write(K_ENTRIES, all);
    return { ok: true, entry: entry };
  }

  function markDone(id) {
    var all = entries(), done = null;
    for (var i = 0; i < all.length; i++) {
      if (all[i].id === id && all[i].status === "waiting") {
        all[i].status = "done";
        all[i].doneAt = new Date().toISOString();
        done = all[i];
        break;
      }
    }
    if (!done) return false;
    write(K_ENTRIES, all);

    var allC = customers(), key = normalizePhone(done.phone);
    var cust = allC[key] || { name: done.name, birth: done.birth || "", cuts: 0, lastVisit: "" };
    cust.cuts = (cust.cuts || 0) + 1;
    cust.lastVisit = done.date;
    allC[key] = cust;
    write(K_CUST, allC);
    return true;
  }

  function cancelTicket(id) {
    var all = entries();
    for (var i = 0; i < all.length; i++) {
      if (all[i].id === id && all[i].status === "waiting") {
        all[i].status = "cancelled"; write(K_ENTRIES, all); return true;
      }
    }
    return false;
  }

  function statsOf(date, barber) {
    var list = dayEntries(date, barber);
    return {
      waiting: list.filter(function (e) { return e.status === "waiting"; }).length,
      done: list.filter(function (e) { return e.status === "done"; }).length,
      cancelled: list.filter(function (e) { return e.status === "cancelled"; }).length,
      total: list.length
    };
  }

  function topCustomers(n) {
    var all = customers();
    return Object.keys(all).map(function (k) {
      var c = all[k]; c.phone = k; return c;
    }).sort(function (a, b) { return (b.cuts || 0) - (a.cuts || 0); }).slice(0, n || 8);
  }

  /* ---------- بيانات تجريبية ---------- */
  function seedOnce() {
    if (!CONFIG.seedDemo) return;
    try {
      if (localStorage.getItem(K_SEED)) return;
      localStorage.setItem(K_SEED, "1");
      if (entries().length) return;
      var d = todayKey();
      var now = new Date();
      var bday = now.getMonth() + 1 + "-" + pad(now.getDate());

      openQueue(d, "b1", "11:00");

      var allC = customers();
      allC["01000000001"] = { name: "عميل تجريبي ١", birth: "1995-" + bday, cuts: 9, lastVisit: "" };
      allC["01000000002"] = { name: "عميل تجريبي ٢", birth: "", cuts: 3, lastVisit: "" };
      write(K_CUST, allC);

      var all = entries();
      all.push({
        id: "qseed1", date: d, barber: "b1", number: 1, name: "عميل تجريبي ١", phone: "01000000001",
        birth: "1995-" + bday, cuts: 9, free: true, birthday: true,
        status: "waiting", joinedAt: new Date().toISOString(), doneAt: ""
      });
      all.push({
        id: "qseed2", date: d, barber: "b1", number: 2, name: "عميل تجريبي ٢", phone: "01000000002",
        birth: "", cuts: 3, free: false, birthday: false,
        status: "waiting", joinedAt: new Date().toISOString(), doneAt: ""
      });
      write(K_ENTRIES, all);
    } catch (e) {}
  }

  var API = {
    CONFIG: CONFIG, WEEKDAYS: WEEKDAYS, MONTHS: MONTHS,
    dateKey: dateKey, parseKey: parseKey, addDays: addDays, weekdayOf: weekdayOf,
    isClosed: isClosed, dayLabel: dayLabel, fmtTime: fmtTime, fmtHHMM: fmtHHMM,
    normalizePhone: normalizePhone, validPhone: validPhone, todayKey: todayKey,
    barberById: barberById,
    queueOf: queueOf, openQueue: openQueue, closeQueue: closeQueue,
    customerOf: customerOf, upsertCustomer: upsertCustomer, customers: customers,
    loyaltyOf: loyaltyOf, isBirthday: isBirthday, birthLabel: birthLabel,
    dayEntries: dayEntries, waiting: waiting, ticketOf: ticketOf, ticketsOf: ticketsOf,
    positionOf: positionOf, aheadOf: aheadOf, etaOf: etaOf,
    takeTicket: takeTicket, markDone: markDone, cancelTicket: cancelTicket,
    statsOf: statsOf, topCustomers: topCustomers, seedOnce: seedOnce
  };

  global.Barber = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
