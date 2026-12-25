(function () {
  'use strict';
  var root = document.getElementById('app'), toastBox = document.getElementById('toast');
  var DAYS = BOARD.DAYS, SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  var link = null, box = null, user = null, authReady = false, doc = null, info = null, denied = '', busy = false;
  var draft = null, dirty = false, tab = 'content', fresh = {}, pics = {}, asked = null, choosing = false;

  // ---------- Tiện ích ----------
  function h(tag, props) {
    var e = document.createElement(tag);
    for (var k in props || {}) { if (k === 'on') e.onclick = props[k]; else if (k in e) e[k] = props[k]; else e.setAttribute(k, props[k]); }
    [].slice.call(arguments, 2).forEach(function add(c) { if (Array.isArray(c)) c.forEach(add); else if (c !== null && c !== undefined && c !== false) e.append(c); });
    return e;
  }
  function toast(t, bad) { toastBox.textContent = t; toastBox.className = 'on' + (bad ? ' bad' : ''); clearTimeout(toast.t); toast.t = setTimeout(function () { toastBox.className = ''; }, bad ? 7000 : 3500); }
  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  function p2(n) { return ('0' + n).slice(-2); }
  function hm(m) { return m >= 1440 ? '23:59' : p2(Math.floor(m / 60)) + ':' + p2(m % 60); }
  function unhm(s, end) { var a = s.split(':'), m = a[0] * 60 + +a[1]; return end && m === 1439 ? 1440 : m; }
  function dmy(s) { var a = s.split('-'); return +a[2] + '/' + +a[1] + '/' + a[0]; }
  function ymd(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function newId() { var b = crypto.getRandomValues(new Uint8Array(12)); return Array.from(b, function (x) { return 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]; }).join(''); }
  function span(sec) { return sec < 60 ? sec + ' giây' : sec / 60 + ' phút'; }
  function store(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { } }
  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  // ---------- Mã hóa: cùng định dạng với CloudBox trong app ----------
  var enc = new TextEncoder();
  function b64(u8) { var s = ''; for (var i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(s); }
  function unb64(s) { var t = atob(s), u = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; }
  function pipe(u8, stream) { return new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
  async function openBox(cfg) {
    var mac = await crypto.subtle.importKey('raw', enc.encode(cfg.k), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    async function derive(l) { return new Uint8Array(await crypto.subtle.sign('HMAC', mac, enc.encode('giotv-cloud-' + l))); }
    var room = Array.from(await derive('room'), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('').slice(0, 40);
    var aes = await crypto.subtle.importKey('raw', await derive('enc'), 'AES-GCM', false, ['encrypt', 'decrypt']);
    var base = cfg.u.replace(/\/$/, '') + '/giotvbang/' + room + '/';
    return {
      seal: async function (data, ctx) {
        var iv = crypto.getRandomValues(new Uint8Array(12)), z = typeof data === 'string' ? await pipe(enc.encode(data), new CompressionStream('gzip')) : data;
        var c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv, additionalData: enc.encode(ctx) }, aes, z));
        var out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return b64(out);
      },
      open: async function (s, ctx) {
        var b = unb64(s), z = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: enc.encode(ctx) }, aes, b.subarray(12));
        return new TextDecoder().decode(await pipe(new Uint8Array(z), new DecompressionStream('gzip')));
      },
      doc: 'doc',
      /** Hỏi Firebase khi không đăng nhập: bị từ chối nghĩa là đã khóa theo email. Bảng của bản 2.14 được dời vào chỗ mới. */
      enter: async function () {
        this.locked = (await fetch(base + 'info.json', { cache: 'no-store' })).status === 401;
        if (!this.locked) return;
        this.doc = 'd/doc';
        var old = await this.call('GET', 'doc');
        if (old) { if (!await this.call('GET', 'd/doc')) await this.call('PUT', 'd/doc', old); await this.call('DELETE', 'doc'); }
      },
      call: async function (method, path, value) {
        var t = await LOGIN.token(), r;
        try { r = await fetch(base + path + '.json?auth=' + encodeURIComponent(t) + (method === 'GET' ? '' : '&print=silent'), { method: method, body: value === undefined ? undefined : JSON.stringify(value), cache: 'no-store' }); }
        catch (e) { throw new Error('Không có kết nối Internet'); }
        if (r.status === 401 || r.status === 403) { var x = new Error('Email này chưa được phép'); x.denied = true; throw x; }
        if (!r.ok) throw new Error('Firebase báo lỗi ' + r.status);
        return method === 'GET' ? r.json() : null;
      }
    };
  }

  async function readDoc() {
    var s = await box.call('GET', box.doc);
    if (!s) return { rev: 0, boards: [] };
    var o = JSON.parse(await box.open(s, 'board:doc')); o.boards = Array.isArray(o.boards) ? o.boards : []; return o;
  }
  /** Đọc bản mới nhất rồi mới sửa, để hai người soạn hai bảng khác nhau không ghi đè nhau. */
  async function commit(edit) {
    var o = await readDoc(), before = used(o.boards);
    edit(o); if (o.boards.length > 60) throw new Error('Tối đa 60 bảng');
    var need = used(o.boards), ids = Object.keys(fresh).filter(function (i) { return need.has(i); });
    for (var i of ids) { await box.call('PUT', 'img/' + i, await box.seal(fresh[i], 'board:img:' + i)); delete fresh[i]; }
    o.rev = Math.max(Date.now(), (o.rev || 0) + 1);
    await box.call('PUT', box.doc, await box.seal(JSON.stringify(o), 'board:doc'));
    doc = o; denied = '';
    before.forEach(function (i) { if (!need.has(i)) box.call('DELETE', 'img/' + i).catch(function () { }); });
  }
  function used(boards) { var s = new Set(); boards.forEach(function (b) { (b.blocks || []).concat(b.bg || {}).forEach(function (x) { if (x && x.img) s.add(x.img); }); }); return s; }

  function act(p, done) {
    if (busy) return; busy = true; root.classList.add('busy');
    return p().then(function () { busy = false; root.classList.remove('busy'); if (done) done(); }, function (e) {
      busy = false; root.classList.remove('busy'); if (e.denied) { return lockOut(); }
      toast(e.message || 'Có lỗi, hãy thử lại', true);
    });
  }

  // Ảnh: tải khi cần, giữ trong bộ nhớ của trang.
  var picBusy = {};
  function picture(id) {
    if (!id) return '';
    if (pics[id]) return pics[id];
    if (!picBusy[id] && box) {
      picBusy[id] = true;
      box.call('GET', 'img/' + id).then(function (s) { if (!s) throw 0; return openImage(s, id); }).then(function (u) { pics[id] = u; repaint(); }).catch(function () { setTimeout(function () { delete picBusy[id]; }, 8000); });
    }
    return '';
  }
  // Tivi nhận ảnh dưới dạng base64 trong CloudBox (chuỗi nén), nên cả hai chiều dùng chuỗi.
  async function openImage(s, id) { return 'data:image/jpeg;base64,' + await box.open(s, 'board:img:' + id); }
  function pickImage(done) {
    var f = h('input', { type: 'file', accept: 'image/*' });
    f.onchange = async function () {
      if (!f.files[0]) return;
      try {
        var u = URL.createObjectURL(f.files[0]), i = new Image(); i.src = u; await i.decode(); URL.revokeObjectURL(u);
        var k = Math.min(1, 1600 / Math.max(i.naturalWidth, i.naturalHeight)), c = h('canvas', { width: Math.round(i.naturalWidth * k), height: Math.round(i.naturalHeight * k) }), g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height);
        var out = ''; [.86, .75, .6, .45].some(function (q) { out = c.toDataURL('image/jpeg', q); return out.length < 680000; });
        if (out.length > 1000000) throw 0;
        var id = newId(); pics[id] = out; fresh[id] = out.slice(out.indexOf(',') + 1); done(id);
      } catch (e) { toast('Không đọc được ảnh này. Hãy chọn ảnh JPG hoặc PNG.', true); }
    };
    f.click();
  }

  // ---------- Khung xem trước ----------
  var stages = [];
  function stage(board, buttons) {
    var b = h('div'), foot = buttons && h('div', { className: 'tvfoot' }), scale = h('div', { className: 'scale' }, b, foot), e = h('div', { className: 'stage' }, scale);
    var s = { e: e, paint: function () {
      var w = e.clientWidth; if (!w) return; scale.style.transform = 'scale(' + w / 1920 + ')';
      var tv = onTv(board()); BOARD.render(b, board(), tv ? { image: picture, bottom: 190 } : { image: picture, bottom: 56, max: 72 });   // bảng riêng cho Nest: chữ lớn hơn, không có nút của tivi
      if (foot) foot.hidden = !tv;
      if (foot) foot.replaceChildren(board().close ? h('span', {}, 'Đã xem') : h('i', {}, 'Tự đóng sau ' + span(board().sec)));
    } };
    stages.push(s); size.observe(e); return e;
  }
  var size = new ResizeObserver(function (l) { l.forEach(function (x) { stages.forEach(function (s) { if (s.e === x.target) s.paint(); }); }); });
  function repaint() { cancelAnimationFrame(repaint.t); repaint.t = requestAnimationFrame(function () { stages.forEach(function (s) { s.paint(); }); }); }

  // ---------- Mẫu có sẵn ----------
  function base(name, bg, blocks, more) { return Object.assign({ id: newId(), name: name, on: true, tvs: [], boot: '', slots: [], cut: true, idle: false, sec: 60, close: true, bg: bg, blocks: blocks }, more); }
  function days5(c) { return c.concat(['', '']); }
  var TEMPLATES = [
    ['Nhắc nhở', function () { return base('Nhắc con học bài', { k: 'scene', id: 'garden' }, [{ t: 'face', mood: 'happy', align: 'center' }, { t: 'title', text: 'Đến giờ học bài rồi con ơi', size: 3, align: 'center' }, { t: 'text', text: 'Con tắt tivi, uống nước rồi ngồi vào bàn nhé.', size: 2, align: 'center' }], { slots: [{ days: [0, 1, 2, 3, 4], date: '', from: 1140, to: 1170 }] }); }],
    ['Lịch học', function () { return base('Lịch học trong tuần', { k: 'color', c: '#dff0f7' }, [{ t: 'title', text: 'Lịch học của con', size: 2, align: 'left' }, { t: 'table', days: [0, 1, 2, 3, 4], card: true, rows: [{ h: 'Tiết 1', c: days5(['Chào cờ', 'Toán', 'Tiếng Việt', 'Toán', 'Tiếng Anh']) }, { h: 'Tiết 2', c: days5(['Toán', 'Tiếng Việt', 'Khoa học', 'Tiếng Việt', 'Toán']) }, { h: 'Tiết 3', c: days5(['Tiếng Việt', 'Mỹ thuật', 'Toán', 'Âm nhạc', 'Thể dục']) }, { h: 'Buổi chiều', c: days5(['', 'Bơi 16:00', '', 'Tiếng Anh 17:00', '']) }] }], { boot: 'first', idle: true }); }],
    ['Việc cần làm', function () { return base('Việc của con hôm nay', { k: 'scene', id: 'forest' }, [{ t: 'title', text: 'Việc của con hôm nay', size: 2, align: 'left' }, { t: 'list', style: 'check', card: true, items: [{ s: 'Làm bài tập Toán' }, { s: 'Đọc sách 20 phút' }, { s: 'Dọn góc học tập' }, { s: 'Soạn cặp cho ngày mai' }] }], { boot: 'every' }); }],
    ['Ảnh gia đình', function () { return base('Ảnh gia đình', { k: 'color', c: '#26394d' }, [{ t: 'img', img: '', size: 3, cap: 'Viết chú thích ở đây', align: 'center' }], { boot: 'first', sec: 30 }); }],
    ['Đếm ngày', function () { var d = new Date(); d.setDate(d.getDate() + 14); return base('Sinh nhật con', { k: 'scene', id: 'party' }, [{ t: 'count', text: 'sinh nhật con', date: ymd(d), align: 'center' }, { t: 'text', text: 'Con muốn mời những bạn nào nhỉ?', size: 2, align: 'center' }], { boot: 'first', sec: 30 }); }],
    ['Bảng trống', function () { return base('Bảng mới', { k: 'color', c: '#fff4d9' }, [{ t: 'title', text: 'Tiêu đề', size: 2, align: 'left' }]); }]
  ];

  /** Các màn hình Nest máy trung tâm báo về. Bảng ghi từng máy trong nests; tvs = ['none'] là không hiện trên tivi. */
  function nestsHome() { return info && info.nests || []; }
  function onTv(b) { return b.tvs[0] !== 'none'; }
  var NEST_TEMPLATE = ['Bảng Nest Hub', function () { return base('Bảng trên Nest Hub', { k: 'color', c: '#26394d' }, [{ t: 'clock', align: 'center', w: 'half' }, { t: 'count', text: 'kỳ nghỉ', date: ymd(new Date(Date.now() + 14 * 864e5)), align: 'center', w: 'half' }, { t: 'list', style: 'dot', title: 'Hôm nay', card: true, w: 'half', items: [{ s: 'Đón con lúc 16:30' }, { s: 'Mua sữa' }] }, { t: 'list', style: 'dot', title: 'Tuần này', card: true, w: 'half', items: [{ s: 'Thứ Sáu nộp tiền điện' }, { s: 'Chủ Nhật thăm ông bà' }] }],
    { tvs: ['none'], nests: nestsHome().map(function (n) { return n.id; }), slots: [{ days: [0, 1, 2, 3, 4, 5, 6], date: '', from: 360, to: 480 }, { days: [0, 1, 2, 3, 4, 5, 6], date: '', from: 1020, to: 1260 }] }); }];

  // ---------- Trang danh sách ----------
  function groupDays(d) {
    d = d.slice().sort(); if (d.length === 7) return 'hằng ngày';
    var run = d.length > 2 && d.every(function (x, i) { return !i || x === d[i - 1] + 1; });
    return run ? SHORT[d[0]] + ' đến ' + SHORT[d[d.length - 1]] : d.map(function (x) { return SHORT[x]; }).join(', ');
  }
  function summary(b) {
    var l = [];
    if (b.boot && onTv(b)) l.push(b.boot === 'every' ? 'Mỗi lần mở tivi' : 'Lần đầu mở tivi trong ngày');
    b.slots.forEach(function (s) { l.push(hm(s.from) + ' ' + (s.date ? 'ngày ' + dmy(s.date) : groupDays(s.days))); });
    if (b.idle && onTv(b)) l.push('Trên màn hình khóa');
    if (nestNames(b).length && !b.slots.length) l.push('Cả ngày trên Nest Hub');
    return l.length ? l : ['Chỉ hiện khi bấm Hiện ngay'];
  }
  function nestNames(b) { return nestsHome().filter(function (n) { return (b.nests || []).indexOf(n.id) >= 0; }).map(function (n) { return n.name; }); }
  function places(b) { return (onTv(b) ? [tvNames(b)] : []).concat(nestNames(b)).join(', ') || 'Chưa chọn nơi hiện'; }
  function tvNames(b) { var t = info && info.tvs || []; if (!b.tvs.length) return 'Mọi tivi'; return b.tvs.map(function (i) { var x = t.find(function (y) { return y.id === i; }); return x ? x.name : 'Tivi đã gỡ'; }).join(', '); }
  function clock(ms) { var d = new Date(ms); return p2(d.getHours()) + ':' + p2(d.getMinutes()) + (ymd(d) === ymd(new Date()) ? '' : ' ngày ' + d.getDate() + '/' + (d.getMonth() + 1)); }
  function statusLine() {
    var e = h('p', { className: 'status' }), old = info && (info.tvs || []).filter(function (t) { return !t.ok; }).map(function (t) { return t.name; });
    if (!info) e.append('Máy trung tâm ở nhà chưa kết nối lần nào.');
    else if (Date.now() - info.at > 1500000) { e.className += ' warn'; e.append('Máy trung tâm im lặng từ ' + clock(info.at) + '. Bảng mới sẽ được nhận khi máy có mạng lại.'); }
    else if (info.rev >= doc.rev) { e.className += ' ok'; e.append('Máy trung tâm đã nhận bản mới nhất.'); }
    else e.append('Đang chờ máy trung tâm nhận bản mới…');
    if (old && old.length) e.append(h('br'), 'Cần cài app tivi 1.4.0 để hiện bảng trên: ' + old.join(', ') + '.');
    return e;
  }
  function showNow(b) {
    act(function () { var n = newId(); return commit(function (o) { if (!o.boards.some(function (x) { return x.id === b.id; })) throw new Error('Bảng này đã bị xóa'); o.now = { n: n, b: b.id, at: Date.now() }; }).then(function () { asked = { n: n, at: Date.now() }; }); }, function () { toast('Đang gửi về nhà…'); poll(); });
  }
  function listView() {
    var add = h('button', { className: 'main', on: function () { choosing = !choosing; render(); } }, choosing ? 'Đóng' : 'Tạo bảng');
    return [bar(),
      h('main', {},
        !box.locked && h('p', { className: 'status warn' }, 'Trang chưa khóa theo email. Hãy cập nhật app HomeTV Guard trên máy trung tâm lên 2.15.0, vào Cài đặt, Trang soạn bảng, rồi dán Quy tắc mới vào Firebase.'),
        h('div', { className: 'head' }, h('div', {}, h('h1', {}, nestsHome().length ? 'Bảng trên tivi và Nest Hub' : 'Bảng trên tivi'), h('div', { id: 'state' }, statusLine())), add),
        (choosing || !doc.boards.length) && h('section', { className: 'templates' }, h('h2', {}, 'Chọn mẫu để bắt đầu'), h('div', { className: 'grid small' }, TEMPLATES.concat(nestsHome().length ? [NEST_TEMPLATE] : []).map(function (t) {
          var b = t[1](); return h('button', { className: 'tpl', on: function () { choosing = false; edit(t[1](), true); } }, stage(function () { return b; }), t[0]);
        }))),
        h('div', { className: 'grid' }, doc.boards.map(card))),
      h('footer', {}, 'Nội dung được mã hóa trên máy bạn trước khi gửi lên Firebase của gia đình.')];
  }
  function card(b) {
    return h('article', { className: 'card' + (b.on ? '' : ' off') },
      h('button', { className: 'shot', ariaLabel: 'Sửa ' + b.name, on: function () { edit(copy(b)); } }, stage(function () { return b; })),
      h('div', { className: 'info' },
        h('div', { className: 'row' }, h('h3', {}, b.name), sw('Bật ' + b.name, b.on, function (v) { act(function () { return commit(function (o) { o.boards.forEach(function (x) { if (x.id === b.id) x.on = v; }); }); }, function () { render(); toast(v ? 'Đã bật bảng' : 'Đã tắt bảng'); }); })),
        h('p', {}, summary(b).join(' · ')), h('p', { className: 'soft' }, places(b) + ', hiện ' + span(b.sec)),
        h('div', { className: 'acts' }, h('button', { on: function () { edit(copy(b)); } }, 'Sửa'), h('button', { on: function () { showNow(b); } }, 'Hiện ngay'),
          h('button', { on: function () { var c = copy(b); c.id = newId(); c.name = b.name + ' (bản sao)'; edit(c, true); } }, 'Nhân bản'),
          h('button', { className: 'bad', on: function () { if (confirm('Xóa bảng "' + b.name + '"?')) act(function () { return commit(function (o) { o.boards = o.boards.filter(function (x) { return x.id !== b.id; }); }); }, function () { render(); toast('Đã xóa bảng'); }); } }, 'Xóa'))));
  }
  function bar() {
    return h('header', {}, h('span', { className: 'brand' }, h('img', { src: 'icon.png', alt: '' }), 'HomeTV Guard'),
      user && h('span', { className: 'who' }, h('span', {}, user.email), h('button', { className: 'link', on: function () { if (!dirty || confirm('Bảng đang sửa chưa lưu. Vẫn đăng xuất?')) { draft = null; dirty = false; LOGIN.signOut(); } } }, 'Đăng xuất')));
  }

  // ---------- Trang soạn ----------
  function edit(b, isNew) { draft = b; dirty = !!isNew; tab = 'content'; render(); scrollTo(0, 0); }
  function touch() { dirty = true; repaint(); }
  function redo() { touch(); render(); }
  function sw(label, on, set) { return h('input', { type: 'checkbox', className: 'switch', checked: on, ariaLabel: label, onchange: function () { set(this.checked); } }); }
  function check(label, on, set, note) { return h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: on, onchange: function () { set(this.checked); redo(); } }), h('span', {}, label, note && h('small', {}, note))); }
  function seg(label, value, opts, set) { return h('div', { className: 'seg', role: 'group', ariaLabel: label }, opts.map(function (o) { return h('button', { type: 'button', ariaPressed: String(o[0] === value), on: function () { set(o[0]); redo(); } }, o[1]); })); }
  function text(label, value, set, more) { return h('label', { className: 'field' }, label, h('input', Object.assign({ type: 'text', value: value || '', maxLength: 200, oninput: function () { set(this.value); touch(); } }, more))); }
  function area(label, value, set, rows) { return h('label', { className: 'field' }, label, h('textarea', { value: value || '', rows: rows || 3, maxLength: 1500, oninput: function () { set(this.value); touch(); } })); }

  var KINDS = { title: 'Tiêu đề', text: 'Đoạn chữ', list: 'Danh sách', table: 'Thời khóa biểu', img: 'Hình ảnh', count: 'Đếm ngày', clock: 'Đồng hồ', face: 'Gương mặt' };
  function blank(t) {
    return { title: { text: 'Tiêu đề', size: 2 }, text: { text: 'Viết nội dung ở đây', size: 2 }, list: { style: 'check', title: '', items: [{ s: 'Việc thứ nhất' }] }, table: { days: [0, 1, 2, 3, 4], rows: [{ h: 'Sáng', c: ['', '', '', '', '', '', ''] }, { h: 'Chiều', c: ['', '', '', '', '', '', ''] }] }, img: { img: '', size: 2, cap: '' }, count: { text: 'kỳ nghỉ', date: ymd(new Date(Date.now() + 7 * 864e5)), align: 'center' }, clock: { align: 'center' }, face: { mood: 'happy', text: '', align: 'center' } }[t];
  }
  var SIZES = [[1, 'Nhỏ'], [2, 'Vừa'], [3, 'Lớn']];
  var fields = {
    title: function (b) { return [area('Nội dung', b.text, function (v) { b.text = v; }, 2), seg('Cỡ chữ', b.size, SIZES, function (v) { b.size = v; })]; },
    text: function (b) { return [area('Nội dung', b.text, function (v) { b.text = v; }, 4), seg('Cỡ chữ', b.size, SIZES, function (v) { b.size = v; }), h('div', { className: 'inline' }, check('Đậm', !!b.bold, function (v) { b.bold = v; }), check('Nghiêng', !!b.ital, function (v) { b.ital = v; }))]; },
    list: function (b) {
      return [text('Tên danh sách (không bắt buộc)', b.title, function (v) { b.title = v; }), seg('Kiểu', b.style, [['check', 'Ô đánh dấu'], ['dot', 'Chấm'], ['num', 'Số']], function (v) { b.style = v; }),
        b.items.map(function (i, n) { return h('div', { className: 'line' }, b.style === 'check' && h('input', { type: 'checkbox', checked: !!i.done, ariaLabel: 'Đã xong', onchange: function () { i.done = this.checked; touch(); } }),
          h('input', { type: 'text', value: i.s, maxLength: 200, ariaLabel: 'Mục ' + (n + 1), oninput: function () { i.s = this.value; touch(); }, onkeydown: function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); b.items.splice(n + 1, 0, { s: '' }); redo(); focusLine(b, n + 1); } } }),
          h('button', { className: 'x', ariaLabel: 'Xóa mục ' + (n + 1), on: function () { b.items.splice(n, 1); redo(); } }, '×')); }),
        b.items.length < 30 && h('button', { on: function () { b.items.push({ s: '' }); redo(); focusLine(b, b.items.length - 1); } }, 'Thêm mục')];
    },
    table: function (b) {
      return [text('Tên bảng (không bắt buộc)', b.title, function (v) { b.title = v; }), dayPick(b.days, function (d) { b.days = d; }),
        h('div', { className: 'scroll' }, h('table', { className: 'edit' }, h('tr', {}, h('th', {}, 'Buổi, tiết'), b.days.map(function (d) { return h('th', {}, SHORT[d]); }), h('th')),
          b.rows.map(function (r, n) { return h('tr', {}, h('td', {}, h('textarea', { rows: 2, value: r.h, ariaLabel: 'Tên hàng ' + (n + 1), maxLength: 40, oninput: function () { r.h = this.value; touch(); } })), b.days.map(function (d) { return h('td', {}, h('textarea', { rows: 2, value: r.c[d] || '', maxLength: 80, ariaLabel: r.h + ', ' + DAYS[d], oninput: function () { r.c[d] = this.value; touch(); } })); }), h('td', {}, h('button', { className: 'x', ariaLabel: 'Xóa hàng ' + (n + 1), on: function () { b.rows.splice(n, 1); redo(); } }, '×'))); }))),
        b.rows.length < 16 && h('button', { on: function () { b.rows.push({ h: '', c: ['', '', '', '', '', '', ''] }); redo(); } }, 'Thêm hàng'), h('p', { className: 'soft' }, 'Cột của ngày hôm nay tự được tô nổi trên tivi.')];
    },
    img: function (b) { return [h('button', { on: function () { pickImage(function (id) { b.img = id; redo(); }); } }, b.img ? 'Đổi ảnh' : 'Chọn ảnh'), text('Chú thích', b.cap, function (v) { b.cap = v; }), seg('Cỡ ảnh', b.size, SIZES, function (v) { b.size = v; })]; },
    count: function (b) { return [text('Đếm đến', b.text, function (v) { b.text = v; }), h('label', { className: 'field' }, 'Ngày', h('input', { type: 'date', value: b.date, onchange: function () { b.date = this.value; touch(); } }))]; },
    clock: function () { return h('p', { className: 'soft' }, 'Hiện giờ và ngày tháng của tivi.'); },
    face: function (b) { return [h('div', { className: 'faces', role: 'group', ariaLabel: 'Chọn gương mặt' }, FACES.list.map(function (f) { var e = h('button', { type: 'button', title: f.name, ariaLabel: f.name, ariaPressed: String(f.id === b.mood), on: function () { b.mood = f.id; redo(); } }); e.innerHTML = FACES.svg(f); return e; })), text('Chữ bên dưới', b.text, function (v) { b.text = v; })]; }
  };
  function focusLine(b, n) { var i = draft.blocks.indexOf(b), e = root.querySelectorAll('.block')[i]; if (e) { var l = e.querySelectorAll('.line input[type=text]')[n]; if (l) l.focus(); } }
  function dayPick(value, set) {
    return h('div', { className: 'days', role: 'group', ariaLabel: 'Chọn thứ' }, SHORT.map(function (t, d) { return h('button', { type: 'button', ariaLabel: DAYS[d], ariaPressed: String(value.indexOf(d) >= 0), on: function () { set(value.indexOf(d) >= 0 ? value.filter(function (x) { return x !== d; }) : value.concat(d).sort()); redo(); } }, t); }));
  }
  function contentTab() {
    var l = draft.blocks;
    function move(i, by) { var b = l.splice(i, 1)[0]; l.splice(i + by, 0, b); redo(); }
    return [l.map(function (b, i) {
      return h('section', { className: 'block' }, h('div', { className: 'row' }, h('h3', {}, KINDS[b.t] || 'Khối'), h('div', { className: 'tools' },
        h('button', { className: 'x', ariaLabel: 'Đưa lên', disabled: !i, on: function () { move(i, -1); } }, '↑'), h('button', { className: 'x', ariaLabel: 'Đưa xuống', disabled: i === l.length - 1, on: function () { move(i, 1); } }, '↓'),
        h('button', { className: 'x', ariaLabel: 'Xóa khối', on: function () { l.splice(i, 1); redo(); } }, '×'))),
        fields[b.t] && fields[b.t](b),
        h('details', { open: !!b._open, ontoggle: function () { if (this.open) opened.add(b); else opened.delete(b); } }, h('summary', {}, 'Bố cục và màu'),
          seg('Bề rộng', b.w || 'full', [['full', 'Cả hàng'], ['half', 'Nửa hàng']], function (v) { b.w = v; }), seg('Căn', b.align || 'left', [['left', 'Trái'], ['center', 'Giữa'], ['right', 'Phải']], function (v) { b.align = v; }),
          check('Có khung nền', !!b.card, function (v) { b.card = v; }), check('Đổi màu chữ', !!b.color, function (v) { if (v) b.color = '#b3372b'; else delete b.color; }),
          b.color && h('input', { type: 'color', value: b.color, ariaLabel: 'Màu chữ', oninput: function () { b.color = this.value; touch(); } })));
    }),
    h('section', { className: 'adder' }, h('h3', {}, 'Thêm vào bảng'), h('div', { className: 'chips' }, Object.keys(KINDS).map(function (t) {
      return h('button', { disabled: l.length >= 40, on: function () { l.push(Object.assign({ t: t }, blank(t))); redo(); var e = root.querySelectorAll('.block'); e[e.length - 1].scrollIntoView({ block: 'center' }); } }, KINDS[t]);
    })))];
  }
  var opened = new Set();
  var COLORS = ['#fff4d9', '#dff0f7', '#e3f2dc', '#fde4e4', '#ece4f7', '#ffffff', '#1d5c8a', '#26394d', '#2f6b48', '#7a2f3b'];
  function groundTab() {
    var g = draft.bg;
    function tile(on, look, name, click) { return h('button', { className: 'tile', type: 'button', ariaPressed: String(on), on: click }, look, name); }
    return [h('section', { className: 'block' }, h('h3', {}, 'Cảnh vẽ sẵn'), h('div', { className: 'tiles' }, FACES.scenes.map(function (s) { var e = h('i', { className: 'pic' }); e.innerHTML = FACES.sceneSvg(s); return tile(g.k === 'scene' && g.id === s.id, e, s.name, function () { draft.bg = { k: 'scene', id: s.id }; redo(); }); }))),
      h('section', { className: 'block' }, h('h3', {}, 'Màu nền'), h('div', { className: 'colors' }, COLORS.map(function (c) { return h('button', { type: 'button', ariaLabel: 'Màu ' + c, ariaPressed: String(g.k === 'color' && g.c === c), style: 'background:' + c + ' !important', on: function () { draft.bg = { k: 'color', c: c }; redo(); } }); }),
        h('input', { type: 'color', ariaLabel: 'Chọn màu khác', value: g.k === 'color' ? g.c : '#fff4d9', oninput: function () { draft.bg = { k: 'color', c: this.value }; touch(); }, onchange: redo }))),
      h('section', { className: 'block' }, h('h3', {}, 'Ảnh nền'), h('p', { className: 'soft' }, 'Nên chọn ảnh nằm ngang. Ảnh được làm tối để chữ dễ đọc.'), h('button', { on: function () { pickImage(function (id) { draft.bg = { k: 'img', img: id }; redo(); }); } }, g.k === 'img' ? 'Đổi ảnh nền' : 'Chọn ảnh nền'))];
  }
  function times(s) {
    function t(k) { return h('input', { type: 'time', value: hm(s[k]), ariaLabel: k === 'from' ? 'Từ' : 'Đến', required: true, onchange: function () { if (this.value) { s[k] = unhm(this.value, k === 'to'); touch(); } else this.value = hm(s[k]); } }); }
    return h('div', { className: 'times' }, 'Từ', t('from'), 'đến', t('to'), h('button', { className: 'x', ariaLabel: 'Xóa khung giờ', on: function () { draft.slots.splice(draft.slots.indexOf(s), 1); redo(); } }, '×'));
  }
  function whenTab() {
    var nests = nestsHome(), tv = onTv(draft);
    var d = draft, week = d.slots.filter(function (s) { return !s.date; }), dates = d.slots.filter(function (s) { return s.date; }), tvs = info && info.tvs || [];
    return [nests.length > 0 && h('section', { className: 'block' }, h('h3', {}, 'Hiện ở đâu'),
        check('Tivi', tv, function (v) { d.tvs = v ? [] : ['none']; }),
        nests.map(function (n) { return check(n.name, (d.nests || []).indexOf(n.id) >= 0, function (v) { d.nests = (d.nests || []).filter(function (x) { return x !== n.id; }).concat(v ? n.id : []); }); }),
        h('p', { className: 'soft' }, 'Nest Hub hiện bảng suốt khung giờ, hết giờ thì về khung ảnh. Không đặt giờ thì hiện cả ngày. Nhiều bảng cùng giờ sẽ thay nhau.')),
      tv && h('section', { className: 'block' }, h('h3', {}, 'Khi mở tivi'), seg('Khi mở tivi', d.boot, [['', 'Không'], ['first', 'Lần đầu trong ngày'], ['every', 'Mỗi lần mở']], function (v) { d.boot = v; })),
      h('section', { className: 'block' }, h('h3', {}, 'Định kỳ hằng tuần'), week.map(function (s) { return h('div', { className: 'slot' }, dayPick(s.days, function (v) { s.days = v; }), times(s)); }),
        h('button', { disabled: d.slots.length >= 30, on: function () { d.slots.push({ days: [0, 1, 2, 3, 4], date: '', from: 1140, to: 1170 }); redo(); } }, 'Thêm giờ hằng tuần')),
      h('section', { className: 'block' }, h('h3', {}, 'Ngày cụ thể'), dates.map(function (s) { return h('div', { className: 'slot' }, h('input', { type: 'date', value: s.date, ariaLabel: 'Ngày', onchange: function () { if (this.value) { s.date = this.value; touch(); } else this.value = s.date; } }), times(s)); }),
        h('button', { disabled: d.slots.length >= 30, on: function () { d.slots.push({ days: [], date: ymd(new Date()), from: 480, to: 510 }); redo(); } }, 'Thêm ngày'), h('p', { className: 'soft' }, 'Muốn hiện bất chợt, lưu bảng rồi bấm Hiện ngay ở trang danh sách.')),
      h('section', { className: 'block' }, h('h3', {}, 'Cách hiện'),
        tv && d.slots.length > 0 && check('Hiện đè lên chương trình đang xem', d.cut, function (v) { d.cut = v; if (!v) d.idle = true; }, 'Mỗi khung giờ hiện một lần lúc bắt đầu, hoặc khi tivi được mở trong khung giờ đó. Xong thì trả lại chương trình.'),
        tv && check('Để sẵn trên màn hình khóa', d.idle, function (v) { d.idle = v; if (!v && d.slots.length) d.cut = true; }, (d.slots.length ? 'Trong các khung giờ ở trên' : 'Cả ngày') + ', con thấy bảng khi tivi đang khóa hoặc khi mở app HomeTV Guard.'),
        h('label', { className: 'field' }, tv ? 'Thời gian hiện mỗi lần' : 'Thời gian mỗi bảng khi thay nhau, và khi bấm Hiện ngay', h('select', { onchange: function () { d.sec = +this.value; touch(); } }, [15, 30, 60, 120, 300, 600, 900, 1800, 3600].map(function (n) { return h('option', { value: n, selected: n === d.sec }, span(n)); }))),
        tv && check('Con đóng sớm được', d.close, function (v) { d.close = v; }, 'Tivi có nút Đã xem.')),
      tv && h('section', { className: 'block' }, h('h3', {}, 'Hiện trên tivi nào'), !tvs.length ? h('p', { className: 'soft' }, 'Danh sách tivi sẽ có khi máy trung tâm kết nối. Hiện tại bảng dùng cho mọi tivi.') : [
        check('Mọi tivi', !d.tvs.length, function (v) { d.tvs = v ? [] : tvs.map(function (t) { return t.id; }); }),
        d.tvs.length > 0 && tvs.map(function (t) { return check(t.name, d.tvs.indexOf(t.id) >= 0, function (v) { d.tvs = v ? d.tvs.concat(t.id) : d.tvs.filter(function (x) { return x !== t.id; }); }, t.ok ? '' : 'Cần cài app tivi 1.4.0'); })])];
  }
  function problem(b) {
    if (!b.name.trim()) return 'Hãy đặt tên cho bảng';
    if (!b.blocks.length) return 'Bảng chưa có nội dung';
    if (!onTv(b) && !(b.nests || []).length) return 'Hãy chọn nơi hiện bảng: tivi hoặc Nest Hub';
    if (b.slots.some(function (s) { return s.to <= s.from; })) return 'Giờ kết thúc phải sau giờ bắt đầu';
    if (b.slots.some(function (s) { return !s.date && !s.days.length; })) return 'Hãy chọn ít nhất một ngày trong tuần cho mỗi khung giờ';
    return '';
  }
  function save() {
    var p = problem(draft); if (p) return toast(p, true);
    var b = copy(draft); b.name = b.name.trim();
    act(function () { return commit(function (o) { var i = o.boards.findIndex(function (x) { return x.id === b.id; }); if (i < 0) o.boards.unshift(b); else { b.on = o.boards[i].on; o.boards[i] = b; } }); }, function () { draft = null; dirty = false; render(); scrollTo(0, 0); toast('Đã lưu, màn hình ở nhà sẽ nhận trong ít giây'); poll(); });
  }
  function editView() {
    function leave() { if (!dirty || confirm('Bỏ các thay đổi chưa lưu?')) { draft = null; dirty = false; render(); } }
    return [h('header', { className: 'edit' }, h('button', { className: 'link', on: leave }, '‹ Các bảng'), h('input', { type: 'text', className: 'name', ariaLabel: 'Tên bảng', value: draft.name, maxLength: 60, oninput: function () { draft.name = this.value; dirty = true; } }), h('button', { className: 'main', on: save }, 'Lưu')),
      h('main', { className: 'editor' }, h('div', { className: 'preview' }, stage(function () { return draft; }, true), h('p', { className: 'soft' }, summary(draft).join(' · '))),
        h('div', { className: 'panel' }, h('div', { className: 'tabs', role: 'tablist' }, [['content', 'Nội dung'], ['ground', 'Nền'], ['when', 'Lịch hiện']].map(function (t) { return h('button', { role: 'tab', ariaSelected: String(t[0] === tab), on: function () { tab = t[0]; render(); } }, t[1]); })),
          { content: contentTab, ground: groundTab, when: whenTab }[tab]()))];
  }

  // ---------- Cửa vào ----------
  function parseLink(s) {
    try {
      var m = /#b=([A-Za-z0-9_-]+)/.exec(s), o = JSON.parse(new TextDecoder().decode(unb64(m[1].replace(/-/g, '+').replace(/_/g, '/'))));
      return /^https:\/\/[a-z0-9.-]+\.(firebaseio\.com|firebasedatabase\.app)$/.test(o.u.replace(/\/$/, '')) && /^[0-9a-f]{64}$/.test(o.k) && /^[A-Za-z0-9_-]{10,}$/.test(o.a) && /^[a-z0-9.-]+$/i.test(o.d) ? { u: o.u, a: o.a, d: o.d, k: o.k } : null;
    } catch (e) { return null; }
  }
  function gate() {
    if (!link) {
      var f = h('input', { type: 'text', placeholder: 'Dán liên kết vào đây', ariaLabel: 'Liên kết' });
      return [bar(), h('main', { className: 'gate' }, h('h1', {}, 'Mở bằng liên kết của gia đình'), h('p', {}, 'Trên điện thoại, mở app HomeTV Guard, vào Cài đặt, Trang soạn bảng. Quét mã QR ở đó hoặc gửi liên kết sang máy này.'), f,
        h('button', { className: 'main', on: function () { var l = parseLink(f.value); if (!l) return toast('Liên kết này không đúng', true); useLink(l); } }, 'Tiếp tục'))];
    }
    if (user && denied === 'email') return [bar(), h('main', { className: 'gate' }, h('h1', {}, 'Email này chưa được phép vào'), h('p', {}, user.email + ' chưa có trong danh sách của gia đình.'),
      h('p', {}, 'Để thêm email: trên điện thoại, mở app HomeTV Guard, vào Cài đặt, Trang soạn bảng, mục Email được phép vào.'),
      h('button', { className: 'main', on: function () { LOGIN.signOut(); } }, 'Dùng email khác'), h('button', { className: 'link', on: function () { denied = ''; render(); refresh(); } }, 'Thử lại'))];
    return [bar(), h('main', { className: 'gate' }, h('h1', {}, 'Bảng tivi của gia đình'), h('p', {}, !authReady ? 'Đang kiểm tra đăng nhập…' : user ? 'Đang mở các bảng…' : 'Đăng nhập bằng tài khoản Google đã được cho phép trong app HomeTV Guard.'),
      denied && h('p', { className: 'status warn' }, denied),
      authReady && !user && h('button', { className: 'main', on: function () {
        LOGIN.signIn().catch(function (e) { var c = e && e.code || ''; if (/popup-closed|cancelled-popup/.test(c)) return; toast(/popup-blocked/.test(c) ? 'Trình duyệt chặn cửa sổ đăng nhập. Hãy cho phép cửa sổ bật lên rồi thử lại.' : /unauthorized-domain/.test(c) ? 'Firebase chưa cho phép tên miền ' + location.hostname + '. Hãy thêm trong Authentication, Settings, Authorized domains.' : /operation-not-allowed|configuration-not-found/.test(c) ? 'Firebase chưa bật đăng nhập Google.' : 'Chưa đăng nhập được. Nếu đang mở trong Zalo hoặc Facebook, hãy mở bằng Chrome hoặc Safari.', true); });
      } }, 'Đăng nhập bằng Google'),
      authReady && h('button', { className: 'link', on: function () { if (confirm('Quên liên kết của gia đình trên máy này?')) { store('link', null); location.reload(); } } }, 'Quên liên kết trên máy này'))];
  }
  function useLink(l) {
    link = l; store('link', JSON.stringify(l));
    LOGIN.start(l, function (u) {
      authReady = true; user = u; doc = info = draft = null; pics = {}; denied = '';
      render();
      if (u) openBox(l).then(function (b) { box = b; return refresh(); });
    });
    render();
  }
  /** Email không (hoặc không còn) được phép: bỏ mọi nội dung đang giữ trên trang. */
  function lockOut() { doc = info = draft = asked = null; dirty = false; pics = {}; fresh = {}; denied = 'email'; render(); }
  async function refresh() {
    try { await box.enter(); doc = await readDoc(); denied = ''; } catch (e) { if (e.denied) return lockOut(); denied = e.name === 'OperationError' ? 'Không mở được nội dung bằng liên kết này. Hãy lấy lại liên kết trong app.' : e.message; return render(); }
    render(); poll();
  }
  async function poll(all) {   // all: đọc lại cả bảng, dùng khi vừa quay lại trang
    if (!box || !user || !doc || document.hidden) return;
    try {
      var before = JSON.stringify(nestsHome()), s = await box.call('GET', 'info'); info = s ? JSON.parse(await box.open(s, 'board:info')) : null;
      if (JSON.stringify(nestsHome()) !== before && !draft && !busy) render();   // tên máy và mẫu cho Nest chỉ có sau khi biết danh sách
      if (asked && info && info.now && info.now.n === asked.n) { toast(info.now.text); asked = null; }
      else if (asked && Date.now() - asked.at > 45000) { asked = null; toast('Máy trung tâm chưa trả lời. Kiểm tra máy có bật và có mạng không.', true); }
      if (!draft && !busy && !choosing && (all === true || info && info.rev > doc.rev)) { var d = await readDoc(); if (!draft && !busy && d.rev > doc.rev) { doc = d; render(); } }
      var e = document.getElementById('state'); if (e && doc) e.replaceChildren(statusLine());
      if (!box.locked && !draft && !busy) { await box.enter(); if (box.locked) await refresh(); }
    } catch (e) { if (e.denied) return lockOut(); /* mất mạng tạm thời: lần sau thử lại */ }
  }
  setInterval(function () { if (!asked) poll(); }, 10000);
  setInterval(function () { if (asked) poll(); }, 2000);
  document.addEventListener('visibilitychange', function () { poll(true); });
  addEventListener('beforeunload', function (e) { if (dirty) e.preventDefault(); });

  function render() {
    stages = []; size.disconnect();
    var y = scrollY; root.replaceChildren.apply(root, [].concat(!link || !user || !doc ? gate() : draft ? editView() : listView()));
    if (draft) { opened.forEach(function (b) { var i = draft.blocks.indexOf(b), e = root.querySelectorAll('.block')[i]; if (tab === 'content' && e) e.querySelector('details').open = true; }); }
    scrollTo(0, y);
  }

  var given = parseLink(location.hash), saved = null; try { saved = JSON.parse(load('link')); } catch (e) { }
  if (location.hash) history.replaceState(null, '', location.pathname);
  addEventListener('hashchange', function () { if (parseLink(location.hash)) location.reload(); });
  if (!window.CompressionStream || !window.crypto || !crypto.subtle) root.append(h('main', { className: 'gate' }, h('h1', {}, 'Trình duyệt quá cũ'), h('p', {}, 'Hãy cập nhật Chrome, Edge hoặc Safari rồi mở lại trang.')));
  else if (given || saved) useLink(given || saved); else render();
})();
