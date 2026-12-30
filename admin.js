/* ============================================================
   صفحة الحلاقين — طابور كل حلاق، حلق / إلغاء / فتح وقفل
   ============================================================ */
(function () {
  "use strict";
  var B = window.Barber;
  var C = B.CONFIG;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var AUTH = "barber.admin.ok.v2";
  var date = B.todayKey();
  var barber = C.barbers[0].id;

  /* ---------- gate ---------- */
  function isIn() { try { return sessionStorage.getItem(AUTH) === "1"; } catch (e) { return false; } }
  function openPanel() {
    $("#gate").hidden = true;
    $("#panel").hidden = false;
    $("#logoutBtn").hidden = false;
    render();
  }

  $("#gateForm").addEventListener("submit", function (e) {
    e.preventDefault();
    if ($("#pass").value.trim() === C.adminPass) {
      try { sessionStorage.setItem(AUTH, "1"); } catch (err) {}
      $("#gateErr").textContent = "";
      openPanel();
    } else {
      $("#gateErr").textContent = "كلمة السر غلط.";
      $("#pass").select();
    }
  });

  $("#logoutBtn").addEventListener("click", function () {
    try { sessionStorage.removeItem(AUTH); } catch (e) {}
    $("#panel").hidden = true;
    $("#gate").hidden = false;
    $("#logoutBtn").hidden = true;
  });

  /* ---------- render ---------- */
  function render() {
    renderTabs();
    renderCtrl();
    renderQueue();
    renderDone();
    renderCustomers();

    var st = B.statsOf(date, barber);
    $("#stWaiting").textContent = st.waiting;
    $("#stDone").textContent = st.done;
    $("#stCust").textContent = Object.keys(B.customers()).length;
  }

  function renderTabs() {
    var box = $("#tabs");
    box.innerHTML = "";
    C.barbers.forEach(function (b) {
      var w = B.waiting(date, b.id).length;
      var q = B.queueOf(date, b.id);
      var el = document.createElement("button");
      el.type = "button";
      el.className = "tab" + (b.id === barber ? " is-on" : "");
      el.innerHTML = "<b>" + b.name + "</b><span>" +
        (q.open ? (w ? w + " مستني" : "فاضي") : "مقفول") + "</span>";
      el.addEventListener("click", function () { barber = b.id; render(); });
      box.appendChild(el);
    });
  }

  function renderCtrl() {
    var q = B.queueOf(date, barber);
    var b = B.barberById(barber);
    var box = $("#queueCtrl");
    if (q.open) {
      box.innerHTML =
        '<div class="ctrl-open"><span class="dot"></span> طابور ' + b.name + " مفتوح من " + B.fmtHHMM(q.openedAt) + "</div>" +
        '<button class="btn btn-ghost" type="button" id="closeQ">اقفل الطابور</button>';
      $("#closeQ").addEventListener("click", function () {
        if (!window.confirm("تقفل طابور " + b.name + "؟ العملاء الجدد مش هيقدروا ياخدوا رقم.")) return;
        B.closeQueue(date, barber);
        render();
      });
    } else {
      var now = new Date();
      var hhmm = ("0" + now.getHours()).slice(-2) + ":" + ("0" + now.getMinutes()).slice(-2);
      box.innerHTML =
        '<div class="ctrl-closed"><span class="dot off"></span> طابور ' + b.name + " مقفول</div>" +
        '<div class="ctrl-form">' +
          '<label>وقت الفتح <input type="time" id="openAt" value="' + hhmm + '"></label>' +
          '<button class="btn btn-gold" type="button" id="openQ">افتح الطابور</button>' +
        "</div>";
      $("#openQ").addEventListener("click", function () {
        var v = $("#openAt").value || C.defaultOpen;
        B.openQueue(date, barber, v);
        render();
      });
    }
  }

  function renderQueue() {
    var list = B.waiting(date, barber);
    var box = $("#queueList");
    box.innerHTML = "";
    if (!list.length) {
      box.innerHTML = '<div class="empty">مفيش حد في الطابور دلوقتي.</div>';
      return;
    }
    list.forEach(function (e, i) {
      var loy = B.loyaltyOf(e.phone);
      var el = document.createElement("article");
      el.className = "bk";
      el.innerHTML =
        '<div class="bk-num">' + e.number + "</div>" +
        '<div class="bk-body">' +
          "<h3>" + escapeHtml(e.name) + ' <a class="tel" href="tel:' + escapeHtml(e.phone) + '">' + escapeHtml(e.phone) + "</a></h3>" +
          '<div class="bk-chips">' +
            '<span class="chip">' + loy.cuts + " حلقانة</span>" +
            (loy.freeNow ? '<span class="chip gold">🎁 مجاني</span>' : "") +
            (e.birthday ? '<span class="chip gold">🎂 خصم ٢٠٪</span>' : "") +
            (i === 0 ? '<span class="chip ok">دوره دلوقتي</span>' : "") +
          "</div>" +
        "</div>" +
        '<div class="bk-side">' +
          '<button class="mini ok" data-done="' + e.id + '">حلق ✓</button>' +
          '<button class="mini del" data-cancel="' + e.id + '">إلغاء</button>' +
        "</div>";
      box.appendChild(el);
    });
  }

  function renderDone() {
    var list = B.dayEntries(date, barber).filter(function (e) { return e.status === "done"; });
    var box = $("#doneList");
    box.innerHTML = "";
    if (!list.length) { box.innerHTML = '<div class="empty">لسه محدش خلص النهارده.</div>'; return; }
    list.forEach(function (e) {
      var el = document.createElement("article");
      el.className = "bk is-done";
      el.innerHTML =
        '<div class="bk-num">' + e.number + "</div>" +
        '<div class="bk-body"><h3>' + escapeHtml(e.name) + "</h3>" +
        '<div class="bk-chips"><span class="chip">' + escapeHtml(e.phone) + "</span></div></div>" +
        '<div class="bk-side"><span class="chip ok">خلص</span></div>';
      box.appendChild(el);
    });
  }

  function renderCustomers() {
    var list = B.topCustomers(8);
    var box = $("#custList");
    box.innerHTML = "";
    if (!list.length) { box.innerHTML = '<div class="empty">مفيش عملاء مسجلين لسه.</div>'; return; }
    list.forEach(function (c) {
      var loy = B.loyaltyOf(c.phone);
      var el = document.createElement("div");
      el.className = "cust";
      el.innerHTML =
        '<div class="c-body"><b>' + escapeHtml(c.name) + "</b><span>" + escapeHtml(c.phone) + "</span></div>" +
        '<div class="c-meta">' +
          '<span class="chip">' + loy.cuts + " حلقانة</span>" +
          (c.birth ? '<span class="chip">' + B.birthLabel(c.birth) + "</span>" : "") +
          (loy.freeNow ? '<span class="chip gold">الجاية مجانية</span>' : "") +
        "</div>";
      box.appendChild(el);
    });
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------- actions ---------- */
  $("#queueList").addEventListener("click", function (ev) {
    var t = ev.target.closest("button");
    if (!t) return;
    if (t.dataset.done) { B.markDone(t.dataset.done); render(); }
    if (t.dataset.cancel) {
      if (window.confirm("تلغي دور " + "ده" + "؟")) { B.cancelTicket(t.dataset.cancel); render(); }
    }
  });

  if (isIn()) openPanel();
})();
