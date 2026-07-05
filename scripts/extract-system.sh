#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────
# extract-system.sh — Extract system info from MISSING_FEATURES_TODO.md
# Usage: ./scripts/extract-system.sh <system_number>
#   e.g., ./scripts/extract-system.sh 12   → prints System #12 info
#
# Auto-trigger pattern for AI: /explain p#N
#   e.g., /explain p2#12 → AI reads this output then generates 19-section explanation
# ─────────────────────────────────────────────────────────────

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TODO="$ROOT/MISSING_FEATURES_TODO.md"
TEMPLATE="$ROOT/.opencode/SYSTEM_EXPLANATION_TEMPLATE.md"

if [ ! -f "$TODO" ]; then
  echo "ERROR: MISSING_FEATURES_TODO.md not found at $TODO" >&2
  exit 1
fi

SYSTEM_NUM="${1:-}"
if [ -z "$SYSTEM_NUM" ]; then
  echo "Usage: $0 <system_number>"
  echo "  e.g., $0 12   → extracts System #12"
  echo ""
  echo "Trigger pattern: /explain p#<num>"
  echo "  e.g., /explain p2#12 → full 19-section explanation"
  exit 1
fi

# Validate it's a number
if ! echo "$SYSTEM_NUM" | grep -qE '^[0-9]+$'; then
  echo "ERROR: System number must be numeric. Got: $SYSTEM_NUM" >&2
  exit 1
fi

# ─── Find system entry ──────────────────────────────────────
# Pattern: "- [x] **#N — NAME" or "- [ ] **#N — NAME"
ENTRY_LINE=$(grep -nE "^\s*-\s*\[[ x]\]\s+\*\*#$SYSTEM_NUM —" "$TODO" | head -1 || true)

if [ -z "$ENTRY_LINE" ]; then
  echo "ERROR: System #$SYSTEM_NUM not found in $TODO" >&2
  echo "Available systems: 1-69" >&2
  exit 1
fi

LINE_NUM=$(echo "$ENTRY_LINE" | cut -d: -f1)
ENTRY_TEXT=$(echo "$ENTRY_LINE" | sed 's/^[0-9]*://')

# ─── Extract status ─────────────────────────────────────────
STATUS=""
if echo "$ENTRY_TEXT" | grep -qE '^\s*-\s*\[x\]'; then
  STATUS="completed"
else
  STATUS="pending"
fi

# ─── Extract system name ────────────────────────────────────
SYS_NAME=$(echo "$ENTRY_TEXT" | sed -E 's/^\s*-\s*\[[ x]\]\s+\*\*#[0-9]+ — //' | sed 's/\*\*$//')

# ─── Extract full description (multi-line) ──────────────────
# Description lines follow the entry line, indented with 2 spaces
DESCRIPTION=""
CURRENT_LINE=$((LINE_NUM + 1))
while true; do
  LINE=$(sed -n "${CURRENT_LINE}p" "$TODO" 2>/dev/null || true)
  if [ -z "$LINE" ]; then break; fi
  # Stop at next system entry " - [x] **" or " - [ ] **" or next phase heading
  if echo "$LINE" | grep -qE '^\s*-\s*\[[ x]\]\s+\*\*#'; then break; fi
  if echo "$LINE" | grep -qE '^## '; then break; fi
  if echo "$LINE" | grep -qE '^---'; then break; fi
  # Only take indented continuation lines (2+ spaces)
  if echo "$LINE" | grep -qE '^\s{2,}'; then
    DESCRIPTION+="${LINE}"$'\n'
  fi
  CURRENT_LINE=$((CURRENT_LINE + 1))
done

# Trim trailing newlines
DESCRIPTION=$(echo "$DESCRIPTION" | sed '/^$/d')

# ─── Find phase ─────────────────────────────────────────────
PHASE_LINE=$(sed -n "1,${LINE_NUM}p" "$TODO" | grep -nE '^## PHASE' | tail -1)
PHASE_NUM=$(echo "$PHASE_LINE" | sed -E 's/.*PHASE ([0-9]+).*/\1/')
PHASE_NAME=$(echo "$PHASE_LINE" | sed -E 's/.*PHASE [0-9]+ — //' | sed 's/\s*$//')

# ─── Find prev/next systems in same phase ───────────────────
# Get all system numbers in this phase
PREV_SYS=""
NEXT_SYS=""
IN_PHASE=false
while IFS= read -r line; do
  if echo "$line" | grep -qE "^## PHASE $PHASE_NUM —"; then
    IN_PHASE=true
    continue
  fi
  if echo "$line" | grep -qE '^## PHASE'; then
    if $IN_PHASE; then break; fi
  fi
  if $IN_PHASE; then
    if echo "$line" | grep -qE '^\s*-\s*\[[ x]\]\s+\*\*#([0-9]+) —'; then
      N=$(echo "$line" | sed -E 's/.*\*\*#([0-9]+) —.*/\1/')
      if [ "$N" -lt "$SYSTEM_NUM" ]; then
        PREV_SYS="$N"
      elif [ "$N" -gt "$SYSTEM_NUM" ] && [ -z "$NEXT_SYS" ]; then
        NEXT_SYS="$N"
      fi
    fi
  fi
done < "$TODO"

# ─── Find previous system (any phase) for prerequisites ────
PREV_ANY=$((SYSTEM_NUM - 1))

# ─── Extract count of total systems ─────────────────────────
TOTAL_SYS=$(grep -oP '\*\*Total: \K[0-9]+' "$TODO" | head -1)

# ─── Output structured data ─────────────────────────────────
echo "=== SYSTEM EXTRACTION ==="
echo "SYSTEM_NUM=$SYSTEM_NUM"
echo "STATUS=$STATUS"
echo "NAME=$SYS_NAME"
echo "PHASE_NUM=$PHASE_NUM"
echo "PHASE_NAME=$PHASE_NAME"
echo "PREV_SYSTEM=$PREV_SYS"
echo "NEXT_SYSTEM=$NEXT_SYS"
echo "PREV_ANY_SYSTEM=$PREV_ANY"
echo "TOTAL_SYSTEMS=$TOTAL_SYS"
echo "TODO_FILE=$TODO"
echo "TEMPLATE_FILE=$TEMPLATE"
echo "---DESCRIPTION_START---"
echo "$DESCRIPTION"
echo "---DESCRIPTION_END---"
echo "=== END EXTRACTION ==="
