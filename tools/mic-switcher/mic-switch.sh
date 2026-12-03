#!/bin/bash
CURRENT=$(amixer -c 0 cget name='VA DMIC MUX0' | grep ": values=" | cut -d= -f2)
if [ "$CURRENT" = "4" ]; then
    amixer -c 0 cset name='VA DMIC MUX0' 'DMIC1' >/dev/null
    MSG="Включен Микрофон 2 (DMIC1)"
else
    amixer -c 0 cset name='VA DMIC MUX0' 'DMIC3' >/dev/null
    MSG="Включен Микрофон 1 (DMIC3)"
fi
echo "$MSG"
notify-send -i audio-input-microphone "Микрофон" "$MSG" 2>/dev/null
