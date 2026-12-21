#!/bin/bash
# 把 Obsidian 的 wiki 資料夾「單向」複製到 Quartz 的 content 資料夾。
# 用法：
#   ./sync-notes.sh            正式同步
#   ./sync-notes.sh --dry-run  試跑：只列出會變動的檔案，不真的修改

set -euo pipefail   # 任何一步出錯就立刻停下，不繼續往下做

# 來源：Obsidian 裡的 wiki 資料夾（結尾的 / 代表「複製資料夾裡面的東西」）
SRC="$HOME/Library/Mobile Documents/iCloud~md~obsidian/Documents/Gaplow/wiki/"

# 目的地：這個腳本所在資料夾裡的 content 資料夾
DEST="$(cd "$(dirname "$0")" && pwd)/content/"

# 安全檢查：來源裡一定要有 index.md，避免路徑寫錯時把 content 清空
if [ ! -f "${SRC}index.md" ]; then
  echo "找不到 ${SRC}index.md，已停止同步。請確認 Obsidian 的 wiki 路徑。"
  exit 1
fi

DRY=""
if [ "${1:-}" = "--dry-run" ]; then
  DRY="--dry-run"
  echo "（試跑模式：只列出會變動的檔案，不會真的修改）"
fi

# -a 保留檔案資訊、-v 列出處理的檔案、--delete 刪掉 wiki 裡已經沒有的檔案
rsync -av --delete $DRY \
  --exclude ".obsidian/" \
  --exclude ".git/" \
  --exclude ".trash/" \
  --exclude ".DS_Store" \
  "$SRC" "$DEST"

echo "完成：$SRC → $DEST"