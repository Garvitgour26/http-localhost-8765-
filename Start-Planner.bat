@echo off
title RBSE Class 12 Study Planner Server
echo Starting RBSE Class 12 Smart Study Planner on http://localhost:8765 ...
start "" "http://localhost:8765/"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 8765
pause
