# Share images (2026-11-29)

`card.html` → `assets/share-card.jpg` (1200×630: the link preview Facebook, X and LinkedIn show, and og:image).
`ig.html` → `assets/share-instagram.jpg` (1080×1350: the book's picture the share panel saves or hands to Instagram).
`ig-interview.html` → `assets/share-interview-instagram.jpg` (1080×1350: the same for the Michael Franzese interview; our own art, no frames from the video).

Render with headless Chrome, then convert to JPEG (quality 88):

    C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    "$C" --headless=new --hide-scrollbars --force-device-scale-factor=1 --virtual-time-budget=6000 --window-size=1200,630 --screenshot="$PWD/card.png" "file://$PWD/card.html"
    "$C" --headless=new --hide-scrollbars --force-device-scale-factor=1 --virtual-time-budget=6000 --window-size=1080,1350 --screenshot="$PWD/ig.png" "file://$PWD/ig.html"
    sips -s format jpeg -s formatOptions 88 card.png --out ../../assets/share-card.jpg
    sips -s format jpeg -s formatOptions 88 ig.png --out ../../assets/share-instagram.jpg
    # ig-interview.html: same as ig.html, output ../../assets/share-interview-instagram.jpg

The cover is used as is (never cut or recoloured). After changing share-card.jpg, give it a new file name so Facebook and X fetch the new picture.
