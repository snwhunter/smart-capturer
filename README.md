# Smart Capturer — Revision 7

iPhone-first PWA for rapidly capturing **images, links, and data** into personal and work inboxes. Photo capture immediately returns control to the camera while upload continues in a resumable queue.

## Rev 7
- Domain selector in the main capture UI: Auto, eBay, Fleet, myApron, Andrew’s HW, or Other
- `?domain=ebay` deep link preselects the eBay domain while still allowing the user to change it
- Selected domain is saved into capture metadata and shown in the capture log/inbox

## Rev 5
- Rapid `capture -> use -> capture` photo loop; upload and AI never block the next capture
- IndexedDB-backed upload queue that resumes when the app is reopened
- Thumbnail activity log with upload, recognition, workflow, and destination status
- `/capture` personal URL and `/work` work URL using separate server-controlled Drive folders
- Metadata sidecars that can be updated by this app or a later folder-processing AI
- Authenticated `GET`/`PATCH /api/captures/<capture-id>?scope=personal|work` status API
- URL-preloaded context for tracker integrations, including an Andrew's Homework assignment shortcut
- Immediate queue-and-log capture for images, links, and data
- Saved link/data metadata ready for independent processing
- Clickable capture records with server-validated editing

## Existing capabilities
- iPhone camera capture (`capture="environment"`)
- Multiple-image selection
- Link and free-form data capture
- Gemini image/text context analysis by default, with an optional OpenAI adapter
- Editable category, title, context, tags, and destination
- Family access code (`CAPTURE_ACCESS_KEY`)
- Google Drive `ToBeSorted` inbox when Drive OAuth is configured, with Google Cloud Storage fallback
- PWA manifest/service worker/Home Screen install support

## Architecture: capture and sorting are separate

- **Capture** (`server.mjs`, `Dockerfile`): the existing iPhone PWA, access code,
  resumable upload queue, and personal/work inboxes. Photos, links and notes
  go directly to their existing `ToBeSorted` destination. The capture service
  has no model keys, AI routes, or dependency on a running sorter.
- **Sorter** (`sorter.mjs`, `Dockerfile.sorter`): a separate, on-demand process
  for one explicitly selected Drive-backed capture at a time. It classifies
  links/notes and the first supported saved image (up to 8 MiB). It never
  moves originals, changes a manually selected domain, or marks them sorted.
  Locked and reviewed context is preserved. The old domain agent router
  remains a dry-run module, not a dependency of the capture server.

The boundary is the saved original plus its metadata sidecar in Drive. If the
sorter is off or fails, the item stays saved and can be processed later. The
public capture UI polls existing metadata, including changes made by the
separate worker. Record edits are saved immediately without calling a provider.

## Preloaded capture context

Any tracker can open Smart Capturer with context already attached. A prominent warning-colored banner names the active context, explains that every photo will be attached to it, and repeats the context in the camera button. The context is copied into every image queued during that session, including retries. Preloaded values take priority over later AI guesses so the external record association is retained.

Andrew's Homework Tracker shortcut:

```text
/capture?assignment=<URL-encoded assignment name>&assignment_id=<stable assignment ID>
```

This sets `category=Homework`, `source=AndrewsHW Tracker`, and stores both `assignment_name` and `external_ref` in the capture metadata. The assignment ID is optional but strongly recommended for matching captures back to the tracker even if an assignment is renamed.

Generic integration parameters are `context`, `title`, `category`, `tags` (comma-separated), `source`, and `ref`. For example:

```text
/work?context=Panel%207&category=Work%20Photo&source=Job%20Tracker&ref=job-9&tags=plc,wiring
```

## Run and deploy separately

### Capture

Run `PORT=3000 npm start` locally. With no cloud storage configuration, it
uses the local `data/` folder. For a hosted instance, configure the existing
`CAPTURE_ACCESS_KEY`, Drive OAuth secret, `DRIVE_FOLDER_ID`,
`WORK_DRIVE_FOLDER_ID`, and optional `STORAGE_BUCKET`. Preserve the existing
separation of personal and work folders. The Cloud Build config deploys
only the capture service and no longer adds an AI key. Deployment is skipped
on feature branches unless explicitly opted in with `_DEPLOY_CAPTURE=true`. On a preexisting
service, remove any stale model secret mounts explicitly at cutover. Do not
remove the Drive OAuth/access-code secrets. Verify a synthetic photo, link,
and note from the real phone URL before relying on it.

### Sorter (optional)

Provide a separately managed Drive authorization that can read the chosen
inbox's Smart Capturer files with the OAuth app that created them (Drive
`appProperties` and `drive.file` access are app-scoped). Configure the selected
inbox folder and provider variables (`AI_ENABLED`, `AI_PROVIDER`, provider key
and optional model). Keep provider keys out of the capture runtime.

```sh
node sorter.mjs personal CAPTURE_ID          # classify only; no Drive write
node sorter.mjs personal CAPTURE_ID --apply  # update that item's metadata only
```

Use `work` only when work data is authorized for that provider; it requires
`WORK_DRIVE_FOLDER_ID` and never falls back to the personal folder. The dry run
still calls the configured provider and may incur usage. GCS/local captures are
not processed by this worker. Run on demand as a private job, not a public web
service. The worker does not automatically batch-process or move files.

Run `npm test` for HTTP capture, storage, provider and sorter checks. Tests use
synthetic data and mocked APIs.

## iPhone install
Open the deployed HTTPS URL in Safari, then **Share -> Add to Home Screen**. It launches standalone as **Smart Capturer**.
