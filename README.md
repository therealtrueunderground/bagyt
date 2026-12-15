# BAĞYT

A photo has a date on it. Does that tell you when it was taken, when the event happened, or when the photo was published?

BAĞYT is a bilingual atlas and workshop for questions like this. Compare sources, try a model, or make something of your own. The interface is available in Kazakh and Russian, and you can start in a browser without an account.

![The cliffs and rock formations of Charyn Canyon in Kazakhstan](ui/media/charyn.jpg)

<sub>Charyn Canyon, Kazakhstan. Photo by kalpaktravel via [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Kazakhstan,_Charyn_Canyon.jpg), [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/).</sub>

## Pick something to try

| Start with | What you can do |
| --- | --- |
| **Charyn Canyon** | Compare a photograph with a document and decide what you can honestly write on an exhibit label. |
| **The Moon** | Compare two phases and see how much of the lit half is visible from Earth. |
| **A cover of your own** | Change the pattern and swap the colors. See what stands out at thumbnail size, then download the full-size PNG. |

The Atlas lets you follow a question further. The Workshop has a light model, a floor planner, and virtual labs for trying out ideas. Lessons, books, and hints are available when you want them.

## Run locally

You'll need **Node.js 22.18 or later** and **pnpm 10.30.3**.

```sh
git clone https://github.com/therealtrueunderground/bagyt.git
cd bagyt
pnpm install --frozen-lockfile --ignore-scripts
node scripts/launch.mjs demo
```

- **Project site:** [localhost:4180](http://127.0.0.1:4180/)
- **Web app:** [localhost:4179](http://127.0.0.1:4179/)
- To launch just the web app, run `node scripts/launch.mjs web`. Press `Ctrl+C` to stop either launch.

Saved Web projects stay in your browser profile at that address and port. There is no cloud sync. Export work you want to keep before clearing browser data. A quick cover draft is temporary, so download the PNG before leaving the editor.

## Around the repository

| Path | What's there |
| --- | --- |
| [`apps/site`](apps/site), [`apps/web`](apps/web) | The project site and web app |
| [`packages/journeys`](packages/journeys), [`packages/workspace`](packages/workspace) | The Atlas, models, editors, and project interface |
| [`apps/desktop`](apps/desktop), [`apps/mobile`](apps/mobile) | Source for the Tauri desktop and Android clients; building them requires native tools |
| [`server`](server) | Server code, not required for the local web demo |

```sh
pnpm check
node --test tests/launch.test.mjs
```

BAĞYT is under active development. The local web demo is the simplest way to try it. See [NOTICE](NOTICE) for material sources and third-party attribution.

## License

BAĞYT's own source code is licensed under the [MIT License](LICENSE).
Third-party materials, including photographs, maps, textures, and videos,
are not covered by the MIT License and remain subject to their own terms.
See [NOTICE](NOTICE) and the credits accompanying those materials.
