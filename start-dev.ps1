<#>
.SYNOPSIS
    Start SPATIAL development environment on Windows

.DESCRIPTION
    This script sets up and starts both the backend and frontend development servers.
    It creates virtual environments, installs dependencies, and starts the servers.

.NOTES
    Run from the SPATIAL project root directory.
    Requires: Node.js 18+, Python 3.11+, Git
#>

param(
    [switch]$SkipBackend,
    [switch]$SkipFrontend,
    [switch]$InstallDeps,
    [switch]$ResetDb
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Definition
$BackendDir = Join-Path $ProjectRoot "backend"
$FrontendDir = Join-Path $ProjectRoot "frontend"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  SPATIAL Development Environment" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Check prerequisites
function Check-Prerequisites {
    Write-Host "Checking prerequisites..." -ForegroundColor Yellow
    
    $nodeVersion = node --version 2>$null
    if (-not $nodeVersion) {
        Write-Error "Node.js not found. Please install Node.js 18+ from https://nodejs.org/"
        exit 1
    }
    Write-Host "  Node.js: $nodeVersion" -ForegroundColor Green
    
    $pythonVersion = python --version 2>$null
    if (-not $pythonVersion) {
        Write-Error "Python not found. Please install Python 3.11+ from https://python.org/"
        exit 1
    }
    Write-Host "  Python: $pythonVersion" -ForegroundColor Green
    
    $gitVersion = git --version 2>$null
    if (-not $gitVersion) {
        Write-Warning "Git not found. Some features may not work."
    } else {
        Write-Host "  Git: $gitVersion" -ForegroundColor Green
    }
}

# Setup backend
function Setup-Backend {
    if ($SkipBackend) { return }
    
    Write-Host "`nSetting up backend..." -ForegroundColor Yellow
    Set-Location $BackendDir
    
    # Create virtual environment
    if (-not (Test-Path "venv")) {
        Write-Host "  Creating virtual environment..." -ForegroundColor Cyan
        python -m venv venv
    }
    
    # Activate
    Write-Host "  Activating virtual environment..." -ForegroundColor Cyan
    & ".\venv\Scripts\Activate.ps1"
    
    # Install dependencies
    if ($InstallDeps -or -not (Test-Path "venv\lib\site-packages\fastapi")) {
        Write-Host "  Installing Python dependencies..." -ForegroundColor Cyan
        pip install --upgrade pip
        pip install "setuptools<80" "pip>=23.0"
        pip install -r requirements.txt
    }
    
    # Setup environment file
    if (-not (Test-Path ".env")) {
        Write-Host "  Creating .env from template..." -ForegroundColor Cyan
        Copy-Item ".env.example" ".env"
    }
    
    # Initialize database
    if ($ResetDb -or -not (Test-Path "data/spatial.db")) {
        Write-Host "  Initializing database..." -ForegroundColor Cyan
        python -c "import asyncio; from app.core.database import init_db; asyncio.run(init_db())"
    }
    
    Set-Location $ProjectRoot
}

# Setup frontend
function Setup-Frontend {
    if ($SkipFrontend) { return }
    
    Write-Host "`nSetting up frontend..." -ForegroundColor Yellow
    Set-Location $FrontendDir
    
    # Install dependencies
    if ($InstallDeps -or -not (Test-Path "node_modules")) {
        Write-Host "  Installing Node.js dependencies..." -ForegroundColor Cyan
        npm install
    }
    
    Set-Location $ProjectRoot
}

# Start servers
function Start-Servers {
    Write-Host "`nStarting development servers..." -ForegroundColor Yellow
    Write-Host "  Backend:  http://localhost:8000" -ForegroundColor Cyan
    Write-Host "  Frontend: http://localhost:5173" -ForegroundColor Cyan
    Write-Host "  API Docs: http://localhost:8000/docs" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Press Ctrl+C to stop all servers" -ForegroundColor Yellow
    Write-Host ""
    
    $jobs = @()
    
    if (-not $SkipBackend) {
        $jobs += Start-Job -ScriptBlock {
            param($BackendDir)
            Set-Location $BackendDir
            & ".\venv\Scripts\Activate.ps1"
            uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
        } -ArgumentList $BackendDir -Name "Backend"
    }
    
    if (-not $SkipFrontend) {
        $jobs += Start-Job -ScriptBlock {
            param($FrontendDir)
            Set-Location $FrontendDir
            npm run dev
        } -ArgumentList $FrontendDir -Name "Frontend"
    }
    
    # Wait for jobs
    try {
        $jobs | Wait-Job | Receive-Job
    } catch {
        Write-Host "`nStopping servers..." -ForegroundColor Yellow
        $jobs | Stop-Job
        $jobs | Remove-Job
    }
}

# Main execution
try {
    Check-Prerequisites
    Setup-Backend
    Setup-Frontend
    Start-Servers
} catch {
    Write-Error $_.Exception.Message
    exit 1
} finally {
    # Cleanup
    Get-Job | Where-Object { $_.State -eq 'Running' } | Stop-Job
    Get-Job | Remove-Job
}