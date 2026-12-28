#!/usr/bin/env python3
"""Upload video bao gia len Google Drive nhu he lam video anh.

Dung OAuth cua tai khoan Drive Tuan (secrets OAUTH_CLIENT_ID,
OAUTH_CLIENT_SECRET, OAUTH_REFRESH_TOKEN trong GitHub repo).
Thu muc: Video dau ra/Video Bao Gia/<nam-thang>/<danh muc>/ (gom theo thang)
Tra link Drive file MP4, hoac None neu chua co secret.
"""
import os
import re
import unicodedata


def slug(text):
    text = unicodedata.normalize("NFD", str(text))
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    text = text.replace("đ", "d").replace("Đ", "D").lower()
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def _service():
    cid = os.environ.get("OAUTH_CLIENT_ID", "").strip()
    secret = os.environ.get("OAUTH_CLIENT_SECRET", "").strip()
    refresh = os.environ.get("OAUTH_REFRESH_TOKEN", "").strip()
    if not (cid and secret and refresh):
        return None
    from google.oauth2.credentials import Credentials
    from googleapiclient.discovery import build
    creds = Credentials(
        token=None, refresh_token=refresh, client_id=cid,
        client_secret=secret, token_uri="https://oauth2.googleapis.com/token",
        scopes=["https://www.googleapis.com/auth/drive"])
    return build("drive", "v3", credentials=creds)


def _folder(service, name, parent_id):
    q = (f"name = '{name}' and '{parent_id}' in parents "
         "and mimeType = 'application/vnd.google-apps.folder' and trashed = false")
    found = service.files().list(q=q, fields="files(id)").execute().get("files", [])
    if found:
        return found[0]["id"]
    meta = {"name": name, "mimeType": "application/vnd.google-apps.folder",
            "parents": [parent_id]}
    return service.files().create(body=meta, fields="id").execute()["id"]


def _upload(service, path, name, parent_id, mime):
    from googleapiclient.http import MediaFileUpload
    f = service.files().create(
        body={"name": name, "parents": [parent_id]},
        media_body=MediaFileUpload(path, mimetype=mime, resumable=True),
        fields="id").execute()
    service.permissions().create(
        fileId=f["id"], body={"type": "anyone", "role": "reader"}).execute()
    return f"https://drive.google.com/file/d/{f['id']}/view"


def upload_video(job, outdir="output"):
    service = _service()
    if service is None:
        print("[drive] Chua co secret OAuth Drive, giu Artifacts lam ban phu.")
        return None
    root = _folder(service, "Video đầu ra", "root")
    bao_gia = _folder(service, "Video Báo Giá", root)
    thang = str(job['thang']).strip()
    m = thang.split('/')
    thang_folder = f"{m[1]}-{int(m[0]):02d}" if len(m) == 2 else thang.replace('/', '-')
    month_dir = _folder(service, thang_folder, bao_gia)
    dest = _folder(service, job['danh_muc'], month_dir)
    base = slug(f"bao-gia-{job['danh_muc']}-thang-{job['thang']}")
    link = _upload(service, os.path.join(outdir, "video-bao-gia.mp4"),
                   base + ".mp4", dest, "video/mp4")
    _upload(service, os.path.join(outdir, "thumbnail.png"),
            base + "-thumbnail.png", dest, "image/png")
    _upload(service, os.path.join(outdir, "mo-ta.txt"),
            base + "-mo-ta.txt", dest, "text/plain")
    print(f"[drive] Da luu Drive: {link}")
    return link
