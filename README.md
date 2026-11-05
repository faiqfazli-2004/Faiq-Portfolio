# FAIQ — The Vinyl Archive

An interactive portfolio set on a 3D desk. Choose a record to explore WORK, ABOUT, SKILLS, JOURNEY or CONTACT. Press **Play** to start its track and reveal the section. Close the section to return to the desk while the song continues. Choose another sleeve to return the current record and cue the next. Reading Mode opens the same content without entering the 3D scene.

The desk also includes an adjustable lamp, four latte-art designs and a photo album with captions, video support and two-page spreads.

## Run locally

Use Node.js 24 and npm 11 (verified baseline: Node 24.18.0 and npm 11.16.0). From the project root:

```sh
npm ci
npm exec -- next typegen --webpack
npm run typecheck -- --incremental false
npm run dev
```

Open the loopback address printed by Next.js. Use **Skip 3D** to explore the text sections with a source-only checkout. The art, photos, model, music and CV for the complete experience are supplied separately. Without those files, images and downloads are unavailable and the desk may enter its fallback. The empty album directory is intentional.

## Full experience and checks

For a private production build, supply the authorised media at its existing locations **before** running tests or building. The server reads album filenames and descriptions when preparing the home page.

| Location | Files |
|---|---|
| `public/audio/` | `WORK.mp3`, `ABOUT.mp3`, `SKILLS.mp3`, `JOURNEY.mp3`, `CONTACT.mp3` |
| `public/media/` | `CV_FAIQ.pdf` and the ABOUT portrait `faiq.jpg` |
| `public/album/` | Numbered photos or videos, with optional matching UTF-8 `.txt` captions |
| `public/sound effect/` | `ui-hover.wav`, `ui-select.mp3`, `vinyl-start.mp3`, `vinyl-stop.mp3`, `flipping-page.mp3` |
| `public/models/world.glb` | Desk scene with the named meshes expected by the camera, lighting and transfer code |
| `public/artwork/` | Five lowercase section SVGs and `foam/{love,swan,pegasus,rabbit}.svg` |
| `public/preview.webp` | Landing-page desk render |

```sh
npm test
npm run build
npm start
```

The full test suite checks the real files and model geometry. Run it in a privately assembled copy with the assets present. The repository's ignore rules keep local media and build outputs out of routine Git operations.

## Source guide

| Directory | Purpose |
|---|---|
| `app/` | Next.js App Router entry, page metadata and global styling |
| `components/` | Entry screen, section views, playback controls, photo album, lamp and latte-art controls |
| `lib/` | Content, interaction state, section presentation, audio registries and album loading |
| `three/` | React Three Fiber scene, responsive camera, lamp movement and record transfers |
| `tests/` | Node test suite for content, media paths, interactions and scene geometry |
| `docs/` | [Editing content and media](docs/content.md) |

Built with Next.js, React, TypeScript, Three.js, React Three Fiber and Drei. Exact versions are in `package.json` and `package-lock.json`.
