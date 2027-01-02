Unicode true
!include MUI2.nsh
!define URL "https://fantasy-pro-aijo0.vercel.app/"
!define VER "1.0.0"
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\FantasyPro"
Name "فانتازي برو"
OutFile "FantasyPro-Windows.exe"
InstallDir "$LOCALAPPDATA\Programs\FantasyPro"
RequestExecutionLevel user
SetCompressor /SOLID lzma
VIProductVersion "1.0.0.0"
VIAddVersionKey /LANG=0 "ProductName" "Fantasy Pro"
VIAddVersionKey /LANG=0 "FileDescription" "Fantasy Pro Setup"
VIAddVersionKey /LANG=0 "FileVersion" "${VER}"
VIAddVersionKey /LANG=0 "ProductVersion" "${VER}"
VIAddVersionKey /LANG=0 "LegalCopyright" "Fantasy Pro"
!define MUI_ICON "fantasypro.ico"
!define MUI_UNICON "fantasypro.ico"
!define MUI_WELCOMEPAGE_TITLE "تنصيب فانتازي برو"
!define MUI_WELCOMEPAGE_TEXT "فانتازي برو ينفتح بنافذة خاصة بيه ويتحدث وحده.$\r$\n$\r$\nيحتاج متصفح Edge (موجود بويندوز) أو Chrome."
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "افتح فانتازي برو"
!define MUI_FINISHPAGE_RUN_FUNCTION RunApp
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Arabic"
Var B
; Edge أول، وإذا ماكو فـ Chrome
Function FindB
  SetRegView 64
  StrCpy $B ""
  ReadRegStr $B HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe" ""
  IfFileExists "$B" done
  StrCpy $B "$PROGRAMFILES32\Microsoft\Edge\Application\msedge.exe"
  IfFileExists "$B" done
  ReadRegStr $B HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" ""
  IfFileExists "$B" done
  ReadRegStr $B HKCU "SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" ""
  IfFileExists "$B" done
  StrCpy $B ""
  done:
FunctionEnd
Function RunApp
  StrCmp $B "" 0 +3
  ExecShell "open" "${URL}"
  Return
  Exec '"$B" --app=${URL}'
FunctionEnd
Section
  Call FindB
  SetOutPath "$INSTDIR"
  File "fantasypro.ico"
  StrCmp $B "" 0 ok
  ; بدون Edge ولا Chrome: اختصار للمتصفح الافتراضي
  WriteINIStr "$INSTDIR\fantasypro.url" "InternetShortcut" "URL" "${URL}"
  CreateShortcut "$DESKTOP\فانتازي برو.lnk" "$INSTDIR\fantasypro.url" "" "$INSTDIR\fantasypro.ico"
  CreateShortcut "$SMPROGRAMS\فانتازي برو.lnk" "$INSTDIR\fantasypro.url" "" "$INSTDIR\fantasypro.ico"
  Goto reg
  ok:
  CreateShortcut "$DESKTOP\فانتازي برو.lnk" "$B" "--app=${URL}" "$INSTDIR\fantasypro.ico"
  CreateShortcut "$SMPROGRAMS\فانتازي برو.lnk" "$B" "--app=${URL}" "$INSTDIR\fantasypro.ico"
  reg:
  WriteUninstaller "$INSTDIR\uninstall.exe"
  WriteRegStr HKCU "${UN}" "DisplayName" "فانتازي برو"
  WriteRegStr HKCU "${UN}" "DisplayVersion" "${VER}"
  WriteRegStr HKCU "${UN}" "Publisher" "Fantasy Pro"
  WriteRegStr HKCU "${UN}" "DisplayIcon" "$INSTDIR\fantasypro.ico"
  WriteRegStr HKCU "${UN}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegDWORD HKCU "${UN}" "NoModify" 1
  WriteRegDWORD HKCU "${UN}" "NoRepair" 1
SectionEnd
Section "Uninstall"
  Delete "$DESKTOP\فانتازي برو.lnk"
  Delete "$SMPROGRAMS\فانتازي برو.lnk"
  Delete "$INSTDIR\fantasypro.ico"
  Delete "$INSTDIR\fantasypro.url"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${UN}"
SectionEnd
