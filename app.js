/* ============================================================
   حلاقة النخبة — واجهة الحجز
   ============================================================ */
(function () {
  "use strict";
  var B = window.Barber;
  var C = B.CONFIG;
  var state = { step: 1, svc: null, date: null, time: null, booking: null };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  B.seedOnce();

  /* ---------- steps ---------- */
  function goStep(n) {
    state.step = n;
    $$(".pane").forEach(function (p) { p.classList.toggle("is-on", +p.dataset.pane === n); });
    $$("#steps li").forEach(function (li) {
      var s = +li.dataset.step;
      li.classList.toggle("is-on", s === n || (n === 5 && s === 4));
      li.classList.toggle("is-done", s < n);
    });
    var target = n === 5 ? $(".done") : $("#book");
    if (target) {
      var y = target.getBoundingClientRect().top + window.scrollY - (n === 5 ? 84 : 70);
      window.scrollTo({ top: y, behavior: "smooth" });
    }
  }

  /* ---------- step 1: services ---------- */
  function renderServices() {
    var box = $("#svcList");
    box.innerHTML = "";
    C.services.forEach(function (s) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "svc" + (state.svc && state.svc.id === s.id ? " is-sel" : "");
      b.innerHTML =
        '<div class="svc-body"><h4>' + s.name + "</h4><p>" + s.desc + "</p></div>" +
        '<div class="svc-meta"><div class="pr">' + s.price + " ج</div><div class=\"du\">" + s.mins + " دقيقة</div></div>";
      b.addEventListener("click", function () {
        state.svc = s;
        state.date = null;
        state.time = null;
        renderServices();
        renderDays();
        goStep(2);
      });
      box.appendChild(b);
    });
  }

  /* ---------- step 2: days ---------- */
  function renderDays() {
    var box = $("#days");
    box.innerHTML = "";
    var now = new Date();
    var mins = state.svc ? state.svc.mins : 30;
    $("#dayHint").textContent = "بنعرض المتاح لـ " + C.daysAhead + " يوم قدام — الأيام المقفولة بتبان باهتة.";

    for (var i = 0; i < C.daysAhead; i++) {
      (function (i) {
        var d = B.addDays(now, i);
        var key = B.dateKey(d);
        var free = B.freeCount(key, mins, now);
        var closed = B.isClosed(key) || free === 0;
        var b = document.createElement("button");
        b.type = "button";
        b.className = "day" + (closed ? " is-off" : "") + (state.date === key ? " is-sel" : "");
        b.innerHTML =
          "<span>" + B.shortDay(key) + "</span>" +
          "<b>" + B.dayNum(key) + "</b>" +
          "<span>" + B.monthShort(key) + "</span>" +
          "<em>" + (closed ? (B.isClosed(key) ? "مقفول" : "مكتمل") : free + " متاح") + "</em>";
        b.addEventListener("click", function () {
          state.date = key;
          state.time = null;
          renderDays();
          renderSlots();
          goStep(3);
        });
        box.appendChild(b);
      })(i);
    }
  }

  /* ---------- step 3: slots ---------- */
  function renderSlots() {
    var box = $("#slots");
    box.innerHTML = "";
    var now = new Date();
    var mins = state.svc ? state.svc.mins : 30;
    $("#slotHint").textContent = state.svc
      ? B.dayLabel(state.date) + " · " + state.svc.name + " (" + mins + " دقيقة)"
      : B.dayLabel(state.date);

    var list = B.slotsFor(state.date, mins, now);
    var any = false;
    list.forEach(function (s) {
      if (s.left <= 0) return;
      any = true;
      var b = document.createElement("button");
      b.type = "button";
      b.className = "slot" + (state.time === s.time ? " is-sel" : "");
      b.innerHTML = "<b>" + s.label + "</b><small class=\"" + (s.left === 1 ? "last" : "") + "\">" +
        (s.left === 1 ? "آخر كرسي" : s.left + " كرسي") + "</small>";
      b.addEventListener("click", function () {
        state.time = s.time;
        renderSlots();
        renderSummary();
        goStep(4);
      });
      box.appendChild(b);
    });

    if (!any) {
      box.innerHTML = '<div class="empty">مفيش أوقات فاضية في اليوم ده. جرّب يوم تاني.</div>';
    }
  }

  /* ---------- step 4: summary + form ---------- */
  function renderSummary() {
    var svc = state.svc;
    $("#summary").innerHTML =
      row("الخدمة", svc.name) +
      row("المدة", svc.mins + " دقيقة") +
      row("اليوم", B.dayLabel(state.date)) +
      row("الساعة", B.timeLabel(state.time)) +
      row("السعر", svc.price + " ج (دفع في المحل)");
  }
  function row(k, v) {
    return '<div class="row"><span>' + k + "</span><b>" + v + "</b></div>";
  }

  function validPhone(p) { return /^01\d{9}$/.test(p.replace(/\s|-/g, "")); }

  $("#bookForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var name = $("#fName").value.trim();
    var phone = $("#fPhone").value.trim();
    var note = $("#fNote").value.trim();
    var err = $("#formErr");
    err.textContent = "";

    if (name.length < 2) { err.textContent = "اكتب اسمك (حرفين على الأقل)."; $("#fName").focus(); return; }
    if (!validPhone(phone)) { err.textContent = "رقم الموبايل مش صح — لازم يبقى 11 رقم ويبدأ بـ 01."; $("#fPhone").focus(); return; }

    var res = B.addBooking({ name: name, phone: phone, note: note, serviceId: state.svc.id, date: state.date, time: state.time });
    if (!res.ok) {
      err.textContent = res.error;
      renderSlots();
      setTimeout(function () { goStep(3); }, 900);
      return;
    }
    state.booking = res.booking;
    showDone(res.booking);
  });

  function showDone(b) {
    $("#doneCode").textContent = b.code;
    $("#doneSummary").innerHTML =
      row("الخدمة", b.serviceName) +
      row("اليوم", B.dayLabel(b.date)) +
      row("الساعة", B.timeLabel(b.time)) +
      row("المدة", b.mins + " دقيقة") +
      row("السعر", b.price + " ج") +
      row("الاسم", b.name);
    var txt = B.whatsappText(b);
    $("#waText").textContent = txt;
    $("#waText").hidden = true;
    $("#waBtn").textContent = C.phone ? "ابعت الحجز للمحل على واتساب" : "انسخ تفاصيل الحجز";
    document.body.classList.add("is-booked");
    goStep(5);
  }

  /* ---------- whatsapp / copy ---------- */
  $("#waBtn").addEventListener("click", function () {
    var b = state.booking;
    if (!b) return;
    var txt = B.whatsappText(b);
    if (C.phone) {
      var url = "https://wa.me/" + C.phone.replace(/\D/g, "") + "?text=" + encodeURIComponent(txt);
      window.open(url, "_blank", "noopener");
      return;
    }
    var done = function () {
      $("#waBtn").textContent = "اتنسخت ✓";
      $("#waText").hidden = false;
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, function () { $("#waText").hidden = false; });
    } else {
      var ta = document.createElement("textarea");
      ta.value = txt; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { $("#waText").hidden = false; }
      document.body.removeChild(ta);
    }
  });

  $("#againBtn").addEventListener("click", function () {
    state = { step: 1, svc: null, date: null, time: null, booking: null };
    document.body.classList.remove("is-booked");
    $("#bookForm").reset();
    $("#formErr").textContent = "";
    renderServices();
    goStep(1);
  });

  $$("[data-back]").forEach(function (b) {
    b.addEventListener("click", function () { goStep(+b.dataset.back); });
  });

  /* ---------- chrome: header, reveal, mobile cta ---------- */
  var head = $("#head");
  var cta = $(".mobile-cta");
  function onScroll() {
    var y = window.scrollY;
    head.classList.toggle("is-stuck", y > 24);
    var book = $("#book");
    var r = book.getBoundingClientRect();
    var inBook = r.top < window.innerHeight * 0.6 && r.bottom > 120;
    if (cta) cta.classList.toggle("is-hidden", inBook || y < 200);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    $$(".reveal").forEach(function (el) { io.observe(el); });
  } else {
    $$(".reveal").forEach(function (el) { el.classList.add("is-in"); });
  }

  renderServices();
  renderDays();
})();
