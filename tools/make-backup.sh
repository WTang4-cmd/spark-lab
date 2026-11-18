#!/bin/bash
# ============================================================================
# Pack everything worth keeping from DeepSeek Harness before it is uninstalled.
#
# Run this LAST, immediately before the application is removed: the current
# conversation is still being appended while you read this, so a bundle made
# this morning will not contain this afternoon.
#
#   cd ~/Documents/deepseek-harness/default-workspace/spark-lab
#   ./tools/make-backup.sh
#
# Produces backups/dsh-backup-<date>/ with a README and three archives.
# ============================================================================
set -u

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STAMP="$(date +%Y%m%d-%H%M)"
OUT="$ROOT/backups/dsh-backup-$STAMP"
WORKSPACE="$(cd "$ROOT/.." && pwd)"

echo
echo "  Spark Lab · packing"
echo "  ──────────────────────────────────────────────"

mkdir -p "$OUT"

echo "  1/3  conversations"
rm -rf "$ROOT/backups/dsh-conversations"
node "$ROOT/tools/export-sessions.js" "$ROOT/backups/dsh-conversations" | tail -2
tar -czf "$OUT/conversations.tar.gz" -C "$ROOT/backups" dsh-conversations

echo "  2/3  the project"
tar -czf "$OUT/spark-lab.tar.gz" -C "$WORKSPACE" \
  --exclude='spark-lab/backups' \
  --exclude='spark-lab/tools/.browser' \
  --exclude='spark-lab/.git' \
  --exclude='spark-lab/node_modules' \
  --exclude='spark-lab/dist' \
  spark-lab

echo "  3/3  the images pasted into conversations"
if [ -d "$HOME/.dsh/attachments" ]; then
  tar -czf "$OUT/attachments.tar.gz" -C "$HOME/.dsh" attachments
else
  echo "       none found"
fi

# The README lives in the repository so it is versioned and survives the folder being deleted.
cp "$ROOT/backups/BACKUP-README.md" "$OUT/README.md" 2>/dev/null || true

echo
echo "  done: $OUT"
du -sh "$OUT" | sed 's/^/  /'
ls -lh "$OUT"/*.tar.gz 2>/dev/null | awk '{print "   ", $9, $5}'
echo
echo "  Copy that folder to the other machine. Start with README.md."
echo
