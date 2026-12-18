# MongoDB setup (free) — step by step

**Do you need it?** No. Without MongoDB the tool keeps working and stores history, leads and monitors in `backend/data/` files.
**Why add it?** (1) On hosts with a temporary disk (Render, Railway, Heroku-style) files disappear on every redeploy, MongoDB does not lose them. (2) The admin dashboard and visitor analytics use it.

## Option A — MongoDB Atlas (cloud, free "M0" cluster) — recommended

1. Go to **mongodb.com/atlas** → *Try Free* → create an account.
2. Create a cluster: choose **M0 (Free)**, any region close to you, click *Create*.
3. **Database Access** (left menu) → *Add New Database User* → username + a password (letters and numbers only makes life easy) → role *Read and write to any database* → *Add User*.
4. **Network Access** → *Add IP Address* → *Add Current IP Address* → *Confirm*.
   (If your server is on a host with changing IPs you can allow `0.0.0.0/0`, but then ONLY a strong password protects the database.)
5. **Database** → your cluster → *Connect* → *Drivers* → copy the connection string. It looks like:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority`
   Replace `USER` and `PASSWORD` with the ones from step 3.
6. Open `backend/.env` and set:
   ```
   MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
   MONGODB_DB=softinza_health
   ```
7. Check it:
   ```
   cd backend
   npm run db:check
   ```
   You want to see ✅ lines and "The tool will store history, leads and monitors in: mongodb".
   If you see ❌ it tells you in plain words what to fix (wrong password, IP not allowed, typo).
8. Start the server (`npm start`). The log shows: `[store] history, leads and monitors are stored in: mongodb`.

## Option B — MongoDB on your own computer (for testing)
- Mac: `brew tap mongodb/brew && brew install mongodb-community && brew services start mongodb-community`
- Then `MONGODB_URI=mongodb://127.0.0.1:27017` in `backend/.env` and run `npm run db:check`.

## What the tool stores in MongoDB
| Collection | Contents | Cleaned automatically |
|---|---|---|
| `scan_results` | every scan (for History, reports, share links) | after 180 days (`HISTORY_RETENTION_DAYS`) |
| `leads` | emails people gave to get a report (with consent) | no — delete them yourself when asked |
| `monitors` | uptime / reminder subscriptions | when someone unsubscribes |
| `shares` | share-link tokens | when they expire |
| `events` | anonymous visitor analytics (no IP addresses stored) | no |

## Safety notes
- Never put the connection string in the **frontend** (`NEXT_PUBLIC_*` values are visible to everyone). It belongs only in `backend/.env`.
- Never commit `.env` to GitHub.
- Leads contain personal data (emails). Keep them private and delete on request.
- Screenshots are stored as files in `backend/data/screenshots/` (not in MongoDB) and deleted after 14 days.
