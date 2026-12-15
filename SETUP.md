# AP Cybersecurity study terminal: setup

## 1. Put the site on GitHub Pages
1. Create a **public** repository named `ap-cybersecurity` in your `jarias-dg` account. Tick *Add a README*.
2. Upload **everything in this folder** (`index.html`, `assets/`, `unit3/`, `apps-script/`, this file) to the repository root. You can use GitHub Desktop, or **Add file → Upload files** on the website.
3. Go to **Settings → Pages**. Set *Source* to **Deploy from a branch**, the branch to **main**, and the folder to **/ (root)**, then click **Save**.
4. After 1–2 minutes the site is live:
   - Course home: `https://jarias-dg.github.io/ap-cybersecurity/`
   - Unit 3: `https://jarias-dg.github.io/ap-cybersecurity/unit3/`

## 2. Connect the class scoreboard (about 5 minutes)
The spreadsheet **"AP Cyber Scores - Hall of Fame"** is already in your school Drive (juan@gemsaaq.org).

1. Open the spreadsheet. Go to **Extensions → Apps Script**.
2. Delete the code that's there. Paste in all of `apps-script/Code.gs`, then click **Save** (💾).
3. In the function dropdown at the top, choose **setup** and click **Run**. Google asks for permission: **Review permissions** → choose your account → **Allow**.
4. Click **Deploy → New deployment**. Next to "Select type", click ⚙ and choose **Web app**.
   - *Execute as:* **Me**
   - *Who has access:* **Anyone**
   - Click **Deploy** and copy the **Web app URL** (it ends in `/exec`).
5. Open `assets/config.js` in the repository, either on github.com (✏️ edit) or in GitHub Desktop. Paste the URL:
   ```js
   SCORE_URL: "https://script.google.com/macros/s/XXXXXXXX/exec",
   ```
   Then change `SECTIONS` to match your class names and commit.
6. Test: open the Unit 3 site, play one quick game, and check that a row appears in the Sheet.

### If "Anyone" isn't in the access list
Some school Google Workspace admins only allow *"Anyone within GEMS"*. That option won't work, because the site runs on github.io and students' browsers can't sign in to it. You have two choices:
- Ask IT to allow public Apps Script web apps, **or**
- Make a copy of the Sheet in your personal Gmail (`File → Make a copy`) and do steps 1–5 there.

## 3. Day-to-day
- **Remove a fake or rude entry:** type `TRUE` in that row's **Hidden** column, or delete the row.
- **Reset the board for a new class or year:** delete all rows below the header.
- **Changed Code.gs?** Use **Deploy → Manage deployments → ✏️ → Version: New version**. This keeps the same URL.
- Scores are capped per game on the server, and each player can submit to a game at most once every 15 seconds.
- FRQ answers are **not** sent anywhere. They stay in each student's browser. Students can use **COPY MY ANSWERS** to paste them into Classroom.
