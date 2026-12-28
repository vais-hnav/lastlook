# Lastlook

**Check what you’re about to submit.** Compare files inside a ZIP with working copies, inspect text changes and build a verified archive without overwriting the original. You can also compare Word drafts directly.

![Lastlook compares two document versions and verifies a new archive](docs/demo.gif)

*The demo runs the bundled interface with synthetic files and simulated native responses.*

## Run on macOS

Use macOS 13 or later with Xcode Command Line Tools installed (`xcode-select --install`). From the repository root, run

```sh
./build.sh
open Lastlook.app
```

The build produces a locally signed app. It uses Apple frameworks and the Python standard library. The workspace starts empty. Project names and file paths stay in local preferences.

## Check a submission

1. Press **⌘O** to open a ZIP. Add one or more **Comparison folders** in priority order. Lastlook checks archive paths, also trying paths without a shared outer folder. It can match office documents beside the ZIP.
2. Open **Compare**. Inspect the text, filter changes containing numbers, or switch between matching local files. The arrows cycle through visible differences without changing your selections.
3. Select only replacements you want. **Review copy** flags mixed revision references and one-sided Word/PDF changes. **Save verified copy** creates a fresh ZIP and checks every output file. **Copy manifest** copies a JSON list of paths inside the ZIP, sources, sizes and checksums. Review filenames before sharing.
4. Use **⌘R** to rescan after editing. This clears temporary choices.

## How it works

```mermaid
flowchart LR
  UI[WebKit interface] <--> App[Swift and AppKit]
  App <--> Engine[Python engine]
  ZIP[Original ZIP] --> Engine
  Files[Comparison folders] --> Engine
  Engine <--> PDF[PDFKit text extraction]
  Engine --> Check[Verify every entry with SHA-256]
  Check --> New[New ZIP]
```

The original archive defines the file list. Check for missing requirements yourself. Inspect images, layout and scanned PDFs visually. Use ordinary ZIPs with at most 5,000 entries, 700 MB unpacked and 128 MB per file. Saving needs a filesystem with hard links such as APFS.

## Tests

```sh
/usr/bin/python3 -B -m unittest discover -s tests -v
node tests/review.js
```

After building, run `node tests/workflow.cjs` with Playwright and Chromium installed to exercise the packaged interface, simulated failed saves, retry and manifest generation.
