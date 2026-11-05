# Maintaining portfolio content

Paths below start at the website root. Edit the five sections, mobile case study, project screenshots and contact links in `lib/content.ts`. The reading view and 3D experience share `components/SectionContent.tsx`.

## Photos, videos and captions

Put each photo or video directly in `public/album/`. Supported images are JPEG, PNG, WebP and AVIF. Videos can be MP4 or WebM. MP4 with H.264 video and AAC audio is a practical choice for browser playback.

To edit the first photo’s description, open `public/album/01 - BATTLE OF THE BAND.txt`. Its photo is `01 - BATTLE OF THE BAND.webp`. Each description is a UTF-8 text file with the same basename as its photo or video. Paragraph breaks are preserved. The numeric prefix controls the order across the two-page spreads, and the rest of the media filename sets the displayed title.

## CV, portrait and links

The CV download reads `public/media/CV_FAIQ.pdf` and the ABOUT portrait reads `public/media/faiq.jpg`. Contact destinations live in `contactLinks`. Add verified project screenshots to `projectImages` in the content file.

## Records and sleeve artwork

The five entries in `audioTracks` map sections to `WORK.mp3`, `ABOUT.mp3`, `SKILLS.mp3`, `JOURNEY.mp3` and `CONTACT.mp3` in `public/audio/`. Playback begins after the visitor presses Play. Sound effects have a separate registry in `lib/soundEffects.ts`.

The five sleeve SVGs in `public/artwork/` use lowercase section names. Each design appears on its 3D sleeve and in the content header. Run `npm test` and `npm run build` after changing content or media, then check the result in both reading and 3D views.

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
