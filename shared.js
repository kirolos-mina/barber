/* ============================================================
   حلاقة النخبة — منطق مشترك (الخدمات، المواعيد، التخزين)
   ملاحظة: التخزين هنا محلي على الجهاز (localStorage) — نسخة تجريبية.
   ============================================================ */
(function (global) {
  "use strict";

  var CONFIG = {
    shopName: "حلاقة النخبة",
    area: "الإسكندرية",
    // رقم واتساب المحل. سيبه فاضي في النسخة التجريبية — الزرار بيبقى "انسخ تفاصيل الحجز"
    // لما تحط الرقم (مثال: "201234567890") الزرار يفتح واتساب على طول.
    phone: "",
    chairs: 2,          // عدد الكراسي اللي بتحلق في نفس الوقت
    step: 15,           // كل كام دقيقة يبدأ دور
    leadMinutes: 30,    // أقل وقت مطلوب قبل الدور
    daysAhead: 14,      // عدد الأيام المتاحة للحجز
    adminPass: "2468",  // كلمة سر صفحة الحلاق (تجريبية — لازم تتغير)
    seedDemo: true,     // يحط شوية حجوزات تجريبية أول مرة تفتح

    // ساعات العمل: [من، إلى] بالدقايق من نص الليل
    hours: {
      0: [660, 1380], // الأحد 11:00 – 23:00
      1: [660, 1380], // الاتنين
      2: [660, 1380], // الثلاثاء
      3: [660, 1380], // الأربعاء
      4: [660, 1380], // الخميس
      5: [840, 1380], // الجمعة 14:00 – 23:00
      6: [660, 1380]  // السبت
    },

    services: [
      { id: "hair",   name: "حلاقة شعر",        price: 80,  mins: 30, desc: "قص وتصفيف بالمقص والماكينة" },
      { id: "combo",  name: "حلاقة + دقن",       price: 120, mins: 45, desc: "الباقة الكاملة: شعر ودقن" },
      { id: "beard",  name: "دقن وتحديد",        price: 60,  mins: 20, desc: "تحديد الدقن بالموس" },
      { id: "kids",   name: "حلاقة أطفال",       price: 60,  mins: 25, desc: "لتحت ١٢ سنة، بهدوء وبطء" },
      { id: "care",   name: "ماسك وتنظيف بشرة",  price: 100, mins: 30, desc: "تنظيف وماسك مرطب" }
    ]
  };

  var WEEKDAYS = ["الأحد", "الاتنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  var MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
                "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

  var STORE_KEY = "barber.bookings.v1";
  var SEED_KEY = "barber.seeded.v1";

  /* ---------- وقت ---------- */
  function toMin(hhmm) {
    var p = String(hhmm).split(":");
    return parseInt(p[0], 10) * 60 + parseInt(p[1], 10);
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function timeLabel(hhmm) { return fmtTime(toMin(hhmm)); }
  function fmtTime(mins) {
    var h = Math.floor(mins / 60), m = mins % 60;
    var suffix = h < 12 ? "ص" : "م";
    var h12 = h % 12; if (h12 === 0) h12 = 12;
    return h12 + ":" + pad(m) + " " + suffix;
  }
  function dateKey(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function parseKey(key) {
    var p = key.split("-");
    return new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
  }
  function addDays(d, n) {
    var x = new Date(d.getTime());
    x.setDate(x.getDate() + n);
    return x;
  }
  function weekdayOf(key) { return parseKey(key).getDay(); }
  function hoursOf(key) { return CONFIG.hours[weekdayOf(key)] || null; }
  function isClosed(key) { return !hoursOf(key); }
  function dayLabel(key) {
    var d = parseKey(key);
    return WEEKDAYS[d.getDay()] + " " + d.getDate() + " " + MONTHS[d.getMonth()];
  }
  function shortDay(key) {
    var d = parseKey(key);
    return WEEKDAYS[d.getDay()];
  }
  function dayNum(key) { return parseKey(key).getDate(); }
  function monthShort(key) { return MONTHS[parseKey(key).getMonth()]; }

  /* ---------- تخزين ---------- */
  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function save(arr) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(arr)); } catch (e) {}
  }
  function activeFor(date) {
    return load().filter(function (b) {
      return b.date === date && b.status !== "cancelled";
    });
  }

  /* ---------- المواعيد ---------- */
  function overlaps(aStart, aMins, bStart, bMins) {
    return aStart < bStart + bMins && bStart < aStart + aMins;
  }

  function slotsFor(date, serviceMins, nowDate) {
    var h = hoursOf(date);
    if (!h) return [];
    var step = CONFIG.step;
    var list = [];
    var bookings = activeFor(date);
    var isToday = nowDate && dateKey(nowDate) === date;
    var nowMin = isToday ? (nowDate.getHours() * 60 + nowDate.getMinutes() + CONFIG.leadMinutes) : -1;

    for (var t = h[0]; t + serviceMins <= h[1]; t += step) {
      var taken = 0;
      for (var i = 0; i < bookings.length; i++) {
        if (overlaps(t, serviceMins, toMin(bookings[i].time), bookings[i].mins)) taken++;
      }
      var left = CONFIG.chairs - taken;
      var past = isToday && t < nowMin;
      list.push({ time: pad(Math.floor(t / 60)) + ":" + pad(t % 60), label: fmtTime(t), min: t,
                  left: past ? 0 : Math.max(0, left), past: past });
    }
    return list;
  }

  function freeCount(date, serviceMins, nowDate) {
    return slotsFor(date, serviceMins, nowDate).filter(function (s) { return s.left > 0; }).length;
  }

  function pickChair(date, time, mins) {
    var start = toMin(time);
    var bookings = activeFor(date);
    for (var c = 1; c <= CONFIG.chairs; c++) {
      var busy = false;
      for (var i = 0; i < bookings.length; i++) {
        if (bookings[i].chair === c && overlaps(start, mins, toMin(bookings[i].time), bookings[i].mins)) { busy = true; break; }
      }
      if (!busy) return c;
    }
    return 0;
  }

  function code() {
    var abc = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    var out = "";
    for (var i = 0; i < 5; i++) out += abc.charAt(Math.floor(Math.random() * abc.length));
    return out;
  }

  function serviceById(id) {
    for (var i = 0; i < CONFIG.services.length; i++) {
      if (CONFIG.services[i].id === id) return CONFIG.services[i];
    }
    return null;
  }

  function addBooking(data) {
    var svc = serviceById(data.serviceId);
    if (!svc) return { ok: false, error: "الخدمة غير معروفة" };
    var chair = pickChair(data.date, data.time, svc.mins);
    if (!chair) return { ok: false, error: "الوقت ده اتحجز قبلك، اختار وقت تاني" };
    var b = {
      id: "b" + Date.now() + Math.floor(Math.random() * 999),
      code: code(),
      name: String(data.name || "").trim(),
      phone: String(data.phone || "").trim(),
      note: String(data.note || "").trim(),
      serviceId: svc.id,
      serviceName: svc.name,
      price: svc.price,
      mins: svc.mins,
      date: data.date,
      time: data.time,
      chair: chair,
      status: "confirmed",
      kind: data.kind || "booking",
      createdAt: new Date().toISOString()
    };
    var all = load();
    all.push(b);
    save(all);
    return { ok: true, booking: b };
  }

  function block(date, time, mins) {
    var all = load();
    all.push({
      id: "k" + Date.now(),
      code: "—",
      name: "وقت مقفول",
      phone: "",
      note: "",
      serviceId: "block",
      serviceName: "وقت مقفول",
      price: 0,
      mins: mins || 30,
      date: date,
      time: time,
      chair: 1,
      status: "confirmed",
      kind: "block",
      createdAt: new Date().toISOString()
    });
    save(all);
  }

  function setStatus(id, status) {
    var all = load();
    for (var i = 0; i < all.length; i++) {
      if (all[i].id === id) { all[i].status = status; break; }
    }
    save(all);
  }

  function removeBooking(id) {
    save(load().filter(function (b) { return b.id !== id; }));
  }

  function whatsappText(b) {
    var lines = [
      "حجز جديد — " + CONFIG.shopName,
      "الكود: " + b.code,
      "الاسم: " + b.name,
      "الخدمة: " + b.serviceName + " (" + b.price + " ج)",
      "اليوم: " + dayLabel(b.date),
      "الساعة: " + timeLabel(b.time),
      "المدة: " + b.mins + " دقيقة",
      "الكرسي: " + b.chair
    ];
    if (b.phone) lines.push("الموبايل: " + b.phone);
    if (b.note) lines.push("ملاحظة: " + b.note);
    return lines.join("\n");
  }

  /* ---------- بيانات تجريبية أول مرة ---------- */
  function seedOnce() {
    if (!CONFIG.seedDemo) return;
    try {
      if (localStorage.getItem(SEED_KEY)) return;
      localStorage.setItem(SEED_KEY, "1");
      if (load().length) return;
      var today = dateKey(new Date());
      var tomorrow = dateKey(addDays(new Date(), 1));
      var demo = [
        { name: "عميل تجريبي ١", phone: "", serviceId: "hair", date: today, time: "17:00", note: "" },
        { name: "عميل تجريبي ٢", phone: "", serviceId: "combo", date: today, time: "17:30", note: "" },
        { name: "عميل تجريبي ٣", phone: "", serviceId: "beard", date: tomorrow, time: "19:00", note: "" }
      ];
      demo.forEach(function (d) { addBooking(d); });
    } catch (e) {}
  }

  var API = {
    CONFIG: CONFIG,
    WEEKDAYS: WEEKDAYS,
    MONTHS: MONTHS,
    toMin: toMin,
    fmtTime: fmtTime,
    timeLabel: timeLabel,
    dateKey: dateKey,
    parseKey: parseKey,
    addDays: addDays,
    weekdayOf: weekdayOf,
    hoursOf: hoursOf,
    isClosed: isClosed,
    dayLabel: dayLabel,
    shortDay: shortDay,
    dayNum: dayNum,
    monthShort: monthShort,
    load: load,
    save: save,
    activeFor: activeFor,
    slotsFor: slotsFor,
    freeCount: freeCount,
    serviceById: serviceById,
    addBooking: addBooking,
    block: block,
    setStatus: setStatus,
    removeBooking: removeBooking,
    whatsappText: whatsappText,
    seedOnce: seedOnce
  };

  global.Barber = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
