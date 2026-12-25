; Open Suite: Installer für die zwölf Windows-Apps (ohne Administratorrechte, Apps einzeln wählbar)
Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\OpenSuite"
Name "Open Suite"
OutFile "..\..\release\windows\OpenSuite-Setup-${VER}.exe"
InstallDir "$LOCALAPPDATA\Programs\OpenSuite"
InstallDirRegKey HKCU "Software\OpenSuite" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64
BrandingText "Open Suite ${VER}"
VIProductVersion "${VER}.0"
VIAddVersionKey /LANG=1031 "ProductName" "Open Suite"
VIAddVersionKey /LANG=1031 "FileDescription" "Open Suite Installer"
VIAddVersionKey /LANG=1031 "FileVersion" "${VER}"
VIAddVersionKey /LANG=1031 "LegalCopyright" "Open Suite"
!define MUI_ICON "setup.ico"
!define MUI_UNICON "setup.ico"
!define MUI_COMPONENTSPAGE_NODESC
!define MUI_FINISHPAGE_TEXT "Die Apps liegen im Startmenü unter „Open Suite“.$\r$\nAlle Dokumente bleiben auf diesem Gerät."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "German"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Open Suite benötigt ein 64-Bit-Windows."
    Abort
  ${EndIf}
FunctionEnd

Var Desk
!macro APP NAME WHAT
Section "${NAME} – ${WHAT}"
  SetOutPath "$INSTDIR"
  nsExec::Exec 'taskkill /IM ${NAME}.exe'
  File "..\..\release\windows\apps\${NAME}.exe"
  CreateDirectory "$SMPROGRAMS\Open Suite"
  CreateShortcut "$SMPROGRAMS\Open Suite\${NAME}.lnk" "$INSTDIR\${NAME}.exe"
  StrCmp $Desk "1" 0 +2
  CreateShortcut "$DESKTOP\${NAME}.lnk" "$INSTDIR\${NAME}.exe"
SectionEnd
!macroend
!macro UNAPP NAME
  nsExec::Exec 'taskkill /IM ${NAME}.exe'
  Delete "$INSTDIR\${NAME}.exe"
  Delete "$DESKTOP\${NAME}.lnk"
!macroend

Section /o "Verknüpfungen auf dem Desktop"
  StrCpy $Desk "1"
SectionEnd
!insertmacro APP "OpenPics" "Bildbearbeitung"
!insertmacro APP "OpenVids" "Videoschnitt"
!insertmacro APP "OpenSounds" "Audiobearbeitung"
!insertmacro APP "OpenIcons" "Vektorgrafik"
!insertmacro APP "OpenDocs" "Textverarbeitung"
!insertmacro APP "OpenSheets" "Tabellen"
!insertmacro APP "OpenSlides" "Präsentationen"
!insertmacro APP "OpenForms" "Formulare"
!insertmacro APP "OpenSites" "Websites"
!insertmacro APP "OpenBoards" "Whiteboard"
!insertmacro APP "OpenNotes" "Notizbuch"
!insertmacro APP "OpenGraphs" "Diagramme"
Section "-Abschluss"
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Open Suite\Open Suite deinstallieren.lnk" "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\OpenSuite" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "DisplayName" "Open Suite"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VER}"
  WriteRegStr HKCU "${KEY}" "Publisher" "Open Suite"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  !insertmacro UNAPP "OpenPics"
  !insertmacro UNAPP "OpenVids"
  !insertmacro UNAPP "OpenSounds"
  !insertmacro UNAPP "OpenIcons"
  !insertmacro UNAPP "OpenDocs"
  !insertmacro UNAPP "OpenSheets"
  !insertmacro UNAPP "OpenSlides"
  !insertmacro UNAPP "OpenForms"
  !insertmacro UNAPP "OpenSites"
  !insertmacro UNAPP "OpenBoards"
  !insertmacro UNAPP "OpenNotes"
  !insertmacro UNAPP "OpenGraphs"
  RMDir /r "$SMPROGRAMS\Open Suite"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${KEY}"
  DeleteRegKey HKCU "Software\OpenSuite"
  ; Dokumente unter %LOCALAPPDATA%\OpenSuite bleiben absichtlich erhalten
SectionEnd
