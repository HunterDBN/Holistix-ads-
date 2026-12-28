# Supplier videos

Supplier clips, used with the supplier's permission, posted to Facebook (as a Reel) and TikTok with the Holistix outro added to the end.

## The Google Drive folder

The folder is shared as "anyone with the link can view" and its link is stored in the `SUPPLIER_DRIVE_FOLDER` GitHub Actions secret. **Never put the link, a file id, a clip or a key in this repo: it is public.** The folder holds:

- **The outro**: exactly one video with "outro" in its name. To change it, replace that file.
- **`Supplier clips`**: a subfolder for new clips, named `Supplier - Product.mp4`, for example `EvenSkyn - Lumo.mp4`. The name is how the caption gets the right supplier and product. Clips can stay in the folder after posting; each one is only ever posted once.

## Queueing a clip

Add one file per clip to `posts/videos/queue/`, for example `posts/videos/queue/2026-12-29-evenskyn-lumo.json`:

```json
{
  "clip": "EvenSkyn - Lumo.mp4",
  "clipKey": "3f1c0a9b7d24",
  "supplier": "EvenSkyn",
  "products": ["evenskyn-lumo"],
  "channels": ["facebook", "tiktok"],
  "text": "The caption",
  "dueAt": "2026-12-29T16:30:00-05:00"
}
```

`clipKey` stands in for the Drive file id and is what stops a clip posting twice. Get it with:

```sh
printf %s "<drive file id>" | sha256sum | cut -c1-12
```

Before queueing, check that no file in `posts/videos/queue/`, `scheduled/` or `failed/` already has that `clipKey`. Post one video a day at 16:30 Toronto time, on top of the 5 daily ads; extra clips wait for the following days, oldest first.

## Captions

- Warm, friendly Holistix voice: a one-line hook, then one or two short lines on what the product does or how to use it, taken from its description in `data/catalog.json`.
- Credit the supplier: `🎥 Video: <Supplier>`.
- Give the current CAD price only if the product is in the catalog and available. Never invent a discount.
- End with `Shop now 👉 holistixhealth.ca` and 4 to 6 hashtags including `#HolistixHealth`.
- No medical claims (nothing that treats, cures, heals or prevents a condition), no invented reviews or results.
- If the file name does not make the supplier or product clear, ask Hunter instead of guessing.

## What happens next

The **Buffer - schedule posts** workflow picks up videos due within 24 hours. It downloads the clip and outro, adds the outro, and makes a 1080x1920 video under 100 MB. Clips that are not vertical are shown whole over a blurred background. The video is uploaded straight to Buffer and scheduled, and the queue file moves to `posts/videos/scheduled/`.

- A video that could not be downloaded, built or uploaded stays in the queue and is tried again on the next run.
- A video Buffer refused, or that might already have been sent, moves to `posts/videos/failed/` with the reason in `error`. Check Buffer before queueing it again.
- Videos over 90 seconds go to Facebook as a normal video post, because Reels stop at 90 seconds.

Run **Supplier videos - check setup** from the Actions tab to test the whole chain without publishing anything.
