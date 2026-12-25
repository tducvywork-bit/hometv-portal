/* Mẫu bảng có sẵn, xếp theo chủ đề. Chỉ dùng các khối mà app tivi 1.4.0 đã vẽ được.
   Mỗi mẫu: [chủ đề, tên mẫu, tên bảng, nền, khối, lịch hiện, có trong mục Hay dùng]. Khối là hàm khi cần tính ngày. */
(function () {
  'use strict';
  function p2(n) { return ('0' + n).slice(-2); }
  function ymd(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function plus(n) { var d = new Date(); d.setDate(d.getDate() + n); return ymd(d); }
  /** Lần tới của một ngày dương lịch, tính cả hôm nay. */
  function next(day, month) { var d = new Date(), y = d.getFullYear(), s = y + '-' + p2(month) + '-' + p2(day); return s >= ymd(d) ? s : (y + 1) + s.slice(4); }
  /** Ngày âm lịch đã đổi sẵn sang dương lịch Việt Nam. Hết danh sách thì để ba mẹ tự chọn ngày. */
  function lunar(list) { var t = ymd(new Date()); return list.filter(function (s) { return s >= t; })[0] || plus(30); }
  function tet() { return lunar(['2027-02-06', '2028-01-26', '2029-02-13', '2030-02-02', '2031-01-23']); }
  function moon() { return lunar(['2027-09-15', '2028-10-03', '2029-09-22', '2030-09-12', '2031-10-01']); }

  function scene(id) { return { k: 'scene', id: id }; }
  function color(c) { return { k: 'color', c: c }; }
  function face(mood, half) { return { t: 'face', mood: mood, align: 'center', w: half ? 'half' : 'full' }; }
  function title(text, size, align) { return { t: 'title', text: text, size: size || 2, align: align || 'center' }; }
  function say(text, more) { return Object.assign({ t: 'text', text: text, size: 2, align: 'center' }, more); }
  function list(items, style, more) { return Object.assign({ t: 'list', style: style || 'check', card: true, items: items.map(function (s) { return { s: s }; }) }, more); }
  function count(text, date) { return { t: 'count', text: text, date: date, align: 'center' }; }
  function table(days, rows, more) { return Object.assign({ t: 'table', days: days, card: true, rows: rows.map(function (r) { return { h: r[0], c: days.length === 7 ? r[1] : r[1].concat(['', '']) }; }) }, more); }
  /** Gương mặt, câu lớn và câu dặn: dạng thông báo ngắn nhất, đọc được từ xa. */
  function note(mood, big, small) { return [face(mood), title(big, 3), say(small)]; }
  var W5 = [0, 1, 2, 3, 4], W7 = [0, 1, 2, 3, 4, 5, 6], HALF = { w: 'half' };
  function at(from, to, days) { return { slots: [{ days: days || W7, date: '', from: from[0] * 60 + from[1], to: to[0] * 60 + to[1] }] }; }
  function on(date) { return { slots: [{ days: [], date: date, from: 360, to: 1320 }], boot: '' }; }
  var FIRST = { boot: 'first', sec: 30 }, NONE = {};

  var L = [
    // ---------- Hằng ngày ----------
    ['day', 'Đến giờ học', 'Nhắc con học bài', scene('garden'), note('happy', 'Đến giờ học bài rồi con ơi', 'Con tắt tivi, uống nước rồi ngồi vào bàn nhé.'), at([19, 0], [19, 30], W5), 1],
    ['day', 'Đến giờ ngủ', 'Nhắc con đi ngủ', scene('stars'), note('sleepy', 'Đến giờ đi ngủ rồi', 'Đánh răng, đi vệ sinh rồi lên giường nhé. Chúc con ngủ ngon.'), at([21, 0], [21, 30]), 1],
    ['day', 'Mời cả nhà ăn cơm', 'Đến giờ ăn cơm', scene('garden'), note('happy', 'Mời cả nhà ăn cơm', 'Con rửa tay rồi ra phụ dọn bàn nhé.'), at([18, 0], [18, 20]), 1],
    ['day', 'Chào buổi sáng', 'Chào buổi sáng', scene('rainbow'), [{ t: 'clock', align: 'center', w: 'half' }, face('happy', true), title('Chào buổi sáng con yêu', 2), say('Chúc con một ngày thật vui.')], Object.assign({ sec: 30 }, at([6, 0], [7, 30]))],
    ['day', 'Chuẩn bị đi học', 'Chuẩn bị đi học', scene('rainbow'), [title('Trước khi ra khỏi nhà', 2, 'left'), list(['Đánh răng, rửa mặt', 'Ăn sáng', 'Mang cặp và bình nước', 'Đồng phục, khăn quàng', 'Đội mũ bảo hiểm'])], at([6, 15], [7, 0], W5)],
    ['day', 'Nghỉ mắt, vận động', 'Nghỉ mắt', scene('forest'), [title('Nghỉ mắt một chút nhé', 2, 'left'), list(['Nhìn ra xa 20 giây', 'Đứng dậy vươn vai 10 cái', 'Đi một vòng quanh nhà', 'Uống một ly nước'], 'num')], Object.assign({ sec: 120 }, at([16, 0], [16, 5]))],
    ['day', 'Uống nước', 'Nhắc uống nước', scene('beach'), note('wink', 'Uống nước nào', 'Mỗi lần một ly, mát cả người.'), Object.assign({ sec: 20 }, at([15, 0], [15, 5]))],
    ['day', 'Đi tắm', 'Nhắc con đi tắm', scene('beach'), note('happy', 'Đến giờ đi tắm rồi', 'Mang theo quần áo sạch và khăn nhé con.'), at([17, 30], [17, 50])],
    ['day', 'Giờ giấc trong ngày', 'Giờ giấc trong ngày', color('#dff0f7'), [title('Giờ giấc của con', 2, 'left'), list(['6:15 Thức dậy, ăn sáng', '7:00 Đi học', '17:30 Tắm rửa', '18:00 Ăn cơm'], 'dot', Object.assign({ title: 'Sáng và chiều' }, HALF)), list(['19:00 Học bài', '20:30 Chơi hoặc xem tivi', '21:00 Đánh răng', '21:15 Đi ngủ'], 'dot', Object.assign({ title: 'Buổi tối' }, HALF))], { boot: 'first', idle: true }],

    // ---------- Học tập ----------
    ['study', 'Lịch học', 'Lịch học trong tuần', color('#dff0f7'), [title('Lịch học của con', 2, 'left'), table(W5, [['Tiết 1', ['Chào cờ', 'Toán', 'Tiếng Việt', 'Toán', 'Tiếng Anh']], ['Tiết 2', ['Toán', 'Tiếng Việt', 'Khoa học', 'Tiếng Việt', 'Toán']], ['Tiết 3', ['Tiếng Việt', 'Mỹ thuật', 'Toán', 'Âm nhạc', 'Thể dục']], ['Buổi chiều', ['', 'Bơi 16:00', '', 'Tiếng Anh 17:00', '']]])], { boot: 'first', idle: true }, 1],
    ['study', 'Lịch học thêm', 'Lịch học thêm', color('#e9e4fb'), [title('Lịch học thêm và năng khiếu', 2, 'left'), table(W7, [['Chiều', ['', 'Bơi\n16:00', '', 'Tiếng Anh\n17:00', '', 'Vẽ\n15:00', '']], ['Tối', ['Toán\n18:30', '', 'Toán\n18:30', '', '', '', 'Nghỉ']]]), say('Nhớ chuẩn bị đồ trước 15 phút.', { align: 'left' })], { boot: 'first', idle: true }],
    ['study', 'Bài tập hôm nay', 'Bài tập hôm nay', color('#fff4d9'), [title('Bài tập hôm nay', 2, 'left'), list(['Toán: bài 1, 2, 3 trang 45', 'Tiếng Việt: viết đoạn văn', 'Tiếng Anh: học 10 từ mới', 'Đọc trước bài Khoa học']), say('Xong bài rồi mình xem tivi nhé.', { align: 'left' })], { boot: 'every' }, 1],
    ['study', 'Lịch thi', 'Lịch thi', color('#ffe9d6'), [title('Lịch thi học kỳ', 2, 'left'), table(W5, [['Sáng', ['Toán\n8:00', 'Tiếng Việt\n8:00', 'Tiếng Anh\n8:00', '', '']], ['Chiều', ['', 'Khoa học\n14:00', '', 'Tin học\n14:00', '']]]), say('Mang đủ bút, thước và thẻ học sinh.', { align: 'left' })], { boot: 'every', idle: true }],
    ['study', 'Đếm ngày thi', 'Sắp đến ngày thi', color('#17324d'), function () { return [face('calm'), count('ngày thi', plus(10)), say('Mỗi ngày ôn một chút, con sẽ làm tốt.')]; }, FIRST],
    ['study', 'Soạn cặp cho ngày mai', 'Soạn cặp', scene('forest'), [title('Soạn cặp cho ngày mai', 2, 'left'), list(['Sách vở theo thời khóa biểu', 'Hộp bút, thước kẻ', 'Bài tập đã làm', 'Bình nước', 'Giấy cần ba mẹ ký'])], at([20, 30], [20, 45], [0, 1, 2, 3, 6])],
    ['study', 'Giờ đọc sách', 'Giờ đọc sách', color('#e3efdc'), note('calm', 'Đọc sách 20 phút nhé', 'Con chọn cuốn nào cũng được, tối kể lại cho ba mẹ nghe.'), at([20, 0], [20, 10])],
    ['study', 'Họp phụ huynh', 'Họp phụ huynh', color('#fff4d9'), function () { return [title('Họp phụ huynh'), count('buổi họp', plus(5)), list(['Giờ: 8:00', 'Phòng: 3A', 'Mang theo sổ liên lạc'], 'dot')]; }, FIRST],

    // ---------- Việc nhà ----------
    ['chore', 'Việc cần làm', 'Việc của con hôm nay', scene('forest'), [title('Việc của con hôm nay', 2, 'left'), list(['Làm bài tập Toán', 'Đọc sách 20 phút', 'Dọn góc học tập', 'Soạn cặp cho ngày mai'])], { boot: 'every' }, 1],
    ['chore', 'Nội quy xem tivi', 'Nội quy xem tivi', color('#dff0d2'), [title('Nội quy xem tivi', 2, 'left'), list(['Làm xong bài mới xem', 'Ngồi cách tivi ít nhất 2 mét', 'Không vừa ăn cơm vừa xem', 'Hết giờ là tắt, không xin thêm quá một lần', 'Không mở nội dung lạ'], 'num')], { boot: 'first', idle: true }, 1],
    ['chore', 'Phân công việc nhà', 'Phân công việc nhà', color('#dff0d2'), [title('Phân công việc nhà', 2, 'left'), table(W7, [['Rửa chén', ['Ba', 'Mẹ', 'Con', 'Ba', 'Mẹ', 'Con', 'Cả nhà']], ['Quét nhà', ['Con', 'Ba', 'Mẹ', 'Con', 'Ba', 'Mẹ', 'Cả nhà']], ['Đổ rác', ['Mẹ', 'Con', 'Ba', 'Mẹ', 'Con', 'Ba', 'Ba']]])], { boot: 'first', idle: true }],
    ['chore', 'Dọn phòng', 'Dọn phòng cuối tuần', scene('rainbow'), [title('Cuối tuần mình dọn phòng nhé', 2, 'left'), list(['Gấp chăn, xếp gối', 'Cất đồ chơi vào thùng', 'Quần áo bẩn bỏ vào giỏ', 'Lau bàn học', 'Quét phòng'])], at([9, 0], [9, 30], [5])],
    ['chore', 'Cần mua', 'Cần mua', color('#fff4d9'), [title('Danh sách cần mua', 2, 'left'), list(['Gạo', 'Sữa', 'Trứng', 'Rau xanh'], 'check', Object.assign({ title: 'Đồ ăn' }, HALF)), list(['Nước rửa chén', 'Giấy vệ sinh', 'Kem đánh răng', 'Pin remote'], 'check', Object.assign({ title: 'Đồ dùng' }, HALF))], { idle: true }],
    ['chore', 'Bảng điểm tốt', 'Bảng điểm tốt của con', scene('rainbow'), [title('Điểm tốt trong tuần', 2, 'left'), table(W7, [['Học bài', ['', '', '', '', '', '', '']], ['Việc nhà', ['', '', '', '', '', '', '']], ['Ngủ đúng giờ', ['', '', '', '', '', '', '']]]), say('Đủ 15 điểm: cả nhà đi ăn kem!', { bold: true })], { boot: 'first', idle: true }],

    // ---------- Nhắn con ----------
    ['love', 'Khen con', 'Khen con', scene('rainbow'), note('proud', 'Con giỏi lắm!', 'Ba mẹ rất tự hào vì hôm nay con đã cố gắng.'), NONE, 1],
    ['love', 'Ba mẹ yêu con', 'Ba mẹ yêu con', scene('garden'), note('love', 'Ba mẹ yêu con nhiều lắm', 'Chúc con một ngày thật vui.'), FIRST],
    ['love', 'Cố lên con', 'Cố lên con', scene('beach'), note('happy', 'Cố lên con nhé!', 'Sai thì mình làm lại, ba mẹ luôn ở bên con.'), NONE],
    ['love', 'Ba mẹ về muộn', 'Ba mẹ về muộn', scene('stars'), [face('calm'), title('Hôm nay ba mẹ về muộn'), list(['Cơm ở trong tủ lạnh, nhờ người lớn hâm giúp', 'Làm bài xong rồi mới xem tivi', 'Có gì gọi ngay cho ba mẹ'], 'dot')], { boot: 'every' }, 1],
    ['love', 'Nhắc nghiêm túc', 'Nhắc nghiêm túc', color('#dde2e6'), note('serious', 'Mình đã thống nhất rồi nhé', 'Hết giờ là tắt tivi. Con tự tắt giúp ba mẹ.'), NONE],
    ['love', 'Ba mẹ xin lỗi con', 'Ba mẹ xin lỗi con', scene('garden'), note('sad', 'Ba mẹ xin lỗi con', 'Lúc nãy ba mẹ hơi nóng. Tối nay mình nói chuyện nhé.'), NONE],
    ['love', 'Cảm ơn con', 'Cảm ơn con', scene('party'), note('love', 'Cảm ơn con!', 'Nhờ con phụ mà nhà mình gọn gàng hẳn.'), NONE],

    // ---------- Sức khỏe, an toàn ----------
    ['safe', 'Số điện thoại cần nhớ', 'Số điện thoại cần nhớ', color('#26394d'), [title('Số điện thoại cần nhớ', 2, 'left'), list(['Ba: 09…', 'Mẹ: 09…', 'Ông bà: 09…'], 'dot', Object.assign({ title: 'Người nhà' }, HALF)), list(['113 Công an', '114 Cứu hỏa', '115 Cấp cứu', '111 Bảo vệ trẻ em'], 'dot', Object.assign({ title: 'Khẩn cấp' }, HALF))], { idle: true }, 1],
    ['safe', 'Ở nhà một mình', 'Khi con ở nhà một mình', color('#ffe9d6'), [title('Khi con ở nhà một mình', 2, 'left'), list(['Khóa cửa, không mở cho người lạ', 'Không dùng bếp, không nghịch ổ điện', 'Không nói qua điện thoại là con ở một mình', 'Có khói hoặc cháy: ra khỏi nhà rồi gọi 114', 'Lo lắng gì thì gọi ba mẹ ngay'], 'num')], { boot: 'every' }],
    ['safe', 'Giờ uống thuốc', 'Giờ uống thuốc', color('#dff0f7'), [face('worried'), title('Đến giờ uống thuốc', 3), say('Uống sau khi ăn, theo đơn bác sĩ. Con nhờ người lớn lấy thuốc giúp.')], { slots: [{ days: W7, date: '', from: 450, to: 465 }, { days: W7, date: '', from: 1140, to: 1155 }], sec: 120 }],
    ['safe', 'Lịch khám, tiêm', 'Lịch khám', color('#dff0f7'), function () { return [count('ngày đi khám', plus(7)), list(['Giờ hẹn: 8:30', 'Nơi khám: …', 'Mang theo sổ khám và thẻ bảo hiểm'], 'dot')]; }, FIRST],
    ['safe', 'Rửa tay', 'Nhắc rửa tay', scene('beach'), [title('Rửa tay đúng cách', 2, 'left'), list(['Làm ướt tay, lấy xà phòng', 'Xoa lòng bàn tay và mu bàn tay', 'Kẽ ngón tay, đầu ngón tay', 'Rửa sạch rồi lau khô'], 'num')], Object.assign({ sec: 60 }, at([17, 45], [17, 55]))],
    ['safe', 'Hôm nay trời mưa', 'Hôm nay trời mưa', color('#bdd1e6'), note('worried', 'Hôm nay có mưa', 'Nhớ mang áo mưa và đi chậm nhé.'), { boot: 'every', sec: 30 }],
    ['safe', 'Trời nắng nóng', 'Trời nắng nóng', color('#ffe59f'), note('wink', 'Hôm nay nắng nóng', 'Đội mũ, uống nhiều nước, đừng chơi ngoài nắng giữa trưa.'), { boot: 'every', sec: 30 }],

    // ---------- Thông báo trong nhà ----------
    ['home', 'Thông báo quan trọng', 'Thông báo quan trọng', color('#8c2f2b'), [title('Thông báo', 3), say('Viết nội dung cần báo ở đây.', { size: 3 }), say('Ba mẹ', { ital: true })], { boot: 'every' }, 1],
    ['home', 'Cúp điện', 'Thông báo cúp điện', color('#26394d'), [title('Lịch cúp điện', 3), say('Ngày mai, từ 8:00 đến 16:00', { size: 3, bold: true }), list(['Sạc đầy điện thoại và đèn pin', 'Tắt máy lạnh, máy tính trước giờ cúp', 'Hạn chế mở tủ lạnh'], 'dot')], { boot: 'every' }],
    ['home', 'Cúp nước', 'Thông báo cúp nước', scene('beach'), [title('Lịch cúp nước', 3), say('Ngày mai, từ 8:00 đến 17:00', { size: 3, bold: true }), say('Nhớ trữ nước tối nay và khóa kỹ vòi.')], { boot: 'every' }],
    ['home', 'Hạn đóng tiền', 'Hạn đóng tiền', color('#fff4d9'), function () { return [count('hạn đóng tiền', plus(5)), list(['Học phí', 'Tiền điện, nước', 'Internet'])]; }, FIRST],
    ['home', 'Thực đơn trong tuần', 'Thực đơn trong tuần', color('#ffe9d6'), [title('Tuần này nhà mình ăn gì?', 2, 'left'), table(W7, [['Trưa', ['Cá kho', 'Thịt luộc', 'Gà rang', 'Đậu sốt cà', 'Tôm rim', 'Bún chả', 'Phở']], ['Tối', ['Canh chua', 'Trứng chiên', 'Canh bí', 'Cá chiên', 'Canh cải', 'Lẩu', 'Cơm tấm']]])], { boot: 'first', idle: true }, 1],
    ['home', 'Kế hoạch cuối tuần', 'Kế hoạch cuối tuần', scene('forest'), [title('Cuối tuần này', 2, 'left'), list(['8:00 Ăn sáng cùng nhau', '9:00 Dọn nhà', '16:00 Đi công viên'], 'dot', Object.assign({ title: 'Thứ Bảy' }, HALF)), list(['8:00 Thăm ông bà', '15:00 Đi siêu thị', '19:30 Xem phim cả nhà'], 'dot', Object.assign({ title: 'Chủ Nhật' }, HALF))], { slots: [{ days: [4], date: '', from: 1080, to: 1320 }, { days: [5, 6], date: '', from: 420, to: 720 }], idle: true }],
    ['home', 'Ảnh gia đình', 'Ảnh gia đình', color('#26394d'), [{ t: 'img', img: '', size: 3, cap: 'Viết chú thích ở đây', align: 'center' }], FIRST, 1],
    ['home', 'Đón khách', 'Chào mừng khách', scene('party'), [title('Chào mừng cả nhà\nđến chơi!', 3), say('Wi‑Fi: tên mạng nhà mình\nMật khẩu: …')], NONE],
    ['home', 'Sắp đi chơi xa', 'Sắp đi chơi xa', scene('beach'), function () { return [count('chuyến đi', plus(14)), list(['Quần áo, đồ bơi', 'Kem chống nắng', 'Giấy tờ, vé', 'Sạc điện thoại'], 'check', { title: 'Cần mang theo' })]; }, FIRST],

    // ---------- Lễ, sinh nhật ----------
    ['fest', 'Đếm ngày sinh nhật', 'Sinh nhật con', scene('party'), function () { return [face('love'), count('sinh nhật con', plus(14)), say('Con muốn mời những bạn nào nhỉ?')]; }, FIRST, 1],
    ['fest', 'Chúc mừng sinh nhật', 'Chúc mừng sinh nhật', scene('party'), note('love', 'Chúc mừng sinh nhật!', 'Chúc con luôn khỏe mạnh, vui vẻ và ngoan ngoãn.'), function () { return on(plus(14)); }],
    ['fest', 'Đếm ngày Tết', 'Đếm ngày Tết', color('#a8232a'), function () { return [face('happy'), count('Tết Nguyên đán', tet()), say('Dọn nhà, gói bánh, chờ lì xì!')]; }, FIRST],
    ['fest', 'Chúc mừng năm mới', 'Chúc mừng năm mới', color('#a8232a'), [face('love'), title('Chúc mừng năm mới', 3), say('An khang thịnh vượng\nVạn sự như ý', { size: 3 })], function () { return on(tet()); }],
    ['fest', 'Tết Trung thu', 'Tết Trung thu', scene('stars'), function () { return [count('Trung thu', moon()), say('Rước đèn, phá cỗ, ngắm trăng cùng cả nhà.')]; }, FIRST],
    ['fest', 'Giáng sinh', 'Giáng sinh', color('#1f5a3c'), function () { return [face('wink'), count('Giáng sinh', next(25, 12)), say('Con đã viết thư cho ông già Noel chưa?')]; }, FIRST],
    ['fest', 'Quốc tế Thiếu nhi 1/6', 'Quốc tế Thiếu nhi', scene('party'), note('proud', 'Chúc mừng ngày của con!', 'Hôm nay con muốn cả nhà mình đi đâu nào?'), function () { return on(next(1, 6)); }],
    ['fest', 'Ngày của mẹ, 8/3, 20/10', 'Chúc mừng mẹ', scene('garden'), note('love', 'Chúc mừng mẹ!', 'Cả nhà cảm ơn mẹ thật nhiều.'), function () { var a = next(8, 3), b = next(20, 10); return on(a < b ? a : b); }],
    ['fest', 'Ngày Nhà giáo 20/11', 'Ngày Nhà giáo Việt Nam', scene('garden'), function () { return [count('ngày Nhà giáo Việt Nam', next(20, 11)), say('Con chuẩn bị thiệp và lời chúc thầy cô nhé.')]; }, FIRST],
    ['fest', 'Nghỉ hè', 'Đếm ngày nghỉ hè', scene('beach'), function () { return [count('kỳ nghỉ hè', next(31, 5)), say('Cố gắng học tốt rồi mình đi chơi!')]; }, FIRST],
    ['fest', 'Ngày giỗ', 'Ngày giỗ', color('#4a3527'), function () { return [count('ngày giỗ ông', plus(10)), say('Cả nhà về quê sum họp. Con nhớ mang quần áo lịch sự.')]; }, FIRST]
  ];

  function val(x) { return JSON.parse(JSON.stringify(typeof x === 'function' ? x() : x)); }
  function plain(s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); }
  window.TEMPLATES = {
    groups: [['hot', 'Hay dùng'], ['day', 'Hằng ngày'], ['study', 'Học tập'], ['chore', 'Việc nhà'], ['love', 'Nhắn con'], ['safe', 'Sức khỏe, an toàn'], ['home', 'Trong nhà'], ['fest', 'Lễ, sinh nhật']],
    /** Tìm trong mọi chủ đề khi có [q], gõ không dấu cũng được. make() trả về phần nội dung và lịch của bảng. */
    find: function (group, q) {
      var w = plain(q || '').split(/\s+/).filter(Boolean);
      return L.filter(function (t) {
        if (!w.length) return group === 'hot' ? t[6] : t[0] === group;
        var s = plain(t[1] + ' ' + t[2] + ' ' + JSON.stringify(val(t[4]))); return w.every(function (x) { return s.indexOf(x) >= 0; });
      }).map(function (t) { return { label: t[1], make: function () { return { name: t[2], bg: val(t[3]), blocks: val(t[4]), more: val(t[5]) }; } }; });
    }
  };
})();
