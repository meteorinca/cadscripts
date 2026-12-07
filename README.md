# cadscripts

Standalone Onshape FeatureScript generators for decorative parts and shop accessories. Each script creates geometry in a Part Studio without requiring a sketch or part selection.

## Interactive Web App (GitHub Pages)

Browse, search, preview dimensions live, customize parameter defaults, and copy scripts with one click using the included static web app ([`index.html`](index.html)).

- **GitHub Pages:** In your repository's **Settings → Pages**, set the source to **Deploy from a branch** → `main` → `/ (root)`. Once enabled, the app will be live at `https://meteorinca.github.io/cadscripts/`.
- **Local preview:** Run `python -m http.server 8000` (or `npx serve`) from the repo root and open `http://localhost:8000`.

## Features

All FeatureScript files live in [`scripts/`](scripts/) and are indexed in [`scripts/manifest.json`](scripts/manifest.json).

| Script | What it makes | Settings to try |
| --- | --- | --- |
| [Sweepingnmplate.txt](scripts/Sweepingnmplate.txt) | A two-line nameplate with curved lettering and an automatically sized base. | Start with `MOE` and `MAKER`, then adjust the letter height and sweep angle. |
| [dino.txt](scripts/dino.txt) | A dinosaur with rounded back plates, a raised eye, and a smile. | Adjust the length and thickness. Toggle **Single solid** to switch between one part and separate color parts. |
| [RosetteKnob.txt](scripts/RosetteKnob.txt) | A rounded grip with a hexagonal through-bore. | Try seven lobes, a 44 mm tip circle, and an 8 mm bore measured across the flats. |
| [HoneycombTrivet.txt](scripts/HoneycombTrivet.txt) | A circular lattice with hexagonal openings and a continuous outer rim. | Start with a 100 mm diameter, 14 mm cell openings, 3 mm webs, and a 5 mm minimum rim. |
| [CableComb.txt](scripts/CableComb.txt) | A surface-mount cable organizer with rounded slots and two counterbored mounting holes. | Start with five 6 mm slots. Set the shank diameter, head diameter, and recess depth to suit your screws. |
| [CableSpool.txt](scripts/CableSpool.txt) | A two-flange spool with a through-bore for an axle. | Try a 70 mm flange, 32 mm core, and 24 mm of winding width. |
| [SortingTray.txt](scripts/SortingTray.txt) | A tray with a grid of circular pockets for small parts. | Try two rows of three 28 mm pockets for sorting fasteners. |
| [BoltCircleTemplate.txt](scripts/BoltCircleTemplate.txt) | A marking template with evenly spaced bolt holes and a center hole for alignment. | Start with six 5 mm holes on a 60 mm bolt circle. |

## Run a script in Onshape

1. Open an editable Onshape document and use the **+** tab menu to create a **Feature Studio**.
2. Replace the starter code with the full contents of one script, including the version and import lines. Create a separate Feature Studio for each script you want to use.
3. Click **Commit**, open a **Part Studio** in the same workspace, and select the feature from the toolbar's **Custom features** dropdown.
4. Try the defaults, then edit the feature to change its dimensions. The parts are generated on the XY plane, so use separate Part Studios or move the resulting parts if you want to keep multiple models in one studio.

The scripts use FeatureScript 3095 and Onshape's standard library. [Onshape's custom feature help](https://cad.onshape.com/help/Content/PartStudio/add_custom_features.htm)
