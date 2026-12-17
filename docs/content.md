# Maintaining portfolio content

Paths start at the repository root, the folder containing `package.json`. In the original Windows workspace this is the `web` folder. Vercel builds [the live portfolio](https://faiqfazli-portfolio.vercel.app/) from GitHub's `main` branch.

## Fix a typo

- **Section text** — Open [`lib/content.ts`](../lib/content.ts), search for a few words around the typo, and edit the text inside the quotes. Keep the surrounding punctuation. The same copy appears in reading mode and the 3D room.
- **Album title** — Rename the photo and its matching text file together. Photo 07 already has the corrected title. The pair is `07 - WINNER KOLEJ KOMUNITI TALENT.jpeg` and `07 - WINNER KOLEJ KOMUNITI TALENT.txt`. Keep the number to preserve its position.
- **Album description** — Edit only the [matching text file](../public/album/07%20-%20WINNER%20KOLEJ%20KOMUNITI%20TALENT.txt). Save it as UTF-8. Blank lines separate paragraphs.

For a single text edit on GitHub, open the file, click the pencil, review the diff and choose **Commit changes**. A commit to `main` goes live after Vercel finishes building. For a rename involving two files, use the local workflow below so both names change together.

## Add an album photo

1. Open [`public/album/`](../public/album/). Pick the next unused number. With seven photos, the next one is `08`.
2. Name the image `08 - GRADUATION DAY.jpg`, for example. Use its actual file extension. The album displays **GRADUATION DAY** and puts it beside photo 07.
3. For a description, create `08 - GRADUATION DAY.txt` beside it. Everything before the extension must match exactly, including spaces and capital letters. Turn on file extensions in Windows Explorer to catch names like `.txt.txt`.
4. On GitHub, open the album folder and choose **Add file → Upload files**. Upload both files together and commit to `main` when ready. Alternatively, copy them into the local album folder and follow [Preview and publish](#preview-and-publish).
5. Open the live site, choose **Skip 3D** → **Photo album**, and use **Next** to check the last spread. Photo 09 starts a new spread automatically.

The [album reader](../lib/album.ts) scans files directly inside the folder and sorts them by number. It accepts JPG, JPEG, PNG, WebP, AVIF, MP4 and WebM. Subfolders are skipped. No list or page count needs editing. The files are public, so remove private location metadata before uploading.

## Preview and publish

If you already committed on GitHub, run `git pull --ff-only` in your clean local checkout to sync it. You can skip the local commit and push.

For local edits, start in the repository root on `main`. Run `git status` and `git pull --ff-only` before editing. Use Node.js 24 and run `npm ci` on first setup or when the lockfile changes. In PowerShell, use `npm.cmd` if script execution is disabled.

1. Run `npm run dev`, open [the local preview](http://127.0.0.1:3000/), and check the changed section or album spread.
2. Stop the preview with **Ctrl+C**. Run `npm run check` for lint, types, tests and a production build.
3. Stage only the files you changed. For the photo example, run the following commands. Omit the second filename if you skipped the description. For a text edit, use `git add -- lib/content.ts` instead of the photo command. For a rename, stage both the old and new paths.

   ```powershell
   git add -- "public/album/08 - GRADUATION DAY.jpg" "public/album/08 - GRADUATION DAY.txt"
   git diff --cached --stat
   git diff --cached
   ```

4. Once the staged changes look right, publish them with a message describing the edit.

   ```powershell
   git commit -m "Add graduation day to the photo album"
   git push origin main
   ```

5. Wait for Vercel to mark the new commit **Ready**, then refresh the [live portfolio](https://faiqfazli-portfolio.vercel.app/). The release ZIP is a snapshot and does not control the live site.

## If an edit does not appear

| Symptom | What to check |
| --- | --- |
| Photo missing | Check the extension and folder, then confirm the file is visible on GitHub's `main` branch. |
| Photo visible but description missing | Compare the two filenames character by character. The note must end in lowercase `.txt`. |
| Old content still live | Check the latest Vercel production deployment against the GitHub commit. If the build failed, open its log and run `npm run check` locally. |
| Test fails after editing photo 07 | [The album test](../tests/album.test.ts) checks its title and a phrase in its description. If the new wording is intentional, update the expected wording and keep the spelling check. |

## Update a project or add a milestone

Open [`lib/content.ts`](../lib/content.ts). Use `WORK.links` for project URLs, `SKILLS.blocks` for skill groups and `JOURNEY.blocks` for timeline entries. To add a milestone, copy a neighboring block, change its title and text, and keep the entries in date order. Each entry appears in both views.

For a Work screenshot, place the image in `public/media/` and add an object to the `projectImages` array with `src`, `alt` and `caption`. A file at `public/media/dashboard.webp` uses the browser path `/media/dashboard.webp`. The gallery appears when the array has an entry.

## Window photographs

The 3D window and the four weather thumbnails share [lakeside.webp](../public/artwork/lakeside.webp). Each photographer published their photo under the [Unsplash License](https://unsplash.com/license), which permits free use and cropping for a portfolio. The site serves the photos locally.

| View | Photographer and original | Published | Camera |
| --- | --- | --- | --- |
| Rain | [Priscilla Du Preez · Fog over a forest lake](https://unsplash.com/photos/foggy-trees-across-lake-B9LlLJYmw74) | 9 Dec 2018 | Canon EOS 6D |
| Summer | [Rat Ski · Interlaken, Switzerland](https://unsplash.com/photos/a-scenic-view-of-a-lake-surrounded-by-mountains-SMj2DY7QUfw) | 22 Oct 2019 | DJI FC220 |
| Autumn | [Joni Kuusisto · Lakeside sunrise, Finland](https://unsplash.com/photos/red-and-yellow-trees-beside-body-of-water-during-daytime-eaqWka0lJ_A) | 1 Apr 2020 | Canon EOS 5D Mark III |
| Snow | [Super Panel · Lizaki, Poland](https://unsplash.com/photos/2-house-in-snow-NXBFQdWR_c8) | 11 Oct 2018 | Canon EOS 50D |

The publication dates and camera models come from the original photo pages. The images were cropped, resized and compressed without generative edits. The weather effects run separately in `three/windowView.ts`.

For replacements, stack four 1792 × 672 px crops in the order above and export a 1792 × 2688 px WebP under 600 KiB. Check the framing from the chair, where the window frame cuts across the upper part of each photo.

## CV, portrait and links

The CV download reads `public/media/CV_FAIQ.pdf` and the ABOUT portrait reads `public/media/faiq.jpg`. Contact destinations live in `contactLinks`. Add verified project screenshots to `projectImages` in the content file.

## Records and sleeve artwork

The five entries in `audioTracks` map sections to `WORK.mp3`, `ABOUT.mp3`, `SKILLS.mp3`, `JOURNEY.mp3` and `CONTACT.mp3` in `public/audio/`. Playback begins after the visitor presses Play. Sound effects have a separate registry in `lib/soundEffects.ts`.

The five sleeve SVGs in `public/artwork/` use lowercase section names. Each design appears on its 3D sleeve and in the content header. Run `npm test` and `npm run build` after changing content or media, then check the result in both reading and 3D views.

For CD covers, replace the matching JPEG in [`public/artwork/cd/`](../public/artwork/cd/). Keep the existing lowercase filename, such as `work.jpg`. The case and disc use the same photo, so check both crops in the room.

## Evidence boundary

Mobile source reviewed at commit `ca16309874bc89abcdc51505948cf518788668cd`:
https://github.com/faiqfazli-2004/DeenStrive-Application/tree/ca16309874bc89abcdc51505948cf518788668cd

| Claim | Evidence within the repository | Limit |
| --- | --- | --- |
| NFC availability, session, tag identifier, 15-second timeout, callable submission | `lib/services/attendance_service.dart` | Source reviewed; no live phone/tag test |
| GPS permission handling, <=35 m acceptance, >35 to 50 m retries, >50 m rejection | `lib/services/attendance_service.dart` | Accuracy threshold is not geofence radius; no location acceptance or anti-spoofing guarantee |
| Shared attendance endpoint; client does not send prayer type or points | `_submitAttendance` in the same file | Server implementation absent; do not claim verified server rules |
| Email/password and Google sign-in, profile-completion checks | `lib/services/auth_service.dart` | No live authentication test |
| Live profile/history, overall/male/female leaderboards | `lib/services/firestore_service.dart`, `lib/screens/leaderboard_screen.dart` | Queries/UI verified in code; no real usage or production database assertions |
| Reward request through redeemReward | `lib/screens/rewards_screen.dart` | Client flow only; server redemption not reviewed |
| Image selection, resize, Storage upload and profile URL update | `lib/services/image_service.dart`, `lib/screens/edit_profile_screen.dart`, `lib/services/auth_service.dart` | No successful live upload demonstrated |
| Push message handling and announcement/event navigation | `lib/services/firebase_messaging_service.dart`, `lib/main.dart` | No push delivery test |
| Provider and cached_network_image usage | `lib/main.dart`, `lib/widgets/gradient_avatar.dart` | Included in technology list because imports/calls exist |

`pubspec.yaml` declares `fl_chart` and `permission_handler`, but imports were not found in the reviewed mobile source. They are not promoted as used technologies. Cloud Functions is described as client integration, not verified backend development. The manifest references `../shared`, which is not included. The only included test is a starter counter test, not evidence of feature coverage. The application was not built or connected to live Firebase as part of this portfolio task.
