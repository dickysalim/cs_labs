# The desktop app (Claude Code)

The same app can run in its own window, reading the labs straight from disk. It is a Claude artifact that each person publishes to their own account. It holds the app only, never a project.

1. Run `node app/setup.cjs` from the skill folder.
2. Publish `~/.cs-labs/app/desktop.html` as a private artifact titled "CS Labs" with the `desktop` capability.
3. Save the artifact's address in `~/.cs-labs/artifact.txt`, so a later update republishes the same one.
4. Tell the user to choose **Install as app**, open it, and allow file access.

Say plainly what file access means: the app can read and change files and run programs on this computer. It is asked again after each new version, so republish only when `desktop.html` changed.

It needs the Claude desktop app and a paid plan, signed in. Without them, use the browser app (`server.cjs`).
