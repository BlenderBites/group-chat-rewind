# Group Chat Rewind

Wrapped-style story slides for a WhatsApp group chat. Load a chat export and it plays animated slides: who yaps the most, who keeps texting into the void, the potty mouth, the comedian, the night owl, every name the group has had and more, with music and swooshy sound effects. Save any slide as a 1080×1920 image, or the whole thing as a video to send in the chat.

![Five slides from the demo chat](previews/strip-1.jpg)

**Private by design:** everything runs in the browser. The chat file is never uploaded anywhere.

## Try it

Open the site and tap **Try the demo** to see it with a made-up group chat, or **Choose chat export** to use your own.

Once GitHub Pages is on (below), the site lives at `https://<your-username>.github.io/<repo-name>/`.

## Put it on GitHub Pages

No build step and nothing to install. Easiest from a computer:

1. Create a new **public** repository on GitHub, for example `group-chat-rewind`.
2. On the repository page, click **Add file → Upload files**, drag in everything from this folder (keep the `css`, `js`, `fonts`, `vendor` and `previews` folders), then **Commit changes**.
3. Go to **Settings → Pages**. Under **Build and deployment**, set **Source** to **Deploy from a branch**, pick **main** and **/ (root)**, then **Save**.
4. After a minute or two the site is live at `https://<your-username>.github.io/<repo-name>/`.

## Export a chat from WhatsApp

**iPhone:** open the group → tap its name → **Export Chat** → **Without Media** → **Save to Files**. Then pick the `.zip` on the site.

**Android:** open the group → **⋮** → **More** → **Export chat** → **Without media**. Save the `.txt`, then pick it on the site.

Works with iPhone and Android exports in English and Italian (and most other languages' date formats), `.txt` or `.zip`.

## Using it

- Pick the year (or **All time**) and fix the group name if needed.
- Tap the right side to go forward, the left side to go back, hold to pause. Arrow keys and Space work on a computer.
- Music starts with your first tap (browsers block sound before that): an intro theme on the menus and the first slide, then a light beat under the story. The speaker button mutes it and remembers. On iPhone, turn the volume up.
- **Pick** marks a slide for later. **Save image** saves the current slide. On iPhone the button says **Save to Photos**: it opens the share menu, where **Save Image** puts it in your camera roll.
- At the end, tap the slides you want and save them together (**Save N Images** on iPhone, a `.zip` on computers).
- **Make video** records every slide (or just your picks) with the music into an MP4, about 1:20 for everything, ready to send in a chat or save to Photos. It records in real time, so keep the screen open while it runs.

## What gets counted

| Slide | How it's worked out |
|---|---|
| Biggest yapper | Most messages sent |
| Talking to the void | Texting again 5 minutes to 3 hours after your own message, with nobody replying in between. Also shows the longest run of messages in a row |
| Potty mouth | Most swear words from an English + Italian list (slurs are not on it) |
| The comedian | Most laughs from other people: "ahah", "lol", "lmao", 😂, 💀 or 😭 within 3 minutes of your message |
| Night owl / early bird | Most messages from midnight to 5am / from 5 to 9am |
| Icebreaker / conversation killer | First message after, or last message before, 3+ hours of silence |
| Fastest thumbs | Lowest median reply time (needs 12+ replies) |
| Inseparable | The pair who reply to each other within 5 minutes most often |
| Name changes | Every name the group had in that year: who renamed it and when, with the old names crossed out |
| Word of the year / signature word | Most used word (common words like "the" and "che" are skipped) / the word each person uses far more than everyone else |
| Content machines / hall of fame | Most photos, stickers, voice notes, links, deleted messages, CAPS LOCK messages, questions, words per message |

Slides with nothing to show are skipped (a chat with no swearing gets a "squeaky clean" slide instead).

## Customise

- **Award names:** the `TITLES` list at the top of `js/slides.js`. Tile names (Photo dump, Podcaster…) are in `js/stats.js`.
- **Thresholds** (5 minutes, 3 hours…): `CFG` at the top of `js/stats.js`.
- **Swear list:** `SW_PREFIX` and `SW_EXACT` in `js/stats.js`.
- **Colours:** `PAL` in `js/slides.js`.
- **Slide timing:** `PACE` at the top of `js/slides.js` (1.5 = each slide stays up about 10 seconds).
- **Music:** tempo (`BPM`), chords, rhythm and overall volume (`MUSIC_LEVEL`) at the top of `js/audio.js`. Each slide's sound cues are in `cuesFor()` in `js/slides.js`.

## How it works

| File | Job |
|---|---|
| `index.html`, `css/style.css` | The page and its screens |
| `js/parser.js` | Reads iPhone and Android exports: date order (day-first, month-first, ISO), 12/24 h clocks, multi-line messages, media, deleted/edited messages, system notices |
| `js/stats.js` | Turns messages into the numbers on the slides |
| `js/slides.js` | Draws every slide on a canvas. The same code animates the story and paints the saved image, so they always match |
| `js/app.js` | Loading files (including `.zip`), the story player, picks and saving |
| `js/audio.js` | Music and sound effects, synthesised live with the Web Audio API (no audio files) |
| `js/video.js` | Video export: draws the slides on a canvas and records picture and sound with MediaRecorder |
| `js/demo.js` | Generates the made-up demo chat |
| `tests/parser.test.js` | `node tests/parser.test.js` checks the parser on sample exports |

To run it locally, start a small server in this folder (`python3 -m http.server`) and open `http://localhost:8000`.

## Credits

Fonts: [Unbounded](https://fonts.google.com/specimen/Unbounded) and [Rubik](https://fonts.google.com/specimen/Rubik), SIL Open Font License (see `fonts/LICENSE-fonts.txt`). Zip handling: [fflate](https://github.com/101arrowz/fflate), MIT (see `vendor/LICENSE-fflate.txt`).

Not affiliated with WhatsApp, Meta or Spotify.

![More slides](previews/strip-2.jpg)
