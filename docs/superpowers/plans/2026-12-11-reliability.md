# 2.0.1 implementation

1. Add failing Lua fixtures for export bounds, dock actions and health events. Correct each handler and rerun.
2. Exercise stream errors, UTF-8 splits and sharing changes with isolated provider and overlay tests. Fix service and renderer state transitions.
3. Check Live Link Doctor against a moved folder, missing credentials and mismatched identity. Wire the preload and Game connection controls. Exercise them through Electron.
4. Align versions and release notes. Run Windows validation, sign the clean tree, launch the installer payload twice, compare the merged tree and staged bytes, then tag and verify public updates.
