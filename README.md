# Lastlook

Is the latest draft in the ZIP you’re about to submit? Lastlook compares the files inside with your working copies on macOS. Pick the revisions you want, then save a new ZIP. Lastlook checks every file in the new archive and leaves the original intact.

![Lastlook compares two revisions and verifies a new ZIP](docs/demo.gif)

*The demo uses sample files and simulates the native app’s responses.*

## Check a submission

On macOS 13 or later with Xcode Command Line Tools installed, run these commands from the project folder.

```sh
./build.sh
open Lastlook.app
```

Press **⌘O** to open a ZIP, add your **Comparison folders**, and choose **Compare**. Select replacements, then choose **Review copy → Save verified copy**.

Check images and page layout in the original apps. [See the full guide for file limits, verification and tests](lastlook.md).
