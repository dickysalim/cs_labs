# Working with your agent on CS Labs

CS Labs is where you and your AI agent iterate on things you have to see: screens, animations, posts, diagrams. You describe, the agent builds a page, you look, you say what to change.

**Ask your agent:** "How do we work together on CS Labs?" It answers from this file.

## The loop

1. **Ask** for one thing: "Show me three login screens."
2. **Look** in CS Labs (press Refresh if the page is not there).
3. **Say what to change**, pointing at what you see.
4. **The agent commits the round.** Earlier rounds stay in the page's History.
5. **Pick.** The agent marks the page picked and, if something must be built, writes a brief.

## Start a lab

> Start a CS Labs lab for the front end of my mobile app.

Name the app or repository. The agent reads its real colors, fonts and components, so pages look like your product, not a template. Check the Design System page first and correct what is wrong: every later page follows it.

## Words that save rounds

| Say | Meaning |
|---|---|
| `13-2` | Page 2 of concern 13. The fastest way to point at a page |
| "keep X, change Y" | What must survive the next round |
| "option 3" or its label | The choice on the page |
| "Park it" | Keep the idea for later; do not start it |
| "Always …" / "Never …" | A rule to keep; the agent adds it to the principles |
| "I pick 2" | A decision. Silence is not a pick |

## Ask well

- **Give the reason, not only the fix.** "I can't tell what changed" leads to a better answer than "make it bigger".
- **Name a reference you like.** "Use the typography of 19-1." Drop screenshots, videos and files into Assets, sort them into folders, and point at them.
- **Batch your notes.** One message with five points makes one round.
- **Ask for alternatives when unsure** ("show three"), and for one change when you know.
- **Say the audience and the screen**: a client, a phone, an Instagram square.

## Animations and films

Ask for a scrub bar with a timecode and slide numbers before reviewing anything longer than 20 seconds. Then give notes by time:

```
0:21 show one drawing, big, changing style
1:14 remove "Yeah" from the caption
1:38 splash is too close; zoom out a little
```

A screenshot beats a description for anything about shape or spacing.

## What to expect from the agent

- A finished page, shown as if presented to a client.
- A short reply: what changed, and what it did not check. Ask it to check in the browser if you want it to look for itself.
- One commit per round, so "go back to the version with the stamps" works.
- A question only when the choice is really yours.

## Prompts to copy

```
Show three alternatives for <screen>. Recommend one and say why in one line.
Revise 13-2: keep the header, make the button the obvious next step.
Make a 20 second animation of <story>, with a scrub bar.
What did we decide about <topic>? Show me the page.
Write the build brief for 13-2.
```

## Keep it safe

Pages and notes hold no real names, emails, money figures, keys or other secrets. Use made-up sample data. Uploaded files in Assets stay on your computer and out of git.
