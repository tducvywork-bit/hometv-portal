// Gương mặt cho lời nhắc. Dùng chung cho điện thoại và tivi: build-tv.sh chép tệp này sang tizen/.
// Vẽ bằng SVG thay vì emoji để tivi nào cũng hiện giống nhau.
(function () {
  'use strict';
  var L = 'fill="none" stroke="#4a2f14" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"';
  function line(d) { return '<path d="' + d + '" ' + L + '/>'; }
  function face(color) { return '<circle cx="100" cy="100" r="86" fill="' + color + '"/>'; }
  var Y = face('#ffc93c'), EYES = '<g fill="#4a2f14"><circle cx="70" cy="88" r="10"/><circle cx="130" cy="88" r="10"/></g>';
  var BLUSH = '<g fill="#f2845c" opacity=".55"><circle cx="48" cy="116" r="13"/><circle cx="152" cy="116" r="13"/></g>';
  var GRIN = '<path d="M60 116h80a40 40 0 0 1-80 0z" fill="#4a2f14"/><path d="M78 146a30 30 0 0 1 44 0 40 40 0 0 1-44 0z" fill="#ef6a5a"/>';
  function two(d, color) { return '<g fill="' + color + '"><path d="' + d + '" transform="translate(68 84)"/><path d="' + d + '" transform="translate(132 84)"/></g>'; }
  var HEART = 'M0 20C-26 2-22-18-10-18-4-18 0-13 0-9 0-13 4-18 10-18 22-18 26 2 0 20z', STAR = 'M0-23 6.5-8 23-7 10.5 4 14.5 20 0 11-14.5 20-10.5 4-23-7-6.5-8z';
  // bg, ink, hill: màu nền, màu chữ và màu đồi trên tivi. say: câu gợi ý, câu đầu được điền sẵn.
  var list = [
    { id: 'love', name: 'Yêu thương', bg: '#f9cdd7', ink: '#5a1f33', hill: '#a84a66', art: Y + two(HEART, '#e2364f') + GRIN, say: ['Bố mẹ yêu con nhiều lắm', 'Ra ôm bố mẹ một cái nào', 'Nhớ con quá, bố mẹ sắp về rồi'] },
    { id: 'proud', name: 'Khen ngợi', bg: '#ffe59f', ink: '#4a3410', hill: '#8a6420', art: Y + two(STAR, '#e8590c') + GRIN, say: ['Con giỏi lắm, cố gắng nhé', 'Hôm nay con ngoan lắm', 'Cảm ơn con đã giúp bố mẹ'] },
    { id: 'happy', name: 'Vui vẻ', bg: '#bfe3f2', ink: '#17324d', hill: '#3f7f5a', art: Y + line('M54 92q16-22 32 0M114 92q16-22 32 0') + GRIN, say: ['Ra ăn cơm thôi con ơi', 'Cả nhà mình đi chơi nào', 'Có bất ngờ cho con đây'] },
    { id: 'wink', name: 'Tinh nghịch', bg: '#cfecc6', ink: '#1f3d24', hill: '#3f7f5a', art: Y + '<circle cx="70" cy="86" r="10" fill="#4a2f14"/>' + line('M114 88q16-14 32 0M62 122q38 26 76 0') + '<path d="M100 134h30v14a15 15 0 0 1-30 0z" fill="#ef6a5a"/>', say: ['Đố con tắt tivi trước khi bố mẹ đếm đến 10', 'Ai dọn đồ chơi xong trước nào', 'Bố mẹ nhìn thấy con đấy nhé'] },
    { id: 'calm', name: 'Nhẹ nhàng', bg: '#e3efdc', ink: '#26402c', hill: '#4f7f5c', art: Y + BLUSH + EYES + line('M72 126q28 22 56 0'), say: ['Con nhớ uống nước nhé', 'Con ngồi xa tivi ra một chút nhé', 'Con vặn nhỏ tiếng giúp bố mẹ nhé'] },
    { id: 'sleepy', name: 'Buồn ngủ', bg: '#1b2a4a', ink: '#f3efe0', hill: '#0f1a30', art: Y + line('M54 94q16 14 32 0M114 94q16 14 32 0') + '<ellipse cx="100" cy="134" rx="12" ry="15" fill="#4a2f14"/>' + '<path d="M142 26h26l-26 28h26M176 4h16l-16 18h16" fill="none" stroke="#9fc6ee" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>', say: ['Đến giờ đi ngủ rồi con', 'Con đánh răng rồi đi ngủ nhé', 'Mai xem tiếp, giờ mình nghỉ thôi'] },
    { id: 'worried', name: 'Lo lắng', bg: '#dcdff3', ink: '#2b2d55', hill: '#5b5f92', art: Y + line('M50 70l28-12M150 70l-28-12') + EYES + line('M66 136q9-12 17 0t17 0 17 0 17 0') + '<path d="M166 46c12 18 15 25 15 32a15 15 0 0 1-30 0c0-7 3-14 15-32z" fill="#4fa8e0"/>', say: ['Con làm bài tập xong chưa?', 'Con xem lâu quá, mỏi mắt đấy', 'Con ăn gì chưa?'] },
    { id: 'sad', name: 'Buồn', bg: '#bdd1e6', ink: '#1e3450', hill: '#4a6a8c', art: Y + line('M52 72l26-10M148 72l-26-10') + EYES + line('M70 144q30-26 60 0') + '<path d="M62 104c10 16 13 21 13 28a13 13 0 0 1-26 0c0-7 3-12 13-28z" fill="#4fa8e0"/>', say: ['Bố mẹ hơi buồn, con ra nói chuyện nhé', 'Con quên lời hứa rồi', 'Hai anh em đừng cãi nhau nữa nhé'] },
    { id: 'serious', name: 'Nghiêm túc', bg: '#dde2e6', ink: '#25323d', hill: '#5c6b77', art: Y + line('M50 68h32M118 68h32') + EYES + line('M72 134h56'), say: ['Con tắt tivi và vào học bài', 'Con dọn phòng ngay nhé', 'Bố mẹ gọi, con trả lời nhé'] },
    { id: 'angry', name: 'Không hài lòng', bg: '#f7bfa5', ink: '#4a1b12', hill: '#a04a35', art: face('#ff9152') + line('M50 62l32 14M150 62l-32 14') + EYES + line('M70 144q30-24 60 0'), say: ['Bố mẹ đã nhắc rồi, con dừng lại nhé', 'Con không được làm như vậy', 'Con ra gặp bố mẹ ngay nhé'] }
  ];
  // Cảnh nền vẽ sẵn, khung 1920x1080. Giữa màn hình để trống cho gương mặt và chữ.
  function many(l, f) { return l.map(f).join(''); }
  function c(x, y, r, fill, more) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '"' + (more || '') + '/>'; }
  function p(d, fill, more) { return '<path d="' + d + '" fill="' + fill + '"' + (more || '') + '/>'; }
  function at(x, y, k, art) { return '<g transform="translate(' + x + ' ' + y + ') scale(' + k + ')">' + art + '</g>'; }
  function pine(x, y, k, a, b) { return at(x, y, k, p('M-14 0h28v50h-28z', '#7a5230') + p('M0-330L120-150H-120z', b) + p('M0-240L140-60H-140z', a) + p('M0-140L160 10H-160z', b)); }
  function flower(x, y, k, color) { return at(x, y, k, p('M-5 0h10v170h-10z', '#3f8a4c') + p('M0 120Q50 60 80 80 60 130 0 135z', '#57a864') + many([0, 72, 144, 216, 288], function (a) { return '<ellipse cx="0" cy="-34" rx="22" ry="32" fill="' + color + '" transform="rotate(' + a + ')"/>'; }) + c(0, 0, 18, '#ffd34d')); }
  function cloud(x, y, k) { return at(x, y, k, p('M-120 40a46 46 0 0 1 12-90 74 74 0 0 1 138-22 58 58 0 0 1 84 112z', '#fff')); }
  function balloon(x, y, k, color) { return at(x, y, k, p('M0 120q26 90-8 180t10 170', 'none', ' stroke="#8a6d7c" stroke-width="5"') + p('M-14 128L0 108 14 128z', color) + '<ellipse cx="0" cy="0" rx="92" ry="114" fill="' + color + '"/><ellipse cx="-32" cy="-42" rx="16" ry="28" fill="#fff" opacity=".45"/>'); }
  var scenes = [
    { id: 'stars', name: 'Trời sao', ink: '#fbf4dc', bg: '#17254a', art: p('M0 0h1920v1080H0z', '#17254a') + p('M0 0h1920v420Q960 620 0 420z', '#101b38')
      + many([[120, 120], [300, 260], [210, 470], [420, 90], [90, 650], [380, 600], [560, 200], [1380, 90], [1500, 330], [1820, 420], [1720, 620], [1440, 560], [1860, 140], [640, 60], [1260, 240], [1600, 760]], function (s, i) { return c(s[0], s[1], i % 3 ? 5 : 9, '#ffe9a8'); })
      + p('M60-8A62 62 0 1 1-8-60 48 48 0 0 0 60-8z', '#f6ecc9', ' transform="translate(1660 210) scale(1.7)"') + p('M0 900Q500 760 1000 880T1920 840V1080H0z', '#22386b') + p('M0 980Q700 850 1920 970V1080H0z', '#0b1430') },
    { id: 'beach', name: 'Bãi biển', ink: '#12384f', bg: '#bdeaf5', art: p('M0 0h1920v1080H0z', '#bdeaf5') + c(260, 210, 105, '#ffc93c') + cloud(1420, 170, 1.1) + cloud(520, 330, .7) + p('M0 760h1920v320H0z', '#36a9c9') + p('M0 800q60-26 120 0t120 0 120 0 120 0 120 0 120 0 120 0 120 0 120 0 120 0 120 0 120 0 120 0 120 0 120 0 120 0v20H0z', '#8ad6e6')
      + p('M0 930Q600 840 1920 900V1080H0z', '#f3d59a') + p('M1650 930q-20-260 60-470l34 14q-66 210-34 456z', '#94643a') + at(1726, 462, 1, many([-165, -120, -65, -15, 25, 195], function (a) { return p('M0 0Q110-70 240 20 120-10 0 22z', '#2f8f5b', ' transform="rotate(' + a + ')"'); })) + c(330, 985, 50, '#e8503a') + p('M330 935a50 50 0 0 1 0 100q-34-50 0-100z', '#fff') },
    { id: 'forest', name: 'Rừng xanh', ink: '#1d3b28', bg: '#dff0d2', art: p('M0 0h1920v1080H0z', '#dff0d2') + c(1500, 220, 90, '#ffe08a') + p('M0 760Q500 600 960 740T1920 680V1080H0z', '#a9d39a') + pine(120, 900, 1.7, '#2f7d4a', '#25683c') + pine(310, 950, 1, '#4a9a5c', '#3d864e') + pine(1800, 900, 1.8, '#2f7d4a', '#25683c') + pine(1600, 955, 1, '#4a9a5c', '#3d864e') + p('M0 930Q800 860 1920 940V1080H0z', '#3f8a4c') },
    { id: 'garden', name: 'Vườn hoa', ink: '#4a2433', bg: '#fdeef0', art: p('M0 0h1920v1080H0z', '#fdeef0') + cloud(330, 210, .9) + cloud(1560, 260, 1.1) + p('M0 900Q600 800 1200 880T1920 850V1080H0z', '#9fd08f')
      + many([[90, 760, 1.5, '#ef6a8a'], [260, 850, 1.1, '#f59f3a'], [420, 890, .9, '#a678d8'], [1840, 750, 1.5, '#a678d8'], [1680, 840, 1.15, '#ef6a8a'], [1520, 890, .9, '#f59f3a'], [610, 950, .7, '#ef6a8a'], [1330, 950, .7, '#a678d8']], function (f) { return flower(f[0], f[1], f[2], f[3]); }) + p('M0 1010Q900 960 1920 1010V1080H0z', '#5fae63') },
    { id: 'rainbow', name: 'Cầu vồng', ink: '#17324d', bg: '#cfeefb', art: p('M0 0h1920v1080H0z', '#cfeefb') + many([[465, '#ef5a5a'], [427, '#f79b3c'], [390, '#ffd34d'], [352, '#5fb96a'], [315, '#4f9fe0'], [277, '#9a72d0'], [240, '#cfeefb']], function (r) { return c(0, 900, r[0], r[1]); }) + cloud(1580, 220, 1.3) + cloud(1240, 120, .7) + p('M0 880Q600 780 1200 880T1920 840V1080H0z', '#6dbb74') + cloud(370, 880, 1) },
    { id: 'party', name: 'Sinh nhật', ink: '#5a1f43', bg: '#fff1dc', art: p('M0 0h1920v1080H0z', '#fff1dc') + p('M0 40Q960 190 1920 40', 'none', ' stroke="#b98aa0" stroke-width="6"')
      + many([[130, 58], [390, 88], [650, 107], [1270, 107], [1530, 88], [1790, 58]], function (f, i) { return p('M-60 0H60L0 105z', ['#ef6a8a', '#4f9fe0', '#ffc93c'][i % 3], ' transform="translate(' + f[0] + ' ' + f[1] + ')"'); })
      + balloon(160, 440, 1.25, '#ef6a8a') + balloon(330, 740, .85, '#4f9fe0') + balloon(1760, 430, 1.25, '#5fb96a') + balloon(1590, 750, .85, '#f79b3c')
      + many([[560, 300], [480, 420], [1400, 320], [1330, 200], [620, 780], [1280, 800], [70, 850], [1850, 880], [560, 960], [1390, 980]], function (d, i) { return '<rect x="-12" y="-12" width="24" height="24" rx="5" fill="' + ['#9a72d0', '#ffc93c', '#5fb96a', '#ef5a5a'][i % 4] + '" transform="translate(' + d[0] + ' ' + d[1] + ') rotate(' + i * 37 + ')"/>'; }) }
  ];

  window.FACES = {
    scenes: scenes,
    scene: function (id) { return scenes.filter(function (s) { return s.id === id; })[0]; },
    sceneSvg: function (s) { return '<svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + s.art + '</svg>'; },
    list: list,
    get: function (id) { return list.filter(function (f) { return f.id === id; })[0] || list[4]; },
    svg: function (f) { return '<svg viewBox="0 0 200 200" aria-hidden="true">' + f.art + '</svg>'; }
  };
})();
