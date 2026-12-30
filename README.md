# PoGoSearch

PoGoSearch builds Pokémon GO search strings for you. Pick the filters you want, copy the result and paste it into the search bar of your Pokémon storage. The interface and the generated strings are available in English, Brazilian Portuguese, Spanish and German. Spanish strings come in the two versions the game has, Spain (ES) and Latin America (ES-LA), because many keywords differ (`variocolor` and `brillante`, for example).

It runs in the browser on desktop and mobile, works offline after the first visit, and you can install it as an app (PWA).

Open the app: https://malonefreak.github.io/PoGoSearch/

## Features

### Search builder

The builder has 14 filter categories, plus a separate mode for the friend list:

- Species and Pokédex numbers, with autocomplete for all 1,025 species, evolution families (`+name`) and number ranges
- Appraisal stars (`0*` to `4*`), individual IVs from 0 to 4, and shortcuts for PvP, nundo and hundo
- CP and HP ranges, with quick caps for Little Cup, Great League, Ultra League and Master League
- All 18 types, as the Pokémon's own type, weak against (`<`) or strong against (`>`), combined with OR (`,`) or AND (`&`)
- Special status: shiny, lucky, shadow, purified, legendary, mythical, Ultra Beast, costume, backgrounds, Candy XL and more
- Moves by slot (`@`, `@1`, `@2`, `@3`), `@special`, `@weather`, second charged move and adventure effects
- Dynamax, Gigantamax and the Max Move, Max Guard and Max Spirit levels
- Evolution and Mega: evolve, new Pokédex entry, trade evolution, fusion and Mega level 0 to 4
- Origin: raids, eggs, research, GO Battle League, Team GO Rocket, snapshots and trades, plus a shortcut for Pokémon caught in the wild
- Regions from Kanto to Paldea, buddy level and candy distance, age, year and distance, size, gender, and tags (`#tag`)

Filter chips have three states. The first tap includes the filter, the second excludes it with `!`, and the third removes it.

The search you are building is kept in the browser, so it is still there if your phone closes the page while you are in the game.

### Collection

Register your Pokémon in the app, import them from a file, or do both. Everything is processed in your browser and stays on your device. Here and in the rest of the app, Pokémon have the name they have in your game: it follows the game language, not the interface language.

- Register by typing: name or Pokédex number, CP, IVs, and whether it is shiny, lucky, shadow or purified. Only the name is required. One line such as `pikachu 712 15/14/13` fills in everything, and there is no limit on how many you register
- Register from screenshots: the storage list gives the name and CP of many Pokémon at once, long scrolling screenshots included, and the screen of a single Pokémon with the appraisal open also gives the IVs. Nicknames from Poke Genie that show the IVs in dark circles, before or after the name, are read too, on both screens. Choose several at once and check what was read next to each picture before you register. Repeated Pokémon from scrolling count once. What the app could not read well comes first and unticked. If the names in the screenshots are in another language, and you had not chosen a game language, the app switches to it. The images are read on your phone with [Tesseract.js](https://github.com/naptha/tesseract.js) and are not sent anywhere. The first use downloads about 5 MB and needs a connection
- What you register adds to the imported file and stays when you import a newer one. A Pokémon that is in both counts once
- Edit or delete what you registered, and export the whole collection as CSV. Keep that file as a backup: Safari can clear the data of a site that is not installed as an app after a week without visits
- Import: detects PokeGenie, Calcy IV and simple Pokédex files separated by comma, semicolon or tab, including files with a UTF-8 BOM
- Manual column mapping for other layouts
- Downloadable templates and a sample file to try it out
- Trade wish list: a search with the species (or shinies) you are missing, for a friend to paste in their own game and see what they can give you. It is written in the friend's game language and leaves out what cannot be traded. You can send it as text or as a link.
- Evolve without spending the wrong candy: a whole evolution line shares its candy, so evolving a Charmander for 25 can take what a better Charmeleon needs. The app finds the evolved Pokémon in your collection that still need candy and writes a search of what can evolve now, where Charmander only shows up with 125 candies or more. You choose which ones deserve the candy
- Generates searches for the species you own (by Pokédex number or `+family`), missing shinies, safe cleanup of duplicates, and rows you pick by hand, including Pokédex number plus exact CP

### Raid counters

The screen lists the bosses in the game right now, with tier 5 and Mega first: tap one to get its counters. The list comes from [LeekDuck](https://leekduck.com/boss/), collected by [ScrapedDuck](https://github.com/bigfoott/ScrapedDuck). It updates when you open the screen and the copy on your device is over 30 minutes old, and the last copy stays available offline. Their terms require credit to both, no ads and no paywall, so keep that in mind if you fork this project.

For any other boss, choose it by name, and the form if it has one. The app looks up its types, works out the weaknesses with the Pokémon GO type chart, and writes a search for your Pokémon with super effective fast and charged attacks. You can leave out attack types, set a minimum CP, and hide Pokémon weak to the boss.

### Presets and translator

There are 40 ready-made searches in eight categories:

- Cleanup: safe mass transfer, and the same search for this year only (the year updates by itself), for the last 30 days, without the years that are guaranteed lucky trades (2016 to 2021), or keeping PvP IVs and nundos
- PvP: candidates in general and for each league
- IVs: hundos, hundos to power up, 3* and Attack 15, nundo hunt
- Trading: 100 km+ distance, guaranteed lucky years, weak legendaries, shinies
- Evolution: new Pokédex entries, good ones to evolve, by item, by task or by trade, and Mega
- Battles: raid attackers, Max Battles, Gigantamax, good shadows, shadows with Frustration
- Collection: shinies, backgrounds, XXL and XXS, last 24 hours, buddies
- Friends: who you can gift, interact with, or lucky trade with

Loading a search keeps you on the screen, so you can load several: they become one search that finds only what matches all of them. Tap a loaded one again to take it out.

The translator takes any search string, detects its language, converts it between EN, PT-BR, ES, ES-LA and DE, and warns about common syntax mistakes.

### Saved searches

Saved searches stay in your browser's local storage. You can export and import them as JSON.

### Sharing and QR code

The Share button copies a link that opens the app with the search already loaded. On a computer, Send to phone shows that link as a QR code: scan it and copy the search on the phone. Links are compressed, so even a list of half the Pokédex stays under 250 characters. Links made by older versions (`#q=...`) still open.

The app also has a light and a dark theme.

## Install as an app

- Desktop (Chrome or Edge): open the site and click the install icon in the address bar, or the Install app button in the header.
- Android (Chrome): tap the install button in the header, or open the `⋮` menu and choose Install app or Add to Home screen.
- iPhone and iPad (Safari): tap Share, then Add to Home Screen.

If Android says the app cannot be installed, tap the install button in the header and choose Fix and reload. It downloads the install files again and keeps your saved searches. Ad blockers can also cause this: the AdGuard filter against mobile app banners removes the manifest link from the page. The app puts it back when you tap the install button, so start from there instead of the browser menu. If it still fails, Copy report collects what the browser received, ready to paste into an issue.

## Custom icons

Replace these files and keep the same names. GitHub Pages publishes the new icons after the next push to `main`.

- `public/favicon.svg`: browser tab icon (vector)
- `public/icons/icon-192.png`: PWA icon (`purpose: "any"`), 192×192
- `public/icons/icon-512.png`: PWA icon (`purpose: "any"`), 512×512
- `public/icons/icon-maskable-192.png`: Android maskable icon with safe-zone padding, 192×192
- `public/icons/icon-maskable-512.png`: Android maskable icon with safe-zone padding, 512×512
- `public/icons/apple-touch-icon.png`: iOS icon, 180×180

## Local development

CI uses Node.js 22.

```bash
npm install
npm run dev          # start the Vite dev server
npm test             # run the unit tests (Vitest)
npm run e2e          # build the app and run the browser tests (Playwright)
npm run build        # build the production bundle into dist/
npm run gen:pokedex  # optional: rebuild src/data/pokedex.json from PokeAPI data (needs internet)
npm run gen:evolutions  # optional: rebuild src/data/evolutionLines.json from the game's own data (needs internet)
```

The browser tests need a one-time `npx playwright install chromium webkit`. They run the production build as an Android phone (Chromium) and as an iPhone (WebKit, the engine of Safari).

The only runtime dependency is [uqr](https://github.com/unjs/uqr), which draws the QR code. The main folders are:

- `src/core`: query engine (builds, parses and translates strings), CSV parser, typed Pokémon, share links, raid counters, current raid bosses and local storage
- `src/data`: search keywords per language, interface text, presets, type chart and the Pokédex
- `src/ui`: the five screens (builder, collection, raid counters, presets, saved searches), dialogs and the install guide
- `tests`: unit tests. `e2e`: browser tests of the main flows, including offline, weak signal and the recovery screen
- `src/recovery.js`: the screen shown when the app cannot start or part of it breaks. `scripts/recoveryPlugin.mjs` puts it inside `index.html`, so it works even when the app's script does not load
- `scripts/serviceWorkerPlugin.mjs`: writes `dist/sw.js` at build time, with the files needed offline and a cache version that changes when they do. The manifest and the icons stay out of the cache, because the browser needs them fresh to install the app. The page comes from the network, or from the cache when there is no answer in 2 seconds

Every pull request runs the unit and browser tests. Every push to `main` runs them again, builds the app and deploys it to GitHub Pages. If a test fails, the site stays as it was.

## Disclaimer

PoGoSearch is an independent fan project. It is not affiliated with Niantic, Scopely or The Pokémon Company.
