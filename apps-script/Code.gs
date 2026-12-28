// TDL_VIDEO_BAO_GIA — dong bo hang doi tu TDL App ve Sheet nay.
// Cai 1 lan: Extensions > Apps Script, dan toan bo file nay, chay ham
// caiDongBo, cap quyen. Sau do trigger 5 phut tu dong bo, khong can Muse.
// Chi ghi gia ban cong khai; khong gia nhap/nha cung cap/chiet khau.
var API = 'https://tdl-app.pages.dev/bao-gia-api?action=sheet-sync';

// ===== Menu chay tay trong Sheet =====
// Tai lai Sheet la thay menu "💰 Video báo giá" tren thanh menu.
// Tuan tu bam duoc, khong can Muse: dong bo ngay, luu Drive + phan bo
// ngay (cung ham dongBo: job Xong tu luu Drive, ghi kho, nap kenh),
// mo ke hoach thang, mo huong dan.
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('💰 Video báo giá')
    .addItem('Đồng bộ ngay', 'menuDongBoNgay')
    .addItem('Lưu Drive + phân bổ ngay', 'menuLuuDrivePhanBoNgay')
    .addSeparator()
    .addItem('Mở kế hoạch tháng', 'menuMoKeHoachThang')
    .addItem('Hướng dẫn', 'menuMoHuongDan')
    .addToUi();
}

function menuDongBoNgay() {
  dongBo();
  SpreadsheetApp.getUi().alert('Đã đồng bộ xong. Job mới từ app đã ghi vào tab HANG_DOI.');
}

function menuLuuDrivePhanBoNgay() {
  dongBo();
  SpreadsheetApp.getUi().alert('Đã chạy lưu Drive + phân bổ. Video Xong đã tự lưu Drive, ghi tab VIDEO_DA_DUNG và nạp kênh theo loại đèn (chống trùng).');
}

function menuMoKeHoachThang() {
  var sh = SpreadsheetApp.getActive().getSheetByName('KE_HOACH_THANG');
  if (sh) SpreadsheetApp.getActive().setActiveSheet(sh);
  else SpreadsheetApp.getUi().alert('Chưa có tab KE_HOACH_THANG.');
}

function menuMoHuongDan() {
  var sh = SpreadsheetApp.getActive().getSheetByName('HUONG_DAN');
  if (sh) SpreadsheetApp.getActive().setActiveSheet(sh);
  else SpreadsheetApp.getUi().alert('Chưa có tab HUONG_DAN.');
}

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
    var linkDrive = null;
    try { linkDrive = napKhoVaPhanBo(job); }
    catch (e) { job._loi_drive = 'loi: ' + e.message; }
    if (linkDrive) row[7] = linkDrive;
    if (job._loi_drive) row[9] = (row[9] ? row[9] + ' | ' : '') +
      'Chua luu Drive: ' + job._loi_drive + ' (bam menu Luu Drive + phan bo ngay de thu lai)';
    if (rowById[job.id]) sh.getRange(rowById[job.id], 1, 1, 11).setValues([row]);
    else sh.appendRow(row);
  });
}

// ===== Buoc cuoi tu dong: luu Drive + kho + phan bo, khong can Muse =====
// KHONG can OAUTH_CLIENT_ID/SECRET/REFRESH_TOKEN: script nay chay bang
// quyen Google cua Tuan. Job Xong co link R2 (bao-gia-api?action=output)
// -> tu tai mp4/png/txt ve luu Drive Video dau ra/Video Bao Gia/<nam-thang>/
// <danh muc>/ bang DriveApp -> ghi VIDEO_DA_DUNG (chong trung ID Drive)
// -> nap NGUON_DAI Sheet YouTube He 1 theo LoaiDen. Chong no chua co kenh:
// chi vao kho Cho_dang.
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

function thuMucCon(parent, ten) {
  var it = parent.getFoldersByName(ten);
  return it.hasNext() ? it.next() : parent.createFolder(ten);
}

function luuFileDrive(folder, ten, blob) {
  var it = folder.getFilesByName(ten);
  if (it.hasNext()) return it.next(); // chay lai khong tao trung
  var f = folder.createFile(blob.setName(ten));
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return f;
}

// Tai video/thumbnail/mo-ta tu R2 app ve Drive bang quyen Tuan.
// Tra {id, url, thumb, mota} hoac null neu chua tai duoc (lan sau thu lai).
function luuDriveTuR2(job) {
  var base = String(job.drive_url || '');
  if (base.indexOf('bao-gia-api?action=output') < 0) {
    job._loi_drive = 'link khong phai R2 output: ' + base;
    return null;
  }
  var thang = String(job.thang || '').split('/'); // m/yyyy
  var namThang = thang.length === 2
    ? thang[1] + '-' + ('0' + thang[0]).slice(-2) : 'khac';
  var folder = DriveApp.getRootFolder();
  ['Video đầu ra', 'Video Báo Giá', namThang, job.danh_muc].forEach(function (ten) {
    folder = thuMucCon(folder, ten);
  });
  var slug = String(job.id).toLowerCase();
  var kinds = [['mp4', 'video-bao-gia-' + slug + '.mp4'],
    ['png', 'thumbnail-' + slug + '.png'], ['txt', 'mo-ta-' + slug + '.txt']];
  var files = {};
  var loi = [];
  for (var i = 0; i < kinds.length; i++) {
    // Id job goc co chu hoa (BG-...) con file R2 luu thuong: ha thuong
    // id trong URL, tranh endpoint tra 400 id/kind khong hop le.
    var url = base.replace(/kind=[a-z]+/i, 'kind=' + kinds[i][0])
      .replace(/([?&]id=)([^&]+)/, function (m, p, v) {
        return p + encodeURIComponent(decodeURIComponent(v).toLowerCase());
      });
    var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true,
      followRedirects: true, validateHttpsCertificates: true,
      headers: { 'User-Agent': 'Mozilla/5.0 TDL-Video-Bao-Gia' } });
    var code = res.getResponseCode();
    if (code !== 200) {
      loi.push(kinds[i][0] + ' HTTP ' + code + ' ' +
        String(res.getContentText() || '').slice(0, 120));
      continue;
    }
    files[kinds[i][0]] = luuFileDrive(folder, kinds[i][1], res.getBlob());
  }
  // mp4 la bat buoc; png/txt thieu van ghi kho, ghi ro loi de kiem tra.
  if (!files.mp4) { job._loi_drive = loi.join('; '); return null; }
  if (loi.length) job._loi_drive = 'thieu file phu: ' + loi.join('; ');
  return { id: files.mp4.getId(), url: files.mp4.getUrl(),
    thumb: files.png ? files.png.getUrl() : '',
    mota: files.txt ? files.txt.getUrl() : '' };
}

// Bao app da luu Drive + ghi kho xong de app xoa ban tam R2 (0 phi dung
// luong). Xac thuc bang Google ID token cua chu tai khoan; loi xac nhan
// khong lam hong viec luu Drive, lan dong bo sau thu lai.
function xacNhanDaLuuDrive(job, driveUrl) {
  try {
    UrlFetchApp.fetch('https://tdl-app.pages.dev/bao-gia-api', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + ScriptApp.getIdentityToken() },
      payload: JSON.stringify({ action: 'confirm-drive-saved', id: job.id, drive_url: driveUrl })
    });
  } catch (e) { /* giu R2, lan sau xac nhan lai */ }
}

function napKhoVaPhanBo(job) {
  if (job.status !== 'Xong') return;
  var id = driveId(job.drive_url);
  var driveUrl = job.drive_url, thumb = '', mota = '';
  if (!id) { // link R2: tu luu Drive bang DriveApp, khong can OAuth secret
    var luu = luuDriveTuR2(job);
    if (!luu) return; // chua tai duoc thi cho lan dong bo sau
    id = luu.id; driveUrl = luu.url; thumb = luu.thumb; mota = luu.mota;
  }
  var ss = SpreadsheetApp.getActive();
  var kho = ss.getSheetByName('VIDEO_DA_DUNG');
  if (!kho) return;
  var ids = kho.getRange(2, 1, Math.max(kho.getLastRow() - 1, 1), 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) { xacNhanDaLuuDrive(job, driveUrl); return driveUrl; }
  var map = MAP_LOAI_DEN[job.danh_muc] || [job.danh_muc, ''];
  var ngay = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'dd/MM/yyyy');
  var tieuDe = job.tieu_de_video || ('Báo giá ' + job.danh_muc + ' tháng ' + job.thang);
  kho.appendRow([id, map[0], job.danh_muc, 'Tự động từ app', job.thang, tieuDe,
    driveUrl, thumb, mota, map[1] ? 'Da_phan_bo' : 'Cho_dang',
    map[1] ? map[1] + ' (Hệ 1)' : '(chờ gán kênh)', ngay,
    'Apps Script tự lưu Drive (quyền Tuấn, không OAuth secret) + ghi kho + nạp NGUON_DAI theo LoaiDen, chống trùng ID Drive']);
  if (!map[1]) { xacNhanDaLuuDrive(job, driveUrl); return driveUrl; }
  var yt = SpreadsheetApp.openById(YOUTUBE_HE1_ID).getSheetByName('NGUON_DAI');
  yt.appendRow([tieuDe, 'https://drive.google.com/file/d/' + id + '/view',
    map[0], ngay, '', '', '', 'TDL_VIDEO_BAO_GIA']);
  xacNhanDaLuuDrive(job, driveUrl);
  return driveUrl;
}
