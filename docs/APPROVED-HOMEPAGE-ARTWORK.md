# Approved NOKHBA CINEMA homepage artwork

Status: approved visual reference supplied by the project owner on 2026-12-26.

## Required repository asset

After the homepage publication step, preserve the supplied full-resolution image in the repository at:

`assets/nokhba-cinema-approved-homepage.png`

Do not replace it with the older `nokhba-cinema-hero.jpg`, the action-silhouette SVG, a generated approximation, or a remote image URL. The owner-approved image is the source of truth.

## Visual requirements

- Black cinema auditorium with rich gold lighting and trim.
- Central NOKHBA CINEMA Arabic and English wordmark with film reel and film strip.
- Arabic section labels at both sides.
- Bottom trust strip for safe/legal viewing, quality, and curated content.
- Responsive presentation that keeps the supplied composition legible on phones and desktop.
- Preserve the exact supplied image; do not crop away the logo or Arabic section labels.

## Publication and verification checklist

1. Keep the supplied image as a repository asset, not an external hotlink.
2. Reference it from the homepage with descriptive Arabic alt text.
3. Add it to the service-worker app shell so offline homepage loading includes the artwork.
4. Confirm the image path exists and returns a successful response after deployment.
5. Check desktop and Android-sized layouts for clipping, duplicate overlaid branding, and unreadable text.
6. Keep movie playback controls separate from the artwork; the image is branding, not a film poster or playable media.
7. Record the commit and successful CI/deployment checks before reporting completion.

The approved reference is a design asset only. It does not grant rights to any film, poster, performer likeness, or other third-party media.
