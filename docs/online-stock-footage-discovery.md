# Online stock-footage discovery

## Objective

Allow a script/shot intent to drive searches against online footage catalogs before any local media is supplied. The first adapters are Pexels and Pixabay official video-search APIs; provider boundaries are isolated in the Python Runtime so additional catalogs can be added without coupling the editor to vendor APIs.

## Current vertical slice

- Desktop command `runtime_search_online_video_assets` forwards a typed request to the authenticated local Runtime.
- Runtime endpoint `POST /v1/assets/search` validates the shot intent, up to five Agent-generated query variants, orientation and result count.
- Pexels and Pixabay adapters search each query, normalize candidate metadata, deduplicate by provider + asset ID and return the creator, source page, preview, duration, dimensions, best available MP4 URL and provider-specific license reference.
- The creator can explicitly download a candidate into the current project. Runtime restricts downloads to the provider-specific Pexels/Pixabay video CDN over HTTPS, validates redirects and MP4 content, streams to a temporary file, and enforces a 350 MB cap before atomic placement in the app data directory.
- Tauri then validates the file location and MP4 signature, imports it into the existing media library, and persists the provider asset ID, source page, creator, license reference, exact search query and download timestamp. Duplicate provider assets in the same project are not imported twice.
- Successful import automatically runs the existing FFprobe media probe, scene-boundary detection and asset-level multimodal understanding through the configured model Provider. Download is an explicit creator action; if no model Provider is configured or understanding fails, the imported asset remains available for retry. Detailed per-Shot analysis remains available in the existing media workspace.
- Pexels and Pixabay API keys are read only from `PEXELS_API_KEY` and `PIXABAY_API_KEY` in the local Runtime environment; at least one is required. Keys are never sent to the webview or persisted in project data.

## Configure

Set either or both API keys in the shell environment used to launch the desktop Runtime, then restart the app. For local development, export them in the same terminal before starting Tauri:

```bash
export PEXELS_API_KEY="your-pexels-api-key"
export PIXABAY_API_KEY="your-pixabay-api-key"
```

Request keys from [Pexels API](https://www.pexels.com/api/) and [Pixabay API](https://pixabay.com/api/docs/). Never commit keys to the repository. Review the [Pexels License](https://www.pexels.com/license/) and [Pixabay Content License](https://pixabay.com/service/license-summary/) before use.

## Agent search strategy

The workspace now asks the configured text Agent to derive up to five concrete query variants from the shot title, Beat and Visual intent. It prefers English footage-search phrases and may include Chinese variants; it must preserve the scripted subject/action/environment/framing and must not invent identities, locations or events. If no text Provider is configured or expansion fails, the workspace falls back to deterministic shot-title/Beat terms. The exact queries are shown beside the results so the creator can refine them.

## Safety and known limitations

- Search results are candidates, not proof that a particular use is permitted. Preserve provider, creator, source URL and license reference with any future imported asset; require a human license/use check before production use.
- The adapters currently support Pexels and Pixabay video search. Query expansion uses the configured Anthropic/OpenAI text Provider when available; stock-site API Keys are separate. It does not scrape arbitrary websites, bypass access controls, or assume that a page's downloadable media is reusable.
- Direct MP4 URLs are transient provider delivery URLs, not stable asset identifiers. Persist the provider asset ID and canonical page URL; resolve a fresh download URL when the user chooses to import.
- The downloaded asset now enters the existing local Shot Catalog and asset-level understanding path. Remaining work is a dedicated Asset Agent feedback loop, richer license/use confirmation, and unified ranking/confirmation of online and local Shot candidates.
- Automated tests are added but are not executed in this development pass, consistent with the project's batched-validation policy.
