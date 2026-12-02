!macro customInit
  ${If} ${isUpdated}
  ${AndIf} ${isForceRun}
    # Earlier desktop versions pass /S even for an explicit Restart and update.
    SetSilent normal
  ${EndIf}
!macroend

!macro customInstallMode
  ${If} ${isUpdated}
  ${AndIf} ${isForceRun}
    # Keep the existing install scope. Show the standard choice if it is ambiguous.
    ${If} $hasPerMachineInstallation == "1"
    ${AndIf} $hasPerUserInstallation == "0"
      StrCpy $isForceMachineInstall "1"
    ${ElseIf} $hasPerUserInstallation == "1"
    ${AndIf} $hasPerMachineInstallation == "0"
      StrCpy $isForceCurrentInstall "1"
    ${EndIf}
  ${EndIf}
!macroend

!macro customPageAfterChangeDir
  !ifdef allowToChangeInstallationDirectory
    # A previously chosen path may not include the product name.
    !undef MUI_PAGE_CUSTOMFUNCTION_PRE
    !define MUI_PAGE_CUSTOMFUNCTION_PRE BFInstallFilesPre
    Function BFInstallFilesPre
      ${IfNot} ${isUpdated}
        Call instFilesPre
      ${EndIf}
    FunctionEnd
  !endif
!macroend

!macro customFinishPage
  Function BFLaunchInstalledApp
    ${If} ${isUpdated}
      StrCpy $1 "--updated"
    ${Else}
      StrCpy $1 ""
    ${EndIf}
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
  FunctionEnd

  Function BFFinishUpdate
    ${If} ${isUpdated}
    ${AndIf} ${isForceRun}
      Call BFLaunchInstalledApp
      Abort
    ${EndIf}
  FunctionEnd

  !define MUI_PAGE_CUSTOMFUNCTION_PRE BFFinishUpdate
  !ifndef HIDE_RUN_AFTER_FINISH
    !define MUI_FINISHPAGE_RUN
    !define MUI_FINISHPAGE_RUN_FUNCTION "BFLaunchInstalledApp"
  !endif
  !insertmacro MUI_PAGE_FINISH
!macroend
