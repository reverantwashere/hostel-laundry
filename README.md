# Hostel Laundry

A mobile-friendly dashboard for three hostel washing machines. Select 15, 30, or 45 minutes to start a wash. The machine becomes free or reserved when the timer expires, and the person who started the wash can end it early or, during the last five minutes of the wash, extend it by another 10 minutes.

In shared mode, anyone can view machine availability. Residents create an account with their name, email address, and a password, then sign in with their email address and password to start a wash or join a machine’s waitlist. Residents can reset a forgotten password by email from the sign-in form. The queue is first come, first served. When a wash ends, the first person in line has seven minutes to start a wash. If they miss their turn or leave the waitlist, the next person gets seven minutes. Your turn appears on the dashboard with a countdown. Where supported, you can enable browser alerts while the site is open. Signed-in residents see the name of the resident using each machine and everyone on its waitlist; visitors see only availability and queue counts. Email addresses are never shown.

## Publish with GitHub Pages

1. Create a GitHub repository and push these files to its default branch. Keep `index.html` at the repository root.
2. In **Settings → Pages**, choose **Deploy from a branch**, then select the default branch and **/ (root)**.
3. Open the URL GitHub displays once deployment finishes.

To preview locally, run `python3 -m http.server 8000` and open <http://localhost:8000>.

## Connect shared status and accounts

1. Create a Supabase project. In its SQL Editor, run [supabase/setup.sql](supabase/setup.sql). The script also upgrades the earlier demo schema if present, so run it again after pulling updates.
2. In **Authentication → Sign In / Providers**, enable Email and new signups. Residents enter the name they want shown on the dashboard; it is stored in their Supabase user metadata. In **Authentication → URL Configuration**, set the Site URL and add the site to Redirect URLs, otherwise confirmation and password-reset links won’t lead back to the dashboard. Confirm email can be left off for immediate sign-in, or turned on if residents should confirm their email address first.
3. Set the project URL and its publishable key in [config.js](config.js). A legacy anon key also works. Keep secret and service-role keys out of the website.
4. Push the config change. Test with two resident accounts in separate browsers. Start a wash with one, join the queue with the other, then end the wash early to verify the handoff. Shared status refreshes every five seconds.

With empty configuration, the site runs in demo mode. Timers are stored in the current browser and account and waitlist controls are unavailable.
