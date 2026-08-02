@echo off
setlocal enabledelayedexpansion
title AlgaDeTech - Latih Model Mikroalga
cd /d "%~dp0"
color 0A

echo ================================================
echo    AlgaDeTech - Pelatihan Model Mikroalga (LOKAL)
echo ================================================
echo.
echo Skrip ini akan: pasang kebutuhan - unduh dataset Kaggle -
echo latih model - export ke public\models\ - (opsional) deploy.
echo.

REM ── 1) Cari Python ASLI (tolak alias palsu Microsoft Store) ──
REM    Verifikasi dengan menjalankan perintah nyata, bukan sekadar "where".
set "PY="
set "T="
for /f "delims=" %%v in ('py -3 -c "print(42)" 2^>nul') do set "T=%%v"
if "!T!"=="42" set "PY=py -3"

if not defined PY (
  set "T="
  for /f "delims=" %%v in ('python -c "print(42)" 2^>nul') do set "T=%%v"
  if "!T!"=="42" set "PY=python"
)

if not defined PY (
  echo Python asli belum terpasang ^(yang ada hanya alias Microsoft Store^).
  echo Memasang Python 3.12 lewat winget...
  echo.
  winget install -e --id Python.Python.3.12 --scope user --silent --accept-source-agreements --accept-package-agreements
  echo.
  echo ------------------------------------------------------------
  echo  Python selesai dipasang.
  echo  PENTING: TUTUP jendela ini, lalu jalankan lagi LATIH_MODEL.bat
  echo  ^(PATH baru hanya aktif di jendela baru^)
  echo ------------------------------------------------------------
  echo.
  echo  Bila masih gagal: buka Settings ^> Apps ^> Advanced app settings ^>
  echo  App execution aliases, lalu MATIKAN "python.exe" dan "python3.exe".
  pause
  exit /b
)
echo [OK] Python asli ditemukan: !PY!

REM ── 2) Virtual environment ──────────────────────────────────
set "VENV=%~dp0ml\.venv"
if not exist "!VENV!\Scripts\python.exe" (
  echo [..] Membuat virtual environment...
  !PY! -m venv "!VENV!"
)
set "VPY=!VENV!\Scripts\python.exe"
if not exist "!VPY!" (
  echo [X] Gagal membuat virtual environment.
  echo     Coba jalankan manual untuk melihat error:
  echo        !PY! -m venv "!VENV!"
  pause & exit /b
)
echo [OK] Virtual environment siap.

REM ── 3) Pasang dependensi ────────────────────────────────────
echo [..] Memasang dependensi ^(sekali saja; unduh PyTorch bisa besar/lama^)...
"!VPY!" -m pip install --upgrade pip >nul 2>&1
"!VPY!" -m pip install -r "%~dp0ml\requirements.txt"
if errorlevel 1 (
  echo [X] Gagal memasang dependensi. Cek koneksi internet.
  pause & exit /b
)

REM ── 4) Cek kredensial Kaggle ────────────────────────────────
if not exist "%USERPROFILE%\.kaggle\kaggle.json" (
  echo.
  echo [!] Belum ada token Kaggle ^(kaggle.json^).
  echo     1^) Buka kaggle.com - Account - "Create New API Token"
  echo     2^) Simpan file kaggle.json ke folder:
  echo        %USERPROFILE%\.kaggle\
  echo     3^) Jalankan lagi LATIH_MODEL.bat
  echo.
  if not exist "%USERPROFILE%\.kaggle" mkdir "%USERPROFILE%\.kaggle"
  start "" "%USERPROFILE%\.kaggle"
  pause & exit /b
)
echo [OK] Token Kaggle ditemukan.

REM ── 5) Input pengguna ───────────────────────────────────────
echo.
set "SLUG=mescheb/algae-classification"
set /p SLUG=Slug dataset Kaggle [%SLUG%]:
set "EP=30"
set /p EP=Jumlah epoch [%EP%]:

REM ── 6) Latih + export ───────────────────────────────────────
echo.
echo [..] Memulai pelatihan... ^(bisa lama, terutama tanpa GPU^)
"!VPY!" "%~dp0ml\run_local.py" --slug !SLUG! --epochs !EP!
if errorlevel 1 (
  echo.
  echo [X] Terjadi error saat pelatihan/ekspor. Lihat pesan di atas.
  pause & exit /b
)

REM ── 7) Deploy opsional ──────────────────────────────────────
echo.
set "DEP=t"
set /p DEP=Deploy ke Firebase sekarang? (t/n) [t]:
if /i "!DEP!"=="t" (
  where firebase >nul 2>&1
  if !errorlevel!==0 (
    firebase deploy --only hosting
  ) else (
    echo (firebase CLI tidak ada - jalankan manual: firebase deploy --only hosting^)
  )
)

echo.
echo ================================================
echo    SELESAI. Model ada di public\models\
echo    Buka halaman Deteksi untuk mencobanya.
echo ================================================
pause
