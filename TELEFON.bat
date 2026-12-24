@echo off
cd /d "%~dp0"
if not exist node_modules\jolt-physics call npm install
node server.js --telefon
pause
