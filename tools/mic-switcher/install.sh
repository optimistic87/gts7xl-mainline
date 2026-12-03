#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "Установка утилиты переключения микрофона..."
sudo install -m 755 "$SCRIPT_DIR/mic-switch.sh" /usr/local/bin/mic-switch.sh
sudo install -m 644 "$SCRIPT_DIR/mic-switcher.desktop" /usr/share/applications/mic-switcher.desktop

# Обновляем базу ярлыков рабочего стола, если утилита установлена
if command -v update-desktop-database >/dev/null 2>&1; then
    sudo update-desktop-database /usr/share/applications/
fi

echo "Готово! Ярлык «Переключить микрофон» добавлен в меню приложений."
