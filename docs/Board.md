# Communication cards, print and voice

The dictionary in web/board.js contains 13 categories of four messages. Each row has three short labels, three complete utterances and an original line icon. The order is English, Urdu and Roman Urdu. The Roman Urdu phrases use the matching Urdu audio. Scripts are paired explicitly. No free-form translation or interpretation is attempted. A fluent local reviewer and users of assistive communication should review vocabulary, politeness, reading level, pronunciation and illustrations before any pilot. The Urdu voice carries upstream testing status.

Print Paper_Board.pdf on four A4 pages or open print.html locally. The paper board repeats Yes, No and Stop on each page. It covers 48 categorized choices plus those three fixed signals. Agree on a voluntary signal, scan rows and choices at the person's pace, read the chosen statement back and wait for explicit confirmation. Without a reliable signal, leave the request unresolved.

## Offline speech

The browser must permit audio playback. Tap once before using gaze if autoplay is blocked. The code selects only browser voices advertising localService. Without a matching local voice, a complete exact board phrase or a sequence of recognized sentences uses bundled clips. A partial match is insufficient. The clips cover category names, card labels, full messages and twelve additional control labels in English and Urdu. Some controls and custom English or Urdu text require installed local voices. Roman Urdu custom text has no automatic speech fallback. A failed speech attempt does not determine message delivery. Never rely on playback to prove understanding.

The 258 MP3s were rendered locally from original text with [eSpeak NG](https://github.com/espeak-ng/espeak-ng) via [espeakng-loader 0.2.4](https://pypi.org/project/espeakng-loader/0.2.4/) and FFmpeg. The engine uses GPLv3 or later. The package contains rendered output only. No engine, phoneme tables, FFmpeg binary or trained voice weights are shipped. To regenerate on Linux with Node, Python, that Python package and FFmpeg installed, run `python scripts/render_board.py` from the repository root. Regenerate after changing labels or their order.

Noto Naskh Arabic Regular and Bold are unmodified Google Noto fonts distributed under SIL OFL 1.1. See web/fonts/Noto-LICENSE.txt. Naskh was chosen for the short, tightly spaced rows. More complex Nastaliq arrangements require separate line-height and readability testing.

## What was checked

Run `python tests/board_test.py` with Python Playwright and Chromium installed. Set CHROMIUM to the browser executable if needed. The test uses a local file, checks all 60 printed cells for overflow, and intercepts audio requests with system voices suppressed. All 387 label and message calls routed to 257 distinct paths because an Urdu label repeats. The unknown custom utterance intentionally produced one error. Chromium decoded all 258 audio assets with nonzero signal and separately tested playback of the Urdu family-contact clip through its ended event at muted volume. The results in board-test.log establish routing and browser decoding. They do not establish audible hardware output, language quality or usability. The four-page browser print preview was checked for page count and its first page visually inspected.
