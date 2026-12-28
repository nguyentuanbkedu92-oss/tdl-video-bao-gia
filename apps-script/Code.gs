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
  });
}
