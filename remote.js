// Tab "Điều khiển tivi": một chiếc điện thoại chạy ngay trong trang, dùng chính giao diện của app Android (thư mục phone/).
// Trang xin máy trung tâm mở một phiên riêng; khóa của phiên được mã hóa cho đúng trình duyệt này và chỉ nằm trong bộ nhớ.
(function () {
  'use strict';
  var IDLE = 10 * 60000, enc = new TextEncoder();
  var env = null, sess = null, joining = null, unlocked = false, silent = 0, touched = Date.now(), frame = null, run = 0;

  function fail(code, text) { return { code: code, body: JSON.stringify({ error: text }) }; }
  function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function state(kind, text) { if (env) env.state(kind, text); }
  function uuid() { return Array.from(crypto.getRandomValues(new Uint8Array(16)), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }

  // ---------- Mở phiên ----------
  async function join() {
    var mine = run, e = env, pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
    var pub = e.b64(new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey))), n = '', end = Date.now() + 40000, asked = 0;
    state('wait', 'Đang kết nối tới máy trung tâm…');
    var first = await e.info();
    if (!first) throw new Error('Máy trung tâm ở nhà chưa kết nối với trang này lần nào.');
    if (!('web' in first)) throw new Error('Cần cập nhật app HomeTV Guard trên máy trung tâm lên 2.17.0 để điều khiển từ trang này.');
    if (first.web === false) throw new Error('Mục này đang tắt. Trên máy trung tâm, mở Cài đặt, Trang soạn bảng rồi bật Điều khiển tivi từ trang này.');
    while (Date.now() < end) {
      if (mine !== run) throw new Error('');
      // Hai người cùng lưu một lúc có thể đè mất lời xin, nên xin lại sau một lúc.
      if (Date.now() - asked > 15000) { n = e.newId(); asked = Date.now(); await e.commit(function (o) { o.ask = { n: n, pub: pub, at: Date.now() }; }); }
      await wait(1200);
      var i = await e.info(), a = i && Array.isArray(i.web) && i.web.find(function (x) { return x.n === n; });
      if (a) return open(await unseal(e, pair.privateKey, a), mine);
    }
    throw new Error('Máy trung tâm chưa trả lời. Kiểm tra máy có bật và có mạng, và giờ trên máy tính này có đúng không.');
  }
  async function unseal(e, priv, a) {
    var pub = await crypto.subtle.importKey('spki', e.unb64(a.pub), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    var shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256)), tag = enc.encode('giotv-web'), all = new Uint8Array(tag.length + shared.length);
    all.set(tag); all.set(shared, tag.length);
    var aes = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', all), 'AES-GCM', false, ['decrypt']), b = e.unb64(a.key);
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: enc.encode(a.n) }, aes, b.subarray(12)));
  }
  async function open(key, mine) {
    var box = await env.openBox({ u: env.url, k: key }, 'giotv'), s = { box: box, at: Date.now(), wait: {} };
    if (mine !== run) throw new Error('');
    s.es = new EventSource(box.base + 'res.json');
    function take(id, v) { var w = s.wait[id]; if (w && typeof v === 'string') { delete s.wait[id]; w(v); } }
    ['put', 'patch'].forEach(function (k) { s.es.addEventListener(k, function (ev) {
      var o = JSON.parse(ev.data), p = o.path.replace(/^\//, '');
      if (p) take(p, o.data); else for (var id in o.data || {}) take(id, o.data[id]);
    }); });
    silent = 0; state('ok', 'Đã kết nối. Nhập PIN của máy trung tâm trên màn hình điện thoại.');
    return sess = s;
  }
  function ensure() {
    // Phiên chưa nhập PIN bị máy trung tâm bỏ sau 5 phút.
    if (sess && !unlocked && Date.now() - sess.at > 240000) drop();
    if (sess) return Promise.resolve(sess);
    if (!joining) {
      var j = joining = join(); j.catch(function (e) { if (e.message) state('bad', e.denied ? 'Email này không còn được phép.' : e.message); }).then(function () { if (joining === j) joining = null; });
    }
    return joining;
  }
  function drop() { if (sess) { sess.es.close(); var w = sess.wait; sess.wait = {}; for (var id in w) w[id](null); } sess = null; unlocked = false; }

  // ---------- Gửi lệnh ----------
  async function send(method, path, body) {
    var s = await ensure(), id = uuid(), url = s.box.base + 'req/' + id + '.json', slow = /^\/api\/(pair|discover)$/.test(path) || path === '/local/export' || method === 'PUT' || /"type":"(remind|preview)"/.test(body);   // tivi có thể mở app lâu
    var text = await s.box.seal(JSON.stringify({ ts: Date.now(), m: method, p: path, b: body }), 'req:' + id);
    var got = new Promise(function (ok) { s.wait[id] = ok; });
    try { var r = await fetch(url + '?print=silent', { method: 'PUT', body: JSON.stringify(text) }); if (!r.ok) throw 0; }
    catch (e) { delete s.wait[id]; return fail(503, 'Không có kết nối Internet'); }
    // Vài mạng công ty giữ lại dòng tin liên tục của EventSource: quá 3 giây thì hỏi thẳng.
    var peek = setInterval(function () {
      fetch(s.box.base + 'res/' + id + '.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (x) { if (x && s.wait[id]) { var w = s.wait[id]; delete s.wait[id]; w(x); } }).catch(function () { });
    }, 3000);
    var v = await Promise.race([got, wait(slow ? 60000 : 15000)]); clearInterval(peek);
    if (!v) {
      delete s.wait[id]; fetch(url, { method: 'DELETE' }).catch(function () { });
      if (sess === s && ++silent >= 2) { lose('Mất kết nối với máy trung tâm. Nhập lại PIN để nối lại.'); }
      return fail(503, 'Máy trung tâm ở nhà không trả lời. Kiểm tra máy có bật và có mạng không.');
    }
    silent = 0; fetch(s.box.base + 'res/' + id + '.json', { method: 'DELETE' }).catch(function () { });
    var o = JSON.parse(await s.box.open(v, 'res:' + id)); return { code: o.c, body: o.b };
  }
  function lose(text) { drop(); state('wait', text); if (frame && frame.__resume) frame.__resume(); }

  function name() { return env.load('webname') || 'Máy tính'; }
  function me() { return { code: 200, body: JSON.stringify({ web: true, role: 'remote', unlocked: unlocked, biometric: false, guard: true, name: name(), picked: false, hasUpdateToken: false, remoteHost: '', via: 'cloud', platform: {} }) }; }
  function download(o) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([env.unb64(o.data)], { type: /pdf$/.test(o.name) ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = o.name; document.body.append(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
  }

  window.PHONE = {
    visible: false,
    /** e: những gì trang soạn bảng cho mượn (hộp thư đã đăng nhập, lưu tài liệu, báo trạng thái). */
    start: function (e) { env = e; touched = Date.now(); return ensure().catch(function () { }); },
    attach: function (w) { frame = w; },
    touch: function () { touched = Date.now(); },
    get on() { return unlocked; },
    lock: function (text) {
      var s = sess; if (!s) return;
      if (unlocked) send('POST', '/local/lock', '').catch(function () { });
      setTimeout(function () { if (sess === s) lose(text || 'Đã khóa. Nhập PIN để mở lại.'); }, 1500); unlocked = false; if (frame && frame.__resume) frame.__resume();
    },
    stop: function () { if (unlocked) send('POST', '/local/lock', '').catch(function () { }); run++; joining = null; var s = sess; sess = null; unlocked = false; frame = null; if (s) setTimeout(function () { s.es.close(); }, 3000); },
    request: async function (method, path, body) {
      try {
        if (path === '/local/state') return me();
        if (path === '/local/unlock') {
          var u = await send(method, path, body); if (u.code !== 200) return u;
          unlocked = true; touched = Date.now(); state('ok', 'Đang điều khiển tivi ở nhà.'); return me();
        }
        if (!unlocked) return fail(401, 'Cần nhập PIN');
        if (path === '/local/name') { env.store('webname', (JSON.parse(body).name || '').trim().slice(0, 20) || null); return me(); }
        if (path.indexOf('/local/') === 0 && path !== '/local/thumb' && path !== '/local/export') return fail(400, 'Việc này chỉ làm được trên điện thoại');
        if (method !== 'GET' && path.indexOf('/api/t/') === 0) body = JSON.stringify(Object.assign(body ? JSON.parse(body) : {}, { by: name() }));
        var r = await send(method, path, body);
        if (r.code === 401) lose('Máy trung tâm đã đóng phiên này. Nhập lại PIN.');
        if (path === '/local/export' && r.code === 200) { download(JSON.parse(r.body)); return { code: 200, body: '{}' }; }
        return r;
      } catch (e) { return fail(503, e && e.message || 'Có lỗi, hãy thử lại'); }
    }
  };
  setInterval(function () { if (unlocked && Date.now() - touched > IDLE) window.PHONE.lock('Đã tự khóa vì để yên 10 phút. Nhập PIN để mở lại.'); }, 5000);
  addEventListener('pagehide', function () { if (unlocked) window.PHONE.lock(); });
})();
