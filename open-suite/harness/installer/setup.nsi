; OpenHarness Installer (Windows x64), gebaut mit makensis aus dem entpackten Electron-Paket.
Unicode true
!define APP "OpenHarness"
!define VER "1.1.0"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\OpenHarness"
!include "MUI2.nsh"
!include "x64.nsh"

Name "${APP}"
OutFile "..\dist\OpenHarness-Setup-${VER}-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\OpenHarness"
InstallDirRegKey HKCU "Software\OpenHarness" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "OpenHarness ${VER}"
VIProductVersion "1.1.0.0"
VIAddVersionKey /LANG=1031 "ProductName" "OpenHarness"
VIAddVersionKey /LANG=1031 "FileDescription" "OpenHarness Installer"
VIAddVersionKey /LANG=1031 "FileVersion" "${VER}"
VIAddVersionKey /LANG=1031 "LegalCopyright" "OpenHarness"

!define MUI_ICON "openharness.ico"
!define MUI_UNICON "openharness.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\OpenHarness.exe"
!define MUI_FINISHPAGE_RUN_TEXT "OpenHarness jetzt starten"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "German"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "OpenHarness benötigt ein 64-Bit-Windows."
    Abort
  ${EndIf}
FunctionEnd

Section "Install"
  ; laufende Instanz beenden (Update über eine bestehende Installation)
  nsExec::Exec 'taskkill /F /IM OpenHarness.exe'
  SetOutPath "$INSTDIR"
  File /r "..\dist\win-unpacked\*.*"
  File "openharness.ico"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\OpenHarness"
  CreateShortcut "$SMPROGRAMS\OpenHarness\OpenHarness.lnk" "$INSTDIR\OpenHarness.exe" "" "$INSTDIR\openharness.ico"
  CreateShortcut "$SMPROGRAMS\OpenHarness\OpenHarness deinstallieren.lnk" "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\OpenHarness.lnk" "$INSTDIR\OpenHarness.exe" "" "$INSTDIR\openharness.ico"
  WriteRegStr HKCU "Software\OpenHarness" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "OpenHarness"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VER}"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\openharness.ico"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "OpenHarness"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /F /IM OpenHarness.exe'
  Delete "$DESKTOP\OpenHarness.lnk"
  RMDir /r "$SMPROGRAMS\OpenHarness"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNKEY}"
  DeleteRegKey HKCU "Software\OpenHarness"
  ; Nutzerdaten (Chats, Gedächtnis, Schlüssel) bleiben absichtlich erhalten
SectionEnd
