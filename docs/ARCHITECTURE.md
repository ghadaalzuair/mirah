# Architecture

## Decisions and why

| Decision | Reason |
|---|---|
| **No framework, no bundler.** Native ES modules, about 3,500 lines. | Nothing to install or audit, and nothing to break at runtime. It loads quickly, runs offline as a PWA, and is easy to read. The dependency registry was also unreachable while this was built, so any dependency would have been unverifiable. |
| **IndexedDB for everything persistent** | Holds the original images as Blobs plus structured relational data. Multi-store transactions make saves all-or-nothing. localStorage is not used for any data. |
| **One repository API** (`src/data/repo.js`) | Screens never touch storage. A remote implementation with the same methods can replace it (see "Path to a server" below). |
| **Pure core** (`src/core/*`) | Colour science, sampling and palette extraction have no DOM access, so they are unit-tested in Node. |
| **Static hosting** | No backend is needed. Everything is private and on the device. |

## Layers

```
screens/*  ──uses──▶  app.js (navigation, sheets, shared flows)  ──▶  ui/* (icons, dom, stage)
    │                                                                    │
    └──────────────▶  data/repo.js  ──▶  data/db.js (IndexedDB)          └──▶ core/* (pure)
                       media/image.js (decode, preview, hash) ──────────────▶ core/filetype.js
```

## Navigation
- **Three sections in the bottom bar.** In RTL, from the right: **اكتشاف · المقارنة · ألواني**. On screens at least 900 px wide the bar becomes a rail on the right.
- **Each section keeps its own history stack** (`app.stacks`). Switching sections restores the section exactly as it was left. Tapping the current section returns it to its first screen.
- **Back** uses the History API, so the browser and Android back gestures work. An open sheet closes first.
- **Contextual screens** are pushed inside the current section: colour details, harmony, source, picker, extraction, collection, palette, boards and settings.
- **The camera is full-screen** and hides the bar. Leaving it, or hiding the page, stops all camera tracks.
- **Settings** opens from a top control on اكتشاف and ألواني.
- **Two parameters carry context through the camera and picker:**
  - `target` (a collection id): «إضافة لون» from a collection opens the camera or an image picker that adds straight to that collection. A line at the top shows «الإضافة إلى «X»» and a «تم» button returns to the collection. Duplicates (ΔE00 < 1) are refused, and every add can be undone.
  - `pick` (compare slot 0 or 1): the camera or picker fills that slot and returns to المقارنة.

## Discovery flow
1. **Camera.** `getUserMedia` (rear camera preferred, front/rear switch when more than one exists).
   - A live readout under the viewfinder averages 5×5 px in linear light, about 9 times per second.
   - **Capture** grabs a full-resolution frame and stores it as JPEG q0.95. The picker opens with the marker at the point the viewfinder aimed at.
   - Every camera error has its own message with a fallback to choosing an image: insecure context, unsupported browser, denied, no camera, camera busy.
2. **Image.** The file is validated by its magic bytes (JPEG, PNG or WebP, at most 40 MB) and decoded with EXIF orientation.
   - A working preview (long side at most 2048 px) is used for display and sampling. A 360 px thumbnail is made for lists.
   - The original file is kept unchanged.
   - A SHA-256 hash prevents storing the same photo twice.
3. **Picker** (`ui/stage.js`).
   - Tap or drag to sample, with a magnifier while dragging.
   - Zoom with pinch, wheel, double-click or the `+`/`−` keys. Arrow keys move the marker 1 px (10 px with Shift).
   - Colours already saved from the same image appear as markers.
4. **Saving** opens one save sheet with three choices: «حفظ في ألواني», an existing collection, or «إنشاء مجموعة». The image, sample, colour and collection link are written in **one transaction**, and the user stays in place.
5. **Colour memory.** Colour details show the source image with the marker restored from normalised coordinates, plus the method and date, «عرض المصدر», and other colours from the same image. If the source was removed, the colour keeps all its values and says so.

## Palette extraction (`core/palette.js`)
- **Clustering:** k-means in CIELAB on a downscaled copy (long side 220 px), with k-means++ seeding from a fixed-seed PRNG. The same photo always gives the same result.
- **Merging:** clusters closer than ΔE00 3 are merged.
- **Each result** carries:
  - its share of the image;
  - the normalised position of the pixel closest to its centre, so it can be shown in the photo.
- **Controls:** the user can choose 3–10 colours and select or deselect each one. They can save the palette (which keeps the image reference and every colour's coordinates), save the selected colours, or add them to a collection.

## Path to a server
`Repo` is the interface to implement. The method names and the shapes of the records they return stay the same. The main steps:
1. **Shared sync fields already exist.** Every record has an `id` (client-generated UUID, safe to merge), an `ownerId` (currently `'local'`), and `createdAt`/`updatedAt` timestamps.
2. **Server tables.** Add tables that mirror `docs/DATA_MODEL.md`. Images go to object storage, referenced by `storageRef`.
3. **Remote repository.** Write a `RemoteRepo` (or a sync layer that keeps IndexedDB as an offline cache), plus auth and per-user scoping on every query.
4. **Conflicts.** Resolve conflicts by `updatedAt` per record. Treat collection membership as a set with no duplicates (`collectionColors` id = `collectionId|colorId`).

None of this exists yet, and the app does not claim to sync.

## Security
- **Content Security Policy** in `index.html`:
  - `script-src 'self'`
  - no `eval`
  - only Google Fonts as an outside origin
  - `connect-src 'self'`
- **No secrets or API keys** exist or are needed.
- **No network requests carry user data.** Images never leave the device.
- **Uploaded files** are validated by content, decoded only by the browser's image decoder, and never executed or injected as HTML.
- **User text** (names, notes, board titles) is always HTML-escaped (`esc()`).
- **Recommended response headers** are listed in `docs/DEPLOYMENT.md`.
