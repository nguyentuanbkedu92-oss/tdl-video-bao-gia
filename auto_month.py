#!/usr/bin/env python3
"""Ngay 1 hang thang: goi TDL App tu tao 2 video/danh muc, uu tien SKU
chu luc, chong trung. Cong tac tu dong nam trong app; tat thi API bo qua.
Xac thuc OIDC GitHub repo nay, khong secret."""
from queue_runner import api, oidc_token

if __name__ == "__main__":
    result = api("createMonth", {"auto": True}, oidc_token())
    print(result.get("message", result))
