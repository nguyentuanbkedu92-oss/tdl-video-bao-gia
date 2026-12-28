// TDL_VIDEO_BAO_GIA — dong bo hang doi tu TDL App ve Sheet nay.
// Cai 1 lan: Extensions > Apps Script, dan toan bo file nay, chay ham
// caiDongBo, cap quyen. Sau do trigger 5 phut tu dong bo, khong can Muse.
// Chi ghi gia ban cong khai; khong gia nhap/nha cung cap/chiet khau.
var API = 'https://tdl-app.pages.dev/bao-gia-api?action=sheet-sync';

function caiDongBo() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'dongBo') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('dongBo').timeBased().everyMinutes(5).create();
  dongBo();
}

function dongBo() {
  var res = UrlFetchApp.fetch(API, { muteHttpExceptions: true });
  var data = JSON.parse(res.getContentText());
  if (!data.ok) throw new Error(data.error || 'API loi');
  var sh = SpreadsheetApp.getActive().getSheetByName('HANG_DOI');
  var values = sh.getDataRange().getValues();
  var rowById = {};
  for (var i = 1; i < values.length; i++) rowById[String(values[i][0])] = i + 1;
  data.jobs.forEach(function (job) {
    var bang = (job.rows || []).map(function (r) {
      return r.cong_suat + '|' + r.ma + '|' + r.gia + '|' + (r.nguon || 'Tuấn sửa tay') + '|' + (r.anh || '');
    }).join('\n');
    var row = [job.id, job.danh_muc, job.thang, job.ngay_gia, job.nguon_gia,
      bang, job.status, job.drive_url || job.run_url || '',
      Utilities.formatDate(new Date(job.updatedAt), 'Asia/Ho_Chi_Minh', 'dd/MM/yyyy HH:mm'),
      job.note || '', job.lua_chon_nguon_gia_label || 'Bảng giá trước, thiếu lấy website'];
    if (rowById[job.id]) sh.getRange(rowById[job.id], 1, 1, 11).setValues([row]);
    else sh.appendRow(row);
    napKhoVaPhanBo(job);
  });
}

// ===== Buoc cuoi tu dong: kho + phan bo kenh, khong can Muse =====
// Job Xong + co link Drive -> ghi VIDEO_DA_DUNG (chong trung ID Drive)
// -> nap NGUON_DAI Sheet YouTube He 1 theo LoaiDen, Trang_Thai de trong
// de he phan bo tu keo vao dung kenh. Chong no chua co kenh: chi vao kho.
var YOUTUBE_HE1_ID = '1lYo2_8cJfw8O8_GpKiAOrRd_-koh0eb_BxtCKkRmbDs';
var MAP_LOAI_DEN = {
  'Nguồn DONE': ['Nguondone', 'Kenh_B_Dai'],
  'Đèn pha module khung hộp': ['Đèn pha module hk', 'Kenh_D_Dai'],
  'Đèn pha LED': ['Đèn pha module hk', 'Kenh_D_Dai'],
  'Đèn đường': ['Đèn đường led', 'Kenh_A_Dai'],
  'Đèn nhà xưởng': ['Đèn led nhà xưởng', 'Kenh_I_Dai'],
  'Đèn âm trần / panel / spotlight': ['Đèn âm trần TDL', 'Kenh_G_Dai'],
  'Đèn âm trần panel spotlight': ['Đèn âm trần TDL', 'Kenh_G_Dai'],
  'Đèn chống nổ': ['Đèn chống nổ', ''],
  'Đèn sân vườn / chiếu cây': ['Đèn chiếu cây TDL', 'Kenh_E_Dai'],
  'Đèn sân vườn chiếu cây': ['Đèn chiếu cây TDL', 'Kenh_E_Dai'],
  'Nguồn LED': ['Nguồn philips', 'Kenh_B_Dai'],
  'Nguồn Philips': ['Nguồn philips', 'Kenh_B_Dai'],
  'Chip LED': ['ChipledTDL', 'Kenh_L_Dai']
};

function driveId(url) {
  var m = String(url || '').match(/\/file\/d\/([^/]+)/);
  return m ? m[1] : '';
}

function napKhoVaPhanBo(job) {
  if (job.status !== 'Xong') return;
  var id = driveId(job.drive_url);
  if (!id) return; // chua co Drive (thieu secret) thi cho, khong nap kenh
  var ss = SpreadsheetApp.getActive();
  var kho = ss.getSheetByName('VIDEO_DA_DUNG');
  if (!kho) return;
  var ids = kho.getRange(2, 1, Math.max(kho.getLastRow() - 1, 1), 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) return;
  var map = MAP_LOAI_DEN[job.danh_muc] || [job.danh_muc, ''];
  var ngay = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'dd/MM/yyyy');
  var tieuDe = job.tieu_de_video || ('Báo giá ' + job.danh_muc + ' tháng ' + job.thang);
  kho.appendRow([id, map[0], job.danh_muc, 'Tự động từ app', job.thang, tieuDe,
    job.drive_url, '', '', map[1] ? 'Da_phan_bo' : 'Cho_dang',
    map[1] ? map[1] + ' (Hệ 1)' : '(chờ gán kênh)', ngay,
    'Hệ tự ghi kho + nạp NGUON_DAI theo LoaiDen, chống trùng ID Drive']);
  if (!map[1]) return;
  var yt = SpreadsheetApp.openById(YOUTUBE_HE1_ID).getSheetByName('NGUON_DAI');
  yt.appendRow([tieuDe, 'https://drive.google.com/file/d/' + id + '/view',
    map[0], ngay, '', '', '', 'TDL_VIDEO_BAO_GIA']);
}
