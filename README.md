<p align="center"><img src="assets/logo.svg" width="96" alt="CS Labs logo"></p>

# CS Labs

Design with your AI agent, and see every round.

Your agent writes HTML pages: screens, flows, diagrams, animations. CS Labs shows them in one place. You look, say what to change, and pick. Every round is a git commit, so you can go back to it or put two side by side.

- **One gallery** for the pages of every project, grouped by topic.
- **History** of each page, from git.
- **Compare** two rounds. ⌘/Ctrl-scroll or pinch to zoom, hold Space to drag.
- **Notes** that stay with the project: parked ideas, rules to keep, reference files.
- **Everything stays on your computer.** Each project keeps its own data. The app holds none.

Status: early. Tested on macOS with Claude Code. Other agents and systems are not yet tested.

## Install

Needs Node 18 or later, and git.

Claude Code:

```
/plugin marketplace add dickysalim/cs_labs
/plugin install cs-labs@cs-labs
```

Other agents that read skills:

```bash
npx skills add dickysalim/cs_labs
```

Then tell your agent:

> Start a CS Labs lab for the front end of my app.

## Skills

Each project has a **Skills** list: agent skills from GitHub for UI, UX, design and characters, filtered by what you are doing and your stack. Copy a request, paste it to your agent, and it reads the skill and asks before installing it. The list is picked by hand, not audited. To suggest one, edit `ui/src/skills.json`.

## Try it without an agent

```bash
git clone https://github.com/dickysalim/cs_labs.git && cd cs_labs
```

```bash
node skills/cs-labs/app/setup.cjs
```

```bash
node sample_lab/make.cjs ~/pocket_garden_lab
```

```bash
node ~/.cs-labs/app/server.cjs
```

## The app: browser or desktop

The browser app is a small server on your computer (`server.cjs`). Claude Code users can also have it as a desktop app: see [skills/cs-labs/guide/desktop.md](skills/cs-labs/guide/desktop.md). The desktop app asks for file access, which means it can read and change files and run programs on your computer.

## Safety

- The server listens on 127.0.0.1 only.
- Pages are HTML written by your agent, and they run code. They are kept apart from the app: the desktop app sandboxes them, and the browser app serves them from a second address, so a page cannot change your files. Still, open only projects you trust: a page can read other pages and use the web.
- CS Labs sends nothing anywhere. Pages may load libraries or fonts from the web if they ask for them.

## Work on CS Labs itself

The interface is in `ui/`. `npm install && npm run build` writes the built app into `skills/cs-labs/app/`; commit the build. Before your first commit:

```bash
git config core.hooksPath tools/hooks
```

## License

MIT. Use it, change it, share it, fork it.
