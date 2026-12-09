# AzamanChat - handoff notes (read this first)

## What this is
Website + PWA chat/call/live app. Static files on Cloudflare (Pages-style `_worker.js`), Supabase backend (auth, DB, realtime).
Single-page app: everything is in `index.html` (one big <script>, later sections override earlier functions by re-assigning them).
Worker routes (`_worker.js`): /turn, /push, /notifications, /paystack, /live/start, /live/end. The whole worker is wrapped so it never shows Cloudflare error 1101.

## RULES FROM THE OWNER
- DO NOT touch Google AdSense: the adsbygoogle script and `google-adsense-account` meta in index.html, `ads.txt`, `robots.txt`, `sitemap.xml`. The AdSense review is still pending. Verified unchanged in every build.
- Admin panel was removed on purpose (owner will build it later). The small Admin card in Settings (Phone checks / Users / Reports) was left.
- Owner writes in simple English / Nigerian Pidgin. Keep answers short (phone screen).

## Work done (newest code is at the END of the script in index.html)
- v31 Scale live: host publishes once to Cloudflare Stream (WHIP), viewers watch via WHEP (1000+). Falls back to old peer-to-peer live (max 6) when Cloudflare is not configured. Viewer count/stats come from Supabase RPCs (22_live_scale.sql).
- v32 Request to join: viewer taps "Request", host taps Accept, then viewer taps "Accept and go live". Host + guest shown in one picture (host top, guest bottom). One guest at a time.
- v33 Pink "End live" box (replaces browser confirm) + pink Accept banner on host screen.
- v34 Live shows at once on host profile ("LIVE now" card + Join), Join banner for friends, Live strip updates instantly (Supabase broadcast channel `live-board`).
- v35 Reliability: TURN prefetch, wake lock, adaptive quality for calls and live, callee-side reconnect, auto re-publish for host, viewer freeze detection.
- v38 Followers: followers (not only friends) get the "is live" Join banner, and the host profile LIVE card shows "You follow ...". Uses your own private following list (`follow_list`, kind `following`), refreshed every 5 min and when you follow/unfollow.
- v39 (live/calls NOT touched): (a) DM chat now loads the NEWEST 300 messages with retry (before it loaded the oldest 200, so long chats lost new messages); (b) a message or voice note that fails to send stays on screen with a pink "Send again" bar, voice recording is kept; (c) status Like: big heart, count for everyone, owner taps "See who"; (d) status can be a video up to 60s / 50MB, original quality, plays with sound in the viewer (video is saved in `image_url`, no new column). Run `23_status_likes.sql` once in Supabase.
- v40 Calls + presence (only new code at the end of index.html): every call has an id; hang-up is sent 3x; a late/duplicate offer never rings again; End pressed while the mic is still opening no longer starts a ghost call; a stranger's or old hang-up cannot end your call; an unanswered ring stops by itself after 45s; ring tone audio is unlocked. Online/presence + the incoming-call channel are re-checked every 15s and on network change, tab return and focus, so mobile data shows online and a call arrives at once.
- Worker hardened (try/catch around everything). Service worker + manifest fixed for ERR_FAILED on /index.html (start_url now "./", cache `azc3`).

## Setup the owner must do
1. Supabase SQL editor: run 22_live_scale.sql (also 19/20 if not yet run).
2. Cloudflare variables: TURN_KEY_ID, TURN_API_TOKEN (calls on mobile data), CF_ACCOUNT_ID, CF_STREAM_TOKEN (1000+ live; needs a Stream plan), VAPID_PRIVATE (push), PAYSTACK_SECRET + SB_SERVICE (coins). Never put secrets in index.html.
3. Supabase Pro + raised Realtime connection limit is needed for 1000+ people in one live chat.

## NOT TESTED (no real devices were available)
All live/call changes were only syntax-checked and mock-tested. Test with 2-3 phones: go live, join, request/accept, end live, weak network, call on mobile data.

## Ideas for next steps
- Contact page (AdSense reviewers like it) + add to sitemap/footer.
- AdMob for the mobile app (AdSense is website only).
- Admin panel (owner will request).

## v42 (additions only, at the END of index.html, marked "v54 (new)")
- Edit + crop a photo before sending (private chat + groups, camera and gallery): crop (free/1:1/4:5/3:4/16:9/original), rotate, filters, brightness/contrast, "Send original". GIFs still send as before.
- In-app alert banner when a push arrives while the app is open: new follower, someone is live, new message (tap to open).
- Live: sound watchdog so host and guests keep hearing each other (resumes paused audio, "Tap to hear" button if the phone blocks it).
- NOT TESTED on real phones. AdSense files and tags unchanged.

## v43 (additions only, at the END of index.html, marked "v55 (new)")
- Video in chat (private + groups): attach menu now has Video and Record video. Editor: trim (start/end, max 60s), crop (Original/1:1/4:5/9:16/16:9), zoom + drag. "Send original" sends the file untouched (max 50MB). Edited video is re-encoded on the phone (mp4 when the phone allows, else webm). Videos now play inside the chat bubble.
- Push text says "Video" / "Voice message" / "Photo" (2 words changed in the old send/gSend push lines, via azPushTxt).
- sw.js: missed call also adds 1 to the app-icon number; cache renamed azc6.
- Glossy look + instant tap feedback (CSS only, injected at the end; blur is switched off while a live screen is open).
- Online on mobile data: faster realtime re-check (6s) + shorter heartbeat (12s).
- Live guests (host + 3 guests = 4 people, request/accept) already existed (v41); live code NOT touched.
- Group videos need group_messages.media_type to accept 'video' (if the DB has a check constraint, add it).
- NOT TESTED on real phones. Tested in desktop Chromium: trim + crop + zoom + audio + send-original.

## v44 (additions only, at the END of index.html: "v56 (new)")
- Live guests: guest phone re-attaches + plays the host picture/sound if the phone dropped it when the camera opened, and reconnects to the host if the picture freezes 6s (max 3 tries). Host phone keeps the sound mixer running (falls back to plain mic if it cannot start) and re-applies the host/guest mix every 2s so reconnected guests keep correct sound + picture.
- Tested in desktop Chromium with fake cameras: host + 3 guests (4 people) all connected; every guest sees and hears the host; broken guest video + suspended host mixer both recovered by themselves.
- IMPORTANT: calls/live across different phone networks need TURN (worker route /turn, vars TURN_KEY_ID + TURN_API_TOKEN) and push needs /push (VAPID_PRIVATE). These routes live in _worker.js and ONLY run on Cloudflare Pages (or the single-file worker.js). A plain "static files" Workers upload does NOT run _worker.js.

## v51 (notifications)
- NEW 25_push.sql: creates az_push_subs + push_save / push_targets / push_drop. RUN IT in Supabase (those functions were not in any earlier SQL file).
- sw.js: real missed-call alert (+1 on icon), call ring repeats every 6s for ~42s, call no longer double-counts the icon number.
- Settings > Notifications > Test explains the exact failure (server missing, VAPID key mismatch, no saved subscription).

## v63 (lists from icons)
- Me tab: "My posts and videos" card removed. On MY posts: tap the 👁 number = who viewed, tap the ♥ number = who liked (tap the heart itself still likes), 💬 opens the comments. The old "Who viewed / Who liked" buttons under the post are gone. Live: tap the ❤ number = who liked, tap the new 💬 number = all comments (live likes now carry the sender id; names show from now on). Needs 24_post_viewers.sql.

## v55 (owner site is on *.workers.dev)
- A *.workers.dev address usually means a plain Workers/static upload: _worker.js does NOT run, so /push, /turn, /notifications never work. Use Cloudflare PAGES (Direct Upload of this folder) and add the variables there.
- New route /ping shows what the server has (worker, vapid, turn, stream, d1, paystack). Settings > Notifications shows the result. Me tab shows the app version (v60 label).
- sw.js is network-first for pages now (cache azc8), so a new upload shows on the next open.

## v70 (this session)
- Live: host camera now asks for 1080x1920 (falls back by itself), live bitrate 3.5 Mbps (was 2.5), automatic quality still lowers it on weak internet.
- New filters in Effects / camera / calls: HD Pop, Beauty, Sharp, Rose. Filter picture is capped at 720x1280 so it stays smooth.
- 🔄 Flip camera button in the host live top row.
- Requests list: 🔇 Mute / 🔊 Unmute a guest next to Remove. (Request to join, host Accept, guest Accept, host + 3 guests were already there since v41.)
- Admin notification taps now open the app home (sw.js).
- Not tested on real phones.

## v71
- Ghost lives fixed: host phone sends a "still live" signal every 20 s (lives.last_seen). Lives silent for 2.5 min are hidden for everyone and removed (live_sweep). Run SQL file 27_live_heartbeat.sql once.

## v72
- Live top row fits the screen: End/Close button always visible.

## v75 (lite live for small phones)
- Numbers only changed in old code: host camera 1080x1920@30 -> 720x1280@24 (start + flip camera); live bitrate 3.5 Mbps -> 1.8 Mbps @24; guest camera 720x1280@30 -> 480x640@20, guest bitrate 2 Mbps -> 0.7 Mbps.
- Added at END of index.html (v73/v74/v75 blocks): host on top + guests below picture (540x960 on phones with under 6 GB memory, else 720x1280, 24 fps, bitrate capped 0.9 Mbps), guest small self-view removed, guest auto-reconnect, blur/glass effects off on low-memory phones.
- NOT TESTED on real phones.

## v76 (talk to each other)
- Host voice no longer depends on the Web Audio mixer: 1 guest = host mic sent directly; 2-3 guests = mixer only while running, else direct mic. Viewers (Cloudflare stream) get the same safe choice. Mixer is woken on every tap. End of index.html, block "v76 (new)". NOT TESTED on real phones.

## v77 (host microphone repair)
- Tested on desktop Chromium with fake devices (host + 2 guests + 1 viewer, all voice paths OK). Added at END of index.html ("v77 (new)"): before Go live the host mic is checked (re-opened if missing); every 2 s it is checked and repaired if stopped or silent (put back into every call, the mixer and the stream); host screen shows a "Mic on / Mic off - tap" badge. NOT tested on real phones.

## v78 (fast live)
- Measured with a desktop test (host + guests + viewers, fake devices). Host phone was ~95% busy just redrawing the mixed picture (host camera draw alone ~47 ms/frame). Now: host camera 1080x1920 -> 540x960 (numbers in lvstart / flip camera), mixed picture only redraws tiles whose video really got a new frame, 20 fps, viewer bitrate 0.75 Mbps / guest 1 Mbps. Result in test: host busy 95% -> 6% (2 guests + 2 viewers), 34% with 3 guests + 3 viewers; viewers got 18 fps (was 16), voices still all OK. Version label now v78. NOT tested on real phones.

## v79 (public likes + comments, voice note comments)
- End of index.html, block "v79 (new)": comment names are public and open the profile; heart number + "See who liked" line open the who-liked list on EVERY post (was my posts only); mic button next to Send, and long-press (half a second) on Send or the mic opens the option "Record a voice note" (record up to 60 s, preview, send). A voice comment is saved as a normal comment with body [[vn:https://...]] (no new column/table) and shown with the same player as chat voice notes.
- Optional SQL 28_public_likes_comments.sql: run only if other people cannot see the names/counts.
- Tested on desktop Chromium (fake mic). NOT tested on real phones.

## v83 (additions only, at the END of index.html: "v83 (new)")
- Live card / "LIVE now" / join banner no longer stays after the host ends: every 12s (and on tab return, focus, network back) the app checks the `lives` table for the hosts it thinks are live and removes any that are gone or silent for 2.5 min. Host also sends the "off" signal twice and re-deletes the live row after End.
- Live no longer overloads the host phone with 2-3 guests + viewers: every picture the host sends gets smaller / lower frame rate / lower bitrate as more people are connected (checked every 2s). More people = a little less sharp, but no lag or crash.
- Version label now v83. AdSense files and tags unchanged. NOT tested on real phones (mock-tested + syntax-checked only).

## v84 (additions only, at the END of index.html: "v84 (new)")
- Live: tap the screen once (empty area) => bar with "Record" / "Cancel". While recording the tap shows "Stop recording" / "Cancel". Works for the host and for guests/viewers. Red "REC" timer shows while recording; after Stop a "Save" box opens.
- Host: uses the old recorder (so the recording also appears in the end-of-live summary with Post / Save). Guests/viewers: records the picture + sound they are watching (Save only).
- Recording adds load on the phone (low-memory phones: 640px, 20 fps). NOT tested on real phones (mock-tested + syntax-checked only). AdSense files and tags unchanged.

## v86 (fix attempt, 1 code change)
- getIce() (index.html, line ~285): when /turn is not available (site is a static Worker, not Pages), a free public backup relay (openrelay.metered.ca) is added to the STUN list so host and guest video can connect across different phone networks. It is a free shared service: can be slow or change. The real fix is Cloudflare PAGES + TURN_KEY_ID + TURN_API_TOKEN.
- NEW 29_live_followers_read.sql: lets every logged-in user read the `lives` table (needed for followers to Join / Watch). Run once in Supabase.
- Still needed for 1000+ viewers: Cloudflare Pages (so _worker.js runs) + CF_ACCOUNT_ID + CF_STREAM_TOKEN. AdSense files untouched. NOT tested on real phones.

## v87
- index.html fv(): the Add button on "People you may know" is now Follow / Following (uses the existing V5.fo + follow_set). After a follow, loadSugg() runs so people linked to who you follow show up at once. Friend requests are still possible from search results and profiles. Block appended at the end of the last script. Label now v87.
- sw.js: push wording. Message = "<name> sent you a message" (several = "N new messages from <name>"). Missed call = "Missed voice/video call from <name>". Only the phone notification text changed; the in-app Alerts tab text is unchanged.
- Not tested on real phones. Push needs the site on Cloudflare Pages with VAPID keys (see /ping).

## v88 (replaces v87 notification change)
- sw.js is back to the v86 version: PHONE notifications are NOT changed (v87 had changed their wording by mistake).
- Settings > Profile: round + on the photo (opens the same photo picker) and a "+ Background photo" button (saves at once). Needs 30_profile_background.sql (profiles.cover_url). The background shows on the Me tab and on profiles (not on locked profiles).
- Alerts (Messages & calls list, in the app): "<name> sent you a message"; calls show "Missed voice/video call from <name>" or "<name> called you" when answered (matched with call_logs). The bell Alerts list text was already "<name> sent you a message".
- Follow button on People you may know from v87 stays.

## v89
- Alerts (bell tab): "<name> likes your photo / video / post". Needs 31_like_alerts.sql (notifications.media + post_id, allows type 'like', trigger on post_likes insert; one alert per person per post; never blocks a like). index.html: only the nv() line that prints the alert text. Phone push notifications unchanged (likes do not send a phone push).

## v92 (replaces v90 and v91, built from v89)
- Live: ONLY the host and the guest who joined see two small number chips under the top bar: "👑 You (host) · N followers" and, while a guest is on, "🎤 Name (guest) · M followers". Numbers only: no + button, nothing for normal viewers. The "who is watching" list/count (top bar) is unchanged. Counts come from the existing follow_counts RPC (refresh ~15 s). Host sends the guest id inside the existing 'guest' and 'stat' live messages (window.LVGATE). No new SQL. Not tested on real phones.

## v93
- Live: the follower-number chips (host, and guest) are now shown to EVERYONE in the live, not only host and guest. The guest chip appears only after the host accepts a request (the host sends the guest id when it accepts); someone who only asked to join sees no guest chip. Numbers only, no + button. Change: one condition in lv92paint(). No new SQL.

## v94 (TikTok-style live follow)
- Live chips (host, and guest after the host accepts) now have a round + Follow for everyone except yourself (becomes ✓). Tapping uses the existing V5.fo (follow_set) and broadcasts {t:'fol'} on the live channel so everyone sees "James followed the host/guest" in the live chat and the follower number goes up. Request/accept flow unchanged. No new SQL. Not tested on real phones.

## v95 (live look like TikTok)
- Live: top-left host pill = photo, name, ❤ likes · N followers, and a white "+ Follow" button for everyone except the host (becomes "✓ Following"). When the host has accepted a guest, a small label sits just under the middle line of the split screen: 🎤 name · N followers with a round + (no + on your own label). "James followed the host/guest" lines in the live chat stay. The host and guest are still ONE mixed split-screen picture (not separate tiles like a TikTok multi-guest grid). No new SQL. Not tested on real phones.

## v96 (host screen like TikTok)
- Host, while live: old top bar hidden; new top-left pill = photo, name, ❤ likes + white 🧡 N followers; top-right 👤 N viewers (tap = list) and a power button (end live); under it "⚡ Auto-accept: On/Off" (accepts the next join request by itself while there is room: host + 3 guests). Bottom: round buttons 👥 guests/requests (red number = waiting requests) on the left; 🔄 flip, ✨ effects, 🔗 share on the right. The chat is lifted above them.
- Viewers: now receive ALL guests (L.gids), so every accepted guest gets a label with followers and a + (stacked near the middle of the screen). Host sends gids inside the existing 'guest'/'stat' messages via window.LVGATE.
- NOT built: "Invite friends" list inside the guests sheet, the pre-live screen redesign, Popular LIVE / Add now chips. No new SQL. Not tested on real phones.

## v114 (show/hide password + phone OR Gmail sign-up) - on top of v113
- index.html: end-of-file block adds a "Show / Hide" button to every input[type=password] (login, join, new password, delete account) with a MutationObserver, so future password boxes get it too.
- doAuth (sign-up): phone number OR email is enough (not both). Gmail only = normal sign-up, no phone saved. Phone only = hidden email p<digits>@phone.azamanchat.name.ng so Supabase auth works; login by phone still uses phone_login_email. Phone-only needs Supabase Confirm email OFF (if ON the app shows a clear message). Phone-only users cannot use Forgot password (no real email).
- Password reset emails now go through Brevo SMTP in Supabase (sender no-reply@azamanchat.name.ng). Nothing in the site files needed for that.
- Not tested against the real Supabase. Test: join with Gmail only, join with phone only, log in with each, show/hide on all password boxes.

## v115 (12-hour resume + fewer Cloudflare requests)
- index.html (end block "v115"): the open tab and private chat are saved (localStorage azc_view, with azc_last = last time the app was used). Reopen within 12 h = same tab/chat (not the start page). Away 12 h or more = start page (home); if the app was only hidden for 12 h+, it reloads once to start fresh and get the newest version. ?call= / ?chat= / ?join= links still win.
- sw.js: cache name azc8 -> azc9 (old copy removed on first run). Pages/icons/json ("/" and *.html/png/json) are served from the saved copy with NO network request while the copy is under 12 h old; after that the next open fetches a fresh copy. So a new deploy reaches people within 12 h (or sooner after 12 h away). Static files only; Supabase and the worker routes are not cached.
- Cloudflare note: the worker uses env.DB (D1), not KV. The app also asks /notifications (ncLoad) 4 s after opening, every 60 s, and every time the app comes to front; not changed in v115.

## v116 (Meeting translator)
- Where: Chats tab > "Meeting translator" button (top). Full-screen panel in the end-of-file block "v116" of index.html.
- How it works: the phone listens with Chrome's built-in speech recognition (free) in the language you pick; each sentence goes to POST /translate (worker) which uses Cloudflare Workers AI model @cf/meta/m2m100-1.2b. You can also type/paste text. "Make meeting report" translates the lines to English if needed, then POST /meeting-report (worker) writes Summary / Key points / Decisions / Action items / Open questions with @cf/meta/llama-3.1-8b-instruct. The report is editable, can be translated to another language, copied, shared, or sent to a group (group_messages) or a person (messages) with push.
- MUST DO in Cloudflare: Pages project > Settings > Bindings > Add > Workers AI > variable name AI (then redeploy). /ping shows ai:true when it is on. Without it the panel shows "The translator is not switched on yet".
- Limits: each person can translate 30,000 characters per day (TR_DAILY in _worker.js, stored in D1 table tr_use that the worker creates by itself). Workers AI has a free daily allowance, then it is paid.
- Languages: 29 (English, French, Spanish, Portuguese, German, Italian, Arabic, Chinese, Hindi, Urdu, Bengali, Swahili, Hausa, Yoruba, Igbo, Zulu, Xhosa, Amharic, Afrikaans, Somali, Russian, Turkish, Japanese, Korean, Indonesian, Dutch, Polish, Vietnamese, Thai). Naija Pidgin is not supported by the translation model. Listening depends on the phone's Chrome: some languages may not be available for listening, but typed text still translates.
- The microphone hears the person talking near the phone. During a call on the same phone the mic may be busy; use speaker mode or another phone.
- sw.js cache name azc9 -> azc10 so everyone gets this version on the next open.

## v117 (Find friends)
- Run 35_find_friends.sql once in Supabase. It adds find_people(text) (search by @username or name, max 30, blocked people hidden) and find_by_phones(text[]) (which phone numbers belong to members, max 500 per call, blocked people hidden, nothing stored).
- Friends tab: new button "Find friends from my contacts" (end-of-file block "v117" in index.html). Android Chrome opens the phone's contact picker (navigator.contacts.select); other browsers show a paste-numbers box. Numbers are cleaned to digits with country code (0803... becomes 234803... using the person's own country from DIALS). Each match shows name, @username, "in your contacts as ..." and an Add / Message button (uses the app's own data-add / data-chat handlers). "Invite the others" uses the normal invite button.
- The existing search box (name or @username) now also asks the database (find_people) after 350 ms, so people who are not loaded yet are found. If SQL 35 is not run it quietly behaves as before.
- Phone-only members are found by phone; Gmail-only members have no phone, so they are found by @username or name.
- Privacy note: anyone who has your number can find you by it (like WhatsApp). A "let people find me by my number" switch can be added later.
- sw.js cache azc10 -> azc11.

## v118 (AzamanChat AI, call fixes, contact suggestions)
- AzamanChat AI: pinned row at the top of the Chats tab opens a full-screen assistant chat (end block "v118 AzamanChat AI"). Worker route POST /ai-chat uses Workers AI @cf/meta/llama-3.1-8b-instruct with the AI_SYS prompt (it says it is AzamanChat AI, not Meta AI). Limit AI_DAILY=40000 characters per person per day (D1 table tr_use, key 'ai:<user>'). History stays on the phone (localStorage azai_h_<user>, last 40). Needs the Cloudflare Pages Workers AI binding named AI (same as the Meeting translator).
- Calls (1:1 overlay #ov): (1) getIce is replaced to MERGE the Supabase az /turn list, the Pages worker /turn list and the built-in metered relay, so calls can connect on mobile data; (2) remote audio is also played through a hidden <audio id=raud> and the video element is muted once it plays; (3) every 2.5 s the call checks real audio bytes in/out and shows a small status line (#cstat: Connected - direct / via relay - no sound yet) and a "Can't hear? Tap here" button (#cfix) that replays the sound and restarts ICE; (4) screen wake lock during calls; (5) the small self-view picture (#lv) is hidden and the swap mode is removed, so the other person is full screen; the camera flip button (#fl) stays. The filter/effects screen (#ov.own) still shows the camera full screen.
- Honest note: /turn, /push, /ping, /paystack, /live/* are sent to the Supabase Edge Function az (v65 wrapper). If Supabase is over its quota those stop working (calls, push). The call code now also tries the Pages worker /turn.
- Friend suggestions: run 36_contact_suggestions.sql. In "Find friends from contacts" a person can turn on "Tell me when my contacts join" (saves SHA-256 hashes of the numbers, never names/numbers; can delete them). On app open (after 5 s): (a) a new member (account under 7 days old, once) calls contact_owners() and pushes "<name> is now on AzamanChat..." to the people who saved their number (kind msg, so it works with the az edge function too); (b) opted-in people see a pop-up "Friend suggestion from your contacts" with an Add button for members from their saved contacts who are not friends yet.
- sw.js cache azc11 -> azc12.

## v119
- Worker: /ai-chat and /meeting-report use aiRun(), which tries AI_MODELS in order (llama-3.1-8b-instruct, llama-3.1-8b-instruct-fast, llama-3.2-3b-instruct, mistral-7b-instruct-v0.1) and understands both {response} and OpenAI-style {choices} replies. When every model fails the JSON has detail with the real Workers AI error text; the AI chat and the translator show it in brackets (remove the detail text later if you do not want people to see it). /translate also returns detail.
- sw.js cache azc12 -> azc13.

## v120
- AzamanChat AI chat: messages that start with the warning sign (errors) are shown but no longer sent to the server as history, so an earlier failure cannot confuse the next answer. sw.js cache azc13 -> azc14.

## v121 (AzamanChat AI pictures)
- AI chat now has 3 buttons: Image, Poster / banner, Change my photo (also opened by typing things like "make a poster for ..."). Worker routes: POST /ai-image (flux-1-schnell, fallback SDXL lightning / SDXL base), POST /ai-poster-text (llama writes headline, subline, cta and a background description as JSON), POST /ai-edit (stable-diffusion-v1-5-img2img restyle only). Limit IMG_DAILY=12 pictures per person per day (D1 table tr_use key 'img:<user>'); poster text counts in the AI_DAILY limit. AI_BAD blocks sexual/gore/terror prompts.
- The poster words are drawn on a canvas in the phone (compose()), so spelling is always exactly what the person typed. Sizes: poster 1080x1350, square 1080x1080, banner 1600x900, story 1080x1920. Download / Share buttons under each picture. Pictures are not saved in localStorage (only a note), so they disappear when the chat is cleared or reopened: tell people to Download.
- Honest limits: img2img only repaints in a style (it cannot remove objects or change words). Picture models are the free Workers AI ones; quality is good for backgrounds and simple scenes, weaker for faces and hands. If a model is unavailable the error text appears in brackets.
- sw.js cache azc14 -> azc15.

- v122 Sounds: new files pop.mp3 and marimba-ring.mp3 (put in the same folder as index.html; replace them with any sound you like, same names). New block at the end of index.html: message pop (any page, 100ms vibrate), call ring loop (1s ring, 0.5s pause, vibrate 500 on/off, stops on answer/decline), Me tab > Sound and data > Sounds page (Message sound, Call sound, Volume, test buttons). Old ding/ring calls now use the new sounds; the old one-shot ring vibrate in ring() was removed. AdSense files and tags unchanged. Sounds were generated here (no internet): swap with mixkit/pixabay files if you prefer.

## v123
- AI said it cannot make posters/banners/edit pictures. Fix: _worker.js AI_SYS now says it CAN; index.html intent() understands more words and, if the chat model still says it cannot, the picture form opens instead (end of ask()). sw.js is NOT changed (v115 12-hour saved copy kept to save Cloudflare). After deploying, an old phone may show the old version for up to 12 hours: clear the site data once to see it at once.

## v124
- AzamanChat AI screen restyled like the ChatGPT screenshot: empty chat shows rows Create an image / Poster / banner / Change my photo / Write or edit at the bottom; once chatting, the 3 picture buttons show above a round message box (mic + send arrow). Only the AI screen in index.html changed.
- MUST DEPLOY: index.html, _worker.js (+ pop.mp3, marimba-ring.mp3); keep Workers AI binding AI. AdSense files unchanged.

## v125
- AI chat generates in one step: typed request (or the Create an image / Poster rows, which now fill the message box) -> autoGen(): image = /ai-image; poster = /ai-poster-text + /ai-image background + compose() canvas (exact words). Follow-ups restyle() reuse the same background: make it a banner/square/story/light/gold. Change my photo still opens the photo form. Limit still IMG_DAILY=12/day. Honest limit: free Cloudflare models (flux-1-schnell) make backgrounds, not full ChatGPT-style designed ads with phones/icon panels. Pictures vanish when chat is cleared (Download them). Deploy index.html + _worker.js (+ mp3 files); AdSense files unchanged.

## v126
- Removed picture edit ("Change my photo") from the AI chat: buttons/rows, typed-edit detection and the /ai-edit worker route. Image and poster creation unchanged. AI_SYS now says it cannot edit existing photos. (The photo form code for kind edit is still inside sheet() but nothing opens it.) Deploy index.html + _worker.js (+ mp3 files); AdSense files unchanged.

## v127
- AI chat message box is now an auto-growing textarea (max 160px, then scrolls). On phones Enter = new line and the round arrow sends; on a computer Enter sends, Shift+Enter = new line. Only the AI screen in index.html changed. Deploy index.html + _worker.js (+ mp3 files); AdSense files unchanged.

## v128
- AI chat bottom: emoji icons (🎨 🖼 📝 🎤) replaced by thin line icons (image, poster, pencil, mic) in the rows and message box; the two strip buttons are text only. If the person wants NO icons at all, remove the <span> icons in the rows. Only the AI screen in index.html changed. Deploy index.html + _worker.js (+ mp3 files); AdSense files unchanged.

## v129
- Removed the whole button strip (Image / Poster / banner) above the AI message box. Pictures and posters are asked for by typing, or from the rows on the empty chat screen. Only the AI screen in index.html changed. Deploy the whole folder: index.html + _worker.js + mp3 files; check /version.txt shows v129. AdSense files unchanged.

## v130 (checked v129; video added; update problem fixed)
- WHY NEW VERSIONS DID NOT SHOW: since v115 the service worker serves the saved page for 12 hours and sw.js was never changed again (cache azc15), so after a deploy phones kept the OLD index.html for up to 12 hours (this is why the AI still said it cannot make posters). Fixed: sw.js cache azc15 -> azc17 (old copies are deleted on activate) AND a self-update check (end block "v130" in index.html): at most once an hour the app reads /version.txt; if it is newer than RUN it deletes the saved copies and reloads once. RULE for every release: version.txt must start "AzamanChat v<number> -", set RUN in that block to the same number, and bump the sw.js cache name.
- Removed dead code from the AI screen: the old pop-up form (sheet/runSheet/addImage), the photo-edit (Change my photo) code that still called the removed /ai-edit route, the style list and unused variables. Typing / the rows are the only way now (autoGen / restyle unchanged).
- Fixed AI_SYS (worker): it said both "you CAN restyle photos" and "you cannot edit photos". Now: it can make new pictures, posters, banners, flyers and short videos; it cannot edit existing photos or videos.
- NEW video: new row "Create a video" (and typing e.g. "make a video for my shop"). /ai-poster-text accepts scenes:3 and returns 3 background descriptions; the phone makes 3 pictures with /ai-image (3 of the 12 daily pictures), draws a 12-second vertical 720x1280 video on a canvas (zoom, cross-fade, headline / small text / contact fading in) and records it with MediaRecorder (mp4 if the phone supports it, else webm). Keep the screen open for about 12 seconds. No sound. Not saved in the chat history (Download / Share under the video).
- The Me tab version label now shows the real version (it was stuck on v113).
- Kept as it was: Sounds (pop.mp3, marimba-ring.mp3), calls, contact suggestions, meeting translator, find friends, 12-hour resume.


## v131 (new member alerts, last seen)

- Run 37_new_member_alerts.sql in Supabase. New end-of-file block "v131" in index.html (nothing else changed except RUN=131 in the v130 block and version.txt).
- A NEW member (account under 7 days old, once) calls new_member_audience() and sends a push "just joined AzamanChat" to up to 200 people who have push on (blocked people and people already told through contacts are skipped). Everybody gets an in-app pop-up with Add for members who joined in the last 3 days (new_members_recent()).
- Chat header: lastTxt() is shorter ("today 2:46 PM") and #tyl wraps instead of "...".
- Icon number: already in v130 (setAppBadge + sw.js). Android Chrome apps usually show only a dot; a real number needs the native Android app.


## v132
- Backend moved to a NEW Supabase project (URL + publishable key changed in index.html, sw.js, _worker.js) because the old org used all its free bandwidth. The new project must have the full database (tables, functions, policies, buckets) before this is deployed.
- Photos: compressed from 150 KB up (max 1280 px, quality .72); Low data mode (800 px) is ON by default and can be switched off in settings. Chat videos use preload=none.
- The v65 redirect of /turn /push /ping /paystack /live to the Supabase Edge Function az is switched off (that function is not in the new project); those routes use the Cloudflare Pages worker (_worker.js) and its variables.
- sw.js cache name azc18. Sounds were already small (pop.mp3 4.6 KB, marimba-ring.mp3 8.6 KB), unchanged. Not tested on real phones.

- admin-panel.html is the admin page (new Supabase project). It lives on the same site, so it reuses the logged-in app session (no typing). Only emails in public.admin_emails can use it; the database checks is_admin() on every call. The "send notice" buttons need the Edge Function az, which is not on the new project yet.

- v132: /admin/notify is now a route in _worker.js (checks is_admin with the caller token, saves one az_notices row per user using SB_SERVICE, then sends phone alerts to az_push_subs, up to 40 devices per call). Replaces the old Supabase Edge Function az/admin/notify. admin-panel.html calls /admin/notify on the same site.


## v133
- Android app alerts: new table az_fcm_tokens and functions fcm_save / fcm_targets / fcm_drop (38_native_push.sql, run once in Supabase).
- index.html ends with a small script that, only inside the Capacitor Android app, asks for notification permission and saves the Firebase token with fcm_save.
- _worker.js: fcmAccess/fcmSend send alerts through Firebase Cloud Messaging when the Cloudflare secret FCM_SERVICE_ACCOUNT (the Firebase service account JSON) is set. /push sends to web push AND app tokens. /admin/notify shares a budget of 36 sends between web push and app alerts.
- sw.js cache azc19.


## v134
- /admin/notify: SB_SERVICE is cleaned (spaces, line breaks, quotes) and the whole route is in try/catch so errors come back as JSON. admin-panel.html shows the real reason instead of 'Network error'. sw.js cache azc20.


## v135
- /push no longer needs VAPID_PRIVATE when FCM_SERVICE_ACCOUNT is set (Android alerts work alone). Web push still needs VAPID_PRIVATE.
- IMPORTANT (found 1 Dec 2026): before the move, /turn /push /ping /paystack /live/* ran in the Supabase Edge Function az (v65 wrapper) with ITS OWN secrets (VAPID, TURN, Paystack, Cloudflare Stream). In the new setup they run in _worker.js, so Cloudflare Pages needs: VAPID_PRIVATE (web push), TURN_KEY_ID + TURN_API_TOKEN (calls on mobile data), PAYSTACK_SECRET (coins), CF_ACCOUNT_ID + CF_STREAM_TOKEN (1000+ live), FCM_SERVICE_ACCOUNT (Android alerts), SB_SERVICE, and the D1 binding DB if notification history is wanted. Only SB_SERVICE and the AI binding were set on 1 Dec 2026.


## v136
- Password reset: the link hash is saved in window.__azH in <head> before supabase-js clears it; the new-password screen opens if it had type=recovery; a clear message shows for otp_expired / access_denied. Supabase must have Site URL https://azamanchat.name.ng and the redirect URL https://azamanchat.name.ng/** (Authentication, URL Configuration). sw.js cache azc22.


## v137
- admin-panel.html: Market tab (stats, filter, hide/show, ban seller, delete) and Live tab (running lives with viewers, end live, ban from live, recent lives). Needs 39_admin_market_live.sql (fixes admin_listings which used a non-existing column user_id, adds admin_listing_set, admin_market_stats, admin_live_history, and makes hidden items invisible to other users). sw.js cache azc23.


## v138
- Diagnostic: GET /admin/notify returns {ok:true,version:138} so the worker route can be checked from the address bar. admin-panel.html shows the first 160 characters of a non-JSON reply (for the 502 seen on 2 Dec 2026). sw.js cache azc24.


## v139
- Admin Notify: the page calls the database function admin_notify (40_admin_notify.sql) to save notices, then calls the worker /admin/notify with push_only:true for phone alerts (best effort). Reason: Cloudflare returned error 502 for POST /admin/notify on 2 Dec 2026. sw.js cache azc25.


## v140
- Web push key replaced. Before: the app (index.html) and the worker (_worker.js) had two different VAPID public keys, and the matching private key lived in the old Supabase Edge Function az (not recoverable). Now both use the same new public key; the private key (base64url d value) is the Cloudflare secret VAPID_PRIVATE. Old subscriptions re-subscribe automatically (the app compares applicationServerKey). sw.js cache azc26.

- FIX (2 Dec 2026): sw.js was accidentally emptied in v134-v140 by a bad edit command. Restored from v133 with cache name azc27. Always read the old file BEFORE opening it for writing.


## v141
- Owner asked: remove the admin panel inside the user account. Removed the Settings 'Admin' card (Phone checks / Users / Reports) and the 'Review reports (admin)' button in the blocked-accounts area. admin-panel.html (separate page) and the post '⚠️ Label' button for admins are untouched. Nothing else changed.


## v142
- Owner asked: remove admin tools for users. Removed admin-panel.html and the post '⚠️ Label' button. Nothing else changed. Signup already accepts phone OR Gmail (v13x code); phone-only needs Supabase 'Confirm email' OFF and the DB functions phone_taken + phone_login_email.


## v143
- /push test said 'Invalid EC key in JSON Web Key' (VAPID_PRIVATE wrong or not matching). Made a NEW VAPID key pair; public key changed in index.html, sw.js, _worker.js. The private key (43 characters, base64url d) must be the Cloudflare secret VAPID_PRIVATE. Old push subscriptions re-subscribe by themselves. Nothing else changed.

- sw.js cache renamed azc28 so phones drop the old saved page (the app label was stuck on 142).


## v144
- Owner asked: select / delete / archive / hide chats. Added one new script block at the end of index.html (chat manager). Select: long-press a chat or tap 'Select'. Archive and Hide are kept per phone in localStorage (azc_arch_/azc_hid_/azc_clr_ + user id); archived chats come back by themselves on a new message; hidden chats are under 'Hidden chats' at the bottom. Delete = removed for me only: local marker plus the existing hide_message RPC for the latest 300 messages. No SQL needed. sw.js cache renamed azc29.


## v145
- Owner asked: select messages in a chat to delete. Added a second script block at the end of index.html. Long-press a message, tap Select, tick more messages, tap Delete: Delete for me (RPC hide_message) or Delete for everyone (RPC unsend_message, only when all selected are the user's own). No SQL needed. sw.js cache renamed azc30.


## v146
- Owner asked: create the admin panel separate. Restored the standalone admin-panel.html (Admin v3, from v140) at /admin-panel.html. It is NOT linked from the app, has noindex,nofollow, and signs in with Supabase; every action is checked in the database by is_admin() and the admin_* functions (those functions are not in the SQL files of this zip: they must already exist in the Supabase project). index.html unchanged from v145 apart from version.


## v147
- Owner asked: all user pages like the Facebook/Messenger screenshots but in pink, one version at a time. Step 1 of 3 = Friends page. New script block at the end of index.html overrides fv(): big 84px photos, Friend requests (Confirm / Delete, mutual friends, time, See all), Requested, People you may know (Add friend / Follow / more), tabs Suggestions | Your friends, search icon. Keeps the old data-acc / data-dec / data-add / data-a=fo|id handlers. Next: v148 Chats list, v149 Me page. sw.js cache azc31.


## v148
- Owner complaint: status viewer had no like / reshare and media looked cropped. New script block at the end of index.html: CSS makes the media area shrink (min-height:0) so photos and videos fit with object-fit:contain, the bottom bar (#slk) is drawn at once with Like, Reshare (posts a copy to my own status with '↻ from NAME', not on my own statuses) and Share (system share). Needs status_likes (23_status_likes.sql) for likes. Next: v149 Chats list, v150 Me page. sw.js cache azc32.


## v149
- Owner: status skip / go back, and videos should look like WhatsApp status. The v148 status block was replaced by a new script block at the end of index.html that overrides stShow, V5.stv/stn/stp/stx. Full-screen media (object-fit:contain), progress bars and header overlaid, tap right = next, tap left (30%) = back, swipe left/right = next/previous person, swipe down = close, hold = pause (UI hides), video progress follows playback, mute button, Like / Reshare / Share bar overlaid at the bottom. Old stVid is not used any more. sw.js cache azc33.


## v150
- Owner: video call like WhatsApp. While ringing, my own camera fills the screen (already done by the v108 'own' class). After they answer (ctl() runs) the class 'live' is added: their video (#rv) is big, my camera (#lv) is a small 108x150 window bottom-right, draggable, tap swaps. Needed edits to old v118 code: removed its '#ov #lv{display:none}' rule, its '#ov.swap #rv' rule and its interval that removed the swap class ('no small picture, ever'). Name, timer, flip button and the button pill are the existing ones (unchanged). Voice calls unchanged. sw.js cache azc34.


## v151
- Owner: profile like the Facebook screenshots (pink). New script block at the end of index.html overrides profBody(): cover + back/more buttons, big photo, name + verified, friends / mutual / followers counts (tap = old list), location, 'Friends with A, B and N others', buttons (Edit profile / Friends + Message / Add friend / Confirm + Delete / Request sent + Follow), tabs All / Photos / Videos, Personal details (place, joined), Mutual friends (See all), posts. Uses the old handlers (data-add, data-acc, data-dec, data-chat, data-a pm|fo|fl|prof|pback|more). (profile part of v152).

## v152
- Profile page (v151 block) + two new things the owner asked for:
  1. Buttons inside phone alerts. Worker: /push has a new kind 'freq' (friend request; the page calls pushTo(addressee,'freq',friendshipId) after a request is sent) and adds a SIGNED token (HMAC with SB_SERVICE, exp 7 days) to freq and single-recipient 'msg' payloads. New route POST /act (no login; the token IS the permission): a=acc|dec (friendship id + addressee + status pending only) and a=rp (reply text from the person who got the message to the sender; must be friends, not blocked; stored in messages, then the sender gets a push). sw.js: freq alert has Accept / Delete; msg alert has Reply (type:'text' = typed in the alert on phones that support it, otherwise opens the chat) / Ignore. Confirmation alerts 'act-*' close themselves. If /act fails the app opens instead.
  2. Photo viewer bar (new script block): poster, date, Like / Comment / Share on photos opened from a post or the Photos tab.
- Needs: SB_SERVICE secret (already set) and VAPID_PRIVATE. Needs the new _worker.js AND the new sw.js deployed together (the whole zip). sw.js cache azc36.
- Tested: worker /push + /act in Node with a simulated phone that decrypts the alert (25 checks), sw.js push + click handlers in Node (18 checks). NOT tested on a real phone.


## v153
- Owner: swipe right to go back. New script block at the end of index.html. Touch starts in the left 45% of the screen, moves right >= 80px, mostly horizontal, < 0.9 s. It presses the screen's REAL back button: [data-back=1] (chat), [data-a=gback] (group), [data-a=pback] (profile / settings), [data-v=main] (archived / hidden chats), or the X of the chat / message selection bars. Does nothing when a pop-up (#md), the status viewer, a call, or the photo viewer is open, on inputs / videos, or inside a row that scrolls sideways. A pink arrow follows the finger. No other changes. sw.js cache azc37.


## v154
- Owner: take coin payments with Squad (GTCO) instead of Paystack. NOTE: PAYSTACK_PK in index.html was empty, so Paystack was never really on.
- Worker: POST /squad/init (logged-in user picks a pack by kobo; server calls Squad /transaction/initiate with ref 'AZ'+uid(32 hex)+'T'+time, pass_charge:false, callback https://HOST/?sq=1; returns checkout_url), POST /squad/verify (logged-in; ref must belong to the user; Squad /transaction/verify/REF must say success, NGN, amount in the pack table), POST /squad/webhook (header x-squad-encrypted-body = uppercase hex HMAC-SHA512 of the raw body with SQUAD_SECRET; only event charge_successful; still re-verifies with Squad). Coins are added by the SQL function squad_credit (file 41_squad.sql: table az_squad_payments with unique ref, then the existing credit_paid_coins) so a payment can never add coins twice.
- Secret: SQUAD_SECRET (sandbox_sk_... = test server, anything else = live server https://api-d.squadco.com). /ping now shows squad and squadMode.
- App: V5.buy now calls /squad/init and opens the checkout link; if the server says notconfigured it falls back to the old Paystack button. On return (?sq=1&reference=..) or when the app is opened/focused with a pending reference in localStorage (azc_sqref, 24 h) it calls /squad/verify and shows 'N coins added'.
- Squad dashboard: Profile > API & Webhooks > Webhook URL = https://azamanchat.name.ng/squad/webhook. Going live needs KYC (registered business) and the LIVE secret key.
- Tested: worker routes in Node with a simulated Squad (28 checks), app flow in Chromium. NOT tested with the real Squad sandbox, and SQL file 41 NOT run against a real database.
sw.js cache azc38.


## v155
- The Android app (APK from PWABuilder, a Trusted Web Activity) was uploaded by the owner: package ng.name.azamanchat.twa (NOT com.azaman.chat), versionCode 1 / versionName 1.0.0.0, minSdk 24, targetSdk 36, signed with key alias MY-KEY-A (CN=AzamanChat Admin), SHA-256 3F:A3:77:7F:6E:F1:85:B6:C3:65:1E:AF:79:74:B6:C7:8C:53:06:13:AF:88:A6:19:2A:37:62:7B:67:5A:7E:F4. APKPure must be given the SAME package name. Next APK needs a higher versionCode and the SAME key.
- Added the Digital Asset Links statement at /.well-known/assetlinks.json (served by _worker.js, plus a copy in .well-known/). Without it the app shows a browser address bar.
- The Firebase project azamanchat-40767 is registered for com.azaman.chat, which does not match this APK: native FCM push is not used by this APK (it uses the web push from Chrome).
sw.js cache azc39.


## v156
- Owner: let people download the Android app from our own link. Files: AzamanChat.apk (the PWABuilder APK, package ng.name.azamanchat.twa, versionCode 1, SHA-256 76533a027cb7e19f211a73b61fad86b893d94ae76510a31a9afc8ca3cc2f8b8e) and download.html. Links: https://azamanchat.name.ng/download (page) and https://azamanchat.name.ng/AzamanChat.apk (direct file). _worker.js serves the apk with Content-Type application/vnd.android.package-archive + Content-Disposition attachment, and /download -> download.html. sw.js never caches .apk (cache azc40). index.html: on Android (not already installed) the Me > 'Download the app' button now offers APK or Chrome install.
- TO UPDATE THE APK LATER: build a new APK with the SAME signing key and a HIGHER versionCode, replace AzamanChat.apk in the zip, and update the version / size / SHA-256 lines in download.html.


## v157
- Owner (from profile screenshots): Edit profile must change name, Gmail, phone (contact), date of birth; 'Request sent' must be cancellable; profile needs Friends, Followers, Following.
- index.html: v151 profile block and v147 friends block were REPLACED (not stacked) with fixed versions; new block at the end = Edit profile + cancel request.
  * Profile: avatar letter centred (display:grid), 3 count tiles Friends / Followers / Following (tap = old lists, lock icon if private), '1 mutual friend' plural, 'Edit profile' -> V5.epf, 'Request sent' -> '✕ Cancel request' (V5.cfr -> confirm -> V5.cfrgo deletes the pending friendships row, optimistic, reloads on failure). Friends page 'Requested' rows also have Cancel request.
  * Edit profile modal (V5.epf / V5.epsave; also a button at the top of Settings): name + phone through RPC update_my_details (NEW, 42_edit_profile.sql: name 2-60 chars, no links/@, once per 7 days via profiles.name_changed_at; phone 8-15 digits, unique in private_info, a changed number resets phone_verified + verify_requested_at); email through sb.auth.updateUser({email}) (needs Supabase 'Confirm email' OFF to change at once, otherwise a link is sent to the new address); date of birth through the existing change_dob(p_new,p_password) (once a year, age >= 13, password asked).
  * NOT tested against a real database: update_my_details touches profiles.name, profiles.name_changed_at (added), private_info.phone / verify_requested_at, profiles.phone_verified; if a trigger blocks name changes the error text is shown in the form.
  * Phone login: if phone_login_email looks the phone up in private_info it keeps working after a phone change; not verified.
sw.js cache azc41.


## v158
- Owner: admin panel needs Squad payments, edited profiles, downloads. admin-panel.html got 3 tabs: Squad (admin_squad_summary + admin_squad_payments; totals today / week / month / all, list with search), Profile edits (admin_profile_changes; name, phone, email, dob; dob values are NOT stored), Downloads (admin_downloads; APK downloads today / 7 d / all, page visits, last 14 days bars, top countries).
- 43_admin_new.sql (run after 41 and 42): tables az_profile_changes + az_downloads (RLS on, service role only), a NEW update_my_details that also writes the log, log_my_change (email / dob, called by the app after a successful change), and the 4 admin-only RPCs (each checks public.is_admin()).
- _worker.js: logDl() inserts {kind:'apk'|'page', country} into az_downloads with the service key (country from cf-ipcountry; no IP, no names). APK counted on GET without Range or Range bytes=0-; HEAD not counted; a logging failure never blocks a download.
- NOT tested against a real database.
sw.js cache azc42.


## v159
- The native Android app (Capacitor, package com.azaman.chat, project zip AzamanChat-Android-Capacitor) builds every alert itself in AzamanFcmService/Notif.java from FCM DATA fields: k, title, body, tag, from, to, video ('1'/'0'), exp, at, fid. Before v159 fcmSend sent a 'notification' block (Android showed it by itself, no Reply box) and no tokens. Now fcmSend sends data-only and the push route passes the signed /act tokens (ex) to the phones. /act is unchanged (the app's ReplyReceiver sends a='rp', ActionReceiver a='acc'|'dec').
- assetlinks.json now lists BOTH ng.name.azamanchat.twa (old PWABuilder APK) and com.azaman.chat (SHA-256 51:7A:47:58:13:47:BA:E6:4B:D5:CD:F6:2B:69:05:19:F1:88:4D:22:03:54:F2:3B:A7:72:B5:A1:9A:4C:7C:E1 = the release key made in the chat; keep that key forever).
- The website already registers the phone token (v133 block: Capacitor PushNotifications -> rpc fcm_save). SQL 38_native_push.sql must be run.
sw.js cache azc43.
