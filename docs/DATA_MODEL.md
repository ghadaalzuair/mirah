# Data model

Storage: **IndexedDB**, database `mirah`, schema **version 1** (`src/data/db.js`). Migrations are an append-only list (`MIGRATIONS[v]` upgrades from v to v+1).

## Entities

```
User 1─* SourceImage 1─* ColorSample 1─0..1 SavedColor *─* Collection   (through CollectionColor)
                     1─* Palette ──entries──▶ ColorSample
VisualBoard ──items──▶ SourceImage | SavedColor | Palette | note
```

| Store | Entity | Key | Fields | Indexes |
|---|---|---|---|---|
| `users` | User | `id` | `id` (`'local'`), `createdAt` | — |
| `images` | SourceImage | `id` | `ownerId`, `hash` (SHA-256 of the original bytes), `name`, `type` (MIME from content), `size`, `width`, `height` (oriented original), `blob` (**original file, unmodified**), `preview` (JPEG, long side ≤2048), `previewW`, `previewH`, `thumb` (JPEG ≤360), `method` (`camera`/`image`), `createdAt` | `hash`, `createdAt` |
| `samples` | ColorSample | `id` | `ownerId`, `hex`, `rgb[3]`, `hsl[3]`, `lab[3]` (D65), `imageId` (nullable), `x`, `y` (**normalised 0–1**, nullable), `radius` (sampling window radius in px), `method` (`camera`·`image`·`palette`·`manual`·`harmony`·`compare`), `sourceRemoved`, `createdAt` | `imageId`, `createdAt` |
| `colors` | SavedColor | `id` | `ownerId`, `sampleId` (**unique**), `imageId` (denormalised for "other colours from this image"), `hex` (denormalised for search and sort), `name`, `note`, `createdAt`, `updatedAt` | `sampleId` (unique), `imageId`, `createdAt` |
| `palettes` | Palette | `id` | `ownerId`, `name`, `kind` (`image`/`harmony`), `harmonyType`, `baseHex`, `imageId` (nullable), `sourceRemoved`, `entries: [{ sampleId, hex }]` (**ordered**), `createdAt`, `updatedAt` | `imageId`, `createdAt` |
| `collections` | Collection | `id` | `ownerId`, `name` (**unique**), `createdAt`, `updatedAt` | `name` (unique), `updatedAt` |
| `collectionColors` | CollectionColor | `id` = `collectionId + '|' + colorId` | `collectionId`, `colorId`, `addedAt` | `collectionId`, `colorId` |
| `boards` | VisualBoard | `id` | `ownerId`, `title`, `items: [{ id, type: image\|color\|palette\|note, refId, text }]` (**ordered**), `createdAt`, `updatedAt` | `updatedAt` |
| `meta` | settings, schema info | `key` | `setting:theme`, `setting:reduced`, `setting:libPart`, `schema` | — |

## Coordinates
- **Stored form:** `x = (pixelX + 0.5) / width`, `y = (pixelY + 0.5) / height`. This is the centre of the sampled pixel, in the **oriented** image.
- **Rendering:** at any size, a marker is drawn at `x·displayWidth`, `y·displayHeight`. This works because the preview and the original share the same aspect ratio.
- **Round trip:** `denormalize(x, y, w, h)` returns the same pixel for the image the sample was taken from. Unit tests cover the half-size and 4× cases.
- **Sample value:** the mean of a (2r+1)² window computed in **linear light**; r = 2 for picks, 0 for palette centres.

## Integrity rules (enforced in `repo.js`, covered by `tests/browser/repo.spec.js`)

| Operation | Behaviour |
|---|---|
| Save a colour | **One transaction:** image (only if not already stored), then sample, then colour, then the optional new collection, then links. If any step fails, nothing is written. |
| Save the same point twice | Same image, the same point (within 0.2 % of the image) and the same HEX return the existing colour. No duplicate is made. |
| Same photo opened twice | Matched by SHA-256 and stored once. |
| Several colours from one image | Each colour gets its own sample and coordinates. All share **one** `imageId`. |
| Add to a collection | The link key prevents duplicates. Newly discovered colours within ΔE00 < 1 of a member are refused as duplicates. |
| Remove from a collection | Deletes only the link. |
| Delete a collection | Deletes the collection and its links. Colours stay. |
| Delete a source image | The image is removed. Its samples, colours and palettes keep all their values and are marked `sourceRemoved` (the UI says the original is unavailable). Board image items are removed. |
| Delete saved colours | Removes their links and board items. A colour's sample is deleted unless a palette uses it. An image is deleted only when no remaining colour, palette or board references it. |
| Delete a palette | Its samples are deleted unless a saved colour uses them. Board items are removed. |
| Collection names | Unique: `duplicate-name` error, shown as «توجد مجموعة بهذا الاسم.» |

## What is stored where
- **Locally, in this browser's IndexedDB, on this device:** everything — originals, previews, colours, palettes, collections, boards, settings.
- **Remotely:** nothing. There is no account, no sync and no telemetry.
- **Font:** loaded from Google Fonts unless self-hosted (see FONTS.md). This is the only request that leaves the app's own origin, and it contains no user data.

## Backup and loss
- **Export.** Settings → «تصدير نسخة احتياطية» downloads one JSON file containing every store, with images embedded as base64.
- **Import.** «استيراد نسخة احتياطية» validates the file and replaces all data in **one transaction**. An invalid file changes nothing.
- **When browser data is cleared** (site data, private mode ending, or the browser evicting storage under pressure), **everything is deleted**. «طلب تخزين دائم» asks the browser for persistent storage (`navigator.storage.persist()`), which makes eviction much less likely. Only a backup protects against a manual clear.
- **Limits.** Space is decided by the browser, typically a share of free disk space (Settings shows usage and quota). A quota error aborts the save with nothing written, and the message suggests deleting images or exporting a backup.
- **Safari.** It can evict script-written storage for sites that haven't been used for 7 days, unless the app is added to the Home Screen.
