@echo off
title RoomSaathi Local Server
echo Starting RoomSaathi on http://localhost:8765/ ...
start "" "http://localhost:8765/"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"
