; Sonora Windows NSIS lifecycle hooks
; Cleanly stops any still-running app process before install, upgrade, or uninstall
; so files are never locked and Revo Uninstaller is not needed between builds.

!macro NSIS_HOOK_PREINSTALL
  ; mainBinaryName is "SONORA" (taskkill /IM is case-insensitive, matches SONORA.exe / Sonora.exe)
  nsExec::Exec 'taskkill /F /IM SONORA.exe'
  Pop $0
  Sleep 500
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  nsExec::Exec 'taskkill /F /IM SONORA.exe'
  Pop $0
  Sleep 500
!macroend
