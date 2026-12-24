@echo off
rem Do'stlar bilan bitta Wi-Fi'da birga o'ynash. Avval boshqa o'yin oynalarini yoping.
rem Ekranda chiqqan https://... manzilni do'stingizga yuboring.
cd /d "%~dp0"
if not exist node_modules\jolt-physics call npm install
start "" http://localhost:5180
node server.js --telefon
pause
