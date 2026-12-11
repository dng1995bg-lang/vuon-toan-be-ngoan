#!/bin/bash
cd "$(dirname "$0")"

CLIP="$(pbpaste 2>/dev/null | tr -d '\r\n ')"
if [ "${#CLIP}" -ge 32 ] && [ "${#CLIP}" -le 120 ] && [[ "$CLIP" =~ ^[A-Za-z0-9_-]+$ ]]; then
  echo "🔑 Đã tự động nhận diện Cloudflare API Token từ bộ nhớ tạm (Clipboard)!"
  echo "🚀 Đang tự động cấu hình bộ nhớ, tải 30 trò chơi Cô Trang và bật trang web chạy 24/7..."
  echo ""
  CLOUDFLARE_API_TOKEN="$CLIP" python3 cloudflare/deploy.py
else
  python3 cloudflare/deploy.py
fi

echo ""
read -p "Nhấn Enter để đóng cửa sổ này..."
