# ABLE — Adaptive Bridge for Language and Expression

An offline-first student research prototype for AWS × IEEE HACKDAY 2026, NUTECH (December 15). ABLE helps a person who has difficulty speaking select a clear message with picture-and-text cards using touch, a keyboard-emulating switch, or deliberate webcam blinks, and lets a caregiver respond and clarify meaning.

**Demonstration only. Use fictional aliases and requests. This is not a certified medical device, clinical monitoring tool, emergency dispatch service or substitute for a nurse-call system. Human webcam reliability and clinical outcomes have not been validated.**

The project was previously called NAYAN AI. The repository is now named ABLE: https://github.com/rayyanzoffice-ux/ABLE. Legacy launcher filenames and protocol identifiers are retained for compatibility.

## Download and run — Windows

[![Download ABLE for Windows](https://img.shields.io/badge/Download_ABLE-Windows_64--bit-158478?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/rayyanzoffice-ux/ABLE/releases/latest/download/ABLE.exe)

**[Download ABLE.exe (Windows 64-bit)](https://github.com/rayyanzoffice-ux/ABLE/releases/latest/download/ABLE.exe)** — approximately 34 MB.

1. Download the executable and double-click it. No installation, Python, Go, account, API key or internet connection is required after download.
2. Your default browser opens the patient and ward dashboards. Use a current Chrome or Edge browser for optional webcam control. Allow camera access if using blink mode.
3. Keep the ABLE console open. Close it or press Ctrl+C to stop the local application.

The portable edition runs on loopback ports 8843, 8853 and 8863. If a port is already occupied, close the conflicting program or use `ABLE.exe -ward-base 8943` in a terminal. Windows may display a reputation warning because this student build is not digitally signed; download only from this repository and verify the release SHA-256 checksum. No administrator privileges are needed.

[Release files and checksum](https://github.com/rayyanzoffice-ux/ABLE/releases/latest) · [Demo video](https://github.com/rayyanzoffice-ux/ABLE/releases/download/hackday-demo-2026/ABLE-One-Minute-Demo.mp4)

License and bundled dependency notices are embedded and available while running at http://127.0.0.1:8843/licenses.

The existing source-build instructions below remain available for developers.

## Run from source on Windows
- Requirements for building: Go 1.23 or newer, Python 3.10+, Chrome or Edge, a webcam for optional blink control. No API keys, accounts, subscriptions or cloud services.
- Clone this repository, then run `Build_Windows.bat` (or `go build -trimpath -o NAYAN.exe .`).
- Run `Start_NAYAN_Ward.bat`. It starts three independent loopback-only Go relays and Python frontend servers. Open the patient board at http://127.0.0.1:8743/ and ward at http://127.0.0.1:8743/ward.html. Additional patient boards are on 8753 and 8763.
- In a patient board, choose Pair and generate a fresh six-digit code. In the corresponding ward bed or caregiver tab, enter a fictional caregiver name and the code. Each connection needs a new code. Enable alert sound on the caregiver or ward page; browsers require a user gesture for audio.
- To stop the source-built edition, use Stop_NAYAN_Ward.bat. Server history is in memory; browser-local drafts remain until reset or site-data clearing.

## Demo workflow
1. Choose My needs → Water, or Family → Speak with someone → Mother.
2. Review the message; choose Speak only or Confirm & send.
3. Caregiver acknowledges the request, asks a predefined or custom question, and resolves the request after assistance.
4. Select Touch → Physical switch · Space for automatic scanning. Space selects the highlighted button. Or choose Deep blink + switch, allow camera access and practice deliberate blinking.
5. Try the red Emergency call button. The local demo siren and paired caregiver/ward alert activate. Five Tab presses within four seconds in scanning mode, or five longer blinks (1.25–1.8 seconds each within 20 seconds), are optional shortcuts. Press Cancel Emergency · All devices to close that specific alert everywhere. Mute locally only stops local audio.
6. Demonstrate the independent second and third beds using different aliases and pairings. No patient data is collected from the camera.

## Architecture
```
Webcam → local MediaPipe landmarks → bilateral blink duration gate
                                       ↓
Touch / switch ─────────────────→ scanning & review → explicit send
                                       ↓
                            loopback Go event relay
                                       ↓
                  paired caregiver / family / ward UI
```
Go standard-library relay with session-scoped pairing, in-memory event history and device receipt tracking; JavaScript patient, caregiver and ward interfaces; local WASM Face Landmarker; Python loopback proxy for the three-bed frontend; browser speech synthesis and local preset audio; synthesized Web Audio sirens. Picture cards use original line symbols and system-rendered color emoji pictograms with readable text. No external icon service or font download is required. One relay per bed, not an enterprise patient database.

## Validation
See docs/VALIDATION.md and tests/. Automated browser tests use simulated gestures and fictional data, not human gaze measurements. Actual sound pressure, webcam calibration, blink accuracy across users, clinical suitability and network-disconnection recovery require additional testing. Pairing requires a trusted local device. The ward edition intentionally does not expose its services to the LAN or internet.

## Original contributions and tool disclosure
The team's proposed contribution is an integrated, offline workflow combining accessible selection and draft preservation, explicit confirmation, multilingual preset requests, caregiver clarification, three isolated demo beds, and synchronized demo SOS cancellation. MediaPipe provides the face landmarks; ABLE implements the interaction logic. See ORIGINAL_CONTRIBUTIONS.md, THIRD_PARTY_NOTICES.md and MODEL_LICENSES.md. Development used ChatGPT AI-assisted research, implementation and tests. AWS and Kiro were not used; neither is required by the supplied rulebook. No claim of invented eye tracking or clinical efficacy.

## License
MIT for project-owned code. Bundled dependencies, fonts and model assets retain their original licenses. See LICENSE, notices/, web/vision/ and THIRD_PARTY_NOTICES.md.

## Submission
This repository is intended for the December 15, 2026 competition. Team names and individual contributions must be accurately entered by the participants in the organizer's form. No submission or award is claimed by the repository itself.
