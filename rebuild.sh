#!/bin/bash
set -e
COMPOSE_FILE="docker-compose.yml"

NO_CACHE=0
for arg in "$@"; do
  case "$arg" in
    --no-cache) NO_CACHE=1 ;;
    -h|--help)
      echo "Usage: $0 [--no-cache]"
      echo "  --no-cache   Force a full rebuild without Docker layer cache (use after editing requirements.txt or Dockerfile)."
      exit 0
      ;;
  esac
done

echo "Stopping containers..."
docker compose -f "$COMPOSE_FILE" down

echo "Rebuilding image..."
if [ "$NO_CACHE" -eq 1 ]; then
  docker compose -f "$COMPOSE_FILE" build --no-cache
else
  docker compose -f "$COMPOSE_FILE" build
fi

echo "Removing dangling images..."
DANGLING=$(docker images -f "dangling=true" -q)
if [ -n "$DANGLING" ]; then docker rmi -f $DANGLING; fi

echo "Starting containers..."
docker compose -f "$COMPOSE_FILE" up -d

echo "Waiting for TTS service to become healthy (model load can take minutes)..."
deadline=$(( $(date +%s) + 15 * 60 ))
final="timeout"
while [ "$(date +%s)" -lt "$deadline" ]; do
  status=$(docker inspect -f "{{.State.Health.Status}}" nyaa-tts-api 2>/dev/null || true)
  if [ "$status" = "healthy" ];   then final="healthy";   break; fi
  if [ "$status" = "unhealthy" ]; then final="unhealthy"; break; fi
  sleep 5
done

case "$final" in
  healthy)   echo "TTS service is healthy." ;;
  unhealthy) echo "TTS service is unhealthy. Check: docker logs nyaa-tts-api" ;;
  timeout)   echo "Timed out after 15 min waiting for healthy. Check: docker logs nyaa-tts-api" ;;
esac

echo "Running containers:"
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
