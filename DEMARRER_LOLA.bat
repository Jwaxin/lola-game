@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
 echo Installez Node.js avant de lancer ce fichier.
 pause
 exit /b 1
)
ipconfig
 echo Ouvrez http://ADRESSE-IPV4-DU-PC:8080 sur les deux telephones.
node serveur.cjs
pause
