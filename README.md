# Hostel Laundry

A mobile-friendly dashboard for four hostel washing machines. Select 15, 30, or 45 minutes to start a wash. The machine becomes free or reserved when the timer expires, and the person who started the wash can end it early.

In shared mode, anyone can view machine availability. Residents sign in by email to start a wash or join a machine’s waitlist. The queue is first come, first served. When a wash ends, the first person in line has priority until they start a wash or leave the waitlist. Queue positions are visible without sharing residents’ names or email addresses.

## Publish with GitHub Pages

1. Create a GitHub repository and push these files to its default branch. Keep `index.html` at the repository root.
2. In **Settings → Pages**, choose **Deploy from a branch**, then select the default branch and **/ (root)**.
3. Open the URL GitHub displays once deployment finishes.

To preview locally, run `python3 -m http.server 8000` and open <http://localhost:8000>.

## Connect shared status and accounts

1. Create a Supabase project. In its SQL Editor, run [supabase/setup.sql](supabase/setup.sql). The script also upgrades the earlier demo schema if present.
2. In **Authentication → URL Configuration**, set the Site URL to the published GitHub Pages URL with its trailing slash and add the same URL to Redirect URLs.
3. Enable Email as an authentication provider and allow new signups. Configure a custom SMTP sender for resident sign-in emails. Supabase’s built-in sender only sends to authorized project team addresses.
4. Set the project URL and its publishable key in [config.js](config.js). A legacy anon key also works. Keep secret and service-role keys out of the website.
5. Push the config change. Test with two resident accounts in separate browsers. Start a wash with one, join the queue with the other, then end the wash early to verify the handoff. Shared status refreshes every five seconds.

With empty configuration, the site runs in demo mode. Timers are stored in the current browser and account and waitlist controls are unavailable.
