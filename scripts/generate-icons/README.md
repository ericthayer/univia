# Favicon and PWA icons

The mark is the logo's enamel plate (notched corners, four rivets) with the
condensed **U** from the wordmark. Committed outputs live in `public/`.

| File | Use | Notes |
| --- | --- | --- |
| `favicon.svg` | Modern browser tabs | U knocked out; plate flips to `#FCFCFC` under `prefers-color-scheme: dark` |
| `favicon.ico` | Legacy fallback (16/32/48) | Solid U, no rivets (they turn to noise below 48px) |
| `apple-touch-icon.png` | iOS home screen (180) | Opaque `#FCFCFC` tile; iOS rounds the corners |
| `icon-192.png`, `icon-512.png` | Manifest `purpose: any` | Transparent, full plate with rivets |
| `icon-maskable-*.png` | Manifest `purpose: maskable` | Whole mark inside the 80% safe circle |

## Regenerating

Needs Python 3 + Pillow and Playwright's Chromium (not project dependencies).

```sh
python3 scripts/generate-icons/generate_svgs.py /tmp/icon-src
node scripts/generate-icons/render.cjs '[["/tmp/icon-src/ico.svg",16,"/tmp/16.png"],["/tmp/icon-src/ico.svg",32,"/tmp/32.png"],["/tmp/icon-src/ico.svg",48,"/tmp/48.png"],["/tmp/icon-src/apple-touch.svg",180,"public/apple-touch-icon.png"],["/tmp/icon-src/icon-any.svg",192,"public/icon-192.png"],["/tmp/icon-src/icon-any.svg",512,"public/icon-512.png"],["/tmp/icon-src/maskable.svg",192,"public/icon-maskable-192.png"],["/tmp/icon-src/maskable.svg",512,"public/icon-maskable-512.png"]]'
python3 -c "from PIL import Image; f=[Image.open(f'/tmp/{s}.png') for s in (16,32,48)]; f[2].save('public/favicon.ico', sizes=[(16,16),(32,32),(48,48)], append_images=f[:2])"
cp /tmp/icon-src/favicon.svg public/favicon.svg
```
