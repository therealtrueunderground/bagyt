# BAĞYT

A sorting line in an Almaty warehouse has stopped putting boxes where they belong, and the truck leaves in thirty minutes. Which part do you measure first?

I'm building BAĞYT for teenagers in Kazakhstan who are asked to pick a profession before they have seen one at work. You take a shift: a few minutes of somebody's real job, where something has already gone wrong and the decision is yours. Then there are lessons that explain what happened and a workshop where you can build your own version.

The interface is in Kazakh and Russian. It's free, there is no sign-up, and it works offline once it has loaded.

![The technician's shift: the goal, the next step and the reason for it, a 3D sorting line and its parts](.github/media/shift-line.webp)

**[Open it in a browser](https://therealtrueunderground.github.io/bagyt/app/)** · [Install it](https://therealtrueunderground.github.io/bagyt/downloads/) · [All releases](https://github.com/therealtrueunderground/bagyt/releases)

## The ten shifts

| Job | What went wrong |
| --- | --- |
| Technician, a warehouse in Almaty | The sorting line is broken. A measurement takes 3 minutes, a repair takes 6. |
| Landing engineer, lunar orbit | The ship is falling. Choose the height at which the engine starts. |
| Data engineer, an orchard in Talgar | A camera throws ripe apples away. Find out what it was taught wrong. |
| Fact-checker, a newsroom in Astana | A story about Charyn Canyon goes out in ten minutes and its author was in a hurry. |
| Robot programmer, a workshop in Karaganda | Somebody turned the camera overnight, and the robot reaches for empty space. |
| Electrician, a park in Oskemen | Sixteen lamps hang on one wire. One has burnt out, all of them are dark, and the concert starts at seven. |
| Robot coach, a tournament in Atyrau | The sumo robot won yesterday. In today's hall it drives off the ring by itself. |
| Security engineer, a school in Shymkent | The new diary opens for 412 pupils at eight in the morning. Nobody has checked who else can get in. |
| Tester, an IT office in Astana | Passengers lose money on bus tickets, and on the developer's phone everything works. |
| Cutting programmer, a metal shop in Atyrau | Thirteen parts to cut, four bars in the store, and the program asks for a fifth. |

The goal, the next step and the reason for it stay on the screen while you work. You can turn the hints off and decide everything yourself. When a shift is done, its city lights up on a map of Kazakhstan.

### Try this one

Open the [Moon shift](https://therealtrueunderground.github.io/bagyt/app/#shift/moon) and set the engine to start at **890 m**. The simulator says the landing is soft. Now land for real: the ship crashes. The simulator trusts the altimeter, and the real one can be wrong by 25 m. At **920 m** there is enough margin. At **1300 m** the fuel runs out before the ground.

The rules are ordinary functions in [`shift-model.ts`](packages/workspace/src/shift-model.ts), and [`shift.test.mjs`](tests/shift.test.mjs) checks them without a browser.

## What else is inside

- **Lessons:** 101 of them in 13 courses, from Moon phases to debugging a rule.
- **Studio:** a 3D scene with physics where you build a line, program it and run it. There are also labs for space and for simple machine learning.
- **Shift diary:** what you tried and whether you would do it again. It can become a picture for your parents, with questions for the evening and without grades.
- **Atlas and reading:** photographs, maps and documents to compare, and the full Russian text of "War and Peace".
- **Bagyt AI:** a helper that gives hints instead of answers. In the public version the hints come from the lessons. No language model is involved.

## Install

| System | File | Good to know |
| --- | --- | --- |
| Android 7+, 64-bit | `.apk` | It isn't on Google Play, so the phone will ask for permission to install it. |
| Windows 10 or 11, 64-bit | `.exe` | I don't have a paid certificate, so Windows shows a warning. Choose "More info", then "Run anyway". |
| Debian 12, Ubuntu 22.04, Mint 21 or newer | `.deb` | `sudo apt install ./bagyt-1.1.0-linux-amd64.deb` |
| Other Linux | `.AppImage` | `chmod +x` first. |
| iPhone, Mac, Chromebook | none | Add the web version to the home screen or the Dock. |

The install page lists the SHA-256 of every file.

## Run it from source

You need Node.js 22.18 or later and pnpm 10.30.3.

```sh
git clone https://github.com/therealtrueunderground/bagyt.git
cd bagyt
pnpm install --frozen-lockfile
node scripts/launch.mjs demo
```

The site opens at [127.0.0.1:4180](http://127.0.0.1:4180/) and the application at [127.0.0.1:4179](http://127.0.0.1:4179/). `Ctrl+C` stops both.

To let Bagyt AI use a language model on your own computer, put `OPENAI_API_KEY=...` into `.env`. Questions then go to OpenAI and are billed to your key. BAĞYT sends at most 10 a day from one computer; set `BAGYT_AI_DAILY` in the environment to change that.

The desktop and Android applications are built with [Tauri](https://tauri.app/) and need Rust. The exact steps for Windows and Linux are in [`installers.yml`](.github/workflows/installers.yml).

### Tests

```sh
pnpm check
pnpm test
node --test tests/*.test.mjs
node tests/run-browser.mjs     # needs playwright-core and Chromium
```

## What it doesn't do

- **No sync.** Projects and the shift diary stay on the device where you made them. Export a project before you clear the browser or remove the application.
- **The shifts are simplified.** They show how a decision is made. They don't teach the job or measure your abilities.
- **iPhone is untested.** I don't have one. It should work through Safari, but I can't promise it.
- **The desktop applications have no automatic updates.** Install a new version over the old one.
- **3D needs WebGL.** Without it every shift can still be finished using the panel next to the picture.
- **NASA videos in the lessons need the internet.** The rest works offline.
- **I checked the Kazakh text myself, with a dictionary.** If something sounds wrong, please [open an issue](https://github.com/therealtrueunderground/bagyt/issues).

## Where things are

| Path | What's there |
| --- | --- |
| [`apps`](apps) | The site, the web application, and the desktop and Android shells |
| [`packages/workspace`](packages/workspace) | Shifts, lessons, Studio and the shared interface |
| [`packages/journeys`](packages/journeys) | The Atlas |
| [`server`](server) | An optional server for classes, see [SCHOOL_SERVER.md](docs/SCHOOL_SERVER.md). The public version doesn't use it. |
| [`tests`](tests) | Rules, browser scenarios and a walk through the real desktop window |

## License

The code is under the [MIT License](LICENSE). Photographs, maps, films and texts by other people keep their own terms: see [CREDITS.md](CREDITS.md) and [NOTICE](NOTICE).
