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
  var kq = dongBo();
  SpreadsheetApp.getUi().alert('Đã đồng bộ xong. ' + kq);
}

function menuLuuDrivePhanBoNgay() {
  // Bao ket qua that tung job, khong bao thanh cong chung chung khi con
  // job chua luu duoc Drive (ghi chu HANG_DOI giu loi de thu lai).
  var kq = dongBo();
  SpreadsheetApp.getUi().alert('Đã chạy lưu Drive + phân bổ.\n' + kq);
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
  var tomTat = [];
  data.jobs.forEach(function (job) {
    var bang = (job.rows || []).map(function (r) {
      return r.cong_suat + '|' + r.ma + '|' + r.gia + '|' + (r.nguon || 'Tuấn sửa tay') + '|' + (r.anh || '');
    }).join('\n');
    var row = [job.id, job.danh_muc, job.thang, job.ngay_gia, job.nguon_gia,
      bang, job.status, job.drive_url || job.run_url || '',
      Utilities.formatDate(new Date(job.updatedAt), 'Asia/Ho_Chi_Minh', 'dd/MM/yyyy HH:mm'),
      job.note || '', job.lua_chon_nguon_gia_label || 'Bảng giá trước, thiếu lấy website'];
    var linkDrive = null;
    // Job Xong ma chua co link Drive that (link R2 tam, hoac ghi chu cu
    // "Chua luu Drive") thi MOI lan dong bo/menu deu thu luu lai, khong
    // bo qua vi cung danh muc/thang voi video da co trong kho.
    try { linkDrive = napKhoVaPhanBo(job); }
    catch (e) { job._loi_drive = 'loi: ' + e.message; }
    if (linkDrive) {
      row[7] = linkDrive;
      // Luu Drive xong: xoa ghi chu loi cu, ghi ket qua that.
      row[9] = job._thong_bao || 'Đã lưu Drive + ghi kho VIDEO_DA_DUNG.';
      if (job._loi_drive) row[9] += ' (file phụ: ' + job._loi_drive + ')';
    } else if (job._loi_drive) {
      row[9] = (row[9] ? row[9] + ' | ' : '') +
        'Chua luu Drive: ' + job._loi_drive + ' (bam menu Luu Drive + phan bo ngay de thu lai)';
    }
    if (rowById[job.id]) sh.getRange(rowById[job.id], 1, 1, 11).setValues([row]);
    else sh.appendRow(row);
    if (job.status === 'Xong') tomTat.push(job.id + ': ' +
      (linkDrive ? (job._thong_bao || 'đã lưu Drive') : 'CHƯA lưu Drive — ' + (job._loi_drive || 'chưa rõ lỗi')));
  });
  var don = quetDonR2();
  if (don) tomTat.push(don);
  return tomTat.length ? tomTat.join('\n') : 'Chưa có job Xong nào cần lưu Drive.';
}

// Quet don R2 tam sau moi lan dong bo (trigger 5 phut + menu): API chi
// xoa output cua job DA co link Drive that, chua luu Drive giu nguyen.
function quetDonR2() {
  try {
    var res = UrlFetchApp.fetch('https://tdl-app.pages.dev/bao-gia-api', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' +
        (ScriptApp.getIdentityToken() || ScriptApp.getOAuthToken()) },
      payload: JSON.stringify({ action: 'cleanup-r2' })
    });
    if (res.getResponseCode() !== 200)
      return 'Quét dọn R2 chưa chạy: HTTP ' + res.getResponseCode() + ' ' +
        String(res.getContentText() || '').slice(0, 150);
    var d = JSON.parse(res.getContentText());
    return 'Quét dọn R2: đã xóa ' + (d.cleaned || 0) +
      ' video tạm đã lưu Drive, giữ ' + (d.kept || 0) + ' chưa lưu Drive.';
  } catch (e) { return 'Quét dọn R2 lỗi: ' + e.message; }
}

// ===== Buoc cuoi tu dong: luu Drive + kho + phan bo, khong can Muse =====
// KHONG can OAUTH_CLIENT_ID/SECRET/REFRESH_TOKEN: script nay chay bang
// quyen Google cua Tuan. Job Xong co link R2 (bao-gia-api?action=output)
// -> tu tai mp4/png/txt ve luu Drive Video dau ra/Video Bao Gia/<nam-thang>/
// <danh muc>/ bang DriveApp -> ghi VIDEO_DA_DUNG (chong trung ID Drive)
// -> nap NGUON_DAI Sheet YouTube He 1 theo LoaiDen. Tuan chot 28/12/2026:
// LoaiDen Den chong no gan Kenh_I (cong nghiep gan nhat).
var YOUTUBE_HE1_ID = '1lYo2_8cJfw8O8_GpKiAOrRd_-koh0eb_BxtCKkRmbDs';
var MAP_LOAI_DEN = {
  'Nguồn DONE': ['Nguondone', 'Kenh_B_Dai'],
  'Đèn pha module khung hộp': ['Đèn pha module hk', 'Kenh_D_Dai'],
  'Đèn pha LED': ['Đèn pha module hk', 'Kenh_D_Dai'],
  'Đèn đường': ['Đèn đường led', 'Kenh_A_Dai'],
  'Đèn nhà xưởng': ['Đèn led nhà xưởng', 'Kenh_I_Dai'],
  'Đèn âm trần / panel / spotlight': ['Đèn âm trần TDL', 'Kenh_G_Dai'],
  'Đèn âm trần panel spotlight': ['Đèn âm trần TDL', 'Kenh_G_Dai'],
  'Đèn chống nổ': ['Đèn chống nổ', 'Kenh_I_Dai'],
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
    // drive_url trong/trong link khac: dung thang output theo ma job
    // (id ha thuong dung ten file R2), khong bo qua job Xong.
    base = 'https://tdl-app.pages.dev/bao-gia-api?action=output&id=' +
      encodeURIComponent(String(job.id).toLowerCase()) + '&kind=mp4';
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
    var url = (base.replace(/kind=[a-z0-9]+/i, 'kind=' + kinds[i][0]) + '&cb=' + Date.now())
      .replace(/([?&]id=)([^&]+)/, function (m, p, v) {
        return p + encodeURIComponent(decodeURIComponent(v).toLowerCase());
      });
    // Thu 2 cach: UA trinh duyet truoc, loi thi UA mac dinh Apps Script.
    var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true,
      followRedirects: true, validateHttpsCertificates: true,
      headers: { 'User-Agent': 'Mozilla/5.0 TDL-Video-Bao-Gia' } });
    if (res.getResponseCode() !== 200) {
      url = url.replace(/([?&]cb=)[^&]+/, '$1' + Date.now() + '-2');
      res = UrlFetchApp.fetch(url, { muteHttpExceptions: true,
        followRedirects: true, validateHttpsCertificates: true });
    }
    var code = res.getResponseCode();
    if (code !== 200) {
      loi.push(kinds[i][0] + ' HTTP ' + code + ' ' +
        String(res.getContentText() || '').slice(0, 120) + ' URL=' + url);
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
function xacNhanDaLuuDrive(job, driveUrl, info) {
  // Ghi ket qua THAT vao ghi chu HANG_DOI (qua job._thong_bao), khong
  // nuot loi: xoa duoc R2 thi ghi da xoa, khong thi ghi HTTP + ly do API
  // tra ve de lan dong bo sau thu lai va Tuan/Muse thay ro diem ket.
  var ketQua;
  try {
    var res = UrlFetchApp.fetch('https://tdl-app.pages.dev/bao-gia-api', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      // getIdentityToken() tra null khi scope openid chua cap trong
      // phien chay nay; dung OAuth access token, API xac thuc thang
      // voi Google tokeninfo/userinfo dung email chu tai khoan.
      headers: { Authorization: 'Bearer ' +
        (ScriptApp.getIdentityToken() || ScriptApp.getOAuthToken()) },
      payload: JSON.stringify(Object.assign({ action: 'confirm-drive-saved',
        id: job.id, drive_url: driveUrl }, info || {}))
    });
    var code = res.getResponseCode();
    var body = String(res.getContentText() || '').slice(0, 200);
    ketQua = code === 200
      ? 'Đã xóa bản tạm R2 (0 phí dung lượng).'
      : 'CHƯA xóa R2 tạm: HTTP ' + code + ' ' + body + ' (lần đồng bộ sau tự thử lại)';
  } catch (e) {
    ketQua = 'CHƯA xóa R2 tạm: lỗi gọi API ' + e.message + ' (lần đồng bộ sau tự thử lại)';
  }
  job._thong_bao = (job._thong_bao ? job._thong_bao + ' ' : '') + ketQua;
  return ketQua;
}

function napKhoVaPhanBo(job) {
  if (job.status !== 'Xong') return;
  var ss = SpreadsheetApp.getActive();
  var kho = ss.getSheetByName('VIDEO_DA_DUNG');
  if (!kho) { job._loi_drive = 'thieu tab VIDEO_DA_DUNG'; return; }
  var rows = kho.getDataRange().getValues();
  // Chong trung theo MA JOB: job nay da ghi kho roi thi tra link Drive
  // cu, xac nhan xoa R2, khong ghi/nạp lai. Khong chan chi vi cung
  // danh muc/thang/LoaiDen voi video khac.
  for (var r = 1; r < rows.length; r++) {
    if (String(rows[r][3]) === String(job.id) && rows[r][6]) {
      job._thong_bao = 'Đã lưu Drive + ghi kho từ trước (' + rows[r][9] + '), không ghi trùng.';
      var mTrung = String(rows[r][12] || '').match(/TRÙNG mã[^:]*:\s*([^—]+)/);
      var mapCu = MAP_LOAI_DEN[job.danh_muc] || [job.danh_muc, ''];
      xacNhanDaLuuDrive(job, String(rows[r][6]), {
        kenh_dich: mapCu[1] ? mapCu[1].replace(/_Dai$/, '') : '',
        trang_thai_nap_kenh: String(rows[r][9] || ''),
        ly_do_trung_ma: mTrung ? mTrung[1].trim() : '' });
      return String(rows[r][6]);
    }
  }
  var id = driveId(job.drive_url);
  var driveUrl = job.drive_url, thumb = '', mota = '';
  if (!id) { // link R2: tu luu Drive bang DriveApp, khong can OAuth secret
    var luu = luuDriveTuR2(job);
    if (!luu) return; // chua tai duoc thi lan dong bo/menu sau thu lai
    id = luu.id; driveUrl = luu.url; thumb = luu.thumb; mota = luu.mota;
  }
  // Chong trung theo ID Drive.
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === id) {
      job._thong_bao = 'Đã có trong kho VIDEO_DA_DUNG (ID Drive trùng), không ghi/nạp trùng.';
      xacNhanDaLuuDrive(job, driveUrl, {
        kenh_dich: (MAP_LOAI_DEN[job.danh_muc] || ['', ''])[1].replace(/_Dai$/, ''),
        trang_thai_nap_kenh: String(rows[i][9] || '') });
      return driveUrl;
    }
  }
  var map = MAP_LOAI_DEN[job.danh_muc] || [job.danh_muc, ''];
  var ngay = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'dd/MM/yyyy');
  var tieuDe = job.tieu_de_video || ('Báo giá ' + job.danh_muc + ' tháng ' + job.thang);
  var maJob = (job.rows || []).map(function (x) { return String(x.ma || ''); })
    .filter(function (x) { return x; });
  // Chong trung theo MA SAN PHAM: ma cua job da xuat hien trong tieu de/
  // ghi chu video cung danh muc + thang da ghi kho (vd video lo thang 1
  // da xep kenh) thi van luu Drive + ghi kho, nhung danh dau
  // Khong_day_trung, ghi ro ma trung, KHONG nap NGUON_DAI/kenh trung.
  var maTrung = [];
  for (var k = 1; k < rows.length; k++) {
    if (String(rows[k][2]) !== String(job.danh_muc) ||
        String(rows[k][4]) !== String(job.thang)) continue;
    var hay = String(rows[k][5]) + ' ' + String(rows[k][12]);
    maJob.forEach(function (ma) {
      // Khop tron ma, tranh ma ngan nam trong ma dai hon (D100 trong D100-1).
      var re = new RegExp(ma.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![0-9A-Za-z-])');
      if (re.test(hay) && maTrung.indexOf(ma) < 0) maTrung.push(ma);
    });
  }
  var trungMa = maTrung.length > 0;
  var trangThai = trungMa ? 'Khong_day_trung' : (map[1] ? 'Da_phan_bo' : 'Cho_dang');
  kho.appendRow([id, map[0], job.danh_muc, job.id, job.thang, tieuDe,
    driveUrl, thumb, mota, trangThai,
    trungMa ? '(không nạp kênh — trùng mã)' : (map[1] ? map[1] + ' (Hệ 1)' : '(chờ gán kênh)'), ngay,
    'Apps Script tự lưu Drive (quyền Tuấn, không OAuth secret) + ghi kho. Mã job: ' + job.id +
    '. Mã sản phẩm: ' + maJob.join(', ') +
    (trungMa ? '. TRÙNG mã với video ' + job.danh_muc + ' tháng ' + job.thang +
      ' đã ghi kho/xếp kênh: ' + maTrung.join(', ') + ' — không nạp NGUON_DAI/kênh trùng.'
      : '. Nạp NGUON_DAI theo LoaiDen, chống trùng mã job/ID Drive/mã sản phẩm.')]);
  if (trungMa) {
    job._thong_bao = 'Đã lưu Drive + ghi kho, nhưng TRÙNG mã ' + maTrung.join(', ') +
      ' với video ' + job.danh_muc + ' tháng ' + job.thang +
      ' đã xếp kênh nên không nạp kênh trùng.';
    xacNhanDaLuuDrive(job, driveUrl, {
      kenh_dich: map[1] ? map[1].replace(/_Dai$/, '') : '',
      trang_thai_nap_kenh: 'Khong_day_trung', ly_do_trung_ma: maTrung.join(', ') });
    return driveUrl;
  }
  if (!map[1]) {
    job._thong_bao = 'Đã lưu Drive + ghi kho, chờ gán kênh.';
    xacNhanDaLuuDrive(job, driveUrl, { kenh_dich: '',
      trang_thai_nap_kenh: 'Cho_gan_kenh' });
    return driveUrl;
  }
  var yt = SpreadsheetApp.openById(YOUTUBE_HE1_ID).getSheetByName('NGUON_DAI');
  // Chong trung ID Drive trong NGUON_DAI truoc khi nap.
  var nguon = yt.getDataRange().getValues();
  var daNap = nguon.some(function (row) {
    return row.join(' ').indexOf(id) >= 0;
  });
  if (!daNap) {
    yt.appendRow([tieuDe, 'https://drive.google.com/file/d/' + id + '/view',
      map[0], ngay, '', '', '', 'TDL_VIDEO_BAO_GIA']);
  }
  job._thong_bao = 'Đã lưu Drive + ghi kho + nạp NGUON_DAI ' + map[1] +
    ' (kênh tự lấy theo khung).';
  xacNhanDaLuuDrive(job, driveUrl, {
    kenh_dich: map[1].replace(/_Dai$/, ''), trang_thai_nap_kenh: 'Da_phan_bo' });
  return driveUrl;
}
