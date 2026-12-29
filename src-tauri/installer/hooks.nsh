; Versions up to 0.1.7 came as an MSI for all users under another name. Two apps side by side would only confuse.
!macro NSIS_HOOK_PREINSTALL
  IfSilent old_done
  StrCmp $UpdateMode 1 old_done
  SetRegView 64
  StrCpy $R0 0
  old_next:
    EnumRegKey $R1 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall" $R0
    StrCmp $R1 "" old_searched
    IntOp $R0 $R0 + 1
    ReadRegStr $R2 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\$R1" "DisplayName"
    StrCmp $R2 "winget-gui" 0 old_next
    ReadRegStr $R2 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\$R1" "Publisher"
    StrCmp $R2 "codext" 0 old_next
    DetailPrint "winget-gui (MSI)"
    ExecWait '"$SYSDIR\msiexec.exe" /x $R1 /passive /norestart'
  old_searched:
  SetRegView lastused
  old_done:
!macroend

; Without this, "winget uninstall --silent" opens the uninstaller and waits for a click.
!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr SHCTX "${UNINSTKEY}" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
!macroend
