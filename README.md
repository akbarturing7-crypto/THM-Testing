# THM Procurement Hub

Run `npm ci` and `npm run dev`, then open `http://localhost:5173/thm-procurement-hub/`. On Windows PowerShell, use `npm.cmd` if needed.

The dashboard reads the linked rough Google Sheet on sign-in and refresh. The shared first tab defaults to THM when it has no Company column. KLS shows records when the source provides them. Local CSV and Excel imports stay in the current browser and are available through **Use local files**.

For private sharing, enable the Google Sheets API, create a Google OAuth web client, and authorize the app's origin. Set `VITE_GOOGLE_CLIENT_ID` in `.env.local` for local builds. Optionally set `VITE_GOOGLE_THM_TAB` and `VITE_GOOGLE_KLS_TAB` for separate tabs.

## GitHub Pages

Create an empty GitHub repository named `thm-procurement-hub`. In **Settings → Pages**, select **GitHub Actions** as the source. Push from this project directory:

```bash
git init -b main
git add .
git commit -m "Configure THM Procurement Hub for GitHub Pages"
git remote add origin https://github.com/YOUR-USERNAME/thm-procurement-hub.git
git push -u origin main
```

For an existing checkout, use its configured remote and push to `main`.

The workflow builds and publishes `dist` on each push to `main`. The app uses hash routes, such as `https://YOUR-USERNAME.github.io/thm-procurement-hub/#/invoices`.
