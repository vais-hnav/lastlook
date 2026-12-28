#!/bin/bash
set -e
cd "$(dirname "$0")"
app="Lastlook.app/Contents"
mkdir -p "$app/MacOS" "$app/Resources/web" .build/Lastlook.iconset
export MACOSX_DEPLOYMENT_TARGET=13.0
swiftc -module-cache-path .build/modules App.swift -o "$app/MacOS/Lastlook"
swiftc -module-cache-path .build/modules PDF.swift -o "$app/MacOS/readPDF"
swift -module-cache-path .build/modules Icon.swift
iconutil -c icns .build/Lastlook.iconset -o "$app/Resources/Lastlook.icns"
cp Info.plist "$app/"
cp web/* "$app/Resources/web/"
cp engine.py "$app/Resources/"
codesign --force --sign - "$app/.."
codesign --verify --strict "$app/.."
