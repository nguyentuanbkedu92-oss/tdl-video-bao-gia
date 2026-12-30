#!/usr/bin/env python3
"""He video bao gia TDL - tu chay tren GitHub Actions, khong phu thuoc Muse.

Dau vao: file JSON trong data/ (danh muc, thang, rows gia ban, kich ban giong doc).
Dau ra: output/video-bao-gia.mp4 + thumbnail.png + mo-ta.txt

Giong doc giong he lam video anh: edge-tts HoaiMy/NamMinh thu lai 3 lan,
hong thi tu chuyen Piper tieng Viet chay ngay tren may GitHub (khong key, 0 dong).
"""
import asyncio
import io
import json
import os
import re
import subprocess
import sys
import urllib.request

from PIL import Image, ImageDraw, ImageFont

W, H = 1920, 1080
NAVY, ORANGE, WHITE, LIGHT = (10, 32, 64), (245, 124, 0), (255, 255, 255), (203, 220, 245)
ROW_A, ROW_B, DARK = (255, 255, 255), (232, 240, 252), (18, 32, 54)
ZALO = "0986474671"
GIONG = ["vi-VN-HoaiMyNeural", "vi-VN-NamMinhNeural"]  # giong he lam video anh
PIPER_VOICE = "vi_VN-vais1000-medium"

FONT_CANDIDATES_BOLD = [
    "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]
FONT_CANDIDATES_REG = [
    "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
]


def font_path(cands):
    for p in cands:
        if os.path.exists(p):
            return p
    raise RuntimeError("khong tim thay font tieng Viet")


def font(size, bold=True):
    return ImageFont.truetype(
        font_path(FONT_CANDIDATES_BOLD if bold else FONT_CANDIDATES_REG), size)


def _watt(row):
    m=re.search(r"\d+(?:\.\d+)?",str(row.get("cong_suat","")))
    return float(m.group()) if m else 0

def _family(ma):
    return re.sub(r"[-/]?\d+(?:\.\d+)?[A-Z]*$","",re.sub(r"-RGB$","",str(ma),flags=re.I),flags=re.I)

def sort_rows(rows):
    """Het mot mau/ho roi sang mau khac; trong mau cong suat nho->lon."""
    fam_order={}
    for i,r in enumerate(rows):
        fam_order.setdefault(_family(r.get("ma","")),i)
    return sorted(rows,key=lambda r:(fam_order[_family(r.get("ma",""))],_watt(r),str(r.get("ma",""))))

def watt_range(rows):
    vals=[r for r in rows if _watt(r)>0]
    if not vals: return rows[0]["cong_suat"]+" – "+rows[-1]["cong_suat"]
    lo=min(vals,key=_watt); hi=max(vals,key=_watt)
    return lo["cong_suat"] if lo is hi else lo["cong_suat"]+" – "+hi["cong_suat"]

CTA="Chụp mã gửi Zalo 0986474671 để báo giá/chốt đơn"
def clean_note(text):
    text=str(text or "")
    return CTA if ("tồn kho" in text or "tương thích" in text) else text

def base():
    img = Image.new("RGB", (W, H), NAVY)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, 118], fill=WHITE)
    d.rectangle([0, 118, W, 128], fill=ORANGE)
    d.text((70, 22), "THÀNH ĐẠT LED - TDL", font=font(52), fill=NAVY)
    d.text((70, 78), "Bừng sáng không gian", font=font(26, False), fill=(90, 110, 140))
    t, f = f"Zalo/Hotline: {ZALO}", font(46)
    d.text((W - 70 - d.textlength(t, font=f), 34), t, font=f, fill=ORANGE)
    d.rectangle([0, H - 26, W, H], fill=ORANGE)
    return img, d


def center(d, y, text, size, fill=WHITE, bold=True):
    f = font(size, bold)
    d.text(((W - d.textlength(text, font=f)) / 2, y), text, font=f, fill=fill)


_IMG_CACHE = {}


def fetch_image(url):
    """Tai anh san pham theo link trong bao gia; hong thi tra None, khong khoa video."""
    url = str(url or "").strip()
    if not url.startswith(("http://", "https://")):
        return None
    if url in _IMG_CACHE:
        return _IMG_CACHE[url]
    img = None
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=20) as resp:
            raw = resp.read(8 * 1024 * 1024)
        img = Image.open(io.BytesIO(raw)).convert("RGB")
        print(f"[anh] OK {url[:90]} {img.size}", flush=True)
    except Exception as e:  # noqa: BLE001
        print(f"[anh] hong, bo qua: {url[:90]} ({e})", flush=True)
    _IMG_CACHE[url] = img
    return img


def paste_contain(base_img, src, box):
    """Chen anh contain trong khung nen trang, khong cat anh."""
    x0, y0, x1, y1 = box
    d = ImageDraw.Draw(base_img)
    d.rounded_rectangle([x0, y0, x1, y1], radius=12, fill=WHITE)
    if src is None:
        return
    im = src.copy()
    # Cat vien trang quanh san pham de anh hien to hon trong o nho
    gray = im.convert("L").point(lambda p: 255 if p < 245 else 0)
    bbox = gray.getbbox()
    if bbox:
        pad = 6
        im = im.crop((max(0, bbox[0] - pad), max(0, bbox[1] - pad),
                      min(im.width, bbox[2] + pad), min(im.height, bbox[3] + pad)))
    im.thumbnail((x1 - x0 - 8, y1 - y0 - 8))
    base_img.paste(im, (x0 + (x1 - x0 - im.width) // 2,
                        y0 + (y1 - y0 - im.height) // 2))


def make_slides(data, outdir):
    rows = sort_rows(data["rows"])
    data["rows"]=rows
    slides = []
    img, d = base()
    title = f"BẢNG GIÁ {data['danh_muc'].upper()}"
    size = 118
    while size > 56 and d.textlength(title, font=font(size)) > W - 140:
        size -= 6
    center(d, 240, title, size)
    center(d, 385, f"Tháng {data['thang']}", 92, fill=ORANGE)
    center(d, 525, f"{len(rows)} mã phổ biến  •  {watt_range(rows)}",
           56, fill=LIGHT, bold=False)
    hero = fetch_image(data.get("anh_dai_dien") or
                       next((r.get("anh") for r in rows if r.get("anh")), ""))
    if hero is not None:
        paste_contain(img, hero, [W // 2 - 330, 600, W // 2 + 330, 960])
        d = ImageDraw.Draw(img)
        center(d, 975, "Xem bảng giá trên màn hình — cần mã nào chụp lại gửi Zalo",
               40, fill=LIGHT, bold=False)
    else:
        center(d, 640, data.get("dong_nguon_gia", f"Giá bán đang hiện trên web  {data['nguon_gia']}"), 44, bold=False)
        center(d, 760, "Xem bảng giá trên màn hình — cần mã nào chụp lại gửi Zalo",
               46, fill=LIGHT, bold=False)
    p = os.path.join(outdir, "slide1.png"); img.save(p); slides.append(p)
    img.save(os.path.join(outdir, "thumbnail.png"))

    pages = [rows[i:i + 5] for i in range(0, len(rows), 5)]
    for pi, page in enumerate(pages):
        img, d = base()
        d.text((70, 142), f"{data['danh_muc']} {watt_range(page)}",
               font=font(62), fill=WHITE)
        x0, x1, y = 70, W - 70, 228
        co_anh = any(r.get("anh") for r in page)
        cot_cs = x0 + 230 if co_anh else x0 + 40
        cot_ma = x0 + 620 if co_anh else x0 + 470
        d.rounded_rectangle([x0, y, x1, y + 68], radius=16, fill=ORANGE)
        headers = [(cot_cs, "CÔNG SUẤT"), (cot_ma, "MÃ SẢN PHẨM"),
                   (x1 - 430, "GIÁ BÁN")]
        if co_anh:
            headers.insert(0, (x0 + 40, "ẢNH"))
        for cx, label in headers:
            d.text((cx, y + 10), label, font=font(42), fill=WHITE)
        y += 80
        for i, r in enumerate(page):
            d.rounded_rectangle([x0, y, x1, y + 102], radius=14,
                                fill=ROW_A if i % 2 == 0 else ROW_B)
            if co_anh:
                paste_contain(img, fetch_image(r.get("anh")),
                              [x0 + 10, y + 5, x0 + 212, y + 97])
                d = ImageDraw.Draw(img)
            d.text((cot_cs, y + 25), r["cong_suat"], font=font(50), fill=DARK)
            d.text((cot_ma, y + 27), r["ma"], font=font(46), fill=DARK)
            f = font(54)
            d.text((x1 - 40 - d.textlength(r["gia"], font=f), y + 21), r["gia"],
                   font=f, fill=ORANGE)
            y += 114
        note = (clean_note(data.get("ghi_chu_trang1", CTA))
                if pi == 0 else
                clean_note(data.get("ghi_chu_trang", CTA)))
        center(d, y + 18, note, 40, fill=LIGHT, bold=False)
        p = os.path.join(outdir, f"slide{pi + 2}.png"); img.save(p); slides.append(p)

    img, d = base()
    center(d, 210, "CHỐT GIÁ NHANH QUA ZALO", 84)
    lines = [data.get("dong_gia_chot", f"Giá bán hiện trên web ngày {data['ngay_gia']}"),
             "Mua số lượng / mua sỉ: nhắn Zalo để báo giá riêng",
             CTA]
    y = 380
    for line in lines:
        center(d, y, "•  " + line, 50, fill=LIGHT, bold=False)
        y += 92
    d.rounded_rectangle([W / 2 - 560, 700, W / 2 + 560, 860], radius=28, fill=ORANGE)
    center(d, 728, f"Zalo: {ZALO}", 84)
    center(d, 905, CTA, 44, bold=False)
    p = os.path.join(outdir, f"slide{len(slides) + 1}.png"); img.save(p); slides.append(p)
    return slides


async def _edge(text, path, voice):
    import edge_tts
    await edge_tts.Communicate(text, voice).save(path)


def voice_piper(text, path):
    subprocess.run([sys.executable, "-m", "piper.download_voices", PIPER_VOICE],
                   check=True, capture_output=True)
    wav = path.rsplit(".", 1)[0] + ".wav"
    subprocess.run([sys.executable, "-m", "piper", "-m", PIPER_VOICE, "-f", wav],
                   input=text.encode(), check=True, capture_output=True)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", wav, "-ar", "48000", path],
                   check=True)
    return "piper"


def make_voice(text, path, idx):
    """Edge-tts nhu he video anh, hong thi Piper. Tra ve ten giong da dung."""
    for lan in range(3):
        voice = GIONG[(idx + lan) % len(GIONG)]
        try:
            asyncio.run(_edge(text, path, voice))
            if os.path.getsize(path) > 1000:
                return voice
        except Exception as e:  # noqa: BLE001
            print(f"[tts] {voice} loi lan {lan + 1}: {e}", flush=True)
    print("[tts] edge-tts hong, chuyen Piper", flush=True)
    return voice_piper(text, path)


def duration(path):
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", path])
    return float(out)


def make_title(data):
    """Bao gia <danh muc> thang <m>/<nam> | <ma trong tam>, toi da 100 ky tu."""
    prefix = f"Báo giá {data['danh_muc']} tháng {data['thang']} | "
    rows = data["rows"]
    chosen=[]
    for r in rows:
        cand=prefix+", ".join(chosen+[r["ma"]])
        if len(cand)<=100: chosen.append(r["ma"])
    return prefix + ", ".join(chosen)


def generic_scripts(data, n_slides):
    rows = sort_rows(data["rows"])
    scripts = [
        f"Thành Đạt LED báo giá {data['danh_muc']} tháng {data['thang']}. "
        f"{len(rows)} mã phổ biến từ {watt_range(rows).replace(' – ',' đến ')}, "
        "giá bán lẻ theo bảng giá Thành Đạt. Anh em xem bảng giá trên màn hình, "
        "cần mã nào chụp lại gửi Zalo."]
    pages = [rows[i:i + 5] for i in range(0, len(rows), 5)]
    for page in pages:
        scripts.append(
            f"Nhóm {watt_range(page).replace(' – ',' đến ')}. "
            "Giá từng mã hiện rõ trên màn hình. Lưu ý chọn đúng thông số "
            "theo nhu cầu thực tế. Chụp mã gửi Zalo để báo giá và chốt đơn.")
    scripts.append(
        f"Giá trên là giá bán lẻ bảng giá Thành Đạt ngày {data.get('ngay_gia', '')}. "
        "Mua số lượng hoặc mua sỉ, nhắn Zalo không chín tám sáu, bốn bảy bốn, "
        "sáu bảy một để Thành Đạt báo giá và chốt đơn.")
    return scripts[:n_slides]


def upload_output(slug_id, outdir):
    """Luu video/thumbnail/mo-ta len R2 cua TDL App bang OIDC GitHub.

    Khong can secret OAuth Drive de co link video; Drive van la noi luu
    chinh khi Tuấn dien secret. Loi upload khong lam hong video da dung.
    """
    url = os.environ.get("ACTIONS_ID_TOKEN_REQUEST_URL", "")
    token = os.environ.get("ACTIONS_ID_TOKEN_REQUEST_TOKEN", "")
    print(f"[output] oidc_url={'co' if url else 'THIEU'} "
          f"oidc_token={'co' if token else 'THIEU'}", flush=True)
    if not url or not token:
        raise RuntimeError("thieu OIDC env de luu dau ra R2")
    try:
        req = urllib.request.Request(
            url + "&audience=tdl-video-bao-gia",
            headers={"Authorization": "Bearer " + token})
        with urllib.request.urlopen(req, timeout=30) as r:
            oidc = json.load(r)["value"]
        for kind, fname in (("mp4", "video-bao-gia.mp4"),
                            ("png", "thumbnail.png"), ("txt", "mo-ta.txt")):
            path = os.path.join(outdir, fname)
            with open(path, "rb") as f:
                body = f.read()
            req = urllib.request.Request(
                "https://tdl-app.pages.dev/bao-gia-api?action=upload-output"
                f"&id={slug_id}&kind={kind}", data=body, method="POST",
                headers={"Authorization": "Bearer " + oidc,
                         "User-Agent": "tdl-video-bao-gia-queue/1.0",
                         "content-type": "application/octet-stream"})
            with urllib.request.urlopen(req, timeout=120) as r:
                print(f"[output] {slug_id}.{kind}: {r.read().decode()[:200]}",
                      flush=True)
    except Exception as e:  # noqa: BLE001
        body = ""
        if hasattr(e, "read"):
            try:
                body = e.read().decode()[:300]
            except Exception:  # noqa: BLE001
                pass
        print(f"[output] luu R2 loi: {e} {body}", flush=True)
        raise


def render_one(data_file, outdir="output"):
    with open(data_file, encoding="utf-8") as f:
        data = json.load(f)
    data["rows"]=sort_rows(data["rows"])
    if not data.get("tieu_de_video"):
        data["tieu_de_video"] = make_title(data)
    assert len(data["tieu_de_video"]) <= 100, "tieu de YouTube vuot 100 ky tu"
    os.makedirs(outdir, exist_ok=True)
    slides = make_slides(data, outdir)
    scripts=[clean_note(x) if ("tồn kho" in str(x) or "tương thích" in str(x)) else x for x in (data.get("giong_doc") or [])]
    if len(scripts) != len(slides):
        scripts = generic_scripts(data, len(slides))

    segs, voices_used = [], []
    for i, (slide, text) in enumerate(zip(slides, scripts), 1):
        audio = os.path.join(outdir, f"voice{i}.mp3")
        voices_used.append(make_voice(text, audio, i))
        seg = os.path.join(outdir, f"seg{i}.mp4")
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-loop", "1", "-framerate", "30",
             "-i", slide, "-i", audio, "-filter_complex", "[1:a]apad[a]",
             "-map", "0:v", "-map", "[a]", "-t", str(duration(audio) + 0.8),
             "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", "30",
             "-c:a", "aac", "-b:a", "160k", "-ar", "48000", seg], check=True)
        segs.append(seg)

    concat = os.path.join(outdir, "concat.txt")
    with open(concat, "w", encoding="utf-8") as f:
        f.write("".join(f"file '{os.path.basename(s)}'\n" for s in segs))
    video = os.path.join(outdir, "video-bao-gia.mp4")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0",
                    "-i", concat, "-c", "copy", video], check=True)

    credit = ("\nGiọng đọc: Piper vi_VN-vais1000-medium (VAIS-1000, CC BY 4.0)."
              if "piper" in voices_used else "")
    bang = "\n".join(f"- {r['cong_suat']} {r['ma']}: {r['gia']}" for r in data["rows"])
    mo_ta = (f"Báo giá {data['danh_muc']} tháng {data['thang']} tại Thành Đạt LED.\n"
             + data.get("dong_nguon_mo_ta", f"Giá bán hiện trên web {data['nguon_gia']} ngày {data['ngay_gia']}.") + "\n\n"
             f"BẢNG GIÁ ĐẦY ĐỦ:\n{bang}\n\n"
             f"Chụp mã gửi Zalo {ZALO} để báo giá/chốt đơn. "
             "Mua số lượng/mua sỉ nhắn Zalo để báo giá riêng.")
    ghim = (f"Báo giá {data['danh_muc']} tháng {data['thang']} — đủ mã:\n{bang}\n"
            f"Chụp màn hình mã cần mua gửi Zalo {ZALO} kèm số lượng để chốt giá.")
    with open(os.path.join(outdir, "mo-ta.txt"), "w", encoding="utf-8") as f:
        f.write(f"TIÊU ĐỀ:\n{data['tieu_de_video']}\n\nMÔ TẢ:\n{mo_ta}{credit}\n\n"
                f"BÌNH LUẬN GHIM:\n{ghim}\n")
    print(f"DONE {video} {duration(video):.1f}s giong={voices_used}")
    return data


def main():
    # Lich 08:00 ngay 1 hang thang trong workflow san co goi render.py:
    # thay vi dung lai lo cu, tu tao ca thang (2 video/danh muc, SKU chu
    # luc, cong tac trong app) roi dung tuan tu hang doi. Khong can sua
    # workflow/secret, xac thuc OIDC nhu queue runner.
    # Chi lich thang (workflow goi render.py voi file mac dinh) moi tu
    # tao ca thang. queue_runner goi render.py data/job.json trong cung
    # luot schedule */5: neu khong phan biet, render se goi de quy
    # auto_month/queue_runner thay vi dung job, output khong ton tai
    # (loi "No such file output/video-bao-gia.mp4" 29-30/12/2026).
    _arg = sys.argv[1] if len(sys.argv) > 1 else ""
    if os.environ.get("GITHUB_EVENT_NAME") == "schedule" and not _arg.endswith("job.json"):
        subprocess.run([sys.executable, "auto_month.py"], check=True)
        subprocess.run([sys.executable, "queue_runner.py"], check=True)
        return
    data_file = sys.argv[1] if len(sys.argv) > 1 else "data/nguon-done-2027-01.json"
    # Push/lich thang dung file mac dinh: data/current.txt chi dinh job moi nhat.
    # current.txt co the la danh sach lo thang (moi dong 1 file data/*.json):
    # dung het lo trong 1 luot GitHub, moi video luu R2 app theo slug file.
    if data_file == "data/nguon-done-2027-01.json" and os.path.exists("data/current.txt"):
        lines = [l.strip() for l in open("data/current.txt", encoding="utf-8")
                 if l.strip() and os.path.exists(l.strip())]
        if len(lines) > 1:
            for path in lines:
                slug_id = os.path.splitext(os.path.basename(path))[0]
                print(f"=== LO {slug_id} ===", flush=True)
                render_one(path, os.path.join("output", slug_id))
                try:
                    upload_output(slug_id, os.path.join("output", slug_id))
                except Exception as e:  # noqa: BLE001
                    print(f"[output] {slug_id} chua luu R2: {e}", flush=True)
            # Goi ca lo vao file artifact workflow van luu (video-bao-gia.mp4
            # thuc chat la zip chua 8 video) de tai ve dua Drive khi OIDC chua
            # duoc cap quyen trong workflow.
            import shutil
            import zipfile
            with zipfile.ZipFile("output/video-bao-gia.mp4", "w",
                                 zipfile.ZIP_STORED) as z:
                for path in lines:
                    slug_id = os.path.splitext(os.path.basename(path))[0]
                    for fname in ("video-bao-gia.mp4", "thumbnail.png", "mo-ta.txt"):
                        z.write(os.path.join("output", slug_id, fname),
                                f"{slug_id}/{fname}")
            first = os.path.splitext(os.path.basename(lines[0]))[0]
            shutil.copy(os.path.join("output", first, "thumbnail.png"),
                        "output/thumbnail.png")
            with open("output/mo-ta.txt", "w", encoding="utf-8") as f:
                f.write(f"GOI LO {len(lines)} VIDEO BAO GIA: file "
                        "video-bao-gia.mp4 trong artifact la file ZIP, "
                        "doi ten thanh .zip roi giai nen, moi thu muc con "
                        "la 1 danh muc gom video + thumbnail + mo-ta.\n")
            print(f"DONE LO {len(lines)} video")
            return
        if lines:
            data_file = lines[0]
    render_one(data_file, "output")
    slug_id = os.path.splitext(os.path.basename(data_file))[0]
    if slug_id != "job":
        upload_output(slug_id, "output")


if __name__ == "__main__":
    main()
