@echo off
rem O'yinni Edge'da ochadi: unda bepul o'zbekcha ovoz bor (internet kerak).
rem Server allaqachon ishlayotgan bo'lsa, faqat brauzer ochiladi.
cd /d "%~dp0"
if not exist node_modules\jolt-physics call npm install
start "" msedge http://localhost:5180
netstat -ano | findstr /c:":5180 " | findstr LISTENING >nul && exit /b
node server.js
pause
