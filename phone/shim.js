// Thay cho phần Android: chuyển mọi yêu cầu của giao diện sang ../remote.js ở trang chứa khung này.
(function () {
  'use strict';
  var P = parent !== window && parent.PHONE; if (!P) { location.replace('../'); return; }
  P.attach(window);
  // Đang ở tab khác của trang thì coi như màn hình tắt, để không hỏi máy trung tâm liên tục.
  Object.defineProperty(document, 'hidden', { get: function () { return !P.visible || parent.document.hidden; } });
  ['pointerdown', 'keydown', 'wheel'].forEach(function (e) { addEventListener(e, P.touch, { capture: true, passive: true }); });
  function pick() {
    var f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*';
    f.onchange = async function () {
      if (!f.files[0]) return;
      try {
        var u = URL.createObjectURL(f.files[0]), i = new Image(); i.src = u; await i.decode(); URL.revokeObjectURL(u);
        var k = Math.min(1, 1600 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height);
        var out = ''; [.86, .75, .6, .45].some(function (q) { out = c.toDataURL('image/jpeg', q); return out.length < 680000; });
        window.__picture(out.slice(out.indexOf(',') + 1));
      } catch (e) { window.__toast('Không đọc được ảnh này. Hãy chọn ảnh JPG hoặc PNG.'); }
    };
    f.click();
  }
  window.Native = { request: function (id, method, path, body) {
    if (path === '/local/command' && JSON.parse(body).name === 'image') { pick(); return setTimeout(function () { window.__reply(id, 200, '{}'); }); }
    P.request(method, path, body).then(function (r) { window.__reply(id, r.code, r.body); });
  } };
})();
