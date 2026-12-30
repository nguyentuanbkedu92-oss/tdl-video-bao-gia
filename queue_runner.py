#!/usr/bin/env python3
"""Lay toi da 32 job cho tu hang doi TDL App, dung video, ghi trang thai ve.

Xac thuc bang OIDC token GitHub Actions (aud tdl-video-bao-gia), khong secret.
Khong co job cho thi thoat 0, workflow khong loi.
"""
import json
import os
import subprocess
import sys
import urllib.request

API = "https://tdl-app.pages.dev/bao-gia-api"
RUN_URL = os.environ.get("RUN_URL", "")


def oidc_token():
    url = os.environ.get("ACTIONS_ID_TOKEN_REQUEST_URL", "")
    token = os.environ.get("ACTIONS_ID_TOKEN_REQUEST_TOKEN", "")
    if not url or not token:
        raise RuntimeError("thieu quyen id-token: write trong workflow")
    req = urllib.request.Request(
        url + "&audience=tdl-video-bao-gia",
        headers={"Authorization": "Bearer " + token})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)["value"]


def api(action, payload, token):
    req = urllib.request.Request(
        API, data=json.dumps({"action": action, **payload}).encode(),
        headers={"content-type": "application/json",
                 "User-Agent": "tdl-video-bao-gia-queue/1.0",
                 "Authorization": "Bearer " + token}, method="POST")
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def run_one(token):
    claimed = api("claim", {"run_url": RUN_URL}, token)
    job = claimed.get("job")
    if not job:
        return False
    print(f"Job {job['id']}: {job['danh_muc']} thang {job['thang']}")
    data = {k: job.get(k, "") for k in
            ("danh_muc", "thang", "ngay_gia", "nguon_gia", "rows", "tieu_de_video")}
    with open("data/job.json", "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
    try:
        # Bo GITHUB_EVENT_NAME=schedule khoi env con: render.py dung bien
        # nay de nhan lich thang, job hang doi phai dung thang job.json.
        env = {**os.environ, "GITHUB_EVENT_NAME": "queue"}
        subprocess.run([sys.executable, "render.py", "data/job.json"],
                       check=True, env=env)
    except Exception as e:  # noqa: BLE001
        api("update", {"id": job["id"], "status": "Lỗi", "run_url": RUN_URL,
                       "note": f"Dung video loi: {e}"[:300]}, token)
        print(f"LOI job {job['id']}: {e}")
        return True
    # Luu dau ra len R2 app truoc (khong can secret), Drive la ban chinh.
    # BG-LUOI-GON: upload R2 loi thi KHONG bao Xong (Apps Script se duoi
    # theo link output 404, khong bao gio luu duoc Drive). Bao Loi ro
    # nguyen nhan de app hien dung va job duoc dung lai co kiem soat.
    try:
        from render import upload_output
        upload_output(job["id"].lower(), "output")
    except Exception as e:  # noqa: BLE001
        api("update", {"id": job["id"], "status": "Lỗi", "run_url": RUN_URL,
                       "note": f"Dung xong nhung luu R2 loi, chua luu Drive: {e}"[:300]},
            token)
        print(f"LOI job {job['id']}: luu R2 loi: {e}")
        return True
    r2_url = ("https://tdl-app.pages.dev/bao-gia-api?action=output&id="
              + job["id"].lower() + "&kind=mp4")
    # Drive do Apps Script trong Sheet tu luu bang quyen Tuan (DriveApp),
    # khong can OAUTH_CLIENT_ID/SECRET/REFRESH_TOKEN o GitHub nua.
    api("update", {"id": job["id"], "status": "Xong", "run_url": RUN_URL,
                   "drive_url": r2_url,
                   "note": "Video da luu R2 app; Apps Script Sheet tu tai ve luu Drive + ghi kho + nap kenh"}, token)
    print(f"DONE job {job['id']}")
    return True


def cleanup_r2(token):
    # Quet don R2 tam: API chi xoa job DA co link Drive that, job chua
    # luu Drive giu nguyen. Loi quet khong chan dung video.
    try:
        r = api("cleanup-r2", {}, token)
        print(f"[cleanup-r2] da xoa {r.get('cleaned', 0)}, giu {r.get('kept', 0)}")
    except Exception as e:  # noqa: BLE001
        print(f"[cleanup-r2] loi: {e}")


def main():
    token = oidc_token()
    cleanup_r2(token)
    done = 0
    # Tao ca thang: xu ly tuan tu toi da 32 job trong mot luot (4 video x
    # 8 danh muc), loi 1 job
    # khong chan cac danh muc con lai.
    for _ in range(32):
        if not run_one(token):
            break
        done += 1
    cleanup_r2(token)
    print(f"Da xu ly {done} job trong luot nay.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
