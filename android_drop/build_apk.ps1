$ErrorActionPreference = "Stop"

$Root = $PSScriptRoot
$Sdk = if ($env:ANDROID_HOME -and (Test-Path $env:ANDROID_HOME)) {
    $env:ANDROID_HOME
} elseif ($env:ANDROID_SDK_ROOT -and (Test-Path $env:ANDROID_SDK_ROOT)) {
    $env:ANDROID_SDK_ROOT
} else {
    "$env:LOCALAPPDATA\Android\Sdk"
}
$PlatformJar = if (Test-Path "$Sdk\platforms\android-35\android.jar") {
    "$Sdk\platforms\android-35\android.jar"
} else {
    Get-ChildItem "$Sdk\platforms" -Directory -ErrorAction SilentlyContinue | Sort-Object Name -Descending | ForEach-Object { Join-Path $_.FullName "android.jar" } | Where-Object { Test-Path $_ } | Select-Object -First 1
}
$BuildTools = if (Test-Path "$Sdk\build-tools\35.0.0") {
    "$Sdk\build-tools\35.0.0"
} else {
    Get-ChildItem "$Sdk\build-tools" -Directory -ErrorAction SilentlyContinue | Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty FullName
}

$Aapt2 = "$BuildTools\aapt2.exe"
$D8 = "$BuildTools\d8.bat"
$Zipalign = "$BuildTools\zipalign.exe"
$Apksigner = "$BuildTools\apksigner.bat"

foreach ($tool in @($PlatformJar, $Aapt2, $D8, $Zipalign, $Apksigner)) {
    if (-not (Test-Path $tool)) {
        throw "Eksik Android derleme araci: $tool"
    }
}

$BuildDir = Join-Path $Root "build"
if (Test-Path $BuildDir) { Remove-Item $BuildDir -Recurse -Force }
$ResCompiled = Join-Path $BuildDir "res_compiled"
$GenDir = Join-Path $BuildDir "gen"
$ClassesDir = Join-Path $BuildDir "classes"
$DexDir = Join-Path $BuildDir "dex"
$null = New-Item -ItemType Directory -Path $ResCompiled, $GenDir, $ClassesDir, $DexDir -Force

Write-Host "[1/6] aapt2 compile..."
& $Aapt2 compile --dir (Join-Path $Root "res") -o $ResCompiled
if ($LASTEXITCODE -ne 0) { throw "aapt2 compile basarisiz" }

$FlatFiles = Get-ChildItem $ResCompiled -Filter "*.flat" | ForEach-Object { $_.FullName }
$BaseApk = Join-Path $BuildDir "base.apk"

Write-Host "[2/6] aapt2 link..."
& $Aapt2 link -o $BaseApk --manifest (Join-Path $Root "AndroidManifest.xml") -I $PlatformJar --java $GenDir @FlatFiles
if ($LASTEXITCODE -ne 0) { throw "aapt2 link basarisiz" }

Write-Host "[3/6] javac..."
$JavaFiles = Get-ChildItem (Join-Path $Root "src"), $GenDir -Recurse -Filter "*.java" | ForEach-Object { $_.FullName }
& javac --release 11 -classpath $PlatformJar -d $ClassesDir @JavaFiles
if ($LASTEXITCODE -ne 0) { throw "javac basarisiz" }

Write-Host "[4/6] d8..."
$ClassFiles = Get-ChildItem $ClassesDir -Recurse -Filter "*.class" | ForEach-Object { $_.FullName }
& $D8 --lib $PlatformJar --min-api 24 --output $DexDir @ClassFiles
if ($LASTEXITCODE -ne 0) { throw "d8 basarisiz" }

Write-Host "[5/6] APK paketleme & zipalign..."
$UnalignedApk = Join-Path $BuildDir "unaligned.apk"
$AlignedApk = Join-Path $BuildDir "aligned.apk"
Copy-Item $BaseApk $UnalignedApk -Force

# classes.dex'i zip'e ekle (Python zipfile ile guvenli)
python -c "
import zipfile, sys
with zipfile.ZipFile(r'$UnalignedApk', 'a', compression=zipfile.ZIP_DEFLATED) as zf:
    zf.write(r'$DexDir\classes.dex', 'classes.dex')
"
if ($LASTEXITCODE -ne 0) { throw "classes.dex ekleme basarisiz" }

& $Zipalign -p -f 4 $UnalignedApk $AlignedApk
if ($LASTEXITCODE -ne 0) { throw "zipalign basarisiz" }

Write-Host "[6/6] Imzalama & Dogrulama..."
$Keystore = Join-Path $Root "veloxdrop.jks"
$Pass = "veloxdrop2026"
if (-not (Test-Path $Keystore)) {
    & keytool -genkeypair -v -keystore $Keystore -storepass $Pass -keypass $Pass -alias veloxdrop -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Velox Drop, OU=Velox Suite, O=Velox, L=Istanbul, C=TR"
    if ($LASTEXITCODE -ne 0) { throw "keytool basarisiz" }
}

$OutApk = Join-Path $Root "VeloxDrop.apk"
& $Apksigner sign --ks $Keystore --ks-pass "pass:$Pass" --key-pass "pass:$Pass" --ks-key-alias veloxdrop --out $OutApk $AlignedApk
if ($LASTEXITCODE -ne 0) { throw "apksigner sign basarisiz" }

& $Apksigner verify --verbose $OutApk
if ($LASTEXITCODE -ne 0) { throw "apksigner verify basarisiz" }

$SuiteApk = Join-Path $Root "..\suite\veloxdrop\public\VeloxDrop.apk"
$DocsApk = Join-Path $Root "..\docs\media\VeloxDrop.apk"
Copy-Item $OutApk $SuiteApk -Force
Copy-Item $OutApk $DocsApk -Force

Write-Host "APK_BUILD_OK: $OutApk"
