/* Vẽ một bảng thông tin trên khung 1920x1080. Dùng chung cho app tivi và khung xem trước của portal.
   Chữ luôn đi qua textContent; giá trị lạ bị bỏ qua, vì nội dung đến từ mạng. */
(function () {
  'use strict';
  var DAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];
  var HEX = /^#[0-9a-f]{6}$/i;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function str(v) { return typeof v === 'string' ? v.slice(0, 2000) : ''; }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function pick(v, list) { return list.indexOf(v) >= 0 ? v : list[0]; }
  function dark(hex) { var n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + (n >> 8 & 255) * 587 + (n & 255) * 114) / 1000 < 140; }
  function today() { return (new Date().getDay() + 6) % 7; }
  function p2(n) { return ('0' + n).slice(-2); }
  function clockText() { var d = new Date(); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  /** Số ngày từ hôm nay đến ngày dạng 2026-12-31. */
  function daysTo(s) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(str(s)); if (!m) return null;
    var n = new Date(); return Math.round((Date.UTC(+m[1], m[2] - 1, +m[3]) - Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())) / 86400000);
  }

  var draw = {
    title: function (b) { var e = el('div', 'b-title s' + pick(b.size, [2, 1, 3]), str(b.text)); return e; },
    text: function (b) { return el('div', 'b-text s' + pick(b.size, [2, 1, 3]) + (b.bold ? ' bold' : '') + (b.ital ? ' ital' : ''), str(b.text)); },
    list: function (b) {
      var e = el('div', 'b-list ' + pick(b.style, ['check', 'dot', 'num'])), n = 0;
      if (str(b.title)) e.appendChild(el('div', 'b-head', str(b.title)));
      arr(b.items).slice(0, 30).forEach(function (i) {
        if (!i || !str(i.s)) return;
        var r = el('div', 'item' + (i.done && b.style === 'check' ? ' done' : '')); n++;
        r.appendChild(el('span', 'mark', b.style === 'num' ? n + '.' : b.style === 'dot' ? '•' : i.done ? '✓' : ''));
        r.appendChild(el('span', '', str(i.s))); e.appendChild(r);
      });
      return e;
    },
    table: function (b) {
      var e = el('div', 'b-table'), t = el('table'), days = arr(b.days).filter(function (d) { return DAYS[d]; }), hd = el('tr'), now = today();
      if (str(b.title)) e.appendChild(el('div', 'b-head', str(b.title)));
      hd.appendChild(el('th'));
      days.forEach(function (d) { hd.appendChild(el('th', d === now ? 'now' : '', DAYS[d])); });
      t.appendChild(hd);
      arr(b.rows).slice(0, 16).forEach(function (r) {
        var tr = el('tr'); tr.appendChild(el('th', '', str(r && r.h)));
        days.forEach(function (d) { tr.appendChild(el('td', d === now ? 'now' : '', str(arr(r && r.c)[d]))); });
        t.appendChild(tr);
      });
      e.appendChild(t); return e;
    },
    img: function (b, o) {
      var e = el('div', 'b-img s' + pick(b.size, [2, 1, 3])), src = o.image(str(b.img));
      if (src) { var i = el('img'); i.src = src; i.alt = str(b.cap); e.appendChild(i); } else e.appendChild(el('div', 'wait', b.img ? 'Đang tải ảnh' : 'Chưa chọn ảnh'));
      if (str(b.cap)) e.appendChild(el('div', 'cap', str(b.cap)));
      return e;
    },
    count: function (b) {
      var e = el('div', 'b-count'), n = daysTo(b.date);
      e.appendChild(el('div', 'n', n === null ? '?' : n === 0 ? 'Hôm nay' : String(Math.abs(n))));
      e.appendChild(el('div', '', (n === null || n === 0 ? '' : n > 0 ? 'ngày nữa đến ' : 'ngày kể từ ') + str(b.text)));
      return e;
    },
    clock: function () {
      var e = el('div', 'b-clock'), d = new Date();
      e.appendChild(el('div', 'n', clockText()));
      e.appendChild(el('div', '', DAYS[today()] + ', ' + d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear()));
      return e;
    },
    face: function (b) {
      var e = el('div', 'b-face'), f = el('div', 'pic'); f.innerHTML = window.FACES.svg(window.FACES.get(str(b.mood)));
      e.appendChild(f); if (str(b.text)) e.appendChild(el('div', '', str(b.text)));
      return e;
    }
  };

  window.BOARD = {
    DAYS: DAYS, daysTo: daysTo,
    /** o.image(id) trả về địa chỉ ảnh hoặc ''; o.max là cỡ chữ lớn nhất; o.bottom là phần chừa trống phía dưới cho nút bấm. */
    render: function (box, board, o) {
      var g = board.bg || {}, scene = g.k === 'scene' && window.FACES.scene(g.id), pic = g.k === 'img' && o.image(str(g.img));
      var color = HEX.test(g.c) ? g.c : g.k === 'img' ? '#26394d' : '#fff4d9', ink = pic ? '#ffffff' : scene ? scene.ink : dark(color) ? '#ffffff' : '#17324d';
      box.textContent = '';
      box.className = 'board ' + (pic || dark(scene ? scene.bg : color) ? 'dim' : 'light');
      box.style.background = scene ? scene.bg : color; box.style.color = ink;
      if (scene) { var s = el('div', 'back'); s.innerHTML = window.FACES.sceneSvg(scene); box.appendChild(s); }
      if (pic) { var i = el('div', 'back pic'); i.style.backgroundImage = 'url("' + pic + '")'; box.appendChild(i); }
      var wrap = el('div', 'wrap'), body = el('div', 'body'); wrap.style.bottom = (o.bottom || 0) + 'px'; wrap.appendChild(body); box.appendChild(wrap);
      arr(board.blocks).slice(0, 40).forEach(function (b, at) {
        if (!b || !Object.prototype.hasOwnProperty.call(draw, b.t)) return;
        var e = el('section', (b.w === 'half' ? 'half' : 'full') + (b.card ? ' card' : '') + ' ' + pick(b.align, ['left', 'center', 'right']));
        if (HEX.test(b.color)) e.style.color = b.color;
        e.setAttribute('data-at', at); e.appendChild(draw[b.t](b, o)); body.appendChild(e);
      });
      this.fit(box, o.max);
    },
    /** Thu nhỏ cả bảng cho đến khi vừa màn hình, để không bao giờ bị cắt chữ. max là cỡ chữ lớn nhất, sẵn 44 cho tivi. */
    fit: function (box, max) {
      var wrap = box.querySelector('.wrap'), body = box.querySelector('.body'); if (!wrap) return;
      var lo = 12, hi = max || 44;
      function ok(n) { body.style.fontSize = n + 'px'; return body.scrollHeight <= wrap.clientHeight && body.scrollWidth <= wrap.clientWidth; }
      if (ok(hi)) return;
      while (hi - lo > 1) { var m = Math.floor((lo + hi) / 2); if (ok(m)) lo = m; else hi = m; }
      ok(lo);
    },
    tick: function (box) { var c = box.querySelector('.b-clock .n'), t = clockText(); if (c && c.textContent !== t) c.textContent = t; }
  };
})();
