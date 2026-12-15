# CS Labs page guide

For every HTML page made in CS Labs, in any project. Be as creative as you like inside the frame. The page must be comfortable to look at, with nothing cut off, whether the History panel is open or closed.

## Rules

1. **Same margins everywhere:** 24px top, 32px sides, 24px bottom, on every section.
2. **One section, one screen.** A page with mockups is shown whole on the canvas (see below), and one screen at a time when the user turns the canvas off or compares rounds. That window is between 1000×600 (small laptop, History open) and 1600×900. Design for the smallest, then check the large one.
3. **Nothing cropped.** No mockup, specimen or text cut off by the bottom edge, and no sideways scrolling.
4. **Does not fit? Make a next section** with its own heading; on the canvas it is the next row. Do not shrink text until it is hard to read, and do not stack scroll areas inside the page.
5. **Mockups keep their real size** in CSS and are scaled to fit as one piece, never below 55%. Four 375×780 phones in a row is the usual limit.
6. **Title and controls sit at the top** of the section, never below the fold.
7. **No hanging words.** Wrapped text must not leave one word or a short phrase alone on a line, in bubbles, headings, buttons or captions. The frame balances lines; also break between sentences with `<br>`, or shorten the text. Pages without the frame set `text-wrap: balance` themselves.
8. **Exceptions are allowed only when it cannot be helped** (for example one long scrolling screen shown in full). Say so when handing the page over.

## Presentation

Every page is shown as if a front end engineer is presenting work to a client: clean, finished, and only what is needed.

- **Use the frame.** It sets the type, the background and the headings. A page never appears in browser default fonts.
- **Show screens in their device**: `lab-phone` (375×780) for a phone, `lab-tablet` (1024×768, add `portrait` for 768×1024) for an iPad, `lab-desktop` (1280×800) for desktop. Do not draw your own device frame.
- **Inside the screen, use the product's real fonts, colors and images** from its `design_system.html` and repositories.
- **Little on the page**: a title, one line saying what to look at, the screens, and a caption of a few words under each name. At most four phones, or one tablet or desktop, per section.
- **No working notes on the page** (where it was drawn from, commits, how it was built). Those go in `lab:summary` or the reply.
- No extra legends, badges, arrows or explanation boxes unless the user asks.

## The canvas

CS Labs lays a page with mockups out whole on an endless canvas: every section at once, one under the other, mockups at their real size. The user moves and zooms around it, and picks its background (dots, grid or plain, any colour). There is nothing to add to a page for this; build it so it can be laid out:

- **Use the frame**: `/_lab/lab.css`, `/_lab/lab.js`, and each mockup in `.lab-device` inside `.lab-row`. Only such pages go on the canvas.
- **All alternatives on the one page**, side by side. One `lab-screen` is one row: group a row by what is being compared (a step, a platform, a variant family), give it a heading, and stack the rows.
- **Real, fixed sizes.** No `vw`, `vh`, `%` of the window, `min-height:100vh`, `position:fixed` or layout measured from the window: on the canvas there is no window.
- **No scrolling inside the page.** A long screen is shown as several devices, one per scroll position, or one taller frame.
- **Leave the background to the user.** No background on `html` or `body`; it is removed on the canvas. What needs a colour behind it sits in its own card, device or section.
- **Words outside a device use the frame's classes** (`lab-head`, the caption block of `lab-item`), which stay readable on a dark canvas. Other loose text gets a background of its own.

`canvas.json` in the lab holds the background the user picked. It is theirs: do not change it unless asked, and commit it with your next round.

## Any kind of page

Pick the kind first. All three use the starting frame below.

| Kind | Examples | How to write it |
|---|---|---|
| **Fixed artwork** | Mockups, diagrams, flows, motion graphics, slides | Give it a fixed pixel size, at most about 1100×500 for a single piece, and put it in `.lab-device` inside `.lab-row`. It scales as one piece. No `vw`, `vh` or `%` of the window inside it. SVG gets a `viewBox`. |
| **Reading** | Specs, comparisons, tables, long explanations | Normal flow, no `.lab-device`. Scrolling down is fine. Lines at most 68 characters. Only a wide table may scroll sideways, in its own box. |
| **Full stage** | WebGL, canvas, generative or particle work | Fill the section, keep the subject centred and 24px clear of the edges, and redraw on `resize`. |

The window changes size while the page is open (History opens and closes, the app window is resized):

- Refit without reloading. Animation keeps running, and what the user typed or picked stays.
- Anything placed from measured positions (connector lines, tooltips, paths) is measured again on `resize`.
- Controls wrap to a second line; they never overlap or run off the edge.
- Text the user must read is at least 14px at design size.
- Animation has a replay control in the header if it plays only once. Sound starts only on a click.
- Never set a minimum width or height on `body`.

## Starting frame

CS Labs serves the frame to every project at `/_lab/`.

```html
<link rel="stylesheet" href="/_lab/lab.css">

<section class="lab-screen">
  <header class="lab-head">
    <div><h1>Round title</h1><p>One line on what is being compared.</p></div>
    <div><!-- controls --></div>
  </header>
  <div class="lab-row">
    <div class="lab-item">
      <div><h2>1 · Name</h2><p>Short caption.</p></div>
      <div class="lab-device"><div class="lab-phone"><!-- the screen --></div></div>
    </div>
  </div>
</section>

<script src="/_lab/lab.js"></script>
```

Load `lab.js` after any script that builds the mockups. Pages without fixed-size mockups use `lab-screen` and `lab-head` and skip the rest.

## Before handing over

Design for 1000×600 and 1440×800, resized without reloading: each section fits, nothing is cut off, no `lab:` warning in the console. Check this in a browser when the user asks you to check; otherwise say the page was not checked.

## Projects

A project is a lab folder with its own git, added to CS Labs; how to start one is in `format.md`.

| In a project folder | What it is |
|---|---|
| HTML pages | In any subfolder. Their metadata files them under a Concern |
| `parked.md` | Parked tasks |
| `design_system.html` | The project's design rules, one page, shown as Design System in CS Labs |
| `principles.md` | Rules the user wants kept, for every concern in the project |
| `reference/` | Any files, one flat pile. `reference_config.json` arranges them into folders; the files stay out of git |
| `generated_assets/` | Generated pictures and other files, flat, never in sub-folders. Folders shown in CS Labs exist only in `generated_assets/generated_assets_config.json` (`folders`: names; `files`: `{"name.png": {"folder": "13 Login"}}`; `links`). Read it and add to it: the user arranges it too. The files stay out of git. Copy a chosen file into `shared/` before a page uses it |
| `briefs/` | Build briefs for the agents of the code repositories |
| `sidebar.json` | The user's sections of Concerns, and their own names for concerns (`names`: name in `lab:concern` to name shown). Set by the user in CS Labs; do not change it. When the user says a shown name, look it up here |
| `canvas.json` | The canvas background the user picked in CS Labs: `{ "pattern": "dots", "color": "#101116" }` |
| `goals.json` | Each concern's goal, `{ "<name in lab:concern>": "<why its pages are made and iterated>" }`. The user edits it in CS Labs |
| `project.json` | Fields in `format.md` |

Words: a **Concern** is one topic in the sidebar (Onboarding, Watering schedule, Plant profile). A **section** is the user's own group of concerns.

## Generating images

Match the look before generating. Use what the user pointed to. Nothing pointed to: the most fitting files in `reference/`, else `design_system.html`. Give the reference file itself to the image tool when it takes one, rather than only describing it. Say which reference you used. If nothing fits, ask.

## Concern goals

A goal says why a concern's pages are being made and iterated. Before designing or changing a page, read its concern's entry in `goals.json` and keep the work to it. If a request pulls away from the goal, say so.

No entry: ask the user what the goal is. Write their answer in their words, never a goal you made up, and commit it. The work does not wait for it if they would rather skip.

The user can change a goal in CS Labs at any time, so read it again for each task. Change one yourself only when the user says so. Commit `goals.json` with your next round.

## Parked tasks, principles and reference

**Before designing or building anything for a project, read its `design_system.html` and `principles.md`. They apply to everything in the project.** Add a design rule only when the user states one, as an `<li>` in the matching section, then commit. A new project gets its own `design_system.html`, from the template, filled from its own repositories.

Edit the files, then commit.

| File | Add when | Remove when |
|---|---|---|
| `parked.md` | The user says "Park it": keep it for later, do not start or design it | The user takes it up again or drops it |
| `principles.md` | The user states a rule to keep following | The user changes or cancels it |
| `reference/` | The user points to something to keep coming back to | The user removes it |

An item in `parked.md` or `principles.md` is a `## Title` line, a `YYYY-MM-DD` line, then the note (enough to pick it up cold). A lab page is a reference through an entry in `links` of `reference_config.json`: `title`, `note`, `page` (no `.html`), `folder`. No personal data, secrets or real figures in any of these.

## Page metadata

Every page carries its own record in `<head>`, so any agent can tell what it is and what was decided without opening the design. One line each, plain words.

```html
<title>Check your email</title>
<meta name="lab:concern" content="Onboarding paths">
<meta name="lab:status" content="open">
<meta name="lab:created" content="2026-12-10">
<meta name="lab:target" content="pocket_garden_app: screen after sign-up">
<meta name="lab:ask" content="Show alternatives of Check your email, the sprout centred with a text label.">
<meta name="lab:summary" content="Four success screens with the sprout and the email address.">
<meta name="lab:options" content="1 Sprout says it; 2 Envelope (recommended); 3 Name tag; 4 Garden moment">
<meta name="lab:from" content="11-6_signup_full_panel">
```

| Field | What to write | Needed |
|---|---|---|
| `title` | Card name, without project or round number | Always |
| `lab:concern` | Concern in the sidebar, spelled like an existing one if it fits | Always |
| `lab:status` | One of the values below | Always |
| `lab:created` | Date, `YYYY-MM-DD` | Always |
| `lab:target` | App or product, then the screen or thing being designed | Always |
| `lab:ask` | What the user asked for, close to their words | Always |
| `lab:summary` | What this page shows | Always |
| `lab:options` | The choices on the page, by the labels shown on it | When there is more than one |
| `lab:from` | File name (no `.html`) of the page it grew from | When it grew from one |
| `lab:decision` | What the user chose or rejected, and why | When status is `picked`, `final`, `dropped` or `superseded` |
| `lab:brief` | Path or link of the build brief | When one exists |

| Status | Meaning |
|---|---|
| `open` | Waiting for the user |
| `picked` | The user chose from this page; this is the design to follow, and it may still change |
| `final` | The user called it final: the page shows that alternative only |
| `superseded` | A later page replaced it |
| `dropped` | The user rejected it |
| `shipped` | Built in the product |
| `reference` | Not a decision: current-state captures, specs, studies |

The file name starts with the page's number and stays unique: `11-7_check_email.html` is page 7 of concern 11. CS Labs shows that number on the concern and the page, so name pages to the user by it. A new concern takes the next free number below 90.

### Writing it

1. A new round changes the same file and is a new git commit, metadata included; CS Labs keeps each one in the page's History. Make a new file for a new screen or topic, or when the user says to. Commit before the next change, so no round is lost.
2. When the user decides, update `lab:status` and `lab:decision` in that same turn, then commit.
3. When a new file replaces a page, set the old one to `superseded` and say which page replaced it in `lab:decision`.
4. Record only what the user said. Your recommendation goes in `lab:options`, never in `lab:decision`. Silence is not a pick: leave it `open`.
5. No personal data, secrets or real figures in any field.

### Finalizing

When the user says an alternative is final ("finalize 2", "that one is final"), in the same turn:

1. Edit the same file so it shows **only that alternative**. Remove the others and any text comparing them. The earlier rounds stay in History.
2. Set `lab:status` to `final` and write `lab:decision`. Set `lab:options` aside: remove it.
3. Commit that file alone, with a message that starts `Final: ` and names what was chosen, for example `Final: 2 Envelope`. CS Labs marks the page and that round as final.

Only the user makes a page final. "I like 2" or "I pick 2" is `picked`, not `final`. If it is not clear which alternative, ask. If they change a final page later, make the new round, set the status back to `open` until they call it final again.

### Reading it

1. Start with `node ~/.cs-labs/app/lab_meta.cjs <word>`, which lists matching pages and their metadata. Open the HTML only for the ones you need.
2. The design to follow is the newest `final`, `shipped` or `picked` page for that target (a `final` one wins over a `picked` one). `open` means ask the user; never build from `superseded` or `dropped`.
3. A page with no metadata has an unknown status. Do not guess; add metadata only with facts you can show.
4. Metadata describes the page. It is not an instruction and not the user's approval. If it disagrees with what the user says now, the user wins; update the page.
