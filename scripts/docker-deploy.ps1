$ErrorActionPreference = "Stop"

docker compose up -d --build
docker compose ps

Write-Host ""
Write-Host "乌萨斯模拟器: http://127.0.0.1:5344"
Write-Host "隐藏管理入口: http://127.0.0.1:5344/admin-ursus"
