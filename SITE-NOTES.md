# Site notes: parked items

Small findings from the full site check (December 2026). None of them break anything on the live sites.
They're parked here to deal with later. This file is for reference only and doesn't need to be uploaded to the server.

## 1. Videos page: background video placeholder
- **Where:** `Videos.html`, the background `<video>` near the top of the page body.
- **What:** the video source still says `insert here` (left over from the original template), so no background video plays.
- **To fix:** pick the background clip and put its file path in that `src`.

## 2. Shop page: unused product request
- **Where:** `Shop.js`, the `fetch('https://my-api/products/1')` block under the quote list.
- **What:** a placeholder request to an address that doesn't exist. It fails quietly and logs an error in the browser console. Nothing on the page uses it.
- **To fix:** delete that block, or point it at a real product source when there is one.

## 3. Checkout page: one extra closing tag
- **Where:** `Checkout.html`, the `</div><!-- /checkout-wrap -->` just after the main script near the end.
- **What:** the wrapper is already closed earlier, so this `</div>` is extra. Browsers ignore it and the page works normally.
- **To fix:** remove the extra `</div>` during the next checkout update, then re-test checkout.

## Not issues (for reference)
- The music files (`music/`) and portfolio videos (`PORTFOLIO/Videos/1–6.mp4`) are kept on the web host only because they're too large for the repository. They load fine on the live site.
