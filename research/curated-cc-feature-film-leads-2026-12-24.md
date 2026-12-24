# Curated open-license feature-film leads — 2026-12-24

This list comes from the LIRIS-ACCEDE research dataset and follow-up source checks. LIRIS is a discovery index, not the rights holder. Its license labels are historical leads that must be confirmed against the creator/producer's current rights statement before commercial use. Nothing here is approved for the live catalog.

## Priority leads with a commercial-use license recorded by LIRIS

| Film | Runtime in LIRIS | Recorded license | Current evidence / remaining checks |
|---|---:|---|---|
| 21 Below (2009) | 91:17 | CC BY 3.0 | Vimeo page is titled “21 Below — Full Movie” and names Robbie Stauder; LIRIS records CC BY 3.0. Verify Stauder's authority to license all film rights, producer/IndiePix interests, soundtrack, source download and territory. |
| Four Eyed Monsters (2005) | 71:57 | CC BY-SA 3.0 | Creators Arin Crumley and Susan Buice are identified on the filmmaker's own page; the historical VODO release is recorded by LIRIS under BY-SA 3.0. Confirm the original license and all embedded music/third-party rights with both creators; obtain a direct full-quality file. |
| Good Boys Go to Heaven and Bad Boys Go to Europe (2009) | 68:37 | CC BY 3.0 | LIRIS records a VODO CC BY 3.0 release; IMDb identifies Fabrice Renucci as director/writer and a Russian documentary. Confirm the rights holder, direct full file, soundtrack and current license evidence with the filmmaker. |
| The Frame of the Dead / La pausa dels morts (2011) | 108:37 | CC BY 3.0 | LIRIS records CC BY 3.0; Catalan Films lists it as a completed 108-minute feature documentary, produced by sinCasa, with Catalan/Spanish/Valencian audio and Catalan/English/Spanish subtitles. Confirm the license with Samuel Sebastian/sinCasa and obtain the authorized master. |
| The Manifesto (2010) | 90:32 | CC BY-SA 3.0 | LIRIS records a VODO BY-SA 3.0 release; MovieLounge's archival review describes the film's own opening license notice and the VODO page. Verify the rights holder identity, current evidence and full source file. |
| Valkaama (2010) | 93:13 | CC BY-SA 3.0 | The official movie page labels the film CC BY-SA 3.0. Its download page lists 1080p MKV, 720p, and SD AVI downloads. The official music page says all three available film scores (Michael Georgi, audioscapist/Patrick Fitzsimons, and Matthias Blazejak) are also CC BY-SA 3.0; the composers ask for contact if a re-scored production will not itself use BY-SA. The official page lists English, German, French, Italian, Korean and Polish subtitles, but no Arabic. The poster is separately labeled CC BY-ND 3.0, so do not crop, translate or modify it; obtain a separate approved poster or written permission. Download endpoint is linked by the official site, but the binary transfer, file size, integrity and actual playback have not yet been tested. |

## Additional lead requiring extra caution

| Film | Runtime | Recorded license | Why it is not yet cleared |
|---|---:|---|---|
| Deceived (2011) | 91:01 | CC BY 3.0 in LIRIS | Vimeo has a full-movie page and the official trailer says Winkler Pictures owns all film contents, but the full film's current license must be confirmed directly with Winkler Pictures before relying on the LIRIS entry. |
| Monolog (2010) | 77:36 | CC BY 3.0 in LIRIS | LIRIS records a Vimeo release at 77:36, while other film databases report about 82 minutes; verify the exact full cut, original Vimeo page and rights holder's current permission. |

## Sources

- LIRIS-ACCEDE movie/license database: https://liris-accede.ec-lyon.fr/database.php
- InterDigital's mirror of the LIRIS-ACCEDE list: https://www.interdigital.com/data_sets/liris-accede
- LIRIS-ACCEDE thesis appendix, film names, runtimes and licenses: https://bibliotheque.ec-lyon.fr/documents/TH_T2449_ybaveye.pdf#page=144
- 21 Below full movie page: https://vimeo.com/38939998
- Four Eyed Monsters creator page: https://arincrumley.wordpress.com/film/
- Good Boys film identity and runtime: https://www.imdb.com/title/tt1851944/
- The Frame of the Dead official Catalan Films record: https://catalanfilms.cat/en/productions/the-frame-of-the-dead
- The Manifesto license evidence review: https://movielounge.ilja.space/?id=the_manifesto_2010&view=video
- Valkaama official film page: https://www.valkaama.com/index.php?page=movie
- Valkaama official download page: https://www.valkaama.com/index.php?page=valkaama
- Valkaama Creative Commons case study: https://wiki.creativecommons.org/Case_Studies/Valkaama
- Deceived official trailer ownership statement: https://vimeo.com/38996463
- Deceived full movie Vimeo page: https://vimeo.com/39057892
- Monolog original Vimeo page: https://vimeo.com/20235811

## Next step

Contact each rights holder with a concise request for written confirmation that NOKHBA CINEMA may host and stream the complete film commercially in Egypt (and any other intended territories), including soundtrack and embedded third-party materials, and request a master file plus poster/artwork permissions. CC BY/CC BY-SA terms still require attribution and, for BY-SA adaptations, ShareAlike compliance. Do not import any title into the production catalog until the full file and all rights are verified.


## Hosting constraint discovered for NOKHBA's current free Worker

The official Valkaama download page exposes a 1080p MKV, 720p and SD AVI variants, but the binary download was not retrievable through the current research tool, so the exact file size and byte-range behavior remain unverified.

Cloudflare Workers Static Assets currently allow an individual file of at most 25 MiB on both Free and Paid plans. That is not a viable place to store a 93-minute feature film. Cloudflare R2 has a published free monthly allowance of 10 GB-month Standard storage, 1 million Class A operations and 10 million Class B operations, with free egress; storage/operations above those allowances are billable. Do not provision R2 or enable any billable service without the owner's explicit approval and a no-surprise spending plan.

Therefore Valkaama is a promising rights lead, but it is not yet a playable NOKHBA catalog title. Before import, the team must establish an approved media-hosting path that preserves same-origin player behavior, supports HTTP byte ranges/seek, and cannot incur charges without approval. No external watch-page link is acceptable as a substitute.
