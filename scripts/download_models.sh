#!/usr/bin/env bash
# Pre-pull the Qwen3-TTS model weights into ./models/hf_cache.
# Run this once after cloning the repo and before `rebuild.sh`.
#
# Requires Python 3.9+ on PATH. Picks up HF_ENDPOINT from the environment if set
# (set HF_ENDPOINT=https://hf-mirror.com for the mainland China mirror).

set -euo pipefail

cd "$(dirname "$0")/.."

REPOS=(
  "Qwen/Qwen3-TTS-Tokenizer-12Hz"
  "Qwen/Qwen3-TTS-12Hz-0.6B-Base"
)

export HF_HOME="$(pwd)/models/hf_cache"
mkdir -p "$HF_HOME"

# Load HF_TOKEN / HF_ENDPOINT from .env if present (gitignored, see .env.example).
if [ -f .env ]; then
  echo "==> Loading .env"
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 not found on PATH — install Python 3.9+ first." >&2
  exit 1
fi

echo "==> Ensuring huggingface_hub is installed (user site)…"
python3 -m pip install --user --upgrade "huggingface_hub>=0.34" >/dev/null

# huggingface_hub >=1.0 ships the `hf` CLI. <1.0 ships the legacy `huggingface-cli`.
# Prefer `hf`, fall back to `huggingface-cli` for older installs.
USER_SCRIPTS="$(python3 -c 'import sysconfig, os; print(sysconfig.get_path("scripts", scheme="posix_user" if os.name!="nt" else "nt_user"))')"
HF_CLI=""
for name in hf huggingface-cli; do
  if [ -x "$USER_SCRIPTS/$name" ]; then HF_CLI="$USER_SCRIPTS/$name"; break; fi
done
if [ -z "$HF_CLI" ]; then
  for name in hf huggingface-cli; do
    if command -v "$name" >/dev/null 2>&1; then HF_CLI="$name"; break; fi
  done
fi
if [ -z "$HF_CLI" ]; then
  echo "Neither 'hf' nor 'huggingface-cli' was found after pip install." >&2
  exit 1
fi

for repo in "${REPOS[@]}"; do
  echo "==> Downloading $repo into $HF_HOME (using $HF_CLI)"
  "$HF_CLI" download "$repo"
done

# Materialize hf_cache snapshots into plain directories under models/<repo-name>.
# Why: hf_cache stores files as symlinks. transformers 4.57's
# AutoFeatureExtractor.from_pretrained mishandles loading from a cache
# subfolder (e.g. snapshots/<rev>/speech_tokenizer/), returning an empty
# list from cached_file() and crashing with IndexError. A plain (non-cache)
# directory hits the simpler local-path code path. `cp -rL` dereferences
# symlinks so the destination is independent of the cache layout.
echo
echo "==> Materializing snapshots into plain directories (cp -rL)..."
HUB="$HF_HOME/hub"
for repo_dir in "$HUB"/models--*; do
  [ -d "$repo_dir" ] || continue
  repo_name=$(basename "$repo_dir")
  plain=${repo_name#models--*--}
  snap=$(ls "$repo_dir/snapshots" 2>/dev/null | head -1)
  if [ -z "$snap" ]; then
    echo "  skip $repo_name (no snapshot)"; continue
  fi
  dst="$(pwd)/models/$plain"
  echo "  $repo_name/$snap -> $dst"
  rm -rf "$dst"
  mkdir -p "$dst"
  cp -rL "$repo_dir/snapshots/$snap/." "$dst/"
done

echo
echo "Done. Cache size:"
du -sh "$HF_HOME" 2>/dev/null || true
echo "Materialized model dirs:"
du -sh "$(pwd)"/models/*/ 2>/dev/null | grep -v hf_cache || true
echo "You can now run ./rebuild.sh (or rebuild.ps1 on Windows)."
