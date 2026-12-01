# Start here

This folder gets your PC ready to build the game with Claude. It takes about 20 minutes, most of it downloads.

## 1. Make the folder
1. Make a new folder, for example `C:\Games\TheHundred`.
2. Put these files in it: `CLAUDE.md`, `START-HERE.md`, `.gitignore`, `.gitattributes`.
   (Files starting with a dot may be hidden in Windows Explorer. That's fine; they're still there.)

## 2. Install these (if you don't have them)
1. **Unity Hub**: unity.com/download. Sign in, then in **Installs** add the **Unity 6 LTS** version that TopDown Engine's Asset Store page says it supports. Tick **Windows Build Support**.
2. **TopDown Engine**: buy it on the Unity Asset Store with the **same Unity account**.
3. **Git**: git-scm.com (it includes Git LFS).
4. **Blender**: blender.org.
5. **uv**: docs.astral.sh/uv (copy the one-line Windows install command into PowerShell).

## 3. Start Claude in the folder
1. Open the **Claude desktop app** → **Code**.
2. Choose your new folder.
3. Type: **"Read CLAUDE.md and start the setup."**

Claude reads `CLAUDE.md` automatically, so it knows the whole game plan, the decisions you've made, and the setup steps. It will tell you when it needs you to click something, such as importing TopDown Engine in Unity's Package Manager.

## What gets set up
- A Unity 6 2D project (in a `Game` subfolder), with pixel-perfect settings for your art.
- Unity connected to Claude (Unity MCP), so Claude can build scenes and scripts in the editor.
- Blender connected to Claude (Blender MCP).
- TopDown Engine imported, with a demo scene tested.
- Git with LFS, ready to push to a private GitHub repository.

Then the first milestone starts: two players moving, gathering and the split-screen camera.

The full design document is here: https://claude.ai/artifact/2tD6YS7D2y5d2JLYv9AEXZ
