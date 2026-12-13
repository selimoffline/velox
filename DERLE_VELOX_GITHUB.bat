@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ==================================================
echo   Velox Acik Kaynak (github\) Derleme Araci
echo ==================================================
echo.

if exist "..\app.ico" (
    copy /Y "..\app.ico" "app.ico" >nul
    echo [1/3] app.ico kopyalandi.
) else (
    echo [1/3] app.ico bulunamadi, varsayilan ikonla devam ediliyor.
)

set "CARGO_BIN=cargo"
if exist "%USERPROFILE%\.cargo\bin\cargo.exe" (
    set "CARGO_BIN=%USERPROFILE%\.cargo\bin\cargo.exe"
)

echo [2/3] Rust release derlemesi baslatiliyor...
pushd "rust_v2"
"%CARGO_BIN%" build --release
if errorlevel 1 (
    popd
    echo.
    echo [HATA] Derleme basarisiz oldu. Yukaridaki hata mesajini kontrol edin.
    pause
    exit /b 1
)
popd

echo [3/3] Velox.exe kopyalaniyor (github\Velox.exe)...
copy /Y "rust_v2\target\release\velox.exe" "Velox.exe" >nul
if errorlevel 1 (
    echo [HATA] velox.exe kopyalanamadi.
    pause
    exit /b 1
)

echo.
echo [TAMAM] Velox\github\Velox.exe basariyla olusturuldu!
echo Kisisel Velox\Velox.exe dosyaniza dokunulmadi.
echo.
pause
