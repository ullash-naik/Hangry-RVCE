@echo off
cd /d "%~dp0"
echo Starting Hangry RVCE Server on http://127.0.0.1:8080 ... close this window to stop.
start "" http://127.0.0.1:8080/login.html
python server.py || py server.py
