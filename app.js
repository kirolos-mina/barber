/* ============================================================
   حلاقة النخبة — واجهة العميل (طابور رقمي لكل حلاق)
   ============================================================ */
(function () {
  "use strict";
  var B = window.Barber;
  var C = B.CONFIG;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var K_ME = "barber.me.v2";
  var me = { phone: "", barber: "" };
  try { me = JSON.parse(localStorage.getItem(K_ME) || '{"phone":"","barber":""}'); } catch (e) {}
  function saveMe() { try { localStorage.setItem(K_ME, JSON.stringify(me)); } catch (e) {} }

  B.seedOnce();

  function show(which) {
    ["qPick", "qForm", "qClosed", "qTicket"].forEach(function (id) {
      $("#" + id).hidden = id !== which;
    });
  }

  function currentTicket() {
    if (!me.phone) return null;
    return B.ticketOf(me.phone, B.todayKey(), me.barber || null);
  }

  /* ---------- render ---------- */
  function render() {
    var date = B.todayKey();
    var ticket = currentTicket();
    if (ticket) { renderTicket(ticket); show("qTicket"); return; }

    if (me.barber) {
      var q = B.queueOf(date, me.barber);
      if (q.open) { renderForm(q, me.barber); show("qForm"); }
      else { renderClosed(q, me.barber); show("qClosed"); }
      return;
    }
    renderBarbers();
    show("qPick");
  }

  function renderBarbers() {
    var date = B.todayKey();
    var box = $("#barberList");
    box.innerHTML = "";
    $("#queueTitle").textContent = "خد رقمك";
    $("#queueSub").textContent = "كل حلاق ليه طابور لوحده. اختار الحلاق اللي تعرفه.";

    C.barbers.forEach(function (b) {
      var q = B.queueOf(date, b.id);
      var w = B.waiting(date, b.id).length;
      var el = document.createElement("button");
      el.type = "button";
      el.className = "barber-card" + (q.open ? " is-open" : "");
      el.innerHTML =
        '<div class="b-avatar">' + b.name.charAt(0) + "</div>" +
        '<div class="b-body">' +
          "<h4>" + b.name + "</h4>" +
          "<p>" + b.tag + "</p>" +
          '<div class="b-meta">' +
            (q.open
              ? '<span class="chip ok">مفتوح من ' + B.fmtHHMM(q.openedAt) + "</span>" +
                '<span class="chip">' + (w ? w + " مستني" : "فاضي") + "</span>"
              : '<span class="chip off">مقفول</span>') +
          "</div>" +
        "</div>" +
        '<div class="b-arrow">' + (q.open ? "خد رقم ‹" : "‹") + "</div>";
      el.addEventListener("click", function () {
        if (!q.open) {
          $("#pickNote").hidden = false;
          $("#pickNote").textContent = "طابور " + b.name + " مقفول دلوقتي — بيفتح أول ما يبدأ شغل.";
          return;
        }
        me.barber = b.id;
        saveMe();
        $("#pickNote").hidden = true;
        render();
        $("#queue").scrollIntoView({ behavior: "smooth", block: "start" });
      });
      box.appendChild(el);
    });
  }

  function renderForm(q, barber) {
    var b = B.barberById(barber);
    $("#queueTitle").textContent = "طابور " + b.name;
    $("#openBadge").textContent = "مفتوح من " + B.fmtHHMM(q.openedAt);
    var w = B.waiting(B.todayKey(), barber).length;
    $("#queueSub").textContent = w
      ? "في " + w + " واحد مستني في طابور " + b.name + "."
      : "طابور " + b.name + " فاضي — تبقى أول واحد.";
  }

  function renderClosed(q, barber) {
    var b = B.barberById(barber);
    $("#queueTitle").textContent = "طابور " + b.name;
    $("#queueSub").textContent = "لسه مقفول.";
    $("#closedTitle").textContent = "طابور " + b.name + " مقفول دلوقتي";
    $("#closedHint").textContent = q.openedAt
      ? "الطابور قفل بعد ما كان مفتوح من " + B.fmtHHMM(q.openedAt) + "."
      : "الحلاق لسه مفتحش الطابور النهارده.";
  }

  function renderTicket(t) {
    var ahead = B.aheadOf(t);
    var pos = B.positionOf(t);
    var loy = B.loyaltyOf(t.phone);
    var b = B.barberById(t.barber);

    $("#queueTitle").textContent = "رقمك " + t.number;
    $("#queueSub").textContent = "في طابور " + b.name + " — تقدر تقفل الصفحة وتتابع في أي وقت.";
    $("#tBarber").textContent = b.name;
    $("#tNum").textContent = t.number;
    $("#tAhead").textContent = pos === 0
      ? "الدور خلص — شكرًا لزيارتك ❤"
      : (ahead === 0 ? "دورك دلوقتي! ادخل على طول ✂" : "قدامك " + ahead + (ahead === 1 ? " واحد مستني" : " مستنيين"));

    var bits = [];
    bits.push('<span class="chip">مفتوح من ' + B.fmtHHMM(B.queueOf(t.date, t.barber).openedAt || C.defaultOpen) + "</span>");
    if (ahead > 0) bits.push('<span class="chip">تقريبًا بعد ' + B.etaOf(t) + " دقيقة</span>");
    if (t.birthday) bits.push('<span class="chip gold">🎂 عيد ميلادك — خصم ' + C.birthdayOff + "٪</span>");
    if (loy.freeNow) bits.push('<span class="chip gold">🎁 الزيارة دي مجانية</span>');
    $("#tMeta").innerHTML = bits.join("");

    var paid = Math.min(loy.paidInCycle, loy.freeEvery - 1);
    var pct = Math.round((paid / (loy.freeEvery - 1)) * 100);
    $("#tLoyalty").innerHTML =
      '<div class="loyal-head"><span>حلقاتك</span><b>' + loy.cuts + " حلقانة</b></div>" +
      '<div class="loyal-bar"><i style="width:' + pct + '%"></i></div>' +
      '<p class="loyal-txt">' +
        (loy.freeNow
          ? "كمّلت " + (loy.freeEvery - 1) + " حلقات — الزيارة الجاية (الـ" + loy.freeEvery + ") مجانية 🎉"
          : "فاضل " + loy.remaining + " حلقات والزيارة الـ" + loy.freeEvery + " تبقى مجانية") +
      "</p>";
  }

  /* ---------- actions ---------- */
  $("#ticketForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var err = $("#formErr");
    err.textContent = "";
    var res = B.takeTicket({
      name: $("#fName").value,
      phone: $("#fPhone").value,
      birth: $("#fBirth").value || "",
      barber: me.barber
    });
    if (!res.ok) { err.textContent = res.error; return; }
    me.phone = res.entry.phone;
    me.barber = res.entry.barber;
    saveMe();
    $("#ticketForm").reset();
    render();
    $("#queue").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  $("#backPick").addEventListener("click", function () { me.barber = ""; saveMe(); render(); });
  $("#backPick2").addEventListener("click", function () { me.barber = ""; saveMe(); render(); });
  $("#recheckBtn").addEventListener("click", function () { render(); flash($("#recheckBtn"), "اتحدّث ✓"); });
  $("#refreshBtn").addEventListener("click", function () { render(); flash($("#refreshBtn"), "اتحدّث ✓"); });

  $("#cancelBtn").addEventListener("click", function () {
    var t = currentTicket();
    if (!t) return;
    if (!window.confirm("متأكد إنك عايز تلغي دورك؟")) return;
    B.cancelTicket(t.id);
    me.phone = "";
    saveMe();
    render();
  });

  /* ---------- track ---------- */
  $("#trackForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var phone = B.normalizePhone($("#trackPhone").value);
    var out = $("#trackOut");
    if (!B.validPhone(phone)) { out.innerHTML = '<p class="track-err">رقم الموبايل مش صح.</p>'; return; }
    var list = B.ticketsOf(phone, B.todayKey());
    if (!list.length) {
      out.innerHTML = '<p class="track-empty">مفيش دور ليك في طابور النهارده. خد رقمك من فوق.</p>';
      return;
    }
    out.innerHTML = list.map(function (t) {
      var ahead = B.aheadOf(t);
      var b = B.barberById(t.barber);
      return '<div class="track-card">' +
        '<div class="track-num">' + t.number + "</div>" +
        "<div><b>" + escapeHtml(t.name) + " — " + b.name + "</b><p>" +
          (ahead === 0 ? "دورك دلوقتي! ادخل على طول ✂" : "قدامك " + ahead + " مستنيين") +
        "</p></div></div>";
    }).join("");
  });

  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function flash(btn, text) {
    var old = btn.textContent;
    btn.textContent = text;
    setTimeout(function () { btn.textContent = old; }, 1400);
  }

  /* ---------- chrome ---------- */
  var head = $("#head");
  var cta = $(".mobile-cta");
  function onScroll() {
    var y = window.scrollY;
    head.classList.toggle("is-stuck", y > 24);
    var q = $("#queue").getBoundingClientRect();
    var inQueue = q.top < window.innerHeight * 0.6 && q.bottom > 140;
    if (cta) cta.classList.toggle("is-hidden", inQueue || y < 200);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    $$(".reveal").forEach(function (el) { io.observe(el); });
  } else {
    $$(".reveal").forEach(function (el) { el.classList.add("is-in"); });
  }

  render();
  setInterval(function () { if (!$("#qTicket").hidden) render(); }, 30000);
})();
