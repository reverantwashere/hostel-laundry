# Hostel Laundry

A mobile-friendly dashboard for four hostel washing machines. Select 15, 30, or 45 minutes to start a wash. The machine becomes free or reserved when the timer expires, and the person who started the wash can end it early.

In shared mode, anyone can view machine availability. Residents sign in with a username and password to start a wash or join a machine’s waitlist. The queue is first come, first served. When a wash ends, the first person in line has five minutes to start a wash. If they miss their turn or leave the waitlist, the next person gets five minutes. Your turn appears on the dashboard with a countdown. Where supported, you can enable browser alerts while the site is open. Queue positions are visible without sharing residents’ names or email addresses.

## Publish with GitHub Pages

1. Create a GitHub repository and push these files to its default branch. Keep `index.html` at the repository root.
2. In **Settings → Pages**, choose **Deploy from a branch**, then select the default branch and **/ (root)**.
3. Open the URL GitHub displays once deployment finishes.

To preview locally, run `python3 -m http.server 8000` and open <http://localhost:8000>.

## Connect shared status and accounts

1. Create a Supabase project. In its SQL Editor, run [supabase/setup.sql](supabase/setup.sql). The script also upgrades the earlier demo schema if present.
2. In **Authentication → Sign In / Providers**, enable Email and new signups, and turn off Confirm email. The site uses a reserved .invalid address internally for each username, so residents never enter an email address. There is no email password recovery.
3. Set the project URL and its publishable key in [config.js](config.js). A legacy anon key also works. Keep secret and service-role keys out of the website.
4. Push the config change. Test with two resident accounts in separate browsers. Start a wash with one, join the queue with the other, then end the wash early to verify the handoff. Shared status refreshes every five seconds.

With empty configuration, the site runs in demo mode. Timers are stored in the current browser and account and waitlist controls are unavailable.
