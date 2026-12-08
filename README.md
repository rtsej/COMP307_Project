# McGillAccess backend

From this directory, run `npm ci` with Node.js 22 or newer and configure MongoDB.
Run `npm run seed` to add the three starter buildings, then `npm start`.
Express serves the frontend from `../public` and the API from `/api`.

url: https://fall2026-comp307-group18.cs.mcgill.ca/ 

The seed command can be run again without duplicating its existing locations.
It adds building pins without creating student reports. Pin coordinates are
approximate.
See [MongoDB schema](SCHEMA.md) for collections, indexes, and field types.
The server binds to localhost. Setting `MONGODB_URI`, `MONGODB_DB`, and `PORT` in a local .env file is optional, as default values are already defined in the backend code. The application uses local MongoDB, the mcgillaccess database, and port 3000 by default. These variables only need to be set if you wish to override the default configuration.

| Route | Contract |
| --- | --- |
| `GET /api/locations?q=library&feature=stepfreeEntrance&feature=elevator` | Returns `{ locations }` and matches all selected features. Both parameters are optional. |
| `GET /api/locations/:id` | Returns `{ location }`. |
| `POST /api/locations` | Accepts `{ name, address, latitude, longitude }` and returns `201 { location }`. Coordinates are JSON numbers. |

Each location has `id`, `name`, `address`, `latitude`, `longitude`, `accessibility`,
and `lastReportedOn` (YYYY-MM-DD or null). The accessibility keys are
`stepfreeEntrance`, `elevator`, `accessibleBathroom`, and `automaticDoors`.
Each is `available` when a saved report checks that feature, or `unknown` otherwise.

The app uses the session middleware and report routes in `backend/`.
The middleware sets `req.userId` to the authenticated user's MongoDB ObjectId.
Sign in through the same origin as the API so the browser sends the session cookie.

We set up verification using gmail SMTP. set `GMAIL_USER` to `mcgillaccess@gmail.com`
and `GMAIL_APP_PASSWORD` to an App Password generated from our google account.
Also set `PUBLIC_API_URL` to the public HTTPS site URL (or localhost during
development). Do not use the account's normal Google password or commit `.env`.
To create an App Password, enable 2-Step Verification on the account, then open
Google Account > Security >App passwords and create one for this application.
Paste the generated password into `.env`; spaces are ignored.
If App passwords is unavailable, the account may be managed by an organization
that blocks them; ask its administrator or use a different SMTP provider.

| Auth route | Contract |
| --- | --- |
| `POST /api/auth/register` | Accepts `{ name, email, password }`. Returns `201 { user }` and sets the session cookie. |
| `POST /api/auth/login` | Accepts `{ email, password }`. Returns `200 { user }` and sets the session cookie. |
| `GET /api/auth/me` | Returns `{ user }` or `401`. |
| `POST /api/auth/logout` | Revokes the session and returns `204`. |

Sessions expire after 24 hours. Set `NODE_ENV=production` when serving over
HTTPS so the browser only sends the session cookie over HTTPS.

On the shared COMP 307 server, use the MongoDB URI, port, and HTTPS routing
provided by SOCS IT. Keep the matching source checkout accessible to the TA
and put the verified HTTPS URL in the final submission README.

The initial backend scaffold and v1 integration fixes were drafted with Codex assistance.

All code included was human-written.

| Team Member | Student ID | Code Worked On |
| :--- | :--- | :--- |
| Rose Sejnoha | 261133545 | Built the authentication and report-management backend, including registration, login, email verification, and secure session handling. Added authenticated report endpoints for creating, viewing, editing, and deleting accessibility reports, with input validation, ownership checks, and consistent API errors. My files: auth.js, apiError.js, requireAuth.js, and reports.js. |
| Braden Wei   | 261152630 |Built the Express/MongoDB location API, including building search, accessibility filtering, and building detail lookup. Added the initial campus seed data and was responsible for deploying the website to mcgill server|
| Jad El Hachem | 261142591 |Worked on frontend integration by connecting the static HTML pages to the backend API and replacing hardcoded placeholders with dynamic database content. Implemented building search, accessibility filters, building details, report submission, and report editing and deletion. Expanded the campus seed data to 22 buildings with their corresponding images, addresses, and coordinates. Removed the user-added location functionality, fixed frontend and backend integration issues, and contributed to the API contract, testing, and deployment. |
| Shania Filosi| 261181797 |Build the landing page, login/register pages, search page, add location page, location details page, submit report page, and contributions page. Build the hardcoded visual. Responsiveness.|

