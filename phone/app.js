(function () {
  'use strict';
  var view = document.getElementById('view'), tabs = document.getElementById('tabs'), toastBox = document.getElementById('toast');
  var DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  var LONG = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];
  var local = null, home = null, tvId = localStorage.getItem('tv') || '', adding = false, st = null, draft = null, tab = 'home', day = null, lost = '', tvs = null, busy = 0, report = null, setupRole = '', update = null, page = '', scanned = null, pausing = false, spec = -1, rep = null, repDays = 7, logKind = '';

  // ---------- Cầu nối ----------
  var waiting = {}, seq = 0;
  window.__reply = function (id, code, body) { var w = waiting[id]; delete waiting[id]; if (w) w(code, body); };
  // Tăng mỗi khi có lệnh thay đổi, để kết quả làm mới gửi đi trước đó không ghi đè số mới.
  var changes = 0;
  function call(method, path, body) {
    var edit = method !== 'GET' && path.indexOf('/api/') === 0 && !/\/remote$/.test(path);
    if (edit) changes++;
    var text = body === undefined ? '' : JSON.stringify(body);
    return new Promise(function (ok, fail) {
      function done(code, raw) {
        if (edit) changes++;
        var o = {}; try { o = JSON.parse(raw); } catch (e) { }
        if (code === 200) return ok(o);
        if (code === 401 && path.indexOf('/api/') === 0 && local && local.role === 'hub') { boot(); }
        fail(new Error(o.error || 'Có lỗi, hãy thử lại'));
      }
      if (window.Native) { var id = ++seq; waiting[id] = done; window.Native.request(id, method, path, text); }
      else fetch(path, { method: method, body: method === 'GET' ? undefined : text }).then(function (r) { return r.text().then(function (t) { done(r.status, t); }); }, function () { done(503, '{}'); });
    });
  }

  // ---------- Tiện ích ----------
  function h(tag, props) {
    var e = document.createElement(tag);
    for (var k in props || {}) {
      if (k === 'on') e.onclick = props[k];
      else if (k in e) e[k] = props[k]; else e.setAttribute(k, props[k]);
    }
    [].slice.call(arguments, 2).forEach(function add(c) {
      if (Array.isArray(c)) c.forEach(add); else if (c !== null && c !== undefined && c !== false) e.append(c);
    });
    return e;
  }
  // Hai lệnh xong gần nhau thì lần lượt hiện từng dòng, để không mất kết quả nào.
  var toasts = [], toastAt = 0;
  function toast(t, bad) {
    if (toasts.length && toasts[toasts.length - 1][0] === t) return;
    toasts.push([t, bad]);
    // Bấm nhanh nhiều lệnh thì bỏ bớt thông báo cũ, trừ thông báo lỗi.
    if (toasts.length > 2) { var i = toasts.findIndex(function (m) { return !m[1]; }); if (i >= 0 && i < toasts.length - 1) toasts.splice(i, 1); }
    nextToast();
  }
  function nextToast() {
    clearTimeout(toast.t);
    toast.t = setTimeout(function () {
      var m = toasts[0]; toastAt = Date.now(); toastBox.textContent = m[0]; toastBox.className = 'on' + (m[1] ? ' bad' : ''); toasts.shift();
      if (toasts.length) nextToast(); else toast.t = setTimeout(function () { toastBox.className = ''; }, m[1] ? 6000 : 3500);
    }, Math.max(0, toastAt + 1300 - Date.now()));
  }
  /** Lệnh nào cũng có kết quả, kể cả khi lệnh trước chưa xong. */
  function run(p, done) {
    working(1);
    return p.then(function (r) { working(-1); if (done) done(r); }, function (e) { working(-1); toast(e.message, true); render(); });
  }
  function working(n) { busy += n; document.body.classList.toggle('busy', busy > 0); }
  function p2(n) { return ('0' + n).slice(-2); }
  function hm(m) { return m >= 1440 ? '23:59' : p2(Math.floor(m / 60)) + ':' + p2(m % 60); }
  function unhm(s, end) { var a = s.split(':'); var m = a[0] * 60 + +a[1]; return end && m === 1439 ? 1440 : m; }
  function clock(ms) { var d = new Date(ms); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function span(sec, up) { var m = up ? Math.ceil(sec / 60) : Math.floor(sec / 60); return m < 60 ? m + ' phút' : Math.floor(m / 60) + ' giờ' + (m % 60 ? ' ' + m % 60 + ' phút' : ''); }
  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  // Phần gập mở nhớ trạng thái, vì màn hình tự vẽ lại vài giây một lần.
  var folds = {};
  function fold(key, title, open) {
    var d = h('details', { className: 'card' }, h('summary', {}, title), [].slice.call(arguments, 3));
    d.open = key in folds ? folds[key] : open; d.ontoggle = function () { var was = folds[key]; folds[key] = d.open; if (key === 'portalqr' && d.open && !was) render(); };
    return d;
  }
  function field(label, input) { return h('label', { className: 'block' }, label, input); }
  function row(a, b, note) { return h('div', { className: 'row' }, h('div', {}, a, note && h('div', { className: 'soft' }, note)), b); }
  function num(value, min, max, set) {
    return h('input', { type: 'number', inputMode: 'numeric', min: min, max: max, value: value, onchange: function () {
      this.value = Math.max(min, Math.min(max, Math.round(+this.value) || min)); set(+this.value); dirty();
    } });
  }
  function sw(label, on, set) { return h('input', { type: 'checkbox', className: 'switch', checked: on, ariaLabel: label, onchange: function () { set(this.checked); } }); }
  function select(label, value, opts, set) {
    return h('select', { ariaLabel: label, onchange: function () { set(this.value); } }, opts.map(function (o) { return h('option', { value: o[0], selected: String(o[0]) === String(value) }, o[1]); }));
  }

  // ---------- Khởi động, PIN ----------
  function boot() { return call('POST', '/local/state').then(function (l) { local = l; render(); if (l.unlocked && l.role) { refresh(); checkUpdate(); } else if (l.role && l.biometric && !document.hidden) biometric(); }, function (e) { if (!local) setTimeout(boot, 1000); else toast(e.message, true); }); }
  window.__resume = boot;
  window.__toast = toast;
  // Nút Quay lại của Android: trả về true nếu đã xử lý trong trang.
  window.__back = function () {
    if (!local || !local.unlocked) return false;
    if (local.reset) { local.reset = false; setupRole = ''; scanned = null; }
    else if (page && (tab === 'settings' || tab === 'home')) page = '';
    else if (tab === 'rules' && spec >= 0) spec = -1;
    else if (tab === 'rules' && sub) sub = '';
    else if (tab !== 'home') tab = 'home';
    else return false;
    render(); scrollTo(0, 0); return true;
  };
  window.__scanned = function (text) {
    try { var o = JSON.parse(text); if (o.giotv !== 1 || !o.k || !o.h) throw 0; scanned = o; setupRole = 'remote'; render(); toast('Đã đọc mã QR'); }
    catch (e) { toast('Đây không phải mã QR của HomeTV Guard'); }
  };
  function command(n) { return call('POST', '/local/command', { name: n }).catch(function (e) { toast(e.message); }); }
  function biometric() { command('biometric').then(function () { if (!window.Native) boot(); }); }
  // Kiểm tra lặng lẽ khi mở app; lỗi mạng ở đây không cần báo.
  function checkUpdate() {
    if (!local.hasUpdateToken || update) return;
    call('POST', '/local/update/check').then(function (u) { update = u; if (u.newer && tab === 'home') render(); }, function () { });
  }
  function installUpdate() {
    toast('Đang tải bản mới…');
    run(call('POST', '/local/update/install'), function (u) { update = u; render(); toast('Đã tải xong. Nếu Android hỏi, hãy chọn Cập nhật.'); }); render();
  }
  // Phiên bản app tivi mới nhất. release.sh kiểm tra hai dòng này khớp với tizen/.
  var TV_NEWEST = 7, TV_FILE = 'HomeTV-Guard-tivi-1.6.1.wgt', POPUP_FILE = 'HomeTV-Guard-popup-1.0.1.tpk';
  function tvOld(need, why) {
    return st && st.tvAppVersion < need && h('div', { className: 'note' }, h('b', {}, st.tvAppVersion ? 'App trên tivi là bản cũ. ' : 'Chưa thấy app HomeTV Guard trên tivi. '), (why ? why + ' ' : '') + 'Hãy cài tệp ' + TV_FILE + ' lên tivi, rồi mở app trên tivi một lần để dòng này tự mất.');
  }
  function tvPath(p) { return '/api/t/' + tvId + p; }
  function pick(id) {
    if (id === tvId) return;
    if (draft && draft.dirty && home && home.tvs.some(function (t) { return t.id === tvId; })) { keepDraft(); toast('Thay đổi chưa lưu của ' + (st ? st.name : 'tivi này') + ' vẫn được giữ'); }
    pausing = false; spec = -1; rep = null; tvId = id; askRange = false; if (repDays < 0) repDays = 7; localStorage.setItem('tv', id); st = null; draft = null; report = null; day = null; minutes.bonus = minutes.parent = ''; render(); refresh(); loadReport();
  }

  function setupView() {
    var pin = h('input', { type: 'password', inputMode: 'numeric', autocomplete: 'off', className: 'full', maxLength: 8 });
    var host = h('input', { type: 'text', className: 'full', placeholder: '192.168.1.20', autocapitalize: 'off' });
    var key = h('input', { type: 'text', className: 'full', placeholder: 'XXXX-XXXX-XXXX-XXXX', autocapitalize: 'characters', autocomplete: 'off' });
    if (!setupRole) return [
      h('h1', {}, 'Điện thoại này dùng để làm gì?'),
      h('div', { className: 'card' }, h('p', {}, h('b', {}, 'Máy trung tâm')), h('p', {}, 'Máy này trực tiếp canh giờ và khóa tivi. Chỉ canh được khi máy ở nhà, có Wi‑Fi. Tốt nhất là một điện thoại cũ luôn cắm sạc.'),
        h('button', { className: 'main wide', on: function () { setupRole = 'hub'; render(); } }, 'Dùng làm máy trung tâm')),
      h('div', { className: 'card' }, h('p', {}, h('b', {}, 'Điều khiển từ máy khác')), h('p', {}, 'Nhà đã có máy trung tâm. Máy này chỉ dùng để xem và thay đổi thiết lập.'),
        h('button', { className: 'wide', on: function () { setupRole = 'remote'; render(); } }, 'Kết nối tới máy trung tâm'))];
    return [
      h('h1', {}, setupRole === 'hub' ? 'Đặt PIN cho ba mẹ' : 'Kết nối máy trung tâm'),
      h('div', { className: 'card' },
        setupRole === 'remote' && (scanned ? h('p', {}, h('b', {}, 'Đã đọc mã QR của máy trung tâm.'), ' Địa chỉ ' + scanned.h + '.') : [
          h('p', { className: 'soft' }, 'Trên máy trung tâm, mở Cài đặt, chọn Kết nối điện thoại khác.'),
          h('button', { className: 'main wide', on: function () { command('scan'); } }, 'Quét mã QR'), h('p', { className: 'soft' }, 'Hoặc nhập bằng tay:'),
          field('Địa chỉ máy trung tâm', host), field('Mã kết nối', key)]),
        !local.unlocked && [field('PIN (4 đến 8 chữ số)', pin), h('p', { className: 'soft' }, 'PIN giữ cho các con không tự đổi thiết lập trên máy này.')],
        h('button', { className: 'main wide', on: function () {
          run(call('POST', '/local/setup', { role: setupRole, pin: pin.value, host: scanned ? scanned.h : host.value, key: scanned ? scanned.k : key.value, cloud: scanned ? scanned.c : '' }), function (l) { local = l; setupRole = ''; scanned = null; page = ''; tab = 'home'; st = null; home = null; render(); refresh(); });
        } }, 'Tiếp tục')),
      h('button', { className: 'link', on: function () { setupRole = ''; scanned = null; if (local.reset) local.reset = false; render(); } }, 'Quay lại')];
  }

  function pinView() {
    var pin = h('input', { type: 'password', inputMode: 'numeric', autocomplete: 'off', className: 'full', maxLength: 8, ariaLabel: 'PIN' });
    var f = h('form', { className: 'card', onsubmit: function (e) {
      e.preventDefault(); run(call('POST', '/local/unlock', { pin: pin.value }), function (l) { local = l; render(); refresh(); checkUpdate(); });
    } }, pin, h('button', { className: 'main wide', type: 'submit' }, 'Mở'), local.biometric && h('button', { className: 'wide', type: 'button', on: biometric }, 'Mở bằng vân tay hoặc khuôn mặt'));
    if (!local.biometric) setTimeout(function () { pin.focus(); }, 50);
    return [h('h1', {}, local.web ? 'Nhập PIN của máy trung tâm' : 'Nhập PIN của ba mẹ'), f];
  }

  // ---------- Tổng quan ----------
  function when(ms) { var d = new Date(ms); return clock(ms) + (d.toDateString() === new Date(st.now).toDateString() ? '' : ' ' + d.getDate() + '/' + (d.getMonth() + 1)); }
  function sky() {
    var d = st.decision, u = st.usage, cls = '', big, lead = '', sub = '', words = true, frac = 0.5;
    var why = { MANUAL: 'Ba mẹ đang khóa tivi', BREAK: 'Đang giờ nghỉ mắt', WINDOW: 'Ngoài giờ xem', LIMIT: 'Đã hết giờ hôm nay' };
    if (d.locked) { cls = 'night'; big = why[d.reason]; sub = d.resumeAt ? 'Xem lại được lúc ' + clock(d.resumeAt) + (new Date(d.resumeAt).toDateString() === new Date(st.now).toDateString() ? '' : ', ' + LONG[(new Date(d.resumeAt).getDay() + 6) % 7]) : 'Khóa đến khi ba mẹ mở'; }
    else if (d.reason === 'OFF') { big = 'Kiểm soát đang tắt'; sub = (st.watching === false ? 'Tivi dùng tự do, không ghi giờ xem' : 'Tivi dùng tự do, vẫn ghi lại giờ xem'); }
    else if (d.reason === 'PAUSE') { big = 'Đang tạm tắt'; sub = 'Tự bật lại lúc ' + when(u.pauseUntil) + ', không tính giờ của con'; }
    else if (d.reason === 'PARENT') { big = 'Chế độ người lớn'; sub = 'Đến ' + clock(u.parentUntil) + ', không tính giờ của con'; }
    else if (d.remainingSec === null) { big = 'Không giới hạn'; sub = 'Hôm nay chưa đặt giới hạn'; }
    else { words = false; lead = 'Con còn được xem'; big = span(d.remainingSec, true); sub = left(st).until ? 'đến ' + clock(left(st).until) : 'trong hôm nay' + (st.special ? ', lịch ' + st.special : ''); frac = d.remainingSec / (d.remainingSec + u.usedSec); if (d.remainingSec <= 600) cls = 'dusk'; }
    var a = Math.PI * Math.max(0.06, Math.min(0.94, frac)), x = 180 - 140 * Math.cos(Math.PI - a), y = 150 - 118 * Math.sin(a);
    var art = d.locked ? '<path d="M18 -2A18 18 0 1 1 -2 -18A14 14 0 0 0 18 -2Z" transform="translate(180 84)" fill="#f6ecc9"/>'
      : '<path d="M40 150A140 118 0 0 1 320 150" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2.5" stroke-dasharray="1 8" stroke-linecap="round"/><circle cx="' + x + '" cy="' + y + '" r="15" fill="' + (cls === 'dusk' ? '#ef6a3a' : '#ffc22e') + '"/>';
    var box = h('section', { className: 'sky ' + cls + (lead ? ' lead' : '') });
    box.innerHTML = '<svg viewBox="0 0 360 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' + art + '<path d="M-200 226Q90 196 180 220T560 212V270H-200Z" fill="' + (cls === 'night' ? '#0c172b' : cls === 'dusk' ? '#8a5a5c' : '#5fa777') + '"/></svg>';
    box.append(h('div', {}, lead && h('div', {}, lead), h('div', { className: 'big' + (words ? ' words' : '') }, big), h('div', {}, sub)));
    return box;
  }

  // Chạm đúp cùng một nút chỉ gửi một lần; hai nút khác nhau thì gửi cả hai.
  var sending = {};
  function act(body, ok) {
    var id = tvId, key = id + JSON.stringify(body); if (sending[key]) return; sending[key] = true;
    var p = call('POST', tvPath('/action'), body); p.then(function () { delete sending[key]; }, function () { delete sending[key]; });
    run(p, function (s) { if (id === tvId) st = s; render(); toast(typeof ok === 'function' ? ok(s) : ok); refresh(); });
  }

  function tvStrip() {
    if (!home || home.tvs.length < 2) return null;
    return h('div', { className: 'tvs' }, home.tvs.map(function (t) {
      var state = !t.on ? 'Tắt' : t.locked ? 'Đang khóa' : t.reason === 'PARENT' ? 'Người lớn' : t.reason === 'PAUSE' ? 'Tạm tắt' : t.remainingSec !== null ? 'Còn ' + span(t.remainingSec, true) : 'Đang bật';
      return h('button', { ariaPressed: String(t.id === tvId), on: function () { pick(t.id); } }, h('span', {}, t.name), h('small', {}, state));
    }));
  }
  var answered = {};
  function requests() {
    var out = [];
    home.tvs.forEach(function (t) { t.requests.forEach(function (r) {
      var key = t.id + r.id;
      function answer(type, msg) { if (answered[key]) return; answered[key] = true; setTimeout(function () { delete answered[key]; }, 15000); render(); run(call('POST', '/api/t/' + t.id + '/action', { type: type, id: r.id }), function (s) { toast(msg + (type === 'approve' ? '. Con ' + leftWords(s) : '')); refresh(); }); }
      out.push(h('div', { className: 'note' }, h('p', {}, h('b', {}, r.task ? 'Con báo đã làm xong: ' + r.task : 'Con xin xem thêm ' + r.minutes + ' phút'), ' lúc ' + clock(r.at) + (home.tvs.length > 1 ? ', ' + t.name : '') + (r.task ? '. Đổi ' + r.minutes + ' phút xem tivi.' : '')),
        h('div', { className: 'acts', style: 'margin:0' },
          h('button', { className: 'main', disabled: !!answered[key], on: function () { answer('approve', 'Đã cho thêm ' + r.minutes + ' phút'); } }, r.task ? 'Duyệt' : 'Đồng ý'),
          h('button', { disabled: !!answered[key], on: function () { answer('deny', r.task ? 'Đã báo con chưa đạt' : 'Đã từ chối'); } }, r.task ? 'Chưa đạt' : 'Từ chối'))));
    }); });
    return out;
  }

  // ---------- Đang xem gì ----------
  var thumbs = {};
  function thumb(id) {
    var img = h('img', { className: 'thumb', alt: '' });
    if (thumbs[id]) img.src = thumbs[id];
    else if (thumbs[id] === undefined) { thumbs[id] = ''; call('POST', '/local/thumb', { id: id }).then(function (o) { thumbs[id] = o.data || ''; if (o.data) img.src = o.data; }, function () { delete thumbs[id]; }); }
    return img;
  }
  function videoRow(v, note) {
    var banned = v.channel && (st.policy.ytChannels || []).indexOf(v.channel) >= 0;
    return h('div', { className: 'video' }, thumb(v.id), h('div', {}, h('b', {}, v.title || 'Video không rõ tên'), h('div', { className: 'soft' }, [v.channel, note].filter(Boolean).join(', ')),
      v.channel && st.policy.ytChannels && (banned ? h('div', { className: 'soft' }, 'Kênh đã bị chặn') : h('button', { className: 'link bad small', on: function () { banChannel(v.channel); } }, 'Chặn kênh này'))));
  }
  function banChannel(c) {
    if (!confirm('Chặn kênh ' + c + ' trên ' + st.name + '? Con mở video của kênh này thì YouTube sẽ bị đóng.')) return;
    changePolicy(function (p) { if (p.ytChannels.indexOf(c) < 0) p.ytChannels.push(c); }, function (id, s) {
      if (draft && id === tvId) { if (draft.p.ytChannels.indexOf(c) < 0) draft.p.ytChannels.push(c); draft.base.ytChannels = copy(s.policy.ytChannels); }
      render(); toast('Đã chặn kênh ' + c + (s.policy.enabled ? '' : '. Nhớ bật kiểm soát để có hiệu lực'));
    });
  }
  function watching() {
    if (!st.tvOn || !st.currentApp && !st.video) return null;
    var yt = /^YouTube/.test(st.currentApp || '');
    return h('div', { className: 'card' }, h('div', { className: 'soft', style: 'margin-bottom:8px' }, 'Đang xem trên ' + (st.currentApp || 'tivi')),
      st.video ? videoRow(st.video) : h('div', {}, !yt ? 'Ứng dụng này không cho biết đang phát nội dung gì.'
        : st.youtubeLinked ? 'Chưa phát video nào, hoặc đang tạm dừng.' : ['Chưa biết đang xem video nào. ', h('button', { className: 'link', on: function () { tab = 'settings'; page = 'youtube'; render(); } }, 'Liên kết YouTube')]));
  }

  // Số đang chọn được giữ ở đây để không mất khi màn hình tự cập nhật.
  var minutes = { bonus: '', parent: '' };
  // Hub bản cũ chưa gửi left thì dùng tạm số trên thẻ chính.
  function left(s) { return s.left || { sec: s.decision.remainingSec, until: null }; }
  function leftWords(s) { var l = left(s); return l.sec === null ? 'không giới hạn' : 'còn ' + span(l.sec, true); }
  /** acts: [{type, verb, done, main, off, after(m)}], mỗi phần tử là một nút xác nhận. */
  function minutesCard(key, title, note, max, acts) {
    var quick = [10, 15, 20, 30, 60].map(function (m) {
      return h('button', { ariaLabel: m + ' phút', on: function () { set(m); } }, String(m));
    });
    var input = h('input', { type: 'number', inputMode: 'numeric', min: 1, max: max, value: minutes[key], placeholder: 'Số phút', ariaLabel: title + ', số phút', oninput: function () { set(this.value, true); } });
    var hint = h('div', { className: 'soft', ariaLive: 'polite' });
    var oks = acts.map(function (a) {
      return h('button', { className: a.main ? 'main' : '', on: function () { var m = +minutes[key]; if (!m) return; minutes[key] = ''; act({ type: a.type, minutes: m }, function (s) { return a.done(m, s); }); } });
    });
    function set(v, typing) {
      minutes[key] = v; if (!typing) input.value = v;
      var m = Number(v), valid = Number.isInteger(m) && m >= 1 && m <= max;
      quick.forEach(function (b) { b.setAttribute('aria-pressed', String(b.textContent === String(m))); });
      oks.forEach(function (b, i) { b.disabled = !valid || !!acts[i].off; b.textContent = acts[i].verb + (valid ? ' ' + m + ' phút' : ''); });
      hint.textContent = v === '' ? '' : !valid ? (m > max ? 'Tối đa ' + max + ' phút' : 'Nhập số phút, từ 1 đến ' + max)
        : acts.filter(function (a) { return a.after && !a.off; }).map(function (a) { return a.after(m); }).join('. ');
    }
    set(minutes[key]);
    var body = [h('div', { className: 'soft' }, note), h('div', { className: 'quick' }, quick), input, hint, h('div', { className: 'confirm' }, oks)];
    return h('div', { className: 'card' }, title, body);
  }
  function childCard() {
    var l = left(st), none = l.sec === null;
    function said(verb) { return function (m, s) { return verb + ' ' + m + ' phút. Con ' + leftWords(s); }; }
    // Thẻ bầu trời đã hiện số phút còn lại; chỉ nhắc lại khi thẻ đó đang nói chuyện khác.
    return minutesCard('bonus', h('div', { className: 'head' }, h('b', {}, 'Thêm hoặc bớt giờ'), h('span', {}, none ? '' : 'Còn ' + span(l.sec, true))),
      l.until ? 'Đến ' + clock(l.until) + ', kể cả khi tắt tivi' : 'Chỉ trừ khi tivi đang được xem', 600, [
        { type: 'bonus', verb: 'Cho thêm', main: true, done: said('Đã cho thêm'), after: function (m) { return none ? '' : 'Cho thêm thì còn ' + span(l.sec + m * 60, true); } },
        { type: 'withdraw', verb: 'Rút bớt', off: none || !l.sec, done: function (m, s) { return left(s).sec === 0 ? 'Đã rút hết. Con không còn phút nào' : said('Đã rút bớt')(m, s); },
          after: function (m) { return l.sec > m * 60 ? 'Rút bớt thì còn ' + span(l.sec - m * 60, true) : 'Rút bớt là hết giờ, tivi sẽ khóa'; } }]);
  }

  function enable(v) { changePolicy(function (p) { p.enabled = v; }, function () { render(); toast(v ? 'Đã bật kiểm soát' : 'Đã tắt kiểm soát'); }); }
  function pausePanel() {
    function off(m, label) { return h('button', { on: function () { pausing = false; act({ type: 'pause', minutes: m }, 'Đã tạm tắt, ' + label); } }, label); }
    var n = new Date(st.now), rest = 1440 - n.getHours() * 60 - n.getMinutes();
    return h('div', { className: 'pause' }, h('p', {}, 'Tắt kiểm soát trong bao lâu?'), h('div', { className: 'acts' },
      off(60, '1 giờ'), off(120, '2 giờ'), off(rest, 'Hết hôm nay'), h('button', { on: function () { pausing = false; enable(false); } }, 'Đến khi bật lại')),
      h('button', { className: 'link', on: function () { pausing = false; render(); } }, 'Không tắt nữa'));
  }
  // ---------- Remote ----------
  var ICONS = {
    rules: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', apps: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', log: 'M5 20v-9M12 20V4M19 20v-6', settings: 'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4',
    lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', remote: 'M8 3h8v18H8zM12 7v0M10.5 12h3M10.5 16h3', eye: 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7zM12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6z', shield: 'M12 3l8 3v6c0 5-4 8-8 9c-4-1-8-4-8-9V6zM9 12l2 2l4-4',
    cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', star: 'M12 4l2.4 5l5.6.8l-4 3.9l1 5.5l-5-2.7l-5 2.7l1-5.5l-4-3.9l5.6-.8z', bell: 'M6 17v-6a6 6 0 0 1 12 0v6l2 1H4zM10 21h4', tv: 'M3 5h18v12H3zM8 21h8', text: 'M3 5h18v14H3zM8 10h8M12 10v5', board: 'M4 4h16v16H4zM4 9h16M9 9v11',
    phones: 'M4 4h9v13H4zM16 8h4v12H10v-3', globe: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18', phone: 'M7 3h10v18H7zM11 18h2', save: 'M12 4v10M8 10l4 4l4-4M4 16v4h16v-4', update: 'M20 12a8 8 0 1 1-2.5-5.8M20 3v4h-4', info: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 11v5M12 8v0', tools: 'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4', video: 'M3 6h18v12H3zM10 9l5 3l-5 3z', warn: 'M12 4l9 16H3zM12 10v4M12 17v0',
    power: 'M12 3v9M6.3 6.8a8 8 0 1 0 11.4 0', up: 'M5 15l7-7 7 7', down: 'M5 9l7 7 7-7', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', back: 'M9 5L4 10l5 5M4 10h10a6 6 0 0 1 0 12h-3', home: 'M3 11l9-8 9 8M6 9v11h12V9',
    plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', mute: 'M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6', source: 'M4 5h16v14H4zM9 12h7M13 9l3 3-3 3', menu: 'M4 7h16M4 12h16M4 17h16',
    play: 'M7 4l13 8-13 8z', pause: 'M8 5v14M16 5v14', stop: 'M6 6h12v12H6z', rew: 'M12 5l-8 7 8 7zM21 5l-8 7 8 7z', ff: 'M12 5l8 7-8 7zM3 5l8 7-8 7z', chat: 'M4 5h16v11H11l-5 4v-4H4z', cast: 'M3 8V5h18v14h-7M3 12a7 7 0 0 1 7 7M3 16a3 3 0 0 1 3 3'
  };
  function icon(n) { var s = h('span', { className: 'icon', ariaHidden: 'true' }); s.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + ICONS[n] + '"/></svg>'; return s; }
  // Trong lúc một lệnh đang đi, các lần bấm tiếp theo được gom lại gửi chung, nên mạng chậm vẫn không mất phím.
  var keysWaiting = [], keysBusy = false;
  // Lựa chọn của riêng điện thoại này; mặc định có rung.
  function buzzOn() { return localStorage.getItem('buzz') !== '0'; }
  function buzz() { if (buzzOn() && window.Native && Native.buzz) Native.buzz(); }
  function buzzCard(label) { return h('div', { className: 'card' }, row(label, sw(label, buzzOn(), function (v) { localStorage.setItem('buzz', v ? '1' : '0'); buzz(); }), 'Chỉ áp dụng cho điện thoại này')); }
  function key(k) { if (keysWaiting.length >= 10) return; keysWaiting.push(k); flushKeys(); }
  // Ngồi máy tính: khi đang mở Remote, bàn phím thay cho phím bấm.
  var BOARD = { ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', Enter: 'ENTER', Backspace: 'RETURN', Escape: 'RETURN', '+': 'VOLUP', '=': 'VOLUP', '-': 'VOLDOWN', m: 'MUTE', M: 'MUTE' };
  addEventListener('keydown', function (e) {
    var k = BOARD[e.key], f = document.activeElement;
    if (!k || !local || !local.web || !local.unlocked || tab !== 'home' || page !== 'remote' || !st || e.ctrlKey || e.altKey || e.metaKey || f && /INPUT|SELECT|TEXTAREA/.test(f.tagName) || e.key === 'Enter' && f && f.matches('button:focus-visible, summary:focus-visible')) return;
    e.preventDefault(); if (!e.repeat || keysWaiting.length < 3 && /^(UP|DOWN|LEFT|RIGHT|VOL)/.test(k)) key(k);
  });
  function flushKeys() {
    if (keysBusy || !keysWaiting.length) return;
    keysBusy = true; var id = tvId, keys = keysWaiting; keysWaiting = [];
    call('POST', '/api/t/' + id + '/remote', { keys: keys }).then(function (r) { keysBusy = false; if (id === tvId) { heard(r); flushKeys(); } else keysWaiting = []; }, function (e) { keysBusy = false; keysWaiting = []; toast(e.message); });
  }
  function send(o, msg) { call('POST', tvPath('/remote'), o).then(function () { if (msg) toast(msg); refresh(); }, function (e) { toast(e.message); }); }
  /** hold: giữ tay thì lặp lại (âm lượng, kênh, mũi tên). */
  function rk(k, label, face, cls, hold) {
    var b = h('button', { className: 'rk ' + (cls || ''), ariaLabel: label }, face || label), wait;
    if (!hold) { b.onclick = function () { buzz(); key(k); }; return b; }
    function stop() { clearTimeout(wait); wait = 0; }
    b.className += ' hold';
    b.onpointerdown = function (e) { if (e.button) return; buzz(); key(k); stop(); wait = setTimeout(function again() { if (!b.isConnected) return; if (keysWaiting.length < 3) key(k); wait = setTimeout(again, 170); }, 450); };
    b.onpointerup = b.onpointercancel = b.onpointerleave = stop;
    b.oncontextmenu = function (e) { e.preventDefault(); };
    b.onclick = function (e) { if (!e.detail) { buzz(); key(k); } };   // bàn phím và trình đọc màn hình
    return b;
  }
  function parentMode(then) { run(call('POST', tvPath('/action'), { type: 'parent', minutes: 60 }), function (s) { st = s; render(); toast('Ba mẹ xem trong 60 phút'); if (then) then(); }); }
  function castNow() {
    var r = st.decision.reason;
    if (st.policy.enabled && r !== 'PARENT' && r !== 'PAUSE' && confirm('Bật Ba mẹ xem tivi trong 60 phút để không bị khóa giữa chừng và không tính giờ của con?')) parentMode(function () { command('cast'); }); else command('cast');
  }
  // ---------- Touchpad và chuột bay ----------
  // Tivi chỉ nhận con trỏ ở một số ứng dụng và báo lại trong mỗi câu trả lời. Không có con trỏ thì vuốt, nghiêng thành phím mũi tên.
  var tvMouse = null, heardAt = 0;
  function pref(k, d) { var v = localStorage.getItem(k); return v === null ? d : v; }
  function choice(k, list, d, then) {
    return list.map(function (o) { return h('button', { className: 'seg', ariaPressed: String(pref(k, d) === o[0]), on: function () { localStorage.setItem(k, o[0]); render(); if (then) then(); } }, o[1]); });
  }
  function heard(r) { heardAt = Date.now(); var v = r.pointer === undefined ? null : r.pointer; if (v !== tvMouse) { tvMouse = v; if (page === 'remote' && pref('padView', '')) redraw(false, true); } }
  function probe() {
    if (!st || !st.tvOn || Date.now() - heardAt < 3000) return;
    heardAt = Date.now(); var id = tvId;
    call('POST', tvPath('/remote'), { probe: 1 }).then(function (r) { if (id === tvId) heard(r); }, function () { });
  }
  function mouse() { var m = pref('padMode', 'auto'); return m === 'mouse' || m === 'auto' && tvMouse === true; }
  function speed() { return { slow: .6, fast: 1.7 }[pref('padSpeed', '')] || 1; }

  // Trong lúc một lệnh đang đi thì cộng dồn quãng đường, nên mạng chậm con trỏ vẫn tới đúng chỗ, chỉ kém mượt.
  var mx = 0, my = 0, clicks = 0, moving = false, moveFail = false;
  function flushMove() {
    var x = Math.trunc(mx), y = Math.trunc(my);
    if (moving || moveFail || !x && !y && !clicks) return;
    var body, id = tvId;
    if (x || y) { mx -= x; my -= y; body = { move: [x, y] }; } else { clicks--; body = { click: 1 }; }
    moving = true;
    call('POST', tvPath('/remote'), body).then(function (r) { moving = false; if (id === tvId) { heard(r); flushMove(); } else mx = my = clicks = 0; }, function (e) { moving = false; moveFail = true; mx = my = clicks = 0; toast(e.message); });
  }
  function startGesture() { moveFail = false; mx = my = 0; probe(); }
  function tapPad(asMouse) { buzz(); if (asMouse) { clicks++; flushMove(); } else key('ENTER'); }
  function arrow(k) { if (keysWaiting.length < 3) { buzz(); key(k); } }

  function touchpad() {
    var id = null, asMouse, x, y, ax, ay, far, at, again, dot = h('i', { hidden: true });
    var pad = h('div', { className: 'touchpad', role: 'application', ariaLabel: 'Vùng cảm ứng: vuốt để di chuyển, chạm để chọn' },
      mouse() ? [h('b', {}, 'Vuốt để đưa con trỏ'), h('span', {}, 'Chạm để nhấp chuột')] : [h('b', {}, 'Vuốt để di chuyển ô chọn'), h('span', {}, 'Giữ tay sau khi vuốt để đi tiếp'), h('span', {}, 'Chạm để chọn (OK)')], dot);
    function place(e) { var r = pad.getBoundingClientRect(); dot.style.left = e.clientX - r.left + 'px'; dot.style.top = e.clientY - r.top + 'px'; }
    function go(k) { arrow(k); clearTimeout(again); again = setTimeout(function rep() { if (id === null || !pad.isConnected) return; arrow(k); again = setTimeout(rep, 200); }, 500); }
    pad.onpointerdown = function (e) {
      if (id !== null || e.button) return;
      e.preventDefault(); id = e.pointerId; try { pad.setPointerCapture(id); } catch (_) { }
      x = ax = e.clientX; y = ay = e.clientY; far = 0; at = Date.now(); asMouse = mouse(); dot.hidden = false; place(e); startGesture();
    };
    pad.onpointermove = function (e) {
      if (e.pointerId !== id) return;
      var dx = e.clientX - x, dy = e.clientY - y, d = Math.hypot(dx, dy); x = e.clientX; y = e.clientY; far = Math.max(far, Math.hypot(x - ax, y - ay)); place(e);
      if (asMouse) { if (far > 6) { var g = 2.4 * speed() * (1 + Math.min(d / 12, 1.5)); mx += dx * g; my += dy * g; flushMove(); } return; }
      var sx = x - ax, sy = y - ay, step = 46 / speed();
      if (Math.max(Math.abs(sx), Math.abs(sy)) < step) return;
      go(Math.abs(sx) > Math.abs(sy) ? sx > 0 ? 'RIGHT' : 'LEFT' : sy > 0 ? 'DOWN' : 'UP'); ax = x; ay = y; far = 99;
    };
    function end(e) { if (e.pointerId !== id) return; id = null; clearTimeout(again); dot.hidden = true; if (e.type === 'pointerup' && far < 10 && Date.now() - at < 400) tapPad(asMouse); }
    pad.onpointerup = pad.onpointercancel = end; pad.oncontextmenu = function (e) { e.preventDefault(); };
    return pad;
  }

  var air = null;   // đang giữ nút chuột bay
  function airStop() { if (!air) return; clearTimeout(air.again); if (window.Native && Native.tilt) Native.tilt(false); air.button.classList.remove('on'); air = null; }
  /** Số độ sang phải và xuống dưới kể từ lần báo trước. */
  window.__tilt = function (dx, dy) {
    if (!air) return;
    if (!air.button.isConnected || document.hidden) return airStop();
    air.x += dx; air.y += dy; air.far = Math.max(air.far, Math.hypot(air.x, air.y));
    if (air.mouse) { if (air.far > .8) { mx += dx * 42 * speed(); my += dy * 42 * speed(); flushMove(); } return; }
    // Không có con trỏ: nghiêng như cần gạt. Phải về gần chỗ cũ mới nhận hướng khác, để lúc đưa tay về không bấm ngược.
    var far = Math.max(Math.abs(air.x), Math.abs(air.y));
    if (far < 6) { air.dir = ''; clearTimeout(air.again); } else if (!air.dir && far > 11 / speed()) {
      var a = air, k = a.dir = Math.abs(a.x) > Math.abs(a.y) ? a.x > 0 ? 'RIGHT' : 'LEFT' : a.y > 0 ? 'DOWN' : 'UP';
      arrow(k); a.again = setTimeout(function rep() { if (air !== a || a.dir !== k) return; arrow(k); a.again = setTimeout(rep, 300); }, 600);
    }
  };
  function airButton() {
    var asMouse = mouse(), b = h('button', { className: 'rk air', ariaLabel: 'Chuột bay' }, h('span', {}, 'Chuột bay: giữ và nghiêng điện thoại', h('small', {}, 'Bấm nhanh để chọn')));
    b.onpointerdown = function (e) {
      if (air || e.button) return;
      e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (_) { }
      air = { button: b, id: e.pointerId, mouse: asMouse, x: 0, y: 0, far: 0, dir: '', at: Date.now() }; b.classList.add('on'); buzz(); startGesture();
      if (window.Native && Native.tilt) Native.tilt(true);
    };
    b.onpointerup = b.onpointercancel = function (e) { if (!air || air.id !== e.pointerId) return; var tap = e.type === 'pointerup' && air.far < 4 && Date.now() - air.at < 300; airStop(); if (tap) tapPad(asMouse); };
    b.oncontextmenu = function (e) { e.preventDefault(); };
    b.onclick = function (e) { if (!e.detail) tapPad(asMouse); };
    return b;
  }
  function padCard(on) {
    var pf = local.platform || {}, mode = pref('padMode', 'auto');
    return [h('div', { className: 'card remote' },
      h('div', { className: 'trio' }, rk('RETURN', 'Quay lại', [icon('back'), h('small', {}, 'Quay lại')]), rk('HOME', 'Trang chủ', [icon('home'), h('small', {}, 'Trang chủ')]),
        h('button', { className: 'rk power', ariaLabel: on ? 'Tắt tivi' : 'Bật tivi', on: function () { buzz(); if (on) act({ type: 'poweroff' }, 'Đã tắt tivi'); else send({ power: 'on' }, 'Đang bật tivi, chờ vài giây'); } }, icon('power'))),
      touchpad(),
      pf.gyro ? airButton() : !local.web && h('p', { className: 'soft', style: 'margin:0' }, 'Điện thoại này không có cảm biến xoay nên không dùng được chuột bay. Touchpad vẫn dùng bình thường.'),
      h('div', { className: 'five' }, rk('VOLDOWN', 'Giảm âm lượng', icon('minus'), '', true), rk('VOLUP', 'Tăng âm lượng', icon('plus'), '', true), rk('MUTE', 'Tắt tiếng', icon('mute')), rk('PLAY', 'Phát', icon('play')), rk('PAUSE', 'Tạm dừng', icon('pause'))),
      h('p', { className: 'soft', style: 'margin:0' }, !on ? 'Tivi đang tắt.' : mode === 'mouse' ? 'Luôn gửi con trỏ. Ứng dụng nào không hỗ trợ sẽ không phản ứng.' : mouse() ? 'Ứng dụng này hỗ trợ con trỏ, đang điều khiển như chuột.' : 'Đang dùng mũi tên và OK' + (mode === 'keys' ? '.' : ', vì ứng dụng trên tivi không báo có hỗ trợ con trỏ.'), local.via === 'cloud' && ' Đang đi qua Internet nên sẽ trễ.')),
      fold('padset', local.web ? 'Tùy chỉnh touchpad' : 'Tùy chỉnh touchpad và chuột bay', false, h('div', { style: 'margin-top:12px' }, 'Kiểu điều khiển'), h('div', { className: 'acts segs three' }, choice('padMode', [['auto', 'Tự động'], ['mouse', 'Con trỏ'], ['keys', 'Mũi tên']], 'auto')),
        h('div', {}, 'Tốc độ'), h('div', { className: 'acts segs three', style: 'margin-bottom:0' }, choice('padSpeed', [['slow', 'Chậm'], ['', 'Vừa'], ['fast', 'Nhanh']], '')))];
  }
  var typed = '';
  function remoteView() {
    var on = st.tvOn;
    function rocker(name, up, down, a, b) { return h('div', { className: 'rocker' }, rk(up, a, icon(name === 'Kênh' ? 'up' : 'plus'), '', true), h('span', {}, name), rk(down, b, icon(name === 'Kênh' ? 'down' : 'minus'), '', true)); }
    var text = h('input', { type: 'text', value: typed, maxLength: 200, ariaLabel: 'Chữ gửi lên tivi', placeholder: 'Ví dụ: hoạt hình', oninput: function () { typed = this.value; } });
    return [
      backLink(function () { page = ''; }, 'Tổng quan'),
      h('div', { className: 'head', style: 'margin-bottom:12px' }, h('h1', { style: 'margin:0' }, 'Remote'), h('span', { className: 'soft' }, st.name + (on ? st.currentApp ? ', đang mở ' + st.currentApp : ', đang bật' : ', đang tắt'))),
      on && st.decision.locked && h('div', { className: 'note' }, h('p', {}, 'Tivi đang khóa nên mở ứng dụng nào cũng sẽ bị đóng lại.'), h('button', { on: function () { parentMode(); } }, 'Bố mẹ xem 60 phút')),
      st.touchpad && h('div', { className: 'acts segs two' }, choice('padView', [['', 'Nút bấm'], ['1', local.web ? 'Touchpad' : 'Touchpad, chuột bay']], '', probe)),
      st.touchpad && pref('padView', '') ? padCard(on) : h('div', { className: 'card remote' },
        h('div', { className: 'trio' },
          h('button', { className: 'rk power', ariaLabel: on ? 'Tắt tivi' : 'Bật tivi', on: function () { buzz(); if (on) act({ type: 'poweroff' }, 'Đã tắt tivi'); else send({ power: 'on' }, 'Đang bật tivi, chờ vài giây'); } }, icon('power')),
          rk('SOURCE', 'Nguồn vào', [icon('source'), h('small', {}, 'Nguồn')]), rk('MENU', 'Cài đặt của tivi', [icon('menu'), h('small', {}, 'Cài đặt')])),
        h('div', { className: 'pad' }, rk('UP', 'Lên', icon('up'), 'u', true), rk('LEFT', 'Trái', icon('left'), 'l', true), rk('ENTER', 'OK', 'OK', 'ok'), rk('RIGHT', 'Phải', icon('right'), 'r', true), rk('DOWN', 'Xuống', icon('down'), 'd', true)),
        h('div', { className: 'trio' }, rk('RETURN', 'Quay lại', [icon('back'), h('small', {}, 'Quay lại')]), rk('HOME', 'Trang chủ', [icon('home'), h('small', {}, 'Trang chủ')]), rk('EXIT', 'Thoát', ['✕', h('small', {}, 'Thoát')])),
        h('div', { className: 'trio tall' }, rocker('Âm lượng', 'VOLUP', 'VOLDOWN', 'Tăng âm lượng', 'Giảm âm lượng'),
          h('div', { className: 'mid' }, rk('MUTE', 'Tắt tiếng', [icon('mute'), h('small', {}, 'Tắt tiếng')]), rk('CH_LIST', 'Danh sách kênh', 'DS kênh'), rk('GUIDE', 'Lịch phát sóng')), rocker('Kênh', 'CHUP', 'CHDOWN', 'Kênh sau', 'Kênh trước')),
        h('div', { className: 'five' }, rk('REWIND', 'Tua lại', icon('rew')), rk('PLAY', 'Phát', icon('play')), rk('PAUSE', 'Tạm dừng', icon('pause')), rk('STOP', 'Dừng', icon('stop')), rk('FF', 'Tua tới', icon('ff')))),
      !local.web && buzzCard('Rung khi bấm phím'),
      fold('digits', 'Phím số và phím màu', false, h('div', { className: 'digits' }, [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return rk(String(n), 'Số ' + n, String(n)); }), rk('PRECH', 'Kênh vừa xem'), rk('0', 'Số 0', '0'), rk('INFO', 'Thông tin')),
        h('div', { className: 'colors' }, [['RED', 'Đỏ', 'A'], ['GREEN', 'Xanh lá', 'B'], ['YELLOW', 'Vàng', 'C'], ['BLUE', 'Xanh dương', 'D']].map(function (c) { return rk(c[0], c[1], c[2], c[0].toLowerCase()); }))),
      fold('more', 'Phím khác', false, h('div', { className: 'digits' }, rk('CAPTION', 'Phụ đề'), rk('TOOLS', 'Tùy chọn'), rk('PICTURE_SIZE', 'Cỡ hình'), rk('SLEEP', 'Hẹn giờ tắt'), rk('AMBIENT', 'Ambient'))),
      h('div', { className: 'card' }, h('b', {}, 'Mở ứng dụng'), h('div', { className: 'chips', style: 'margin:12px 0 0' }, st.apps.map(function (a) { return h('button', { disabled: !on, on: function () { send({ app: a.id }, 'Đang mở ' + a.name); } }, a.name); }))),
      h('div', { className: 'card' }, h('b', {}, 'Gõ chữ lên tivi'), h('p', { className: 'soft' }, 'Mở ô nhập chữ trên tivi trước. Một số ứng dụng dùng bàn phím riêng, như YouTube, có thể không nhận.'),
        h('form', { className: 'adder', onsubmit: function (e) { e.preventDefault(); if (typed) send({ text: typed }, 'Đã gửi chữ'); } }, text, h('button', { type: 'submit' }, 'Gửi')), h('button', { className: 'link', on: function () { send({ end: '1' }); } }, 'Đóng bàn phím trên tivi')),
      !local.web && h('div', { className: 'card' }, h('b', {}, 'Chiếu màn hình điện thoại'), h('p', { className: 'soft' }, 'Bật tivi và ở gần tivi. App mở bảng Smart View (hoặc Truyền màn hình) của điện thoại, bạn chọn tên tivi ' + (st.tv ? st.tv.name || st.name : '') + '. Khi tivi hỏi, chọn Cho phép. Muốn dừng thì mở lại bảng đó.'),
        h('button', { className: 'main wide', style: 'margin:0', on: castNow }, icon('cast'), ' Chiếu lên tivi'))];
  }
  // ---------- Lời nhắc lên tivi ----------
  // Đang soạn dở được giữ ở đây vì màn hình tự vẽ lại vài giây một lần. auto: chữ là câu gợi ý, đổi gương mặt thì đổi theo.
  var note = { mood: 'calm', text: FACES.get('calm').say[0], auto: true, sec: 30, from: localStorage.getItem('noteFrom') || '', bg: localStorage.getItem('noteBg') || 'mood', small: localStorage.getItem('noteSmall') === '1', smallSec: +localStorage.getItem('noteSmallSec') || 10 };
  var SENDER = 'Bố mẹ nhắn con', SENDERS = [SENDER, 'Bố nhắn con', 'Mẹ nhắn con', 'Ba nhắn con', 'Ông bà nhắn cháu'], PHOTOS = ['remind1', 'remind2', 'remind3'];
  function ownNotes() { try { return JSON.parse(localStorage.getItem('notes')) || []; } catch (e) { return []; } }
  function drawFace(f, cls) { var s = h('span', { className: 'face ' + (cls || ''), ariaHidden: 'true' }); s.innerHTML = FACES.svg(f); return s; }
  function remindView() {
    var on = st.tvOn, f = FACES.get(note.mood), fresh = st.remindBg, photo = fresh && PHOTOS.indexOf(note.bg) >= 0 && st.look.images[note.bg] ? note.bg : '', scene = fresh && !photo && FACES.scene(note.bg), last = st.lastRemind, own = ownNotes(), can = st.popup === 2, small = can && note.small;
    var words = h('b', {}), sender = h('span', {}), count = h('span', { className: 'soft' });
    var ok = h('button', { className: 'main wide', on: send }, icon('chat'), busy ? ' Đang gửi…' : ' Gửi lên ' + st.name);
    var input = h('input', { type: 'text', className: 'full', value: note.text, maxLength: 80, ariaLabel: 'Lời nhắc', placeholder: 'Viết lời nhắc của bạn', oninput: function () { note.text = this.value; note.auto = false; show(); } });
    function show() { sender.textContent = (fresh ? note.from.trim() || SENDER : (local.name || 'Bố mẹ') + ' nhắn con'); words.textContent = note.text.trim() || 'Lời nhắc'; words.className = note.text.length > 34 ? 'long' : ''; count.textContent = note.text.length + '/80'; ok.disabled = busy || !on || !note.text.trim(); }
    function use(t, auto) { note.text = t; note.auto = auto; render(); }
    function send() {
      var text = note.text.trim();
      if (!FACES.list.some(function (x) { return x.say.indexOf(text) >= 0; })) localStorage.setItem('notes', JSON.stringify([text].concat(own.filter(function (t) { return t !== text; })).slice(0, 5)));
      act({ type: 'remind', popup: small, mood: f.id, text: text, sec: small ? note.smallSec : note.sec, from: note.from.trim() || SENDER, bg: photo || (scene ? scene.id : 'mood') }, 'Đã gửi lời nhắc lên ' + st.name);
      render();   // đổi nút thành Đang gửi…, có khi phải chờ tivi mở app
    }
    function chips(l, auto) { return h('div', { className: 'chips' }, l.map(function (t) { return h('button', { ariaPressed: String(t === note.text), on: function () { use(t, auto); } }, t); })); }
    function setFrom(v) { note.from = v; localStorage.setItem('noteFrom', v); show(); }
    function setBg(v) { note.bg = v; localStorage.setItem('noteBg', v); render(); }
    function ground(e, id) {   // vẽ nền: ảnh riêng, cảnh vẽ sẵn, hoặc màu theo gương mặt
      var s = FACES.scene(id);
      if (st.look && st.look.images[id]) { e.setAttribute('data-slot', id); e.style.color = '#fff'; paintPicture(e, picture(id)); }
      else { e.style.background = s ? s.bg : f.bg; e.style.color = s ? s.ink : f.ink; e.style.textShadow = s ? [2, 4, 7].map(function (r) { return '0 0 ' + r + 'px ' + s.bg; }).join(',') : ''; if (s) { var a = h('i', { className: 'scene' }); a.innerHTML = FACES.sceneSvg(s); e.prepend(a); } }
      return e;
    }
    function tile(id, name) { return h('button', { ariaPressed: String(id === (photo || (scene ? scene.id : 'mood'))), on: function () { setBg(id); } }, ground(h('span', { className: 'tile' }), id), h('small', {}, name)); }
    var mine = fresh ? PHOTOS.filter(function (s) { return st.look.images[s]; }) : [], free = PHOTOS.filter(function (s) { return mine.indexOf(s) < 0; })[0];
    function choosePhoto(s) { slot = s; command('image'); }
    show();
    return [
      backLink(function () { page = ''; }, 'Tổng quan'),
      h('h1', {}, 'Lời nhắc lên tivi'),
      can && h('div', { className: 'acts segs', style: 'display:grid;grid-template-columns:1fr 1fr', role: 'group', ariaLabel: 'Kiểu hiện' }, [[false, 'Toàn màn hình'], [true, 'Pop-up nhỏ']].map(function (o) { return h('button', { className: 'seg', ariaPressed: String(small === o[0]), on: function () { note.small = o[0]; localStorage.setItem('noteSmall', o[0] ? '1' : ''); render(); } }, o[1]); })),
      small && !(last && last.remind.popup) && h('div', { className: 'note' }, h('b', {}, 'Cần cài thêm một app nhỏ trên tivi. '), 'Cài bằng Apps2Samsung, giống như đã cài app tivi. Tivi đời 2021 trở lên: tệp ' + POPUP_FILE + '. Đời 2019, 2020: tệp ' + POPUP_FILE.replace('popup-', 'popup-doi-2019-2020-') + '. Cài một lần là đủ, không cần mở. Đã cài rồi thì cứ gửi thử.'),
      !small && tvOld(4, st.tvAppVersion < 3 ? 'Tivi chỉ hiện chữ trong 10 giây, chưa có gương mặt và hình nền.' : 'Tivi có gương mặt nhưng chưa có hình nền.'),
      small ? h('div', { className: 'tvshot popup' }, h('div', {}, drawFace(f), h('div', {}, sender, words)), h('small', {}, 'Chương trình con đang xem vẫn chạy')) : ground(h('div', { className: 'tvshot remind' }, drawFace(f, 'big'), sender, words), photo || (scene ? scene.id : 'mood')),
      h('div', { className: 'moods', role: 'group', ariaLabel: 'Chọn cảm xúc' }, FACES.list.map(function (x) {
        return h('button', { ariaPressed: String(x === f), on: function () { note.mood = x.id; if (note.auto || !note.text.trim()) { note.text = x.say[0]; note.auto = true; } render(); } }, drawFace(x), h('small', {}, x.name));
      })),
      h('div', { className: 'card' }, h('div', { className: 'head', style: 'margin-bottom:8px' }, h('b', {}, 'Nội dung'), count), input, chips(f.say, true),
        own.length > 0 && [h('div', { className: 'soft', style: 'margin-bottom:8px' }, 'Câu bạn đã viết'), chips(own, false)],
        h('div', {}, 'Hiện trên tivi trong'), h('div', { className: 'acts segs', style: 'margin:6px 0 0' }, (small ? [[5, '5 giây'], [10, '10 giây'], [20, '20 giây'], [30, '30 giây']] : [[10, '10 giây'], [30, '30 giây'], [60, '1 phút'], [600, 'Đến khi con bấm']]).map(function (o) { return h('button', { className: 'seg', ariaPressed: String((small ? note.smallSec : note.sec) === o[0]), on: function () { if (small) { note.smallSec = o[0]; localStorage.setItem('noteSmallSec', o[0]); } else note.sec = o[0]; render(); } }, o[1]); })),
        !small && note.sec === 600 && h('p', { className: 'soft', style: 'margin:8px 0 0' }, 'Con không bấm thì lời nhắc tự đóng sau 10 phút.')),
      fresh && h('div', { className: 'card' }, h('b', {}, 'Người nhắn'),
        h('input', { type: 'text', className: 'full', style: 'margin-top:8px', value: note.from, maxLength: 40, ariaLabel: 'Người nhắn', placeholder: SENDER, oninput: function () { setFrom(this.value); } }),
        h('div', { className: 'chips', style: 'margin:0' }, SENDERS.map(function (t) { return h('button', { ariaPressed: String(t === (note.from.trim() || SENDER)), on: function () { setFrom(t === SENDER ? '' : t); render(); } }, t); }))),
      fresh && !small && h('div', { className: 'card' }, h('b', {}, 'Hình nền trên tivi'),
        h('div', { className: 'grounds', role: 'group', ariaLabel: 'Chọn hình nền' }, tile('mood', 'Theo cảm xúc'), FACES.scenes.map(function (s) { return tile(s.id, s.name); }), mine.map(function (s) { return tile(s, 'Ảnh ' + s.slice(-1)); }),
          free && h('button', { disabled: busy, on: function () { choosePhoto(free); } }, h('span', { className: 'tile add' }, '+'), h('small', {}, 'Ảnh của bạn'))),
        photo ? h('div', { className: 'acts', style: 'margin:12px 0 0' }, h('button', { disabled: busy, on: function () { choosePhoto(photo); } }, 'Đổi ảnh này'),
          h('button', { className: 'bad', disabled: busy, on: function () { if (confirm('Xóa ảnh nền này?')) { var s = photo; note.bg = 'mood'; localStorage.setItem('noteBg', 'mood'); sendPicture(s, '', 'Đã xóa ảnh nền'); } } }, 'Xóa ảnh này'))
          : h('p', { className: 'soft', style: 'margin:10px 0 0' }, 'Thêm được 3 ảnh của gia đình, nên chọn ảnh nằm ngang.')),
      h('div', { className: 'save' }, ok),
      h('p', { className: 'soft' }, !on ? 'Tivi đang tắt. Bật tivi rồi gửi.' : small ? 'Pop-up hiện ở góc trên bên phải tivi rồi tự tắt. Bấm gửi một lần rồi chờ, có lúc tivi cần tới nửa phút để mở app pop-up. Tivi đang khóa thì lời nhắc hiện toàn màn hình.' : 'Lời nhắc hiện toàn màn hình, xong thì tivi mở lại ứng dụng đang xem.' + (st.policy.enabled ? ' Lúc hiện lời nhắc không trừ giờ của con.' : '')),
      last && h('div', { className: 'card sent' }, drawFace(FACES.get(last.remind.mood)), h('div', {}, h('b', {}, last.text), h('div', { className: 'soft' }, (last.remind.from ? last.remind.from + ', ' : '') + last.remind.by + ' gửi lúc ' + when(last.at) + '. ' +
        (last.remind.popup ? 'Đã hiện pop-up trên tivi' : last.remind.seenAt ? 'Con đã đóng lời nhắc lúc ' + clock(last.remind.seenAt) : last.remind.shownAt ? 'Đã hiện trên tivi' : st.now - last.at < 20000 ? 'Đang chờ tivi hiện…' : 'Tivi chưa báo đã hiện'))))];
  }
  var panel = '';   // phần đang mở trên Tổng quan: bonus | parent
  function tile(i, label, go, off, open) { return h('button', { disabled: !!off, on: go, ariaExpanded: open === undefined ? null : String(open) }, icon(i), label); }
  /** Một dòng dẫn tới trang khác; open khác undefined thì là phần mở ra ngay bên dưới. */
  function item(i, title, note, go, open) {
    return h('button', { on: go, ariaExpanded: open === undefined ? null : String(open) }, icon(i), h('span', {}, title, note && h('small', {}, note)), h('i', { ariaHidden: 'true' }, '›'));
  }
  function todayCard(on) {
    var u = st.usage, sp = st.special && (st.policy.specials || []).filter(function (x) { return x.name === st.special; })[0], r = sp ? sp.rule : st.policy.days[st.weekday];
    // Chỉ so với tổng khi hôm nay thật sự tính theo số phút.
    var max = on && r && r.limitMin !== null && !left(st).until && u.capSec == null ? r.limitMin + u.bonusMin : 0, used = Math.floor(u.usedSec / 60);
    return h('div', { className: 'card' }, row('Đã xem hôm nay', h('b', {}, max > 0 ? used + ' / ' + max + ' phút' : span(u.usedSec)), u.bonusMin > 0 ? 'Đã cho thêm ' + u.bonusMin + ' phút' : u.bonusMin < 0 ? 'Đã rút bớt ' + -u.bonusMin + ' phút' : ''),
      max > 0 && h('div', { className: 'meter' }, h('i', { style: 'width:' + Math.min(100, used / max * 100) + '%' })));
  }
  function homeView() {
    if (page === 'remote' && st.remote) return remoteView();
    if (page === 'remind' && st.remind) return remindView();
    var u = st.usage, d = st.decision, guarded = st.watching !== false, on = st.policy.enabled && guarded, paused = d.reason === 'PAUSE', pf = local.platform || {};
    var used = Object.keys(u.apps).sort(function (a, b) { return u.apps[b] - u.apps[a]; });
    return [
      lost && h('div', { className: 'note bad' }, lost),
      !guarded && h('div', { className: 'note' }, h('p', {}, 'Canh giờ đang tắt' + (local.role === 'hub' ? '' : ' trên máy trung tâm') + ', nên tivi không bị giới hạn. Luật đã lưu vẫn giữ nguyên.'), local.role === 'hub' && h('button', { className: 'main', disabled: busy, on: function () { setGuard(true); } }, 'Bật canh giờ')),
      pf.notifications === false && h('div', { className: 'note' }, h('p', {}, 'Máy này chưa bật thông báo, nên sẽ không báo khi con xin thêm giờ, xem quá giờ hoặc máy trung tâm ngừng chạy.'), h('button', { className: 'main', on: function () { command('notifications'); } }, 'Bật thông báo')),
      local.role === 'remote' && local.guard !== false && pf.notifications !== false && pf.battery === false && h('div', { className: 'note' }, h('p', {}, 'Android có thể chặn app chạy nền trên máy này, nên thông báo từ nhà đến trễ hoặc không đến.'), h('button', { className: 'main', on: function () { command('battery'); } }, 'Cho phép chạy nền')),
      home.hub && !home.hub.charging && home.hub.battery <= 20 && h('div', { className: 'note bad' }, 'Máy trung tâm còn ' + home.hub.battery + '% pin. Hãy cắm sạc để tivi vẫn được canh.'),
      oldHub() && h('div', { className: 'note' }, oldHub()),
      requests(),
      update && update.newer && h('div', { className: 'note' }, h('p', {}, 'Đã có phiên bản ' + update.versionName + '.'), h('button', { className: 'main', disabled: busy, on: installUpdate }, 'Cập nhật ngay')),
      home.tvs.length < 2 && h('div', { className: 'head name' }, h('b', {}, st.name), h('span', { className: 'soft' + (st.tvOn ? ' live' : '') }, (st.tvOn ? 'Đang bật' : st.tvReachable ? 'Đang chờ' : 'Tắt') + (st.tvOn && st.currentApp ? ', ' + st.currentApp : ''))),
      sky(),
      guarded && !st.policy.enabled && h('button', { className: 'main wide', disabled: busy > 0, on: function () { pausing = false; enable(true); } }, 'Bật kiểm soát'),
      paused && h('button', { className: 'main wide', on: function () { act({ type: 'pause', minutes: 0 }, 'Đã bật lại kiểm soát'); } }, 'Bật lại kiểm soát'),
      d.reason === 'PARENT' && h('button', { className: 'main wide', on: function () { act({ type: 'parent', minutes: 0 }, 'Đã tắt chế độ người lớn'); } }, 'Tắt chế độ người lớn'),
      h('div', { className: 'tiles' },
        tile('plus', 'Thêm giờ', function () { panel = panel === 'bonus' ? '' : 'bonus'; render(); }, !on || paused, panel === 'bonus'),
        u.manualLock ? tile('lock', 'Mở khóa', function () { act({ type: 'unlock' }, 'Đã mở khóa'); }) : tile('lock', 'Khóa ngay', function () { act({ type: 'lock' }, function (s) { return !s.tvOn || s.tvAppVersion ? 'Đã khóa tivi' : 'Đã khóa tivi. Nếu tivi tắt thay vì hiện màn hình khóa, hãy cài app HomeTV Guard lên tivi'; }); }, !on),
        tile('power', 'Tắt tivi', function () { act({ type: 'poweroff' }, 'Đã tắt tivi'); }, !st.tvOn),
        st.remote && tile('remote', 'Remote', function () { page = 'remote'; render(); scrollTo(0, 0); })),
      panel === 'bonus' && on && !paused && childCard(),
      watching(),
      todayCard(on && !paused),
      h('div', { className: 'card menu' },
        st.remind && item('chat', 'Gửi lời nhắc lên tivi', 'Kèm gương mặt và hình nền', function () { page = 'remind'; render(); scrollTo(0, 0); }),
        on && !paused && d.reason !== 'PARENT' && item('eye', 'Ba mẹ xem tivi', 'Không khóa, không tính giờ của con', function () { panel = panel === 'parent' ? '' : 'parent'; render(); }, panel === 'parent'),
        on && !paused && d.reason !== 'PARENT' && panel === 'parent' && minutesCard('parent', '', '', 1440, [{ type: 'parent', verb: 'Bật', main: true, done: function (m) { panel = ''; render(); return 'Ba mẹ xem trong ' + m + ' phút'; } }]),
        on && !paused && item('shield', 'Kiểm soát đang bật', 'Chạm để tạm tắt', function () { pausing = !pausing; render(); }, pausing),
        on && !paused && pausing && pausePanel()),
      st.guardMissing && on && h('div', { className: 'note' }, h('p', {}, h('b', {}, 'Lần gần nhất không mở được app HomeTV Guard trên ' + st.name + '. '), (st.guardWhy ? st.guardWhy + ' ' : '') + 'Nếu vẫn vậy, khi khóa tivi sẽ tắt thay vì hiện màn hình khóa.'),
        h('button', { className: 'main', disabled: busy > 0 || !st.tvOn, on: function () { act({ type: 'preview', slot: 'lock' }, 'Đã mở được app trên tivi'); render(); } }, !st.tvOn ? 'Bật tivi để thử lại' : busy ? 'Đang thử…' : 'Thử mở lại')),
      used.length > 0 && [h('h2', {}, 'Ứng dụng đã xem hôm nay'), h('div', { className: 'card' }, used.map(function (id) { return row(appName(id), span(u.apps[id])); }))]];
  }
  function appName(id) { var a = st.apps.find(function (x) { return x.id === id; }); return a ? a.name : id; }

  // ---------- Thiết lập ----------
  // Thay đổi chưa lưu giữ riêng cho từng tivi, đóng app rồi mở lại vẫn còn. Trên trình duyệt máy tính thì chỉ giữ khi trang còn mở.
  var drafts = {};
  function draftKey(id) { return 'draft-' + id; }
  function keepDraft() {
    if (!draft || !draft.dirty) return;
    drafts[tvId] = draft; if (!local.web) try { localStorage.setItem(draftKey(tvId), JSON.stringify(draft)); } catch (e) { }
  }
  function dropDraft(id) { delete drafts[id]; localStorage.removeItem(draftKey(id)); }
  function findDraft() {
    if (draft || !st) return;
    var d = drafts[tvId]; if (!d && !local.web) try { d = JSON.parse(localStorage.getItem(draftKey(tvId))); } catch (e) { }
    if (d && d.p && d.base && d.p.days && d.p.days.length === 7) draft = d;
  }
  function dirty() { if (!draft) return; draft.dirty = true; keepDraft(); var b = document.querySelector('.save'); if (b) b.hidden = false; }
  function edit() { if (!draft || !draft.dirty) draft = { p: copy(st.policy), base: copy(st.policy), dirty: false }; return draft.p; }
  /** Đọc luật mới nhất rồi mới gửi, để không ghi đè thay đổi điện thoại khác vừa lưu ở mục khác. */
  function changePolicy(edit, done) {
    var id = tvId;
    run(call('GET', '/api/t/' + id + '/status').then(function (s) { edit(s.policy); return call('PUT', '/api/t/' + id + '/policy', s.policy); }), function (s) { if (id === tvId) st = s; done(id, s); });
  }
  function saveDraft() {
    var d = draft, sent = JSON.stringify(d.p), mine = Object.keys(d.p).filter(function (k) { return k !== 'enabled' && JSON.stringify(d.p[k]) !== JSON.stringify(d.base[k]); });
    changePolicy(function (p) { mine.forEach(function (k) { p[k] = d.p[k]; }); }, function (id, s) {
      // Đang gửi mà ba mẹ sửa tiếp thì phần sửa sau vẫn là chưa lưu.
      if (JSON.stringify(d.p) !== sent) d.base = copy(s.policy);
      else { dropDraft(id); if (draft === d) { draft = null; spec = -1; } }
      render(); toast('Đã lưu');
    });
  }
  function discard() { if (confirm('Bỏ các thay đổi chưa lưu?')) { draft = null; spec = -1; dropDraft(tvId); render(); toast('Đã bỏ thay đổi'); } }
  function saveButtons() { return [h('button', { className: 'main', on: saveDraft }, 'Lưu thay đổi'), h('button', { on: discard }, 'Bỏ')]; }
  function saveButton() { return h('div', { className: 'save two', hidden: !draft.dirty }, saveButtons()); }
  function unsaved() { return h('div', { className: 'note' }, h('p', {}, h('b', {}, 'Có thay đổi chưa lưu'), ' ở Giờ xem hoặc Ứng dụng.'), h('div', { className: 'save-row' }, saveButtons())); }
  // Chép giờ xem và quy tắc ứng dụng sang các tivi khác; mỗi tivi giữ nguyên việc đang bật hay tắt kiểm soát.
  function copyToAll() {
    var others = home.tvs.filter(function (t) { return t.id !== tvId; }), p = st.policy;
    if (!others.length || draft && draft.dirty) return null;
    return h('button', { className: 'wide', on: function () {
      if (!confirm('Chép toàn bộ Giờ xem và Ứng dụng của ' + st.name + ' sang ' + others.map(function (t) { return t.name; }).join(', ') + '? Thiết lập cũ ở đó sẽ bị thay.')) return;
      run(others.reduce(function (q, t) { return q.then(function () { return call('PUT', '/api/t/' + t.id + '/policy', Object.assign(copy(p), { enabled: t.enabled })); }); }, Promise.resolve()), function () { toast('Đã chép sang ' + others.length + ' tivi khác'); });
    } }, 'Chép thiết lập này sang tivi khác');
  }

  function ruleEditor(r, note, redraw) {
    return [
      h('div', { className: 'card' },
        row('Giới hạn số phút', sw('Giới hạn số phút', r.limitMin !== null, function (v) { r.limitMin = v ? 60 : null; redraw(); }), note),
        r.limitMin !== null && row('Số phút trong ngày', num(r.limitMin, 0, 1440, function (v) { r.limitMin = v; }))),
      h('h2', {}, 'Khung giờ được xem'),
      h('div', { className: 'card' },
        !r.windows.length && h('p', { className: 'soft' }, 'Không có khung giờ nào: cả ngày không được xem.'),
        r.windows.map(function (w, i) {
          return h('div', { className: 'win' },
            h('input', { type: 'time', value: hm(w.from), ariaLabel: 'Từ', onchange: function () { if (this.value) { w.from = unhm(this.value); dirty(); } } }), 'đến',
            h('input', { type: 'time', value: hm(w.to), ariaLabel: 'Đến', onchange: function () { if (this.value) { w.to = unhm(this.value, true); dirty(); } } }),
            h('button', { ariaLabel: 'Xóa khung giờ', on: function () { r.windows.splice(i, 1); redraw(); } }, '✕'));
        }),
        h('button', { className: 'link', on: function () { r.windows.push({ from: 1020, to: 1230 }); redraw(); } }, 'Thêm khung giờ'))];
  }
  function ruleText(r) {
    if (!r.windows.length || r.limitMin === 0) return 'Không được xem';
    return (r.limitMin === null ? 'Không giới hạn phút' : r.limitMin + ' phút') + ', ' + r.windows.map(function (w) { return hm(w.from) + '–' + hm(w.to); }).join(' và ');
  }
  function iso(ms) { var d = new Date(ms); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function dmy(s) { return s ? s.split('-').reverse().map(Number).slice(0, 2).join('/') : '?'; }
  function specialsCard(p, redraw) {
    if (!p.specials) return null;   // máy trung tâm chưa cập nhật
    function add(name, days) { var d = new Date(st.now), e = new Date(st.now); e.setDate(e.getDate() + days - 1); p.specials.push({ name: name, from: iso(d), to: iso(e), on: true, rule: { limitMin: 120, windows: [{ from: 480, to: 1260 }] } }); spec = p.specials.length - 1; redraw(); scrollTo(0, 0); }
    return [h('div', { className: 'card' },
      h('p', { className: 'soft' }, 'Thay cho lịch tuần trong những ngày bạn chọn, hết hạn thì tự về lịch tuần.'),
      p.specials.map(function (x, i) { return h('div', { className: 'row' }, h('div', {}, h('button', { className: 'link', on: function () { spec = i; render(); scrollTo(0, 0); } }, x.name || 'Chưa đặt tên'), h('div', { className: 'soft' }, dmy(x.from) + ' đến ' + dmy(x.to) + '. ' + ruleText(x.rule))), sw('Dùng lịch ' + x.name, x.on, function (v) { x.on = v; redraw(); })); }),
      h('div', { className: 'acts three' }, h('button', { on: function () { add('Ngày lễ', 1); } }, '+ Ngày lễ'), h('button', { on: function () { add('Nghỉ hè', 60); } }, '+ Nghỉ hè'), h('button', { on: function () { add('Mùa thi', 14); } }, '+ Mùa thi')))];
  }
  function specialView(p, redraw) {
    var x = p.specials[spec];
    return [backLink(function () { spec = -1; }, 'Lịch đặc biệt'), h('h1', {}, x.name || 'Lịch đặc biệt'), h('div', { className: 'card' },
      field('Tên', h('input', { type: 'text', className: 'full', value: x.name, maxLength: 30, oninput: function () { x.name = this.value; dirty(); } })),
      h('div', { className: 'acts' }, [['Từ ngày', 'from'], ['Đến hết ngày', 'to']].map(function (f) { return field(f[0], h('input', { type: 'date', className: 'full', value: x[f[1]], onchange: function () { x[f[1]] = this.value; dirty(); } })); }))),
      ruleEditor(x.rule, 'Mỗi ngày trong đợt này', redraw),
      h('button', { className: 'link bad', on: function () { p.specials.splice(spec, 1); spec = -1; redraw(); } }, 'Xóa lịch này'), saveButton()];
  }
  function backLink(go, label) { return h('button', { className: 'link', on: function () { go(); render(); scrollTo(0, 0); } }, '‹ ' + label); }

  // ---------- Nhiệm vụ đổi giờ ----------
  var IDEAS = [['Làm xong bài tập', 15], ['Đọc sách 20 phút', 15], ['Rửa bát', 15], ['Dọn phòng', 15], ['Quét nhà', 15], ['Gấp quần áo', 10], ['Đổ rác', 10], ['Tưới cây', 10], ['Tập thể dục', 15], ['Phụ ba mẹ nấu ăn', 20], ['Trông em', 20], ['Đi ngủ đúng giờ', 15]];
  function tasksView(p, redraw) {
    var t = p.tasks, full = t.list.length >= 12, name = h('input', { type: 'text', maxLength: 40, ariaLabel: 'Tên nhiệm vụ', placeholder: 'Ví dụ: Lau bàn ăn' });
    function add(n, m) {
      n = n.trim(); if (!n) return toast('Hãy nhập tên nhiệm vụ');
      if (t.list.some(function (x) { return x.name.toLowerCase() === n.toLowerCase(); })) return toast('Đã có nhiệm vụ này');
      t.list.push({ id: 't' + Date.now().toString(36), name: n, minutes: m, times: 1 }); t.on = true; redraw();
    }
    var ideas = IDEAS.filter(function (i) { return !t.list.some(function (x) { return x.name === i[0]; }); });
    return [tvOld(6, 'Con chưa thấy danh sách nhiệm vụ.'),
      h('div', { className: 'card' }, row('Bật nhiệm vụ đổi giờ', sw('Bật nhiệm vụ đổi giờ', t.on, function (v) { t.on = v; redraw(); })),
        t.on && row('Chỉ xin giờ bằng nhiệm vụ', sw('Chỉ xin giờ bằng nhiệm vụ', t.only, function (v) { t.only = v; redraw(); }), 'Con không còn nút xin thẳng 15, 30, 60 phút')),
      t.list.map(function (x, i) {
        var mins = [5, 10, 15, 20, 30, 45, 60, 90, 120]; if (mins.indexOf(x.minutes) < 0) mins.push(x.minutes);
        return h('div', { className: 'card task' },
          h('input', { type: 'text', className: 'full', value: x.name, maxLength: 40, ariaLabel: 'Tên nhiệm vụ ' + (i + 1), oninput: function () { x.name = this.value; dirty(); } }),
          h('div', { className: 'acts', style: 'margin:0' }, select('Đổi được ' + x.name, x.minutes, mins.sort(function (a, b) { return a - b; }).map(function (m) { return [m, 'Đổi ' + m + ' phút']; }), function (v) { x.minutes = +v; redraw(); }),
            select('Số lần ' + x.name, x.times, [1, 2, 3, 4, 5].map(function (n) { return [n, n + ' lần/ngày']; }), function (v) { x.times = +v; redraw(); })),
          h('button', { className: 'link bad', on: function () { t.list.splice(i, 1); redraw(); } }, 'Xóa'));
      }),
      full ? h('p', { className: 'soft' }, 'Đã đủ 12 nhiệm vụ.') : h('div', { className: 'card' }, h('b', {}, 'Thêm nhiệm vụ'),
        h('form', { className: 'adder', style: 'margin-top:12px', onsubmit: function (e) { e.preventDefault(); add(name.value, 15); } }, name, h('button', { type: 'submit' }, 'Thêm')),
        ideas.length > 0 && [h('p', { className: 'soft', style: 'margin:12px 0 8px' }, 'Hoặc chọn sẵn:'), h('div', { className: 'chips' }, ideas.map(function (i) { return h('button', { on: function () { add(i[0], i[1]); } }, i[0]); }))]),
      h('p', { className: 'soft' }, 'Làm xong, con chọn nhiệm vụ trên tivi. Điện thoại ba mẹ báo để duyệt, duyệt rồi mới cộng giờ. Số lần tính lại mỗi ngày.'),
      saveButton()];
  }

  var sub = '';   // trang con của Giờ xem
  function dayTotal(d) { return !d.windows.length ? 0 : d.limitMin === null ? 1440 : d.limitMin; }
  function rulesView() {
    var p = edit(); if (day === null) day = st.weekday;
    var r = p.days[day], pages = {
      day: [LONG[day], dayView], specials: p.specials && ['Lịch đặc biệt', specialsCard], tasks: p.tasks && ['Nhiệm vụ đổi giờ', tasksView], rest: ['Nghỉ mắt', restView], end: ['Khi hết giờ', endView], alerts: p.alerts && ['Báo cho ba mẹ', alertsView] };
    function redraw() { draft.dirty = true; render(); }
    function go(k) { return function () { sub = k; render(); scrollTo(0, 0); }; }
    if (spec >= 0 && p.specials && p.specials[spec]) return specialView(p, redraw);
    if (sub && pages[sub]) return [backLink(function () { sub = ''; }, 'Giờ xem tivi'), h('h1', {}, pages[sub][0]), pages[sub][1](p, redraw), sub !== 'tasks' && saveButton()];
    var top = Math.max.apply(null, p.days.map(dayTotal).filter(function (m) { return m < 1440; }).concat(60)), live = (p.specials || []).filter(function (x) { return x.on; }), t = p.tasks, a = p.alerts;
    return [
      h('h1', {}, 'Giờ xem tivi'),
      st.special && h('div', { className: 'note' }, 'Hôm nay đang dùng lịch ' + st.special + ', không dùng lịch tuần.'),
      h('div', { className: 'card' },
        h('div', { className: 'week' }, p.days.map(function (d, i) {
          var m = dayTotal(d), free = m === 1440;
          return h('button', { ariaPressed: String(i === day), ariaLabel: LONG[i] + ', ' + ruleText(d), on: function () { day = i; render(); } }, h('span', {}, h('i', { style: 'height:' + (m ? Math.max(8, Math.min(1, m / top) * 100) : 3) + '%' })), DAYS[i], h('b', {}, free ? '∞' : m));
        })),
        h('p', { className: 'soft', style: 'margin:0' }, 'Số phút được xem mỗi ngày'),
        h('div', { className: 'row line' }, h('div', {}, LONG[day] + (day === st.weekday ? ', hôm nay' : ''), h('div', { className: 'soft' }, ruleText(r))), h('button', { on: go('day') }, 'Sửa'))),
      h('div', { className: 'card menu' },
        p.specials && item('cal', 'Lịch đặc biệt', live.length ? live.map(function (x) { return x.name; }).join(', ') : 'Ngày lễ, nghỉ hè, mùa thi', go('specials')),
        t && item('star', 'Nhiệm vụ đổi giờ', t.on && t.list.length ? t.list.length + ' nhiệm vụ, đang bật' : t.list.length ? t.list.length + ' nhiệm vụ, đang tắt' : 'Con làm việc nhà để xin thêm giờ', go('tasks')),
        item('eye', 'Nghỉ mắt', p.breakAfterMin ? 'Nghỉ ' + p.breakMin + ' phút sau ' + p.breakAfterMin + ' phút xem' : 'Đang tắt', go('rest')),
        item('lock', 'Khi hết giờ', (p.warnMin ? 'Báo trước ' + p.warnMin + ' phút, ' : '') + (p.lockAction === 'off' ? 'tắt tivi ngay' : 'khóa rồi tắt tivi'), go('end')),
        a && item('bell', 'Báo cho ba mẹ', [a.end && 'hết giờ', a.stay && 'xem quá giờ', a.total && 'tổng giờ trong ngày'].filter(Boolean).join(', ').replace(/^./, function (c) { return c.toUpperCase(); }) || 'Đang tắt', go('alerts'))),
      fold('week', 'Xem lịch cả tuần', false, p.days.map(function (d, i) { return h('div', { className: 'log' }, h('time', {}, DAYS[i]), h('span', {}, ruleText(d))); })),
      saveButton(), copyToAll()];
  }
  function dayView(p, redraw) {
    var r = p.days[day];
    return [
      h('div', { className: 'days' }, DAYS.map(function (n, i) { return h('button', { ariaPressed: String(i === day), ariaLabel: LONG[i], on: function () { day = i; render(); } }, n); })),
      ruleEditor(r, LONG[day], redraw),
      h('div', { className: 'acts tight' },
        h('button', { on: function () { for (var i = 0; i < 5; i++) p.days[i] = copy(r); redraw(); toast('Đã chép sang Thứ Hai đến Thứ Sáu, nhớ bấm Lưu'); } }, 'Chép sang T2–T6'),
        h('button', { on: function () { for (var i = 0; i < 7; i++) p.days[i] = copy(r); redraw(); toast('Đã chép sang cả tuần, nhớ bấm Lưu'); } }, 'Chép cả tuần'))];
  }
  function restView(p, redraw) {
    return h('div', { className: 'card' },
      row('Bắt nghỉ khi xem liên tục', sw('Nghỉ mắt', p.breakAfterMin > 0, function (v) { p.breakAfterMin = v ? 45 : 0; redraw(); })),
      p.breakAfterMin > 0 && [row('Xem liên tục tối đa (phút)', num(p.breakAfterMin, 5, 600, function (v) { p.breakAfterMin = v; })), row('Nghỉ (phút)', num(p.breakMin, 1, 240, function (v) { p.breakMin = v; }))]);
  }
  function endView(p, redraw) {
    return h('div', { className: 'card' },
      row('Cách khóa', select('Cách khóa', p.lockAction, [['screen', 'Màn hình khóa'], ['off', 'Tắt tivi ngay']], function (v) { p.lockAction = v; redraw(); })),
      p.lockAction === 'screen' && row('Tắt tivi sau', select('Tắt tivi sau', p.graceSec, [[30, '30 giây'], [60, '1 phút'], [120, '2 phút'], [300, '5 phút'], [600, '10 phút']], function (v) { p.graceSec = +v; redraw(); })),
      row('Báo trước', select('Báo trước', p.warnMin, [[0, 'Không báo'], [3, '3 phút'], [5, '5 phút'], [10, '10 phút']], function (v) { p.warnMin = +v; redraw(); }), 'Tivi dừng chương trình khoảng 10 giây để báo'),
      h('p', { className: 'soft', style: 'margin:14px 0 0' }, 'Các mục này dùng khi con hết giờ, ngoài khung giờ hoặc nghỉ mắt. Bấm Khóa ngay thì tivi giữ màn hình khóa đến khi ba mẹ mở, không tự tắt.'));
  }
  function alertsView(p, redraw) {
    return [h('div', { className: 'card' },
      row('Khi con hết giờ xem', sw('Báo khi con hết giờ xem', p.alerts.end, function (v) { p.alerts.end = v; redraw(); }), 'Và khi con mở lại tivi lúc đã hết giờ'),
      row('Tivi vẫn bật quá giờ', select('Tivi vẫn bật quá giờ', p.alerts.stay, [[0, 'Không báo'], [2, '2 phút'], [5, '5 phút'], [10, '10 phút'], [15, '15 phút']], function (v) { p.alerts.stay = +v; redraw(); }), 'Tính từ lúc đáng lẽ tivi đã tắt, báo lại đến khi tivi tắt'),
      row('Tổng giờ xem trong ngày', select('Tổng giờ xem trong ngày', p.alerts.total, totals(p.alerts.total), function (v) { p.alerts.total = +v; redraw(); }), 'Báo khi chạm mức này, kể cả ngày không giới hạn hoặc đã cho thêm giờ')),
    h('p', { className: 'soft' }, 'Mọi điện thoại đã kết nối đều nhận thông báo, chậm nhất khoảng một phút.' + (home && !home.cloudUrl ? ' Ra khỏi nhà chưa nhận được, vì Điều khiển qua Internet trong Cài đặt đang tắt.' : ''))];
  }

  function totals(now) {
    var l = [30, 45, 60, 90, 120, 150, 180, 240, 300]; if (now && l.indexOf(now) < 0) l.push(now);
    return [[0, 'Không báo']].concat(l.sort(function (a, b) { return a - b; }).map(function (m) { return [m, span(m * 60, true)]; }));
  }

  function appsView() {
    var p = edit();
    return [
      h('h1', {}, 'Ứng dụng trên tivi'),
      h('p', { className: 'soft' }, 'Mở app HomeTV Guard trên tivi một lần để cập nhật danh sách này. Truyền hình và HDMI chỉ tính vào tổng giờ, không chặn riêng được.'),
      !st.apps.length ? h('div', { className: 'card' }, 'Chưa có ứng dụng nào.') :
        h('div', { className: 'card' }, st.apps.map(function (a) {
          var r = p.apps[a.id] || { mode: 'allow', limitMin: 30 };
          var used = st.usage.apps[a.id];
          return [row(a.name, select(a.name, r.mode, [['allow', 'Cho phép'], ['limit', 'Giới hạn'], ['block', 'Chặn']], function (v) {
            if (v === 'allow') delete p.apps[a.id]; else p.apps[a.id] = { mode: v, limitMin: r.limitMin }; draft.dirty = true; render();
          }), used ? 'Hôm nay ' + span(used) : ''), r.mode === 'limit' && h('div', { className: 'row', style: 'border:0' }, h('span', { className: 'soft' }, 'Số phút mỗi ngày'), num(r.limitMin, 1, 1440, function (v) { r.limitMin = v; }))];
        })),
      blockCard(p), saveButton()];
  }
  function blockCard(p) {
    if (!p.ytChannels) return null;   // máy trung tâm chưa cập nhật
    function list(key, title, hint, holder) {
      var input = h('input', { type: 'text', placeholder: holder, ariaLabel: title, maxLength: 100, autocapitalize: 'off' });
      function add() { var v = input.value.trim(); if (!v) return; if (p[key].indexOf(v) < 0) p[key].push(v); draft.dirty = true; render(); }
      return h('div', { className: 'card' }, h('b', {}, title), h('p', { className: 'soft' }, hint),
        p[key].length > 0 && h('div', { className: 'chips' }, p[key].map(function (v, i) { return h('button', { ariaLabel: 'Bỏ chặn ' + v, on: function () { p[key].splice(i, 1); draft.dirty = true; render(); } }, v + ' ✕'); })),
        h('form', { className: 'adder', onsubmit: function (e) { e.preventDefault(); add(); } }, input, h('button', { type: 'submit' }, 'Thêm')));
    }
    return [h('h2', {}, 'Chặn trên YouTube'),
      !st.youtubeLinked && h('div', { className: 'note' }, h('p', {}, 'Chưa liên kết với YouTube trên tivi này nên chưa chặn được. App tự liên kết khi con mở YouTube; nếu chờ mãi không được thì liên kết bằng mã.'), h('button', { on: function () { tab = 'settings'; page = 'youtube'; render(); } }, 'Liên kết YouTube')),
      h('p', { className: 'soft' }, 'Con mở video bị chặn thì YouTube sẽ đóng, con có thể xem được vài giây đầu. Không áp dụng khi ba mẹ xem.'),
      list('ytChannels', 'Kênh bị chặn', 'Gõ đúng tên kênh, hoặc bấm Chặn kênh này ở Nhật ký.', 'Tên kênh'),
      list('ytWords', 'Từ khóa bị chặn', 'Tìm trong tên video và tên kênh. Gõ có dấu để chặn đúng từ; gõ không dấu thì khớp mọi dấu.', 'Ví dụ: kinh dị')];
  }

  // ---------- Nhật ký ----------
  // repDays: 0 là hôm nay, -1 là khoảng tự chọn trong cust.
  var cust = null, askRange = false, shown = { videos: 20, events: 40 };
  function ms(d, t) { return new Date(d + 'T' + t).getTime(); }
  function loadReport() {
    var id = tvId, n = repDays, c = cust; if (tab !== 'log' || !id || !st) return;
    var now = new Date(st.now), path = n > 0 ? n : n === 0 ? new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() + '/' + st.now : c.from + '/' + c.to;
    function show(r) { if (id === tvId && n === repDays && c === cust) { rep = r; redraw(false, true); } }
    loadReport.at = Date.now(); loadReport.mark = st.events.length ? st.events[0].at : 0;
    call('GET', tvPath('/report/' + path)).then(show, function (e) { if (/^Không có \//.test(e.message)) show({ old: true }); else if (n < 1 && !rep) show({ error: e.message }); });
  }
  function choose(n) { repDays = n; rep = null; askRange = false; shown = { videos: 20, events: 40 }; render(); loadReport(); }
  function full(t) { var d = new Date(t); return clock(t) + ' ngày ' + d.getDate() + '/' + (d.getMonth() + 1); }
  function rangeCard() {
    var f = rangeCard.f;
    if (!f) { var d = iso(st.now); f = rangeCard.f = { d1: d, t1: '00:00', d2: d, t2: clock(st.now) }; }
    function input(type, key, label) { return h('input', { type: type, value: f[key], ariaLabel: label, max: type === 'date' ? iso(st.now) : '', oninput: function () { f[key] = this.value; } }); }
    return h('div', { className: 'card' },
      h('b', {}, 'Từ'), h('div', { className: 'when' }, input('date', 'd1', 'Từ ngày'), input('time', 't1', 'Từ giờ')),
      h('b', {}, 'Đến'), h('div', { className: 'when' }, input('date', 'd2', 'Đến ngày'), input('time', 't2', 'Đến giờ')),
      h('button', { className: 'main wide', style: 'margin:4px 0 0', on: function () {
        var a = ms(f.d1, f.t1), b = ms(f.d2, f.t2) + 59999;   // tính trọn phút cuối
        if (!a || !b) return toast('Hãy chọn đủ ngày và giờ');
        if (a >= b) return toast('Thời gian bắt đầu phải trước thời gian kết thúc');
        cust = { from: a, to: b }; choose(-1);
      } }, 'Xem khoảng này'));
  }
  function exportCard() {
    if (!rep.from) return null;   // máy trung tâm 2.5
    function button(format, label) { return h('button', { disabled: busy, on: function () {
      toast('Đang tạo tệp…');
      run(call('POST', '/local/export', { tv: tvId, from: rep.from, to: rep.to, format: format }), function () { render(); toast(local.web ? 'Đã tải tệp xuống' : 'Hãy chọn nơi lưu tệp'); }); render();
    } }, label); }
    return h('div', { className: 'card' }, h('b', {}, 'Xuất báo cáo'), h('p', { className: 'soft' }, 'Lưu số liệu của khoảng thời gian đang xem ra tệp.'),
      h('div', { className: 'acts', style: 'margin:0' }, button('xlsx', 'Tệp Excel'), button('pdf', 'Tệp PDF')));
  }
  function reportCard() {
    var seg = h('div', { className: 'acts segs' }, [[0, 'Hôm nay'], [7, '7 ngày'], [30, '30 ngày'], [-1, 'Tự chọn']].map(function (o) {
      return h('button', { ariaPressed: String(askRange ? o[0] < 0 : repDays === o[0]), className: 'seg', on: function () { if (o[0] < 0) { askRange = true; render(); } else choose(o[0]); } }, o[1]); }));
    if (askRange) return [seg, rangeCard()];
    var picked = repDays < 0 && h('div', { className: 'head', style: 'margin-bottom:12px' }, h('span', {}, full(cust.from) + ' đến ' + full(cust.to)), h('button', { className: 'link', on: function () { askRange = true; render(); } }, 'Đổi'));
    if (!rep) return [seg, picked, h('div', { className: 'card' }, 'Đang tải báo cáo…')];
    if (rep.old || rep.error) return [seg, picked, h('div', { className: 'note' }, rep.error || 'Hãy cập nhật HomeTV Guard trên máy trung tâm để xem mục này.')];
    var hours = rep.hours, bars = hours || rep.days, many = bars.length > 7, every = hours ? 3 : Math.ceil(bars.length / 6);
    var max = Math.max.apply(null, bars.map(function (d) { return d.sec; }).concat([3600])), diff = rep.prevSec === null ? null : rep.sec - rep.prevSec;
    function top(title, l, other) { return (l.length > 0 || other >= 60) && h('div', { className: 'card' }, h('b', {}, title), l.map(function (x) { return h('div', { className: 'bar' }, h('span', {}, x.name), h('span', {}, span(x.sec)), h('i', { style: 'width:' + Math.max(1, x.sec / l[0].sec * 100) + '%' })); }),
      other >= 60 && h('div', { className: 'bar' }, h('span', {}, 'Không rõ ứng dụng', h('div', { className: 'soft' }, 'Truyền hình, HDMI, màn hình chính hoặc ứng dụng không có trong danh sách')), h('span', {}, span(other)))); }
    return [seg, picked,
      rep.detailSince && h('div', { className: 'note' }, 'Giờ xem chi tiết chỉ có từ ' + full(rep.detailSince) + '. Trước đó app chỉ lưu tổng theo ngày, nên số dưới đây có thể thiếu.'),
      h('div', { className: 'card' },
      row('Tổng thời gian xem', h('b', {}, span(rep.sec)), diff === null ? '' : Math.abs(diff) < 60 ? 'Bằng ' + repDays + ' ngày trước đó' : (diff > 0 ? 'Nhiều hơn ' : 'Ít hơn ') + span(Math.abs(diff)) + ' so với ' + repDays + ' ngày trước đó'),
      rep.days.length > 1 && !hours && row('Trung bình mỗi ngày', h('b', {}, span(rep.sec / rep.days.length))),
      h('div', { className: 'soft', style: 'margin-top:12px' }, hours ? 'Phút xem mỗi giờ' : 'Phút xem mỗi ngày'),
      h('div', { className: 'chart' + (many ? ' many' : '') }, bars.map(function (d, i) {
        var t = new Date(hours ? d.at : d.date + 'T12:00'), m = Math.floor(d.sec / 60), date = t.getDate() + '/' + (t.getMonth() + 1), name = hours ? t.getHours() + 'h' : date;
        var tick = hours ? t.getHours() % every === 0 : (bars.length - 1 - i) % every === 0;
        return h('div', { title: name + ': ' + m + ' phút' }, !many && h('b', {}, String(m)), h('i', { style: 'height:' + (d.sec / max * 90) + 'px' }), many ? h('span', {}, tick ? name : '\u00a0') : hours ? name : DAYS[(t.getDay() + 6) % 7]);
      }))), top('Ứng dụng xem nhiều', rep.apps, rep.otherSec), top('Kênh YouTube xem nhiều', rep.channels), exportCard()];
  }

  function logView() {
    var age = Date.now() - (loadReport.at || 0), newest = st.events.length ? st.events[0].at : 0;
    if (!askRange && (!rep && age > 3000 || age > 60000 || rep && repDays >= 0 && newest !== loadReport.mark && age > 3000)) setTimeout(loadReport, 0);
    var last = '', kinds = [['', 'Tất cả'], ['config', 'Ba mẹ thay đổi'], ['request', 'Con xin thêm giờ'], ['remind', 'Lời nhắc'], ['board', 'Bảng thông tin'], ['lock', 'Tivi bị khóa'], ['over', 'Xem quá giờ'], ['app', 'Ứng dụng và YouTube'], ['tv', 'Bật và tắt tivi']];
    // Máy trung tâm 2.5 chưa gửi danh sách theo khoảng thời gian.
    var ready = rep && !rep.error && !(rep.old && repDays < 1), videos = ready ? rep.videos || st.videos : [];
    var events = (ready ? rep.events || st.events : []).filter(function (e) { return !logKind || e.kind === logKind; });
    function more(key, l) { return l.length > shown[key] && h('button', { className: 'link', on: function () { shown[key] += 40; render(); } }, 'Xem thêm ' + (l.length - shown[key]) + ' mục'); }
    return [
      h('h1', {}, 'Nhật ký'),
      reportCard(),
      ready && !askRange && [videos.length > 0 && fold('videos', 'Video YouTube đã xem (' + videos.length + ')', true, videos.slice(0, shown.videos).map(function (v) {
        var d = new Date(v.at); return videoRow(v.video, clock(v.at) + ' ' + d.getDate() + '/' + (d.getMonth() + 1) + ', xem ' + (v.sec < 60 ? v.sec + ' giây' : span(v.sec)));
      }), more('videos', videos)),
      h('div', { className: 'head', style: 'margin:20px 0 8px' }, h('b', {}, 'Hoạt động'), select('Lọc hoạt động', logKind, kinds, function (v) { logKind = v; document.activeElement.blur(); render(); })),
      h('div', { className: 'card' }, !events.length ? 'Không có hoạt động nào trong khoảng này.' : events.slice(0, shown.events).map(function (e) {
        var d = new Date(e.at), label = d.toDateString() === new Date(st.now).toDateString() ? 'Hôm nay' : LONG[(d.getDay() + 6) % 7] + ' ' + d.getDate() + '/' + (d.getMonth() + 1);
        var head = label !== last && h('h2', { style: 'margin-top:12px' }, label); last = label;
        return [head, h('div', { className: 'log' }, h('time', {}, clock(e.at)), h('span', {}, e.text))];
      }), more('events', events))]];
  }

  // ---------- Cài đặt ----------
  function pair(ip) { toast('Nhìn lên tivi và chọn Cho phép'); run(call('POST', '/api/pair', { ip: ip }), function (r) { tvs = null; adding = false; tvId = ''; pick(r.id); toast('Đã ghép nối tivi'); }); render(); }
  function tvPicker() {
    var ip = h('input', { type: 'text', inputMode: 'decimal', className: 'full', placeholder: '192.168.1.30' });
    return h('div', { className: 'card' },
      h('button', { className: 'main wide', disabled: busy, on: function () { run(call('POST', '/api/discover'), function (l) { tvs = l; render(); }); render(); } }, busy ? 'Đang chờ…' : 'Tìm tivi'),
      tvs && !tvs.length && h('p', {}, 'Không thấy tivi. Hãy bật tivi, kiểm tra Wi‑Fi hoặc nhập địa chỉ IP bên dưới.'),
      (tvs || []).map(function (t) { return row(t.name || t.model, h('button', { disabled: busy, on: function () { pair(t.ip); } }, 'Ghép nối'), t.model + ', ' + t.ip); }),
      field('Hoặc nhập IP của tivi', ip), h('button', { className: 'wide', disabled: busy, on: function () { pair(ip.value.trim()); } }, 'Ghép nối theo IP'));
  }

  function setGuard(on) {
    var hub = local.role === 'hub';
    if (!on && !confirm(hub ? 'Tắt canh giờ xem tivi? Tivi sẽ không còn giới hạn hay tự khóa, và các điện thoại khác không điều khiển được, cho đến khi bật lại.' : 'Tắt báo tin? Máy này sẽ không báo khi con xin thêm giờ, xem quá giờ hoặc máy trung tâm ngừng chạy. Bạn vẫn mở app để điều khiển được.')) return render();
    run(call('POST', '/local/guard', { on: on }), function (l) { local = l; render(); toast(hub ? on ? 'Đã bật canh giờ' : 'Đã tắt canh giờ' : on ? 'Đã bật báo tin' : 'Đã tắt báo tin'); refresh(); });
  }
  function guardCard() {
    var hub = local.role === 'hub', name = hub ? 'Máy này canh giờ xem tivi' : 'Báo tin từ nhà', on = local.guard !== false;
    return h('div', { className: 'card' }, row(name, sw(name, on, setGuard), on ? hub ? 'Chạy nền để đếm giờ và khóa mọi tivi' : 'Báo khi con xin thêm giờ, xem quá giờ hoặc máy trung tâm ngừng chạy' : hub ? 'Đang tắt, không tivi nào bị giới hạn' : 'Đang tắt, chỉ xem được khi mở app'));
  }
  function permitCard() {
    var pf = local.platform || {}, hub = local.role === 'hub';
    return (pf.battery === false || pf.notifications === false) && h('div', { className: 'card' },
      pf.battery === false && row('Chạy nền liên tục', h('button', { on: function () { command('battery'); } }, 'Cho phép'), hub ? 'Không cho phép thì Android có thể dừng việc canh giờ' : 'Không cho phép thì thông báo có thể đến trễ'),
      pf.notifications === false && row('Thông báo', h('button', { on: function () { command('notifications'); } }, 'Cho phép'), 'Để biết khi con xin thêm giờ, xem quá giờ hoặc máy trung tâm ngừng chạy'));
  }
  function notifyPage() {
    var pf = local.platform || {}, hub = local.role === 'hub';
    return [permitCard(), home && home.tvs.length > 0 && testCard(),
      local.guard !== false && pf.notifications !== false && h('div', { className: 'card' }, row('Thông báo thường trực', h('button', { on: function () { command('status-notice'); } }, pf.statusNotice === false ? 'Hiện lại' : 'Ẩn đi'),
        pf.statusNotice === false ? 'Đang ẩn, app vẫn ' + (hub ? 'canh giờ' : 'báo tin') : 'Bấm Ẩn đi rồi tắt mục Đang canh giờ. App vẫn ' + (hub ? 'canh giờ' : 'báo tin') + ' như thường')),
      h('p', { className: 'soft' }, 'Chọn lúc nào cần báo ở Giờ xem, mục Báo cho ba mẹ.')];
  }
  /** Lệnh do máy trung tâm thực hiện, nên máy đó còn bản cũ thì sửa lỗi ở máy này chưa có tác dụng. */
  function oldHub() {
    var mine = (local.platform || {}).versionName, b = home && home.hub, v = b && b.version || '0';
    if (local.role !== 'remote' || local.web || !mine || !b) return '';
    function n(x) { return x.split('.').reduce(function (a, y) { return a * 1000 + (+y || 0); }, 0); }
    return n(v) < n(mine) ? 'Máy trung tâm đang dùng bản cũ' + (b.version ? ' ' + v : '') + ', máy này dùng ' + mine + '. Hãy mở app trên máy trung tâm và cập nhật.' : '';
  }
  /** Những chỗ cần ba mẹ xử lý, mỗi chỗ một dòng dẫn thẳng tới nơi sửa. */
  function health(pages) {
    var pf = local.platform || {}, hub = local.role === 'hub', b = home && home.hub, bad = [];
    function add(title, note, k) { bad.push([title, note, pages[k] && k]); }
    if (lost) add('Chưa liên lạc được máy trung tâm', lost, 'phone');
    if (local.guard === false) add(hub ? 'Việc canh giờ đang tắt' : 'Máy này đang tắt báo tin', hub ? 'Tivi không bị giới hạn' : 'Sẽ không báo khi con xin thêm giờ', 'advanced');
    if (oldHub()) add('Máy trung tâm đang dùng bản cũ', 'Hãy cập nhật app trên máy đó');
    if (hub ? false : st && st.watching === false) add('Việc canh giờ đang tắt trên máy trung tâm', 'Tivi không bị giới hạn');
    if (pf.notifications === false) add('Chưa cho phép thông báo', 'Máy này sẽ không báo tin', 'notify');
    if (pf.battery === false) add('Chưa cho phép chạy nền', hub ? 'Android có thể dừng việc canh giờ' : 'Thông báo có thể đến trễ', 'notify');
    if (b && !b.charging && b.battery <= 20) add('Máy trung tâm còn ' + b.battery + '% pin', 'Hãy cắm sạc');
    if (home && home.cloudUrl && !home.cloudOnline) add('Chưa kết nối được Internet', 'Ra khỏi nhà sẽ không điều khiển được', 'cloud');
    if (home && home.portal && home.portal.state === 'rules') add('Trang soạn bảng cần dán lại Quy tắc', '', 'portal');
    if (st && st.tvAppVersion < TV_NEWEST) add(st.tvAppVersion ? 'App trên ' + st.name + ' là bản cũ' : 'Chưa thấy app trên ' + st.name, 'Cần bản ' + TV_FILE, 'tv');
    if (bad.length) return h('div', { className: 'card menu warn' }, bad.map(function (x) { return x[2] ? item('warn', x[0], x[1], function () { page = x[2]; render(); scrollTo(0, 0); }) : h('div', { className: 'line' }, icon('warn'), h('span', {}, x[0], h('small', {}, x[1]))); }));
    return home && h('div', { className: 'ok' }, icon('shield'), h('div', {}, h('b', {}, 'Mọi thứ hoạt động tốt'), h('small', {}, [b && 'Máy trung tâm còn ' + b.battery + '% pin' + (b.charging ? ', đang sạc' : ''), home.cloudUrl ? 'Internet đã kết nối' : ''].filter(Boolean).join('. '))));
  }
  function advancedPage() { return [guardCard(), h('button', { className: 'link', on: function () { local.reset = true; scanned = null; render(); } }, 'Đổi vai trò của điện thoại này')]; }
  function sendTest() { run(call('POST', '/api/test', {}), function (r) { home = r; render(); toast('Đã gửi thông báo thử'); }); }
  function testCard() {
    var t = home.test, got = t && t.got || [];
    return h('div', { className: 'card' }, row('Thử thông báo', h('button', { disabled: busy, on: sendTest }, 'Gửi thử'), 'Gửi tới mọi điện thoại của ba mẹ. Nên tắt màn hình các máy đó rồi chờ hai phút'),
      t && !got.length && h('p', { className: 'soft' }, 'Gửi lúc ' + clock(t.id) + '. Chưa có điện thoại nào khác nhận được.' + (home.cloudUrl ? '' : ' Máy ở ngoài nhà cần bật Điều khiển qua Internet.')),
      got.map(function (g) { return row(g.name, h('b', {}, g.ok ? 'Đã nhận' : 'Đang tắt thông báo'), 'Lúc ' + clock(g.at)); }));
  }
  function settingsView() {
    var pf = local.platform || {}, hub = local.role === 'hub';
    var pages = {
      tv: ['Tivi', st ? st.name : 'Chưa có tivi', tvPage], youtube: st && ['YouTube', st.youtubeLinked ? 'Đã liên kết' : 'Chưa liên kết', youtubeCard],
      look: st && st.look && ['Màn hình trên tivi', 'Đổi chữ và ảnh con nhìn thấy', lookPage],
      cloud: home && ['Điều khiển qua Internet', !home.cloudUrl ? 'Đang tắt' : home.cloudOnline ? 'Đang hoạt động' : 'Đang kết nối…', cloudCard],
      portal: home && home.portal && ['Trang soạn bảng', !home.portal.ready ? 'Soạn bảng hiện trên tivi từ trình duyệt' : home.portal.state === 'ok' ? home.portal.boards.length + ' bảng' : home.portal.state === 'rules' ? 'Cần dán lại Quy tắc' : 'Đang kết nối…', portalPage],
      connect: hub && ['Kết nối điện thoại khác', 'Mã QR và mã kết nối', connectPage],
      phone: ['Điện thoại này', (hub ? 'Máy trung tâm' : 'Điều khiển từ xa') + (local.name ? ', ' + local.name : ''), phonePage],
      backup: ['Sao lưu và khôi phục', 'Giữ lại luật và nhật ký khi đổi máy', backupPage],
      update: ['Cập nhật và liên hệ', update && update.newer ? 'Có phiên bản ' + update.versionName : 'Phiên bản ' + (pf.versionName || ''), function () { return [updateCard(), aboutCard()]; }],
      notify: ['Thông báo', pf.notifications === false ? 'Chưa cho phép' : 'Gửi thử, ẩn thông báo thường trực', notifyPage],
      advanced: ['Nâng cao', hub ? 'Tắt hẳn việc canh giờ, đổi vai trò máy' : 'Tắt báo tin, đổi vai trò máy', advancedPage]
    };
    // Trình duyệt trên máy tính: bỏ những mục của riêng điện thoại hoặc quyết định đường truyền.
    if (local.web) pages = { tv: pages.tv, youtube: pages.youtube, look: pages.look, phone: ['Tên trong nhật ký', local.name || 'Máy tính', nameCard] };
    if (page && pages[page]) return [backLink(function () { page = ''; adding = false; report = null; }, 'Cài đặt'), h('h1', {}, pages[page][0]), pages[page][2]()];
    var groups = [['Tivi', ['tv', 'youtube', 'look', 'portal']], ['Gia đình', ['connect', 'notify', 'cloud']], [local.web ? 'Trang này' : 'Ứng dụng', ['phone', 'backup', 'update', 'advanced']]];
    var icons = { tv: 'tv', youtube: 'video', look: 'text', portal: 'board', connect: 'phones', notify: 'bell', cloud: 'globe', phone: 'phone', backup: 'save', update: 'update', advanced: 'tools' };
    return [
      h('h1', {}, 'Cài đặt'), health(pages),
      groups.map(function (g) {
        var l = g[1].filter(function (k) { return pages[k]; });
        return l.length > 0 && [h('h2', {}, g[0]), h('div', { className: 'card menu' }, l.map(function (k) { return item(icons[k], pages[k][0], pages[k][1], function () { page = k; render(); scrollTo(0, 0); }); }))];
      })];
  }
  function tvPage() {
    return [tvOld(TV_NEWEST, ''), st && h('div', { className: 'card' }, row(st.name, h('button', { on: rename }, 'Đổi tên'), st.tv.model + ', ' + st.tv.ip),
        h('button', { className: 'wide', disabled: busy, on: function () { run(call('POST', tvPath('/diagnose')), function (r) { report = r; render(); }); } }, 'Kiểm tra kết nối tivi'),
        report && diag(),
        h('button', { className: 'link bad', on: function () { if (confirm('Xóa ' + st.name + ' khỏi app? Luật và nhật ký của tivi này sẽ mất.')) run(call('POST', '/api/remove', { id: tvId }), function (r) { home = r; pick(r.tvs.length ? r.tvs[0].id : ''); }); } }, 'Xóa tivi này')),
      home && (adding ? tvPicker() : h('button', { className: 'wide', on: function () { adding = true; render(); } }, 'Thêm tivi hoặc ghép nối lại'))];
  }
  // ---------- Chữ và ảnh trên tivi ----------
  var LOOK = [['lock', 'Màn hình khóa', [['limit', 'Khi hết số phút', 'Hôm nay mình xem đủ rồi'], ['window', 'Khi ngoài khung giờ', 'Chưa đến giờ xem tivi'], ['manual', 'Khi bố mẹ khóa', 'Bố mẹ đã khóa tivi'],
      ['break', 'Khi nghỉ mắt', 'Nghỉ mắt một chút nhé'], ['breakSub', 'Lời nhắc khi nghỉ mắt', 'Đứng dậy, uống nước và nhìn ra xa.'], ['extra', 'Lời nhắn thêm trên màn hình khóa', '']]],
    ['home', 'Màn hình còn giờ', [['lead', 'Dòng trên số phút', 'Con còn được xem'], ['free', 'Khi không giới hạn', 'Xem tivi vui vẻ nhé'], ['warn', 'Khi sắp hết giờ', 'Con chuẩn bị dừng nhé.'], ['app', 'Khi mở nội dung bị chặn', 'Con chọn ứng dụng khác nhé.']]]];
  var lookDraft = null, pictures = {}, slot = '';
  function picture(s) {   // ảnh đang dùng, tải một lần cho mỗi phiên bản
    var v = st.look.images[s], key = tvId + s + v; if (!v) return '';
    if (pictures[key] === undefined) { pictures[key] = ''; call('GET', tvPath('/image/' + s)).then(function (o) { pictures[key] = 'data:image/jpeg;base64,' + o.data; if (page === 'look' || page === 'remind') document.querySelectorAll('[data-slot=' + s + ']').forEach(function (e) { paintPicture(e, pictures[key]); }); }, function () { delete pictures[key]; }); }
    return pictures[key];
  }
  function paintPicture(e, src) { e.style.backgroundImage = src ? 'linear-gradient(rgba(8,16,30,.5), rgba(8,16,30,.5)), url(' + src + ')' : ''; }
  function sendPicture(s, data, msg) { toast(data ? 'Đang gửi ảnh…' : 'Đang bỏ ảnh…'); run(call('PUT', tvPath('/image'), { slot: s, data: data }), function (r) { st = r; render(); toast(msg); }); render(); }
  window.__picture = function (data) {
    if (!slot || !st || !local.unlocked) return;
    var back = PHOTOS.indexOf(slot) >= 0; if (back) { note.bg = slot; localStorage.setItem('noteBg', slot); }
    sendPicture(slot, data, back ? 'Đã thêm ảnh nền' : 'Đã đổi ảnh trên tivi');
  };
  // App trên tivi chỉ báo phiên bản khi đang mở, nên mở nó lên rồi chờ vài lượt hỏi (3 giây một lượt).
  var tvCheck = '';
  function checkTvApp() {
    run(call('POST', tvPath('/action'), { type: 'preview', slot: 'lock' }), function (s) {
      st = s; tvCheck = 'wait'; render(); var id = tvId, n = 0;
      (function again() {
        setTimeout(function () {
          if (id !== tvId) { tvCheck = ''; return; }
          var now = st && st.tvAppVersion >= 2;
          if (now) { tvCheck = ''; if (page === 'look') render(); toast('Tivi đã có app bản mới'); }
          else if (++n < 9) { refresh(); again(); }
          else { tvCheck = 'old'; if (page === 'look') render(); }
        }, 2000);
      })();
    });
  }
  function lookPage() {
    if (!lookDraft || lookDraft.tv !== tvId) lookDraft = { tv: tvId, t: copy(st.look.texts) };
    var t = lookDraft.t;
    function preview(s) {
      var lock = s === 'lock', big = h('b', {}), small = h('span', {}), e = h('div', { className: 'tvshot ' + s, 'data-slot': s }, !lock && small, big, lock && small);
      e.show = function () { big.textContent = lock ? t.limit || 'Hôm nay mình xem đủ rồi' : '45 phút'; small.textContent = lock ? t.extra || '' : t.lead || 'Con còn được xem'; };
      e.show(); paintPicture(e, picture(s)); return e;
    }
    return [
      st.tvAppVersion < 2 && h('div', { className: 'note' }, h('b', {}, tvCheck === 'old' ? 'App vừa mở trên tivi vẫn là bản cũ. ' : 'Chưa nhận được app bản mới từ tivi. '),
        h('p', {}, tvCheck === 'old' ? 'Hãy rút điện tivi 30 giây rồi cắm lại và kiểm tra lần nữa. Nếu vẫn vậy, xóa app HomeTV Guard (hoặc Giờ TV) trên tivi rồi cài lại tệp ' + TV_FILE + '.'
          : 'Đã cài tệp ' + TV_FILE + '? Bật tivi rồi bấm nút dưới đây. App phải được mở một lần thì điện thoại mới nhận ra. Chữ và ảnh đã chọn vẫn được lưu.'),
        h('button', { className: 'main', disabled: busy || !st.tvOn || tvCheck === 'wait', on: checkTvApp }, !st.tvOn ? 'Hãy bật tivi trước' : tvCheck === 'wait' ? 'Đang chờ tivi trả lời…' : 'Mở app trên tivi để kiểm tra')),
      LOOK.map(function (g) {
        var s = g[0], shot = preview(s);
        return [h('h2', {}, g[1]), h('div', { className: 'card' }, shot,
          h('div', { className: 'acts', style: 'margin:12px 0' }, h('button', { disabled: busy, on: function () { slot = s; command('image'); } }, st.look.images[s] ? 'Đổi ảnh khác' : 'Chọn ảnh'),
            st.look.images[s] ? h('button', { className: 'bad', disabled: busy, on: function () { sendPicture(s, '', 'Đã về hình mặc định'); } }, 'Bỏ ảnh') : h('button', { disabled: busy || !st.tvOn, on: function () { if (st.tvAppVersion < 2) checkTvApp(); else act({ type: 'preview', slot: s }, 'Đang hiện trên tivi trong 20 giây'); } }, 'Xem trên tivi')),
          st.look.images[s] && h('button', { className: 'wide', disabled: busy || !st.tvOn, on: function () { if (st.tvAppVersion < 2) checkTvApp(); else act({ type: 'preview', slot: s }, 'Đang hiện trên tivi trong 20 giây'); } }, 'Xem trên tivi'),
          g[2].map(function (f) { return field(f[1], h('input', { type: 'text', className: 'full', maxLength: 80, value: t[f[0]] || '', placeholder: f[2] || 'Ví dụ: Con nhớ làm bài tập nhé', oninput: function () { t[f[0]] = this.value; shot.show(); } })); }))];
      }),
      h('p', { className: 'soft' }, 'Để trống thì dùng câu mặc định in mờ. Nên chọn ảnh nằm ngang; app tự làm tối ảnh để chữ dễ đọc.'),
      h('button', { className: 'main wide', disabled: busy, on: function () { run(call('PUT', tvPath('/look'), { texts: t }), function (r) { st = r; lookDraft = null; render(); toast('Đã lưu chữ trên tivi'); }); } }, 'Lưu chữ')];
  }
  function connectPage() {
    var box = h('div', { className: 'qr' });
    function draw(q) { box.innerHTML = '<svg viewBox="0 0 ' + q.size + ' ' + q.size + '" role="img" aria-label="Mã QR kết nối"><rect width="100%" height="100%" fill="#fff"/><path d="' + q.path + '" fill="#000"/></svg>'; }
    call('POST', '/local/qr').then(draw, function (e) { box.textContent = e.message; });
    return h('div', { className: 'card' }, h('p', {}, 'Cài app này trên điện thoại kia, chọn Kết nối tới máy trung tâm rồi quét mã:'), box,
      !home || !home.cloudUrl ? h('p', { className: 'soft' }, 'Nên bật Điều khiển qua Internet trước, để điện thoại kia dùng được ngay cả khi ở ngoài.') : null,
      h('p', { className: 'soft' }, 'Ai có mã này đều điều khiển được tivi. Đừng chụp gửi cho người khác.'),
      fold('manual', 'Nhập bằng tay', false, h('div', {}, 'Địa chỉ'), h('p', { className: 'key' }, (local.hubIps || []).join('  ') || 'Chưa có Wi‑Fi'), h('div', {}, 'Mã kết nối'), h('p', { className: 'key' }, local.hubKey || '')));
  }
  function nameCard() {
    var name = h('input', { type: 'text', className: 'full', value: local.name || '', maxLength: 20, placeholder: 'Bố, Mẹ, Ông, Bà…' });
    return h('div', { className: 'card' }, field('Tên người dùng máy này', name), h('p', { className: 'soft' }, 'Nhật ký sẽ ghi rõ ai đã cho thêm giờ hoặc khóa tivi.'),
      h('button', { className: 'wide', on: function () { run(call('POST', '/local/name', { name: name.value }), function (l) { local = l; render(); toast('Đã lưu tên'); }); } }, 'Lưu tên'));
  }
  function phonePage() {
    var pf = local.platform || {}, pin = h('input', { type: 'password', inputMode: 'numeric', autocomplete: 'off', className: 'full', maxLength: 8 }), again = h('input', { type: 'password', inputMode: 'numeric', autocomplete: 'off', className: 'full', maxLength: 8 });
    return [
      nameCard(),
      (pf.biometric || local.biometric) && h('div', { className: 'card' }, row('Mở bằng vân tay hoặc khuôn mặt', sw('Mở bằng vân tay hoặc khuôn mặt', local.biometric, function (v) { run(call('POST', '/local/biometric', { on: v }), function (l) { local = l; render(); }); }), 'Đừng bật nếu vân tay của con có trong máy này')),
      h('div', { className: 'card' }, field('PIN mới (4 đến 8 chữ số)', pin), field('Nhập lại PIN mới', again), h('button', { className: 'wide', on: function () {
        if (pin.value !== again.value) return toast('Hai lần nhập PIN không giống nhau');
        run(call('POST', '/local/pin', { pin: pin.value }), function () { pin.value = again.value = ''; toast('Đã đổi PIN'); });
      } }, 'Đổi PIN')),
      local.role === 'remote' && h('div', { className: 'card' }, row('Máy trung tâm', local.remoteHost, local.via === 'cloud' ? 'Đang kết nối qua Internet' : 'Đang kết nối qua Wi‑Fi')),
      buzzCard('Rung khi bấm phím Remote')];
  }
  function backupPage() {
    function pass() { return h('input', { type: 'password', autocomplete: 'off', className: 'full' }); }
    var a = pass(), b = pass(), c = pass();
    return [
      h('div', { className: 'card' }, h('b', {}, 'Sao lưu'), h('p', { className: 'soft' }, 'Gồm mọi tivi, luật, nhật ký và mã kết nối. Tệp được khóa bằng mật khẩu; quên mật khẩu thì không mở lại được. Nên cất trên Google Drive hoặc máy khác.'),
        field('Mật khẩu sao lưu (ít nhất 6 ký tự)', a), field('Nhập lại mật khẩu', b),
        h('button', { className: 'main wide', disabled: busy, on: function () {
          if (a.value !== b.value) return toast('Hai lần nhập mật khẩu không giống nhau');
          run(call('POST', '/local/backup', { password: a.value }), function () { a.value = b.value = ''; toast('Hãy chọn nơi lưu tệp'); });
        } }, 'Tạo tệp sao lưu')),
      h('div', { className: 'card' }, h('b', {}, 'Khôi phục'), local.role !== 'hub' ? h('p', { className: 'soft' }, 'Làm trên máy trung tâm mới: chọn vai trò máy trung tâm rồi mở lại mục này.') : [
        h('p', { className: 'soft' }, 'Thay toàn bộ tivi, luật và nhật ký trên máy này bằng dữ liệu trong tệp. Máy trung tâm cũ phải ngừng dùng.'),
        !local.picked ? h('button', { className: 'wide', on: function () { command('pick').then(function () { if (!window.Native) boot(); }); } }, 'Chọn tệp sao lưu') : [
          field('Mật khẩu của tệp', c),
          h('button', { className: 'main wide', disabled: busy, on: function () { if (confirm('Dữ liệu hiện có trên máy này sẽ bị thay thế. Tiếp tục?')) run(call('POST', '/local/restore', { password: c.value }), function () { local.picked = false; st = home = draft = null; page = ''; tab = 'home'; render(); boot(); toast('Đã khôi phục xong'); }); } }, 'Khôi phục'),
          h('button', { className: 'link', on: function () { run(call('POST', '/local/unpick'), function (l) { local = l; render(); }); } }, 'Bỏ tệp này')]])];
  }
  function updateCard() {
    var pf = local.platform || {}, token = h('input', { type: 'password', autocomplete: 'off', className: 'full', placeholder: 'github_pat_…' });
    // Một nút: kiểm tra, có bản mới thì tải và cài luôn.
    function check() { run(call('POST', '/local/update/check'), function (u) { update = u; render(); if (u.newer) installUpdate(); else toast('Đang dùng bản mới nhất'); }); render(); }
    function save(v) { run(call('POST', '/local/update/token', { token: v }), function (u) { local.hasUpdateToken = u.hasToken; update = u.hasToken ? u : null; render(); toast(v ? 'Đã lưu mã truy cập' : 'Đã xóa mã truy cập'); }); }
    var tokenForm = [field('Mã truy cập GitHub', token), h('button', { className: 'wide', disabled: busy, on: function () { if (token.value.trim()) save(token.value.trim()); } }, 'Lưu mã')];
    return h('div', { className: 'card' },
      row('Phiên bản hiện tại', h('b', {}, pf.versionName || '')),
      local.hasUpdateToken ? [
        update && update.newer && row('Phiên bản mới', h('b', {}, update.versionName), update.notes),
        h('button', { className: 'main wide', disabled: busy, on: check }, busy ? 'Đang xử lý…' : 'Cập nhật phần mềm'),
        h('details', {}, h('summary', {}, 'Đổi mã truy cập'), tokenForm, h('button', { className: 'link bad', on: function () { save(''); } }, 'Xóa mã'))
      ] : [h('p', { className: 'soft' }, 'Bản mới nằm trong repo riêng tư, nên cần nhập mã truy cập GitHub một lần trên mỗi điện thoại. Cách tạo mã có trong tệp hướng dẫn.'), tokenForm]);
  }
  function aboutCard() {
    var pf = local.platform || {};
    return h('div', { className: 'card' },
        row('HomeTV Guard', 'Phiên bản ' + (pf.versionName || '')),
        (window.DEV || []).map(function (x) { return row(x[0], x[1]); }));
  }
  function rename() {
    var n = prompt('Tên tivi', st.name); if (n !== null) act({ type: 'rename', name: n }, 'Đã đổi tên');
  }
  function youtubeCard() {
    var code = h('input', { type: 'text', inputMode: 'numeric', className: 'full', placeholder: '123 456 789 012', autocomplete: 'off' });
    return h('div', { className: 'card' }, h('b', {}, 'Xem con đang xem video YouTube nào'),
      h('p', { className: 'soft' }, st.youtubeLinked ? 'Đã liên kết với YouTube trên tivi này. Chỉ nhập mã mới khi không còn thấy tên video.' : 'App tự liên kết khi con mở YouTube. Nếu vài phút vẫn không thấy tên video: trên tivi mở YouTube, vào Cài đặt, chọn Liên kết bằng mã TV rồi nhập mã 12 số vào đây.'),
      field('Mã TV', code), h('button', { className: 'wide', on: function () { run(call('POST', tvPath('/youtube'), { code: code.value }), function (s) { st = s; render(); toast('Đã liên kết YouTube'); }); } }, 'Liên kết'));
  }
  function cloudCard() {
    var url = h('input', { type: 'text', inputMode: 'url', autocapitalize: 'off', className: 'full', value: home.cloudUrl, placeholder: 'https://….firebasedatabase.app' });
    function save(v) { run(call('PUT', '/api/cloud', { url: v }), function (r) { home = r; render(); toast(v ? 'Đã bật điều khiển qua Internet' : 'Đã tắt điều khiển qua Internet'); }); }
    return h('div', { className: 'card' },
      home.cloudUrl ? row('Trạng thái', h('b', {}, home.cloudOnline ? 'Đang hoạt động' : 'Đang kết nối…')) : h('p', { className: 'soft' }, 'Cần một cơ sở dữ liệu Firebase miễn phí của gia đình. Cách tạo có trong tệp hướng dẫn. Nội dung được mã hóa, Google không đọc được.'),
      field('Địa chỉ Firebase', url),
      h('button', { className: 'main wide', disabled: busy, on: function () { save(url.value.trim()); } }, home.cloudUrl ? 'Lưu địa chỉ' : 'Bật'),
      home.cloudUrl && h('button', { className: 'link bad', on: function () { save(''); } }, 'Tắt điều khiển qua Internet'));
  }
  function copyText(t, done) {
    var a = h('textarea', { value: t, style: 'position:fixed;opacity:0' }), ok = false; document.body.append(a); a.select();
    try { ok = document.execCommand('copy'); } catch (e) { } a.remove(); toast(ok ? done : 'Không chép được, hãy giữ tay vào đoạn chữ để chép');
  }
  function portalPage() {
    var p = home.portal, on = p.ready;
    if (!home.cloudUrl) return h('div', { className: 'card' }, h('p', {}, 'Trang này dùng chung Firebase với Điều khiển qua Internet. Hãy bật mục đó trước.'), h('button', { className: 'main wide', on: function () { page = 'cloud'; render(); } }, 'Mở Điều khiển qua Internet'));
    var cfg = h('textarea', { rows: 5, className: 'full', placeholder: 'const firebaseConfig = {\n  apiKey: "…",\n  authDomain: "…",', spellcheck: false }), emails = h('textarea', { rows: 2, className: 'full', placeholder: 'me@gmail.com, ba@gmail.com', autocapitalize: 'off', spellcheck: false, value: (p.emails || []).join(', ') });
    function send(o, msg) { run(call('PUT', '/api/portal', o), function (r) { home = r; render(); toast(msg); }); }
    function save() { send({ config: cfg.value, emails: emails.value }, 'Đã lưu. Hãy chép Quy tắc rồi dán vào Firebase.'); }
    function go(how) { run(call('POST', '/local/portal', { do: how })); }
    var qr = h('div', { className: 'qr' });
    if (on && folds.portalqr) call('POST', '/local/portal').then(function (q) { qr.innerHTML = '<svg viewBox="0 0 ' + q.size + ' ' + q.size + '" role="img" aria-label="Mã QR mở trang soạn bảng"><rect width="100%" height="100%" fill="#fff"/><path d="' + q.path + '" fill="#000"/></svg>'; }, function (e) { qr.textContent = e.message; });
    var signIn = h('ol', { className: 'steps' }, h('li', {}, 'Mở console.firebase.google.com, chọn dự án của gia đình.'), h('li', {}, 'Vào Authentication, bấm Get started, chọn Google, bật Enable rồi Save.'), h('li', {}, 'Vẫn trong Authentication, mở Settings, Authorized domains, bấm Add domain và nhập tducvywork-bit.github.io'), h('li', {}, 'Bấm bánh răng, Project settings. Ở Your apps, chọn biểu tượng </> để thêm ứng dụng web, đặt tên tùy ý. Chép đoạn firebaseConfig.'));
    var form = [field('Đoạn firebaseConfig', cfg), field('Email Google được phép vào', emails)];
    if (!on) return [h('div', { className: 'card' }, h('p', {}, 'Ba mẹ soạn lời nhắc, lịch học, hình ảnh trên máy tính hoặc điện thoại bằng trình duyệt. Tivi hiện theo lịch đã đặt, không cần mở app này.'), h('p', { className: 'soft' }, 'Cài đặt một lần, nên làm trên máy tính.')),
      h('div', { className: 'card' }, h('b', {}, 'Bước 1. Bật đăng nhập Google'), signIn),
      h('div', { className: 'card' }, h('b', {}, 'Bước 2. Nhập vào đây'), form, h('button', { className: 'main wide', disabled: busy, on: save }, 'Lưu và sang bước 3'))];
    var add = h('input', { type: 'email', className: 'full', placeholder: 'ten@gmail.com', autocapitalize: 'off', ariaLabel: 'Email cần thêm' });
    function setEmails(l, msg) { send({ emails: l.join(', ') }, msg); }
    var people = h('div', { className: 'card' }, h('b', {}, 'Email được phép vào'), h('p', { className: 'soft' }, 'Chỉ các email này xem và soạn được bảng. Có tác dụng ngay, không cần dán lại Quy tắc.'),
      p.emails.map(function (m) { return h('div', { className: 'mail' }, h('span', {}, m), p.emails.length > 1 && h('button', { className: 'link bad', disabled: busy, ariaLabel: 'Xóa ' + m, on: function () { if (confirm('Không cho ' + m + ' vào trang soạn bảng nữa?')) setEmails(p.emails.filter(function (x) { return x !== m; }), 'Đã xóa email'); } }, 'Xóa')); }),
      add, h('button', { className: 'wide', disabled: busy, on: function () { var v = add.value.trim(); if (!v) return toast('Hãy nhập email cần thêm'); setEmails(p.emails.concat(v), 'Đã thêm email'); } }, 'Thêm email'));
    return [
      p.state !== 'ok' && h('div', { className: 'note' + (p.state === 'rules' ? ' bad' : '') }, p.state === 'rules' ? 'Firebase chưa nhận Quy tắc mới, nên trang soạn chưa khóa theo email. Hãy làm bước 3 bên dưới.' : 'Đang kết nối tới Firebase…'),
      h('div', { className: 'card' }, h('div', { className: 'acts', style: 'margin:0' }, h('button', { className: 'main', disabled: busy, on: function () { go('open'); } }, 'Mở trang soạn'), h('button', { disabled: busy, on: function () { go('share'); } }, 'Gửi liên kết')),
        p.boards.length > 0 && h('p', { style: 'margin:12px 0 0' }, 'Đã nhận: ' + p.boards.join(', ') + '.')),
      'control' in p && h('div', { className: 'card' }, row('Điều khiển tivi từ trang này', sw('Điều khiển tivi từ trang này', p.control, function (v) { send({ control: v }, v ? 'Đã cho điều khiển từ trang web' : 'Đã tắt điều khiển từ trang web'); }), 'Dùng khi ngồi máy tính. Email được phép còn phải nhập PIN của máy trung tâm')),
      people,
      fold('portalqr', 'Mã QR để mở trên máy khác', false, qr, h('p', { className: 'soft' }, 'Liên kết và mã QR chứa khóa đọc bảng của gia đình. Người nhận còn phải đăng nhập bằng email được phép mới xem được, và phải có PIN của máy trung tâm mới điều khiển được tivi.')),
      fold('portalrules', 'Bước 3. Dán Quy tắc vào Firebase', p.state !== 'ok', h('p', {}, 'Trong Firebase, mở Realtime Database, tab Rules. Xóa hết, dán đoạn này rồi bấm Publish. Chỉ cần làm một lần. Đừng gửi đoạn này cho người khác.'),
        h('textarea', { rows: 7, className: 'full', readOnly: true, value: p.rules, ariaLabel: 'Quy tắc' }), h('button', { className: 'wide', on: function () { copyText(p.rules, 'Đã chép Quy tắc'); } }, 'Chép Quy tắc')),
      fold('portaledit', 'Đổi cấu hình Firebase', false, form[0], h('button', { className: 'wide', disabled: busy, on: save }, 'Lưu'), signIn),
      h('button', { className: 'link bad', on: function () { if (confirm('Tắt trang soạn bảng? Các bảng sẽ không hiện trên tivi nữa. Nội dung trên Firebase vẫn còn.')) send({ off: true }, 'Đã tắt trang soạn bảng'); } }, 'Tắt trang soạn bảng')];
  }
  function diag() {
    var r = report, seen = r.apps.filter(function (a) { return a.visible; }).map(function (a) { return a.name; });
    function line(t, ok, bad) { return row(t, h('b', { style: ok ? '' : 'color:var(--bad)' }, ok ? 'Tốt' : bad)); }
    return h('div', {}, line('Liên lạc được với tivi', r.tvReachable, 'Không'), line('Đọc được trạng thái bật/tắt', r.hasPowerState, 'Không'), line('Quyền điều khiển', r.paired, 'Chưa có'),
      line('App HomeTV Guard trên tivi', r.guardInstalled || r.guardContactSecAgo !== null, 'Chưa thấy'), row('Ứng dụng đang mở', h('span', {}, seen.join(', ') || 'Không nhận ra')), row('Mã máy tivi', r.model));
  }

  // ---------- Khung ----------
  var VIEWS = { home: ['Tổng quan', homeView], rules: ['Giờ xem', rulesView], apps: ['Ứng dụng', appsView], log: ['Nhật ký', logView], settings: ['Cài đặt', settingsView] };
  function render() {
    if (!local) return;
    findDraft(); keepDraft();
    var ready = local.role && local.unlocked && !local.reset, out;
    tabs.hidden = !ready;
    if (!local.role || local.reset) out = setupView();
    else if (!local.unlocked) out = pinView();
    else if (home && !home.tvs.length && tab !== 'settings') out = [h('h1', {}, 'Chọn tivi để bắt đầu'), h('p', {}, 'Bật tivi và cho máy trung tâm dùng chung Wi‑Fi với tivi. Khi tivi hỏi, hãy chọn Cho phép.'), tvPicker()];
    else if (!st && tab !== 'settings') out = [h('h1', {}, lost ? 'Chưa kết nối được' : 'Đang kết nối…'), lost && h('p', {}, lost)];
    else out = VIEWS[tab][1]();
    view.replaceChildren(h('div', {}, ready && !(tab === 'settings' && ['tv', 'youtube', 'look', ''].indexOf(page) < 0) && tvStrip(), ready && st && draft && draft.dirty && !page && tab !== 'rules' && tab !== 'apps' && unsaved(), out));
    tabs.replaceChildren.apply(tabs, Object.keys(VIEWS).map(function (k) {
      var b = h('button', { on: function () { tab = k; if (draft && !draft.dirty) draft = null; report = null; page = ''; adding = false; spec = -1; sub = ''; panel = ''; pausing = false; render(); scrollTo(0, 0); if (k === 'log') loadReport(); } }, icon(k), VIEWS[k][0]);
      if (k === tab) b.setAttribute('aria-current', 'page');
      return b;
    }));
  }
  // Vẽ lại lúc ngón tay đang giữ nút sẽ thay mất nút đó và cú bấm bị bỏ qua, nên chờ nhấc tay.
  var pressed = false, waitingRender = false, release;
  addEventListener('pointerdown', function () { clearTimeout(release); pressed = true; }, true);
  ['pointerup', 'pointercancel'].forEach(function (e) { addEventListener(e, function () {
    release = setTimeout(function () { var w = waitingRender; pressed = waitingRender = false; if (w) redraw(w[0], w[1]); }, 50);
  }, true); });
  /** must: vẽ kể cả khi đang nhập liệu; may: chỉ vẽ khi không nhập. */
  function redraw(must, may) {
    var f = document.activeElement, typing = f && /INPUT|SELECT|TEXTAREA/.test(f.tagName);
    if (busy || !must && (!may || typing)) return;
    if (pressed) waitingRender = [must, may]; else render();
  }
  function tvLook() { return st ? tvId + st.tvOn + st.tvAppVersion : ''; }   // những gì trang Màn hình trên tivi phụ thuộc
  function portalLook() { return JSON.stringify(home && home.portal); }
  function refresh() {
    if (!local || !local.unlocked || !local.role || document.hidden) return;
    if (refresh.on) return;
    refresh.on = true;
    var noHome = !home, noTv = !st, wasOnline = home && home.cloudOnline, testBefore = JSON.stringify(home && home.test), tvBefore = tvLook(), portalBefore = portalLook();
    return call('GET', '/api/home').then(function (r) {
      home = r;
      if (!r.tvs.some(function (t) { return t.id === tvId; })) { tvId = r.tvs.length ? r.tvs[0].id : ''; st = null; draft = null; spec = -1; }
      var id = tvId, before = changes;
      return id ? call('GET', tvPath('/status')).then(function (s) { if (id === tvId && before === changes) st = s; }) : null;
    }).then(function () { lost = ''; }, function (e) { lost = e.message; }).then(function () {
      refresh.on = false;
      redraw(noHome && home || noTv && st && tab !== 'settings', noTv && st || tab === 'home' || tab === 'log' || !st || tab === 'settings' && home && home.cloudOnline !== wasOnline && (page === 'cloud' || !page) || tab === 'settings' && (!page || page === 'notify') && testBefore !== JSON.stringify(home && home.test) || tab === 'settings' && page === 'look' && tvLook() !== tvBefore || tab === 'settings' && page === 'portal' && portalLook() !== portalBefore);
    });
  }
  setInterval(refresh, 4000);
  boot();
})();
