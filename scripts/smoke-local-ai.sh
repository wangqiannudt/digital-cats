#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-http://127.0.0.1:8787}"
LLM_MODEL="${2:-qwen2.5:1.5b}"

printf "[1/4] 健康检查: %s/health\n" "$BASE_URL"
curl -fsS "$BASE_URL/health" | sed -n '1,200p'

printf "\n[2/4] 音色列表: %s/v1/voices\n" "$BASE_URL"
curl -fsS "$BASE_URL/v1/voices" | sed -n '1,200p'

printf "\n[3/4] 对话接口: %s/v1/chat\n" "$BASE_URL"
curl -fsS "$BASE_URL/v1/chat" \
  -H 'Content-Type: application/json' \
  -d "{\"messages\":[{\"role\":\"system\",\"content\":\"你是一只可爱的数字猫\"},{\"role\":\"user\",\"content\":\"你好\"}],\"model\":\"$LLM_MODEL\",\"keep_alive\":\"30m\",\"num_ctx\":2048}" \
  | sed -n '1,200p'

printf "\n[4/4] 语音合成接口: %s/v1/tts\n" "$BASE_URL"
TMP_WAV="$(mktemp /tmp/digital-cats-tts-XXXXXX)"
curl -fsS "$BASE_URL/v1/tts" \
  -H 'Content-Type: application/json' \
  -d '{"text":"你好，我是本地猫咪语音服务","voice":"zh_CN-huayan-medium"}' \
  -o "$TMP_WAV"
ls -lh "$TMP_WAV"
printf "\n冒烟完成，语音输出文件: %s\n" "$TMP_WAV"
