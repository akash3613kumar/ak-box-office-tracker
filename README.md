# AK Box Office Tracker

A responsive starter website for tracking Indian and Hollywood box-office reports.

## Included
- Dark cinematic dashboard and movie cards
- India / Hollywood categories, search and sorting
- Admin forms to add movies and dated collection reports
- India Net, India Gross, Worldwide Gross, Domestic Gross and International Gross fields
- Source name, source URL and figure status on every report
- JSON backup export/import

## Run locally
Open `index.html` in a browser, or run a local static server:
```bash
python -m http.server 8000
```
Then visit http://localhost:8000.

## Deploy to Netlify
1. Upload this project to a new GitHub repository.
2. In Netlify choose **Add new site → Import an existing project**.
3. Select the repository.
4. Set build command to blank and publish directory to `.`.
5. Deploy.

## Important current limitation
This starter stores records in the browser's localStorage. This means records are local to that browser/device and are not shared with visitors. Before public launch, connect a database (for example Supabase) and protect the admin panel with authentication.

The project does not scrape Box Office Mojo, Sacnilk, or any other website. Do not automate collection imports unless the source explicitly permits reuse and automated access, or you have written permission / an authorized API. Figures are not fabricated; add verified reports with source attribution.

## Suggested next integration
- TMDB: use its API for movie metadata/posters, following its attribution and API terms. Keep the API token server-side in Netlify environment variables.
- Collection data: integrate only a provider with a documented free API and terms that permit your intended display and caching. A scheduled Netlify Function can then fetch it and save it to a shared database.
- Add shared database + admin authentication before inviting public users.
