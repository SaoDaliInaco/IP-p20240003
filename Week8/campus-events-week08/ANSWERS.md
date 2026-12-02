# Week 8 – Explain it

**1. Give one request that returns 401 and one that returns 403. What is the difference?**
`POST /events` with no `Authorization` header returns 401, because the API does not know who you are (no valid token). `POST /events` with Dara's valid student token returns 403: the API knows who she is, but her role is not ORGANISER. 401 means "not authenticated" (who are you?), 403 means "authenticated but not allowed" (I know you, and the answer is no).

**2. The database leaks. Why can the attacker not log in as Dara with her passwordHash? What changes with unsalted SHA-256?**
Login takes the password the user types and checks it with `argon2.verify`, so the attacker would have to type the real password; sending the hash as the password just gets hashed again and does not match. Argon2 is a deliberately slow, salted hash, so guessing passwords offline is expensive and each user gets a different hash. Unsalted SHA-256 is extremely fast (billions of guesses per second) and the same password always gives the same hash, so precomputed tables would crack weak passwords like "student-pass" almost instantly.

**3. A student edits the JWT payload to "role": "ORGANISER". Which line refuses it, and why?**
`await this.jwt.verifyAsync<JwtPayload>(token)` in `JwtAuthGuard` throws, and the `catch` turns it into a 401. The token's signature is computed from the header and payload with `JWT_SECRET`; after the edit the signature no longer matches, and the student cannot create a new one because they do not know the secret. So the request never reaches `RolesGuard`.

**4. The Vue router guard already hides /events/new from students. Why must the API check the role again?**
The router guard runs in the user's browser, which the user controls: they can edit the JavaScript, or skip the app and call the API with curl or Postman. It only decides what the page shows, so it is a convenience, not security. The API is the only place we control, so it must check the token and the role on every request.

**5. The token is in localStorage. What can XSS do with it, and what would an httpOnly cookie change?**
Injected JavaScript can run `localStorage.getItem(...)`, send the token to the attacker's server, and the attacker can then act as that user from anywhere until the token expires. An httpOnly cookie cannot be read by JavaScript at all, so the token cannot be stolen this way (the XSS script can still send requests while the page is open). The trade-off is that cookies are sent automatically, so we then need protection against CSRF (e.g. `SameSite`).
