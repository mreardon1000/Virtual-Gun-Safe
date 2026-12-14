# Virtual Gun Safe

A phone-first inventory for the guns in your safe, the parts on them, future builds, and spare parts. It is a static site: open it, add it to your home screen, and the data stays in the browser on that phone.

There is no account and no Virtual Gun Safe server.

## Install

Open the published site over HTTPS, then add it to your home screen. The first launch needs a connection so the phone can save the app files. After that it opens offline.

### iPhone and iPad (Safari)

1. Open the site in **Safari**.
2. Tap the **Share** button.
3. Tap **Add to Home Screen**.
4. Leave the name as **Gun Safe** and tap **Add**.
5. Open **Gun Safe** from the home screen once while you are online.

### Android (Chrome)

1. Open the site in **Chrome**.
2. Use **Install app** or **Add to Home screen**.
3. Open **Gun Safe** from the icon.

When a new version is ready, a bar at the top says **Reload**.

## Two ways to add parts

Both are first-class. Use whichever matches the pile of gear in front of you.

**Spare parts first.** Add parts in bulk. The form stays open, category quick-picks are one tap, and category plus brand stay filled for the next item. When you are ready, tap **Select**, check several parts, and tap one gun or one build. They all move together. Undo is on the confirmation for a few seconds.

**One gun or build at a time.** Open the gun or build and tap **Add part**. **New part** files several items straight onto it, back to back. **From spares** is a searchable checklist of what is already in Spare parts. On a build, Planned / Ordered / Installed applies to both.

**Move** on any single part still sends that one item to another gun, a build, or Spare parts, and keeps a short history of where it has been.

Drag and drop is not used. Assigning is tap only, including on a desktop browser.

## What you can track

- **Guns:** make, model, type, caliber, barrel, optional serial, purchase date and price, notes, and photos from the camera or the library. Photos are resized on the phone and stored on the phone. Serials are masked until you show them.
- **Parts:** optics, lights, mounts, and the rest. A part lives on one gun, on one build, or in Spare parts. Quantity, price, platform, link, and notes are optional.
- **Builds:** a name, a platform, and a parts list. The screen shows total, spent (ordered + installed), and what is still planned. **Mark complete and add to safe** creates a gun and moves installed parts onto it. Planned and ordered parts stay on the build.
- **Search** on the More tab covers guns, parts, and builds. The Safe tab shows a count and, once you enter prices, a total of gun prices plus priced attachments and spare parts. Build budgets stay on the build.

Common makes, models, calibers, and optic brands are bundled in the app, so quick-picks work offline. Specs fill in when a known model is specific enough (a Tikka T3x Lite suggests a bolt rifle and a 22.4 inch barrel; you can change it before saving). Values you type are remembered on this phone.

**Duplicate** copies a gun's description without its serial, price, photos, or attachments. Duplicating a part puts the copy in Spare parts.

## Paste a product link

The product link is the first field on **Add part**, **Edit part**, **Add gun**, and **Edit gun**. **Paste** reads the clipboard when the phone allows it. If it doesn't (common on iPhone), tap the field and paste yourself. A link is looked up as soon as it is pasted or typed, including when the paste has extra words around the URL, the way a share sheet often does. **Look up** is still there if you want to run it again. The app sends **only that URL** to `https://api.microlink.io`. It does not send your inventory. The name, brand, price, and photo are shown for you to review, and the fields stay editable. The lookup also reads the price from the page's product data when the site allows it. If the site blocks that read, the app says so and asks you to type the price. A saved product photo is a small picture kept on the phone when the image can be downloaded, and it shows as a thumbnail in Spare parts and on guns and builds. On a gun, a recognizable title fills make, model, and caliber from the list stored in the app. Nothing is saved until you tap **Save**.

A build does not need a base gun. Give it a name and, if you want, a platform, then add parts one by one.

If the lookup fails or you are offline, the name is read from the link text on the phone.

Android, once the app is installed, can also share a product page into Gun Safe (Chrome share sheet). iPhone share-to-app is not available here; paste the link instead.

There is no photo recognition.

## Your data

Guns, parts, builds, photos, and serials are stored in **IndexedDB** on this phone (localStorage only if IndexedDB cannot be used). The storage key for the fallback is `virtual_gun_safe_v1`. Nothing is synced to an account.

### Backup

**More → Export backup** downloads one JSON file. It includes photos and serial numbers. Import asks before it replaces the safe on this phone. The file is not encrypted. Keep it somewhere private. Export is the copy you control; the app does not upload it.

### Insurance CSV

**More → Export insurance CSV** writes a spreadsheet of guns, parts, and builds. Serial numbers are included. Keep that file private too.

### Known setup

The first time you open an empty safe, you can load a starter set: Tikka T3x Lite in .308 Win with a Vortex Diamondback Tactical, Savage 110 Apex in 6.5 PRC with a Vortex Crossfire II and a factory mount, CZ 457 Varmint in .22 LR, an 11.5" AR-15 in 5.56, an ARC6 in 6mm ARC, an Extar EP9 in 9mm, and a 300 BLK home defense build. The Romeo 5, a magnifier, and a weapon light (brands left blank) start as **planned** parts on that build so you can move them. **Start empty** skips it. **More → Load known setup** can add it later, next to anything you already entered. It is ordinary data after that: edit or delete any of it. The starter list lives in `js/starter.js` and is not written until you choose it.

**Erase this phone** deletes the local safe. A backup file you already saved is not deleted.

## Offline

`sw.js` caches the app shell. HTML, CSS, and JavaScript are checked on the network first so an update can load, then fall back to the cache. Icons are cached first. Product-link lookup is skipped when you are offline; the rest of the safe still works.

## GitHub Pages

The site is static files at the repository root. No build step is required.

1. Open this repository on GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Branch: **main**, folder: **/ (root)**. Save.

The site will be at `https://mreardon1000.github.io/Virtual-Gun-Safe/`.

Paths are relative (`./js/app.js`, `./styles.css`), so the same files also work from a subpath and from a commit preview such as raw.githack.

`.nojekyll` is included so Pages serves every file as-is.

## Project files

`index.html` is the page. `styles.css` is the stylesheet. `js/logic.js` is the inventory, backup, CSV, and link-parsing code (no network). `js/catalog.js` is the bundled quick-picks. `js/starter.js` is the optional known setup. `js/store.js` is IndexedDB. `js/app.js` is the interface. `sw.js` is the offline cache. `icons/` holds the home-screen icons, including a maskable icon and an Apple touch icon.

## Tests

```bash
npm test
```

That checks the starter setup, backup round trip, multi-assign, build totals, completing a build, CSV escaping, link fallback, and that the pages use relative paths. GitHub Pages does not run it.
