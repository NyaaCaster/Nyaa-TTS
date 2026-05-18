# Nyaa-TTS

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](LICENSE)

> 仓库：<https://github.com/NyaaCaster/Nyaa-TTS>

基于 [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) 的本地音色克隆 TTS 工具。提供一个简洁网页与一个带 apikey 鉴权的 HTTP API，统一通过 Docker + Nginx 在 `:3093` 端口对外服务。

```
┌──────────┐   :3093    ┌────────────────────┐
│ Browser  │ ─────────► │ web (nginx)        │
└──────────┘            │   /  → SPA dist/   │
                        │   /api/* ──┐       │
                        └────────────┼───────┘
                                     ▼
                           ┌─────────────────────┐
                           │ tts (FastAPI + GPU) │
                           │   Qwen3-TTS-Base    │
                           └─────────────────────┘
```

## 功能

- 上传一段音色样本（wav / mp3 / m4a / flac / ogg），让模型用同样的音色朗读你输入的文本
- 选填样本对应的文本（提高克隆质量）
- 网页内置：API key 输入、多行文本框、文件上传、波形播放器（含时长、播放进度光标）、下载按钮、API 用法说明
- 简易 HTTP API，apikey 鉴权，可被 curl / Python / 任意客户端调用
- 全部本地部署，数据不出本机；前端历史仅存浏览器 localStorage

## 系统要求

- 一块 NVIDIA GPU（0.6B-Base ≥ 6 GB 显存即可；1.7B-Base 建议 ≥ 12 GB）
- 已安装 [NVIDIA Container Toolkit](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/install-guide.html)（让 Docker 能调用 GPU）
- Docker + Docker Compose v2
- Python 3.9+ 在宿主机上（仅用于一次性下载模型权重）

## 首次部署

```bash
git clone https://github.com/NyaaCaster/Nyaa-TTS.git
cd Nyaa-TTS

# 1) 复制配置模板，编辑里面的 api_keys
cp config/config.yaml.example config/config.yaml
# 编辑 config/config.yaml，把 api_keys 改成你自己的密钥列表
# 推荐：python -c "import secrets; print(secrets.token_urlsafe(32))"

# 2) 预先把模型权重拉下来（0.6B-Base ≈ 1.5 GB，视网络）
#    Linux / macOS / WSL / Git Bash：
bash scripts/download_models.sh
#    Windows PowerShell：
#    powershell -ExecutionPolicy Bypass -File .\scripts\download_models.ps1

# 3) 构建并启动容器
bash rebuild.sh
#    Windows：
#    powershell -ExecutionPolicy Bypass -File .\rebuild.ps1
```

启动后访问 <http://localhost:3093>。首次启动 `tts` 容器会把权重加载进显存（~30 s 至几分钟），健康检查通过后页面才能成功调用合成接口。

> **使用国内镜像加速下载**：在运行 `download_models.*` 之前 `export HF_ENDPOINT=https://hf-mirror.com`（PowerShell：`$env:HF_ENDPOINT = "https://hf-mirror.com"`）。

## 配置

`config/config.yaml`（运行时只读挂载到容器 `/app/config/config.yaml`）：

| 字段 | 说明 |
| --- | --- |
| `api_keys` | 允许访问 API 的 key 列表，至少 1 个。客户端通过 `X-API-Key` 头携带其中之一。 |
| `model.name` | HF repo id 或容器内绝对路径。默认 `Qwen/Qwen3-TTS-12Hz-0.6B-Base`，可换 `1.7B-Base` 以换取吐字稳定性。 |
| `model.device` | `cuda:0` / `cuda:1` / `cpu`。 |
| `model.dtype` | `bfloat16`（推荐，Ampere+ 架构）/ `float16` / `float32`。 |
| `model.attn_implementation` | `sdpa`（默认）或 `flash_attention_2`（需自行装 flash-attn）。 |
| `limits.max_text_chars` | 单次合成文本上限。 |
| `limits.max_sample_seconds` | 上传样本音频时长上限。 |
| `limits.max_sample_size_mb` | 上传样本文件体积上限。 |
| `default_language` | 客户端未指定时的目标语言提示，`Auto` 由模型自检。 |
| `presets_dir` | 预设音色目录，默认 `/app/presets`。 |
| `server.host` / `server.port` | 后端监听，由 compose 内部使用，外部走 nginx 不需要改。 |

> 修改 `config.yaml` 后只需重启后端容器：`docker compose restart tts`。改动 `Dockerfile` / `nginx.conf` / 前端代码则要走 `rebuild.sh` / `rebuild.ps1`。

## API 用法

所有调用都通过 `:3093` 暴露在同一域名下。

### 鉴权

```
X-API-Key: <你在 config.yaml 中配置的 key>
```

### POST `/api/v1/tts`

`multipart/form-data` 同步合成，成功时返回 `audio/wav`。

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `text` | ✅ | 要朗读的文本。 |
| `sample_audio` | 与 `preset` 二选一 | 样本音频文件（建议 3–15 s 清晰人声）。 |
| `preset` | 与 `sample_audio` 二选一 | 服务端预设音色名（暂未提供，留待后续）。 |
| `sample_text` | 选填 | 样本对应的文本，能显著提升克隆质量。 |
| `language` | 选填 | `Auto` 或 `Chinese` / `English` / `Japanese` / `Korean` / `German` / `French` / `Russian` / `Portuguese` / `Spanish` / `Italian`。 |

**curl**

```bash
curl -X POST "http://localhost:3093/api/v1/tts" \
  -H "X-API-Key: your-api-key" \
  -F "text=你好，欢迎使用 Nyaa-TTS。" \
  -F "language=Chinese" \
  -F "sample_audio=@/path/to/sample.wav" \
  -F "sample_text=样本中的内容（选填）" \
  --output output.wav
```

**Python**

```python
import requests

with open("sample.wav", "rb") as f:
    res = requests.post(
        "http://localhost:3093/api/v1/tts",
        headers={"X-API-Key": "your-api-key"},
        data={
            "text": "你好，欢迎使用 Nyaa-TTS。",
            "language": "Chinese",
            "sample_text": "样本中的内容（选填）",
        },
        files={"sample_audio": ("sample.wav", f, "audio/wav")},
    )
res.raise_for_status()
with open("output.wav", "wb") as out:
    out.write(res.content)
```

### GET `/api/v1/presets`

返回服务端可用的预设音色列表。需要 `X-API-Key`。

```json
{ "presets": [] }
```

预设音色尚未上线，目录留空。后续在 `presets/<name>/sample.wav` + 可选 `sample.txt` + 可选 `meta.yaml`（`description` / `language`）按惯例放置即可，无需改代码。

### GET `/api/v1/health`

无需鉴权。返回模型加载状态：

```json
{ "status": "ok", "model_loaded": true }
```

`model_loaded=false` 时合成接口会返回 503，前端会显示「模型加载中」。

### 错误码

| 状态码 | 原因 |
| --- | --- |
| 400 | 参数缺失 / 文本超长 / 音频格式或时长不合法 |
| 401 | 缺少 `X-API-Key` 头 |
| 403 | API key 无效 |
| 404 | 引用了不存在的预设音色 |
| 503 | 模型仍在加载，稍后重试 |

## 目录结构

```
.
├── backend/             FastAPI + Qwen3-TTS 服务
│   ├── app/
│   │   ├── api/         路由 + 鉴权
│   │   ├── core/        配置加载 + 模型封装
│   │   └── utils/       音频解码 + 预设扫描
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/            React 19 + TS + Vite + Tailwind v4 SPA
│   ├── src/
│   ├── Dockerfile       多阶段构建：node 编译 → nginx 服务
│   └── nginx.conf       SPA 静态 + /api/* 反代
├── config/
│   ├── config.yaml.example
│   └── config.yaml      （gitignored，运行时实际读取）
├── presets/             预设音色目录（暂空）
├── models/              模型权重（gitignored，由 download 脚本填充）
├── scripts/
│   ├── download_models.sh
│   └── download_models.ps1
├── docker-compose.yml
├── rebuild.sh / rebuild.ps1
├── LICENSE
└── README.md
```

## 运维要点

- **日志**：`docker compose logs -f tts`、`docker compose logs -f web`，或直接 `docker logs nyaa-tts-api` / `docker logs nyaa-tts-web`。
- **重启 backend 而不重新构建**：`docker compose restart tts`。
- **改了前端代码 / nginx.conf / Dockerfile**：走 `rebuild.sh` / `rebuild.ps1`，默认走 Docker 层缓存（秒级）。
- **改了 `requirements.txt` 或 Dockerfile 上层**：传 no-cache 开关强制重做依赖层 —— `bash rebuild.sh --no-cache` / `powershell -ExecutionPolicy Bypass -File .\rebuild.ps1 -NoCache`。
- **改了 config.yaml**：`docker compose restart tts` 即可。
- **GPU 没识别**：检查 `nvidia-smi` 在宿主机能跑、NVIDIA Container Toolkit 已装、`docker compose config` 输出里有 `nvidia` 设备。
- **显存爆了**：把 `model.dtype` 改为 `float16`，或确保用的是 `Qwen/Qwen3-TTS-12Hz-0.6B-Base`（默认）。

## 许可

本项目代码基于 [GNU Affero General Public License v3.0](LICENSE)（AGPL-3.0）发布，Copyright © 2026 NyaaCaster。

> **关于 AGPL-3.0 的关键义务**：如果你修改本项目并将其作为**网络服务**对外提供（例如把改过的版本部署到公网供他人调用），AGPL-3.0 要求你向所有使用该服务的用户**提供你修改后的完整源代码**。若该约束不符合你的使用场景，请勿使用本项目代码。

Qwen3-TTS 模型权重与 license 以 [Qwen 官方仓库](https://github.com/QwenLM/Qwen3-TTS) 为准，与本项目代码许可证独立。
