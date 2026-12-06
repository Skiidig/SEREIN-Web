# Image attribution and build inputs

SEREIN is a fictional property. Generated illustrations show the imagined retreat and an Ubud-inspired landscape. Supporting photography carries its own attribution and provenance. The pinned files in [assets.lock.json](assets.lock.json) are the inputs for Astro’s responsive image pipeline.

| ID | Filename | Attribution and provenance | Source snapshot |
|---|---|---|---|
| 001 | `ser-img-001-arrival.png` | Owner-supplied OpenAI / ChatGPT illustration of the retreat’s arrival | Supply an authorized copy |
| 002 | `ser-img-002-threshold.png` | Owner-supplied OpenAI / ChatGPT illustration of the garden threshold | Supply an authorized copy |
| 003 | `ser-img-003-garden-suite.png` | Owner-supplied OpenAI / ChatGPT illustration of the Garden Suite | Supply an authorized copy |
| 004 | `ser-img-004-suite-detail.png` | Owner-supplied OpenAI / ChatGPT illustration of a suite detail | Supply an authorized copy |
| 005 | `ser-img-005-pool-residence.png` | Owner-supplied OpenAI / ChatGPT illustration of the Pool Residence | Supply an authorized copy |
| 006 | `ser-img-006-residence-interior.png` | Owner-supplied OpenAI / ChatGPT illustration of the residence interior | Supply an authorized copy |
| 007-R1 | `ser-img-007-beyond-the-retreat.jpg` | Owner-supplied generated landscape inspired by Ubud. The pinned JPEG is 1024×576. | Supply an authorized copy |
| 008 | `ser-img-008-daily-ritual.jpg` | Cup of Couple, [A Cup of Coffee on a Wooden Table](https://www.pexels.com/photo/a-cup-of-coffee-on-a-wooden-table-7657874/) | Acquire the matching file from the official listing under its terms |
| 009 | `ser-img-009-material-light.jpg` | Dominic Kurniawan Suryaputra, [The shadow of a tree on a wall](https://unsplash.com/photos/the-shadow-of-a-tree-on-a-wall-wra2W92ZiCI), Sydney, Australia | Included under the Unsplash License |

Collect the eight absent files in a directory outside the export using the exact names in the table. For the generated files, obtain access from the authorized rights holder. For the coffee photograph, use Pexels’ own download link and the pinned hash to confirm you have the same version. If that version is unavailable, ask the maintainer about authorized access. The Pexels license supports use in the composed site and restricts redistribution of the standalone file. [Pexels terms](https://www.pexels.com/terms-of-service/) · [Unsplash License](https://unsplash.com/license)

Run `npm run assets:stage -- "/path/to/authorized-images"`. The staging command validates SHA-256 hashes and copies the files locally. A mismatched file requires manual resolution. The build verifies all nine hashes. Keep staged files and generated site output out of any public source export.
