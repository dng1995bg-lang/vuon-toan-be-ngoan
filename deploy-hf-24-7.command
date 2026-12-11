#!/bin/bash
cd "$(dirname "$0")"

CLIP="$(pbpaste 2>/dev/null | tr -d '\r\n ')"
if [[ "$CLIP" == hf_* ]] && [ "${#CLIP}" -ge 24 ] && [ "${#CLIP}" -le 120 ]; then
  echo "🔑 Đã tự động nhận diện Hugging Face Token từ Clipboard!"
  echo "🚀 Đang tự động đưa Vườn Toán Bé Ngoan + 6 giọng AI lên chạy 24/7 miễn phí..."
  echo ""
  HF_TOKEN="$CLIP" python3 huggingface/deploy_hf.py
else
  python3 huggingface/deploy_hf.py
fi

echo ""
read -p "Nhấn Enter để đóng cửa sổ này..."
