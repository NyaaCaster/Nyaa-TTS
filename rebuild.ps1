param([switch]$NoCache)
$ErrorActionPreference = "Stop"
$COMPOSE_FILE = "docker-compose.yml"

Write-Host "Stopping containers..." -ForegroundColor Cyan
docker compose -f $COMPOSE_FILE down

Write-Host "Rebuilding image..." -ForegroundColor Cyan
if ($NoCache) {
    docker compose -f $COMPOSE_FILE build --no-cache
} else {
    docker compose -f $COMPOSE_FILE build
}

Write-Host "Removing dangling images..." -ForegroundColor Cyan
$dangling = docker images -f "dangling=true" -q
if ($dangling) { docker rmi -f $dangling }

Write-Host "Starting containers..." -ForegroundColor Cyan
docker compose -f $COMPOSE_FILE up -d

Write-Host "Waiting for TTS service to become healthy (model load can take minutes)..." -ForegroundColor Cyan
$deadline = (Get-Date).AddMinutes(15)
$final = "timeout"
while ((Get-Date) -lt $deadline) {
    $status = docker inspect -f "{{.State.Health.Status}}" nyaa-tts-api 2>$null
    if ($status -eq "healthy") { $final = "healthy"; break }
    if ($status -eq "unhealthy") { $final = "unhealthy"; break }
    Start-Sleep -Seconds 5
}

switch ($final) {
    "healthy"   { Write-Host "TTS service is healthy." -ForegroundColor Green }
    "unhealthy" { Write-Host "TTS service is unhealthy. Check: docker logs nyaa-tts-api" -ForegroundColor Red }
    "timeout"   { Write-Host "Timed out after 15 min waiting for healthy. Check: docker logs nyaa-tts-api" -ForegroundColor Yellow }
}

Write-Host "Running containers:" -ForegroundColor Green
docker ps --format "table {{.Names}}`t{{.Status}}`t{{.Ports}}"
