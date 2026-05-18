# Pre-pull the Qwen3-TTS model weights into .\models\hf_cache.
# Run once after cloning and before rebuild.ps1.
#
# Requires Python 3.9+ on PATH. Set $env:HF_ENDPOINT = "https://hf-mirror.com"
# before running for the mainland China mirror.

$ErrorActionPreference = "Stop"

$Repos = @(
    "Qwen/Qwen3-TTS-Tokenizer-12Hz",
    "Qwen/Qwen3-TTS-12Hz-0.6B-Base"
)

$Root = Split-Path -Parent $PSScriptRoot
$CacheDir = Join-Path $Root "models\hf_cache"
New-Item -ItemType Directory -Force -Path $CacheDir | Out-Null
$env:HF_HOME = $CacheDir

# Load HF_TOKEN / HF_ENDPOINT from .env if present (gitignored, see .env.example).
$EnvFile = Join-Path $Root ".env"
if (Test-Path $EnvFile) {
    Write-Host "==> Loading $EnvFile" -ForegroundColor Cyan
    foreach ($line in Get-Content -LiteralPath $EnvFile) {
        $trimmed = $line.Trim()
        if (-not $trimmed -or $trimmed.StartsWith("#")) { continue }
        $eq = $trimmed.IndexOf("=")
        if ($eq -lt 1) { continue }
        $k = $trimmed.Substring(0, $eq).Trim()
        $v = $trimmed.Substring($eq + 1).Trim().Trim('"').Trim("'")
        if ($v) { Set-Item -Path "env:$k" -Value $v }
    }
}

# Ensure Python is available.
$python = Get-Command python -ErrorAction SilentlyContinue
if (-not $python) {
    $python = Get-Command python3 -ErrorAction SilentlyContinue
}
if (-not $python) {
    Write-Error "Python 3.9+ not found on PATH. Install Python and retry."
}

Write-Host "==> Ensuring huggingface_hub is installed (user site)..." -ForegroundColor Cyan
& $python.Source -m pip install --user --upgrade "huggingface_hub>=0.34" | Out-Null

# huggingface_hub >=1.0 ships the `hf` CLI. <1.0 ships the legacy `huggingface-cli`.
# Prefer `hf`, fall back to `huggingface-cli` for older installs.
$userScripts = & $python.Source -c "import sysconfig; print(sysconfig.get_path('scripts', scheme='nt_user'))"
$cliPath = $null
foreach ($name in @("hf.exe", "huggingface-cli.exe")) {
    $candidate = Join-Path $userScripts $name
    if (Test-Path $candidate) { $cliPath = $candidate; break }
}
if (-not $cliPath) {
    foreach ($name in @("hf", "huggingface-cli")) {
        if (Get-Command $name -ErrorAction SilentlyContinue) { $cliPath = $name; break }
    }
}
if (-not $cliPath) {
    Write-Error "Neither 'hf' nor 'huggingface-cli' was found after pip install."
}

foreach ($repo in $Repos) {
    Write-Host "==> Downloading $repo into $CacheDir (using $cliPath)" -ForegroundColor Cyan
    & $cliPath download $repo
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Download failed for $repo (exit $LASTEXITCODE)."
    }
}

# Materialize hf_cache snapshots into plain directories under models/<repo-name>.
# Why: hf_cache stores files as symlinks into models/hf_cache/blobs/. transformers
# 4.57's AutoFeatureExtractor.from_pretrained mishandles loading from a subfolder
# (e.g. models--Qwen--Qwen3-TTS-12Hz-0.6B-Base/snapshots/<rev>/speech_tokenizer/),
# returning an empty list from cached_file() and crashing with IndexError. A plain
# (non-cache) directory hits the simpler local-path code path. We use a Linux
# alpine container with `cp -rL` so symlink dereference works regardless of the
# host's symlink quirks (Windows host links use backslashes etc.).
Write-Host ""
Write-Host "==> Materializing snapshots into plain directories (Linux container, cp -rL)..." -ForegroundColor Cyan
$ModelsAbs = (Resolve-Path (Join-Path $Root "models")).Path
$dockerMount = $ModelsAbs.Replace('\', '/')
$script = @'
set -e
HUB=/m/hf_cache/hub
for repo_dir in "$HUB"/models--*; do
  [ -d "$repo_dir" ] || continue
  repo_name=$(basename "$repo_dir")
  # Strip "models--<org>--" prefix → plain repo name.
  plain=${repo_name#models--*--}
  snap=$(ls "$repo_dir/snapshots" 2>/dev/null | head -1)
  if [ -z "$snap" ]; then
    echo "  skip $repo_name (no snapshot)"; continue
  fi
  dst="/m/$plain"
  echo "  $repo_name/$snap -> $dst"
  rm -rf "$dst"
  mkdir -p "$dst"
  cp -rL "$repo_dir/snapshots/$snap/." "$dst/"
done
echo "--- materialized ---"
du -sh /m/*/ 2>/dev/null | grep -v hf_cache || true
'@
docker run --rm -v "${dockerMount}:/m" alpine sh -c $script
if ($LASTEXITCODE -ne 0) {
    Write-Error "Failed to materialize snapshots (exit $LASTEXITCODE). Is Docker Desktop running?"
}

Write-Host ""
Write-Host "Done. You can now run rebuild.ps1." -ForegroundColor Green
