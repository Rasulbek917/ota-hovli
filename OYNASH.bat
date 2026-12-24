@echo off
cd /d "%~dp0"
if not exist node_modules\jolt-physics call npm install
start "" http://localhost:5180
node server.js
pause
