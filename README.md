# Hostel Laundry

A mobile-friendly dashboard for four hostel washing machines. Select 15, 30, or 45 minutes to mark a machine as occupied. It becomes free when the timer expires, or you can mark it free early.

## Publish with GitHub Pages

1. Create a repository on GitHub and push or upload these files to its default branch. Keep `index.html` at the repository root.
2. In **Settings → Pages**, choose **Deploy from a branch**.
3. Select the default branch and **/ (root)**, then click **Save**. GitHub displays the site URL once deployment finishes.

To preview locally, run `python3 -m http.server 8000` in this folder and open <http://localhost:8000>.

## Share machine status across devices

The default demo saves status in the current browser. For shared status on GitHub Pages:

1. Create a Supabase project. In its SQL Editor, run the contents of [supabase/setup.sql](supabase/setup.sql).
2. Enter the project URL and publishable key in [config.js](config.js). A legacy anon key also works. Never put a secret or service-role key in this file.
3. Push the updated file to GitHub. Open the published page in two browsers and start a timer in one. The other should reflect the update on its next refresh, within about five seconds.

The shared dashboard allows anyone with access to its public API to view status, start a timer on a free machine, or mark a machine free. There are no user accounts.
