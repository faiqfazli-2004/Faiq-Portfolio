# FAIQ — The Vinyl Archive

A Next.js portfolio with a turntable, cassette deck and CD player. Visitors can enter the listening room or use reading mode. Without JavaScript the landing page offers the project, contact and CV links.

## Local preview

Use Node.js 24 and npm. From this folder run `npm ci`, then `npm run dev`. The development server listens on [127.0.0.1:3000](http://127.0.0.1:3000). In PowerShell use `npm.cmd` if script execution is disabled.

Run `npm run check` for lint, TypeScript, tests and a production build. Use `npm run start -- --hostname 127.0.0.1` to preview that build locally. The Windows launcher in the parent project's `outputs` directory also starts the production preview.

## Release

Use this folder as the Next.js project root. Install with `npm ci`, build with `npm run build` and serve through the Next.js runtime. A standalone Node host can start the server with `npm start` and provide `PORT`. The app uses the built-in image optimizer and reads album captions during the build.

Set `SITE_URL` to the final public origin including HTTPS before building for a custom domain. Vercel can supply its production or preview hostname automatically. When no host is configured, the local build omits absolute canonical and image URLs. The share image is `public/share.jpg`.

Before release, run `npm audit` and `npm run check`. Verify the exact source tree includes the media, models and current CV. Keep local credentials, build caches, source Blender files and older deployment directories outside the release. The app does not require account credentials or a database.

## Interaction

Choose a player, then select a sleeve or case on the desk or in the navigation. Press Play to start the music and open its section. Close returns to the room and keeps the music playing. Eject or Return record takes the media back to its case. Reduced motion shortens transfers and disables continuous rotation and mouse-follow.

## Maintenance

- [Content and media](docs/content.md) covers the five sections, project links, photo album, artwork and audio.
- Update the public PDF at `public/media/CV_FAIQ.pdf`. Contact and the no-JavaScript page use the same link. Export the 3:2 portrait as a metadata-free JPEG at `public/media/faiq.jpg`.
- The room uses `public/models/world-v2.glb`, `world-v2-reflection.exr` and `desk-occlusion.png`. The cassette and CD models load on demand.
- Edit presentation and navigation in `components/Portfolio.tsx`, `components/SectionContent.tsx` and `lib/machine.ts`. Scene behavior lives in `three/World.tsx` and the player modules under `three`.
