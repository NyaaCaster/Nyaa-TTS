---
name: rebuild
description: Rebuild the Nyaa-TTS Docker image and restart containers. Use this whenever the project needs a Docker rebuild + restart (e.g., after Dockerfile, nginx.conf, docker-compose.yml, or built frontend asset changes). Picks rebuild.ps1 on Windows and rebuild.sh on Linux/macOS, and always invokes PowerShell with `-ExecutionPolicy Bypass`.
---

# rebuild

本项目需要重新编译 Docker 镜像并重启容器时调用此 skill。

## 触发场景

- 用户明确要求"重新编译"、"重建镜像"、"重启容器"、"rebuild"。
- 改动了 `Dockerfile`、`docker-compose.yml`、`nginx.conf` 等容器构建相关文件。
- 改动了前端构建产物所依赖的源码或配置，需要让镜像内的静态资源同步更新。
- 通过 `/rebuild` 显式调用。

## 是否启用 `--no-cache`

默认走 Docker 层缓存（脚本不带 `--no-cache`），这样改前端 / 后端代码 / 配置时只重做最后一层 `COPY`，秒级完成；如果默认就 `--no-cache`，会反复重装 `qwen-tts` + torch + transformers，**单次拖到 5–15 分钟以上**，毫无必要。

**仅当以下情况**需要传 no-cache 开关，强制重做依赖层：

- 改动了 `backend/requirements.txt`（新增/升级 Python 包）。
- 改动了 `backend/Dockerfile` 中 `COPY app` 之前的任何层（apt 包、pip 安装、环境变量等）。
- 怀疑构建缓存损坏、镜像里的依赖与代码不一致时。

调用方式：

- Windows: `powershell -ExecutionPolicy Bypass -File .\rebuild.ps1 -NoCache`
- Linux/macOS: `bash ./rebuild.sh --no-cache`

## 选择脚本

根据当前会话所在系统选择脚本，**不要混用**：

| 系统环境                       | 使用的脚本     | 调用方式                                                       |
| ------------------------------ | -------------- | -------------------------------------------------------------- |
| Windows (`win32`)              | `rebuild.ps1`  | `powershell -ExecutionPolicy Bypass -File .\rebuild.ps1`       |
| Linux / macOS / WSL            | `rebuild.sh`   | `bash ./rebuild.sh`                                            |

判断依据优先级：
1. 环境信息中的 `Platform`（如 `win32` → PowerShell）。
2. 当前可用的 shell（PowerShell 工具可用 → Windows；仅 Bash → Linux/macOS）。

## 关于 `-ExecutionPolicy Bypass`

该参数传给 **PowerShell 进程本身**（不是 `rebuild.ps1` 脚本的参数），作用是临时绕过本机的脚本执行策略（Execution Policy）。

- **作用范围**：只对当前这次 `powershell` / `pwsh` 进程生效，进程结束即失效；不修改注册表，也不影响系统其他脚本。
- **为什么必须带**：`rebuild.ps1` 是本仓库里**未签名**的本地脚本。在默认策略为 `Restricted`（Windows 客户端默认）或 `AllSigned` 的机器上直接 `.\rebuild.ps1` 会报 *"running scripts is disabled on this system"* 而无法启动。带上 `-ExecutionPolicy Bypass` 后，无论目标机器当前策略是什么，脚本都能正常运行。
- **不需要管理员权限**，普通用户即可使用。
- **优先级**：高于本机已配置的策略；唯一无法覆盖的是通过组策略（`MachinePolicy` / `UserPolicy`）强制下发的策略。
- **安全边界**：执行策略本身不是安全边界（微软官方说法），只能挡住误操作。对**本仓库自己维护**的脚本使用 `Bypass` 是合理且常见的；但**不要**把这个习惯应用到来源不明的第三方 `.ps1` 上——执行前应先审阅其内容。

## 执行规则

- **必须**带 `-ExecutionPolicy Bypass` 参数运行 `rebuild.ps1`，避免被本机执行策略拦截。
- 用 `PowerShell` 工具（Windows）或 `Bash` 工具（Linux/macOS）直接执行；不要把两者混在一条命令里。
- 完整命令示例：
  - Windows（默认，带缓存）：`powershell -ExecutionPolicy Bypass -File .\rebuild.ps1`
  - Windows（强制重做依赖层）：`powershell -ExecutionPolicy Bypass -File .\rebuild.ps1 -NoCache`
  - Linux/macOS（默认）：`bash ./rebuild.sh`
  - Linux/macOS（强制重做依赖层）：`bash ./rebuild.sh --no-cache`
- 脚本本身已包含：停止容器 → 构建（默认带缓存，传 no-cache 时无缓存） → 清理 dangling 镜像 → 启动容器 → 轮询 `nyaa-tts-api` 健康状态（最长 15 分钟） → 列出运行中容器。不要再额外手动执行这些步骤。
- 执行前请确认工作目录是项目根目录（含 `docker-compose.yml`）。
- 执行后向用户简要汇报：脚本是否成功结束、最终的健康状态（healthy / unhealthy / timeout）、当前运行中的容器状态。如果是 unhealthy / timeout，提示用户用 `docker logs nyaa-tts-api` 查看日志。

## 不要做的事

- 不要绕过脚本直接调用 `docker compose build`/`up`/`down`——使用脚本能保证流程一致。
- 不要在 Windows 上用 `bash` 跑 `rebuild.sh`（除非用户明确指定 WSL/Git Bash 环境），反之亦然。
- 不要省略 `-ExecutionPolicy Bypass`。

## 故障排查：build 卡死不动

如果 `docker compose build` 阶段长时间没有进度（buffer 不增长、`docker ps` 看不到 buildkit 容器、宿主 CPU 闲置），按以下顺序定位：

1. **采样 task buffer 大小**：连续 30 秒没增长 → 确认 hang，不是慢。
2. **看最后输出停在哪一层（`#XX [stage step] RUN ...`）**：
   - `RUN npm install` 卡死 → **几乎一定是 npm 默认 50 socket 在 BuildKit 网络栈里死锁**。本仓库 `frontend/Dockerfile` 已用 `--maxsockets=2` 修复；如果将来又复发，把数字调更小，或改用 `pnpm`。可用最小复现验证：
     ```powershell
     docker run --rm node:20-alpine sh -c 'mkdir /a && cd /a && cat > package.json <<E
     {"dependencies":{"react":"^19","vite":"^7"}}
     E
     npm config set registry https://registry.npmmirror.com
     npm install --maxsockets=2'
     ```
     不带 `--maxsockets` 会 hang，带上会在几分钟内跑完。
   - `RUN apt-get install` / `RUN pip install` 卡死 → 通常是镜像源问题，先试切换镜像（清华、阿里云）。
3. **没有 buildkit 容器在 `docker ps` 里？** Docker Desktop 4.x+ 默认把 buildkit 嵌进 daemon，不再起独立容器，看不到是正常的。判断 build 是否在干活只能靠 task buffer 是否增长。
4. **不要用 sleep 循环陪跑**：直接停掉任务 → 改 Dockerfile / 清缓存 → 重跑，比赌"再等等"省时间。

## 故障排查：tts 启动后崩溃 / 健康检查失败

镜像构建成功、容器起得来但 healthcheck 转不到 healthy，先看 `docker logs nyaa-tts-api` 找 traceback。常见模式：

- **`OSError: Can't load feature extractor for '.../speech_tokenizer'` + `IndexError: list index out of range`（在 `transformers/feature_extraction_utils.py`）**：transformers 4.57 在加载 hf_cache snapshot 内的子目录（`speech_tokenizer/`）时，`cached_file()` 返回空列表导致崩。本仓库已通过让 `download_models.*` 把 snapshot 复制成平铺目录 `models/<repo-name>/`、并在 `config.yaml` 里把 `model.name` 改为绝对路径 `/app/models/Qwen3-TTS-12Hz-0.6B-Base` 来绕开。如果用户保留了旧 `config.yaml` 里的 repo id 写法（`Qwen/Qwen3-TTS-12Hz-0.6B-Base`），会复发——提示用户改成本地路径并 `docker compose restart tts`。
- **CUDA / 显存不足 OOM**：把 `model.dtype` 改 `float16` 或确保用的是 0.6B-Base。
- **NVIDIA 驱动未识别**：`docker logs` 头部会出现 `WARNING: The NVIDIA Driver was not detected`。检查 NVIDIA Container Toolkit + 宿主机 `nvidia-smi`。

## 已验证无效的优化方向

- **flash-attn / `attn_implementation: flash_attention_2`**：曾尝试源码编译 flash-attn v2.8.3 接入 Qwen3-TTS-0.6B-Base。结论：**对该模型无加速**，单次合成（907 字）反而慢 8%（sdpa 454s → flash_attention_2 490s）。原因：TTS 是 batch=1 + token-by-token 自回归 decode 主导，flash-attn 的优势在长序列 prefill；decode 阶段 kernel launch 开销可能反而拖慢。代价 ≈ 4 小时编译 + 镜像膨胀 ~3 GB（base 须从 cuda:12.4-runtime 换到 cuda:13.0-devel 才能跟 torch+cu130 对齐）。**不要再尝试**，除非未来 qwen-tts 暴露 batched / streaming 接口。
- 推理瓶颈在 token 自回归本身，靠后端 attn kernel 替换没用。前端按句切分 + 多次调用（已实现于 `frontend/src/lib/textSplitter.ts` + `wavMerger.ts`）只能改 UX，不缩单段时间。要真减少 wall-clock，方向是更小的模型 / 量化 / 异步任务化，而不是 flash-attn。

