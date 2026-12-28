#!/usr/bin/env python3
"""Lay 1 job cho tu hang doi TDL App, dung video, ghi trang thai ve.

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
                 "Authorization": "Bearer " + token}, method="POST")
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def main():
    token = oidc_token()
    claimed = api("claim", {"run_url": RUN_URL}, token)
    job = claimed.get("job")
    if not job:
        print("Khong co job cho dung.")
        return 0
    print(f"Job {job['id']}: {job['danh_muc']} thang {job['thang']}")
    data = {k: job.get(k, "") for k in
            ("danh_muc", "thang", "ngay_gia", "nguon_gia", "rows", "tieu_de_video")}
    with open("data/job.json", "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
    try:
        subprocess.run([sys.executable, "render.py", "data/job.json"], check=True)
    except Exception as e:  # noqa: BLE001
        api("update", {"id": job["id"], "status": "Lỗi", "run_url": RUN_URL,
                       "note": f"Dung video loi: {e}"[:300]}, token)
        raise
    # Luu dau ra len R2 app truoc (khong can secret), Drive la ban chinh.
    try:
        from render import upload_output
        upload_output(job["id"].lower(), "output")
    except Exception as e:
        print(f"[output] {e}")
    r2_url = ("https://tdl-app.pages.dev/bao-gia-api?action=output&id="
              + job["id"].lower() + "&kind=mp4")
    from drive_upload import upload_video
    drive_url = None
    try:
        drive_url = upload_video(job)
    except Exception as e:  # noqa: BLE001
        print(f"[drive] Upload loi: {e}")
    api("update", {"id": job["id"], "status": "Xong", "run_url": RUN_URL,
                   "drive_url": drive_url or r2_url,
                   "note": ("Video da luu Drive, san sang nap YouTube" if drive_url
                            else "Video da luu R2 app, xem tai link; chua co secret OAuth Drive de luu Drive")}, token)
    print(f"DONE job {job['id']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
