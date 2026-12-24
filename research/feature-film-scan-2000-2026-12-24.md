# Expanded Internet Archive scan — 2026-12-24

## Measured result

The automated workflow scanned up to 2,000 records from the `feature_films` collection.

- **107** records met the discovery filter: runtime at least 60 minutes plus at least one downloadable video file.
- **0** had a recognized commercial CC license URL in the uploader metadata.
- **0** exposed a populated `usage`, `rights`, or `license` declaration through the metadata fields read by the scanner.
- The 107 are candidate records, not 107 verified feature films. The scan includes duplicates, compilations, incomplete metadata, propaganda/archival recordings and titles whose rights are unknown.

The run report is available in GitHub Actions: https://github.com/ashraflx71/NOKHBA-CINEMA-AI/actions

## Highest-priority manual checks

### Wives Under Suspicion (1938)
- Archive record: https://archive.org/details/Wives_under_Suspicion_1938
- Separate complete Commons file: https://commons.wikimedia.org/wiki/File:Wives_Under_Suspicion_(1938)_by_James_Whale.webm
- Commons lists a 68m49s 1080p WebM file (788.99 MB) and marks it public domain in the United States because copyright was not renewed.
- AFI records Universal Pictures Co. as copyright claimant in 1938: https://catalog.afi.com/Film/6567-WIVES-UNDER-SUSPICION?cxt=filmography
- Egypt-specific blocker: the film is based on a play by Ladislaus Fodor, whose death is recorded as 1 September 1978 by Deutsche Biographie. Under Egypt Law 82/2002 Article 161, the underlying play may remain protected through 2028; absent a separate license, do not use this film commercially in Egypt before 1 January 2029. The U.S. public-domain label does not clear the underlying play in Egypt.

### The General (1926)
- Archive record found by the scanner: https://archive.org/details/TheGeneral1926
- A Commons file page records a 75m52s 1080p WebM copy (1.01 GB): https://commons.wikimedia.org/wiki/File:The_General_(1926).webm
- Duke's Center for the Study of the Public Domain says the original film entered the U.S. public domain because its first-term copyright was not renewed: https://cspd.law.duke.edu/publicdomainday/2022
- Commons marks one copy public domain in countries with a life-plus-50 term, but the exact authorship and soundtrack must be checked. The film is silent, yet some modern versions include newly composed scores; the 1953 re-edited version and later Carl Davis score can have separate rights. A silent/no-score master is preferred.
- Public Domain Review lists the underlying work as U.S. public domain but marks the digital-copy rights unclear: https://publicdomainreview.org/collection/the-general-1926/
- Status: blocked for Egypt commercial use until 2029 unless licensed; not approved.

### It's a Joke, Son (1947)
- Archive record: https://archive.org/details/its_a_joke_son
- The item page displays a Public Domain usage label and the scanner found a 63m15s video file. Verify the original copyright registration/renewal, the exact source copy, and Egypt territorial status independently.

## Other titles surfaced (not cleared)

The scan also surfaced items including Svengali, City of the Dead/Horror Hotel, Hawaii Calls, The Phantom of the Opera (1929), Hell's House, While New York Sleeps, Missing Corpse, The Way Ahead, Murder à la Mod, Charlie Chaplin Festival, Gambler's Choice, Hard Hombre, The Girl From Rio and The Green Glove.

Several are compilations, modern copyrighted films, or have unresolved soundtrack/ownership questions. No title from this list is eligible for automatic catalog insertion.

## Decision

The Archive collection is useful for discovering older full-length works, but its metadata is not a bulk commercial license source. Continue with two parallel tracks:
1. Review old-film public-domain candidates by territory, exact version, soundtrack and digital-copy rights.
2. Pursue direct rights-holder confirmation for the curated CC BY / CC BY-SA feature leads in `curated-cc-feature-film-leads-2026-12-24.md`.

Do not populate the live catalog until all gates pass and a same-origin playback route is tested.
