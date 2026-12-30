/* ============================================================
   صفحة الحلاق — أدوار اليوم، تأكيد / إلغاء / قفل وقت
   ============================================================ */
(function () {
  "use strict";
  var B = window.Barber;
  var C = B.CONFIG;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var AUTH = "barber.admin.ok";
  var today = B.dateKey(new Date());
  var cur = today;

  /* ---------- gate ---------- */
  function isIn() {
    try { return sessionStorage.getItem(AUTH) === "1"; } catch (e) { return false; }
  }
  function openPanel() {
    $("#gate").hidden = true;
    $("#panel").hidden = false;
    $("#logoutBtn").hidden = false;
    render();
  }

  $("#gateForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var v = $("#pass").value.trim();
    if (v === C.adminPass) {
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

  /* ---------- date nav ---------- */
  $("#prevDay").addEventListener("click", function () { shift(-1); });
  $("#nextDay").addEventListener("click", function () { shift(1); });
  $("#todayBtn").addEventListener("click", function () { cur = today; render(); });
  function shift(n) {
    var d = B.addDays(B.parseKey(cur), n);
    cur = B.dateKey(d);
    render();
  }

  /* ---------- render ---------- */
  function render() {
    $("#dayTitle").textContent = B.dayLabel(cur);
    $("#daySub").textContent = B.isClosed(cur) ? "مقفول" : (cur === today ? "النهارده" : "");

    var all = B.load().filter(function (b) { return b.date === cur && b.status !== "cancelled"; });
    all.sort(function (a, b) { return B.toMin(a.time) - B.toMin(b.time); });

    var list = $("#bookList");
    list.innerHTML = "";
    if (!all.length) {
      list.innerHTML = '<div class="empty">مفيش أدوار في اليوم ده.</div>';
    }
    all.forEach(function (b) {
      var el = document.createElement("article");
      el.className = "bk" + (b.status === "done" ? " is-done" : "") + (b.kind === "block" ? " is-block" : "");
      var statusTxt = b.kind === "block" ? "وقت مقفول" : (b.status === "done" ? "خلص" : "مؤكد");
      el.innerHTML =
        '<div class="bk-time"><b>' + B.timeLabel(b.time) + "</b><span>" + b.mins + " د</span></div>" +
        '<div class="bk-body">' +
          "<h3>" + (b.kind === "block" ? "—" : escapeHtml(b.name)) + (b.phone ? ' <a class="tel" href="tel:' + escapeHtml(b.phone) + '">' + escapeHtml(b.phone) + "</a>" : "") + "</h3>" +
          "<p>" + escapeHtml(b.serviceName) + (b.price ? " · " + b.price + " ج" : "") + " · كرسي " + b.chair + "</p>" +
          (b.note ? '<p class="bk-note">' + escapeHtml(b.note) + "</p>" : "") +
        "</div>" +
        '<div class="bk-side"><span class="chip">' + statusTxt + "</span>" +
          (b.kind === "block"
            ? '<button class="mini" data-del="' + b.id + '">شيل القفل</button>'
            : (b.status === "done"
                ? '<button class="mini" data-undo="' + b.id + '">رجّع</button>'
                : '<button class="mini ok" data-done="' + b.id + '">خلص</button><button class="mini del" data-cancel="' + b.id + '">إلغاء</button>')) +
        "</div>";
      list.appendChild(el);
    });

    /* stats */
    var real = all.filter(function (b) { return b.kind !== "block"; });
    $("#stCount").textContent = real.length;
    $("#stMoney").textContent = real.reduce(function (s, b) { return s + (b.price || 0); }, 0);
    $("#stFree").textContent = B.freeCount(cur, 30, new Date());

    /* block time options */
    var sel = $("#blockTime");
    var keep = sel.value;
    sel.innerHTML = "";
    var h = B.hoursOf(cur);
    if (h) {
      for (var t = h[0]; t < h[1]; t += 30) {
        var hh = (t / 60 | 0), mm = t % 60;
        var val = (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm;
        var o = document.createElement("option");
        o.value = val;
        o.textContent = B.fmtTime(t);
        sel.appendChild(o);
      }
    }
    if (keep) sel.value = keep;
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------- actions ---------- */
  $("#bookList").addEventListener("click", function (e) {
    var t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.done) { B.setStatus(t.dataset.done, "done"); render(); }
    if (t.dataset.cancel) { B.setStatus(t.dataset.cancel, "cancelled"); render(); }
    if (t.dataset.undo) { B.setStatus(t.dataset.undo, "confirmed"); render(); }
    if (t.dataset.del) { B.removeBooking(t.dataset.del); render(); }
  });

  $("#blockForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var time = $("#blockTime").value;
    var mins = parseInt($("#blockMins").value, 10);
    if (!time) return;
    B.block(cur, time, mins);
    render();
  });

  if (isIn()) openPanel(); else render();
})();
