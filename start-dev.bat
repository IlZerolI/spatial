@echo off
REM SPATIAL Development Environment Startup Script for Windows
REM Run from the SPATIAL project root directory

setlocal enabledelayedexpansion

echo ========================================
echo   SPATIAL Development Environment
echo ========================================
echo.

REM Check prerequisites
echo Checking prerequisites...
node --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js not found. Please install Node.js 18+ from https://nodejs.org/
    exit /b 1
)
for /f "tokens=*" %%a in ('node --version') do echo   Node.js: %%a

python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python not found. Please install Python 3.11+ from https://python.org/
    exit /b 1
)
for /f "tokens=*" %%a in ('python --version') do echo   Python: %%a

git --version >nul 2>&1
if errorlevel 1 (
    echo WARNING: Git not found. Some features may not work.
) else (
    for /f "tokens=*" %%a in ('git --version') do echo   Git: %%a
)

REM Set paths
set PROJECT_ROOT=%~dp0
set BACKEND_DIR=%PROJECT_ROOT%backend
set FRONTEND_DIR=%PROJECT_ROOT%frontend

REM Setup backend
echo.
echo Setting up backend...
cd /d "%BACKEND_DIR%"

if not exist "venv" (
    echo   Creating virtual environment...
    python -m venv venv
)

echo   Activating virtual environment...
call venv\Scripts\activate.bat

echo   Installing Python dependencies...
pip install --upgrade pip >nul
pip install "setuptools<80" "pip>=23.0" >nul
pip install -r requirements.txt >nul

if not exist ".env" (
    echo   Creating .env from template...
    copy .env.example .env >nul
)

if not exist "data\spatial.db" (
    echo   Initializing database...
    python -c "import asyncio; from app.core.database import init_db; asyncio.run(init_db())"
)

cd /d "%PROJECT_ROOT%"

REM Setup frontend
echo.
echo Setting up frontend...
cd /d "%FRONTEND_DIR%"

if not exist "node_modules" (
    echo   Installing Node.js dependencies...
    npm install
)

cd /d "%PROJECT_ROOT%"

REM Start servers
echo.
echo Starting development servers...
echo   Backend:  http://localhost:8000
echo   Frontend: http://localhost:5173
echo   API Docs: http://localhost:8000/docs
echo.
echo Press Ctrl+C to stop all servers
echo.

REM Start backend in new window
start "SPATIAL Backend" cmd /k "cd /d "%BACKEND_DIR%" && call venv\Scripts\activate.bat && uvicorn app.main:app --reload --host 0.0.0.0 --port 8000"

REM Start frontend in new window
timeout /t 2 >nul
start "SPATIAL Frontend" cmd /k "cd /d "%FRONTEND_DIR%" && npm run dev"

echo.
echo Both servers started in separate windows.
echo Close the windows to stop the servers.
pause