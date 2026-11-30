// Use the native shells without loading personal profiles or writing user history.
localStorage.setItem('linux-note-terminal:v1:', JSON.stringify({
  profile: 'powershell',
  profiles: [{
    id: 'powershell',
    title: 'Windows PowerShell',
    executable: '${env:SystemRoot}/System32/WindowsPowerShell/v1.0/powershell.exe',
    args: ['-NoLogo', '-NoProfile'],
  }],
  env: {
    HOME: '${workspaceFolder}',
    USERPROFILE: '${workspaceFolder}',
    HISTFILE: '/dev/null',
    GIT_CONFIG_GLOBAL: '${workspaceFolder}/.gitconfig',
    XDG_CONFIG_HOME: '${workspaceFolder}/.config',
  },
}));
