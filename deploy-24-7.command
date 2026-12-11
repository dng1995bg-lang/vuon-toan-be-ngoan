#!/bin/bash
cd "$(dirname "$0")"
python3 cloudflare/deploy.py
echo ""
read -p "Nhấn Enter để đóng cửa sổ này..."
