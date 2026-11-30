#!/bin/bash
# Render the deck to PDF + per-slide PNGs.  Usage: src/render.sh [dpi]
# Headless LibreOffice on macOS resolves fonts through its own fontconfig (bundled fonts only),
# so we hand it a fontconfig file that includes the project's fonts/ directory (Poppins, Gagalin).
set -e
cd "$(dirname "$0")/.."
DPI=${1:-110}
cat > work/fonts.conf <<EOF
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>$PWD/fonts</dir>
  <dir>/Applications/LibreOffice.app/Contents/Resources/fonts/truetype</dir>
  <dir>/System/Library/Fonts</dir>
  <dir>/Library/Fonts</dir>
  <cachedir>$PWD/work/fccache</cachedir>
</fontconfig>
EOF
rm -rf work/render && mkdir -p work/render
FONTCONFIG_FILE=$PWD/work/fonts.conf timeout 240 /Applications/LibreOffice.app/Contents/MacOS/soffice \
  -env:UserInstallation=file:///private/tmp/claude-501/lo_profile_dubash2 --headless \
  --convert-to pdf Dubash_Final_Presentation.pptx --outdir work/render >/dev/null 2>&1
pdftoppm -png -r "$DPI" work/render/Dubash_Final_Presentation.pdf work/render/s
pdffonts work/render/Dubash_Final_Presentation.pdf | awk 'NR>2{print $1}' | sed 's/^[A-Z]*+//' | sort -u | tr '\n' ' '; echo
