#!/usr/bin/env sh
set -eu

docker compose up -d --build
docker compose ps

printf "\n乌萨斯模拟器: http://127.0.0.1:5344\n"
printf "隐藏管理入口: http://127.0.0.1:5344/admin-ursus\n"
