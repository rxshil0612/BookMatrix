# BookMatrix

BookMatrix is an event discovery and ticket booking platform built with **Java 21 (Spring Boot), plain JDBC and MySQL**, with a framework-free HTML/CSS/JavaScript frontend.

People can browse and search events, see live availability, book tickets, download a receipt and cancel bookings. Administrators manage events, inventory, users and bookings, import and export CSV files, take backups and see real statistics. A **Java Lab** page runs the Java syllabus demonstrations live in the browser.

---

## Features

**Visitors and members**
- Register, log in and log out (BCrypt passwords, session cookie, CSRF protection, login throttling), with Show/Hide password buttons and a live password checklist
- Home page with featured events, upcoming events, categories and search
- Event discovery: search by name, venue, city, category or description; filter by the number of tickets needed (1–10); filters for category, city, dates, price and status; one-click date shortcuts (Today, This weekend, Next 7 days, This month); removable filter chips; sorting and pagination
- Event pages with availability, status (upcoming, sold out, happening now, completed, cancelled) and booking eligibility
- **Seat selection**: reserved-seating events show a live seat map (stage, rows A–Z, centre aisle). Pick up to 10 seats, remove them from the chips, and booked seats are greyed out for everyone. The database makes double-booking a seat impossible.
- **Demo payment**: paid bookings hold your tickets or seats for 10 minutes while you pay by card or UPI through a built-in simulated gateway. It has a live card preview, a bank OTP step and a processing screen, and handles declines and retries. No real money moves.
- Booking flow with clear steps: Seats/Tickets → Review → Payment → a confirmation ticket with a unique reference (e.g. `BM7K2Q9XWD`). A sticky "Book tickets" bar appears on phones.
- Add to calendar (`.ics` for Google/Apple/Outlook), directions to the venue, copy-link sharing, and "Tomorrow" / "In 3 days" labels
- My bookings: search, tabs (all, upcoming, past, cancelled), details, `.txt` receipt download
- Cancellation up to 2 hours before the event, with the exact deadline shown on the booking page and an optional reason. Tickets go straight back on sale.
- Profile: edit name and phone, upload or remove your private JPEG or PNG photo, change password, and close the account
- Settings for appearance, reduced motion, time format, and default event filters in your browser. Event reminders and wishlist low-ticket alerts are optional account settings that follow you across devices.
- Wishlist and in-app notifications for booking updates, event changes, reminders, and waitlist offers
- Join a waitlist when there are too few tickets, then accept a free offer or pay for a timed hold
- Download entry tickets as a PDF or show individual QR passes. Checked-in guests can review completed events.

**Administrators**
- Dashboard with real figures: revenue, refunds, tickets sold, inventory, bookings, events, users, best sellers, tickets by category, recent activity
- Event management: save a private draft, preview the customer page and seat layout, publish, edit, feature, cancel, archive or delete, and restore archived events
- Inventory reconciliation for confirmed tickets, held tickets, and assigned seats, with a list of overdue holds
- QR ticket verification and check-in from the event details page
- User management: search, filter, edit, activate/deactivate, change role, booking history (with last-admin and self-lockout protection)
- Booking management: search, filter, details, cancellation
- CSV import (validated row by row) and export, on-disk backups, audit log
- Java Lab: search the 12 syllabus demonstrations by concept, run them in the browser and copy their output

---

## Technology stack

| Layer | Choice |
|---|---|
| Language | Java 21 language level (runs on JDK 21 or newer; developed on JDK 26/27) |
| Web | Spring Boot 3.5 (embedded Tomcat, REST controllers) |
| Database access | **Plain JDBC** (`PreparedStatement`, `ResultSet`, manual transactions) through a HikariCP connection pool |
| Database | MySQL 8.0.16+ (CHECK constraints are required) |
| Passwords | BCrypt (`spring-security-crypto` only) |
| Frontend | HTML, CSS and JavaScript ES modules (no framework, no build step) |
| Tests | JUnit 5, Spring MockMvc, AssertJ, Playwright (real Chrome) |
| Build | Maven |

---

## Prerequisites

```bash
java -version      # 21 or newer
mvn -v             # Maven 3.9+
mysql --version    # MySQL 8.0.16+ running locally
node -v            # Node 18+ (only needed for the browser tests)
```

On macOS, Homebrew can install these tools. On Windows, install a JDK, Maven, MySQL Server and Node.js, then ensure `java`, `mvn`, `mysql` and `node` are on your PATH. Start MySQL before running the app.

---

## Installation and database setup

1. **Choose a running MySQL instance.** Use the same port throughout setup. The example uses 3306. For the separate BookMatrix instance on this laptop, use 3307. If you already have a configured installation, keep your existing `.env` and skip to [Running](#running).

2. **Create local configuration files** from the project root. Git ignores both copies. On Windows, use PowerShell:
   ```powershell
   Copy-Item scripts/setup-database.sql scripts/setup-database.local.sql
   Copy-Item .env.example .env
   ```
   On macOS or Linux, use `cp` in place of `Copy-Item`.

3. **Create the databases and database user.** In the local SQL copy, replace both occurrences of the example password with the same strong password. Leave the tracked template unchanged. Open the local copy in MySQL Workbench as an administrator on your chosen instance and execute the entire script. Alternatively, from the project root, run this command in PowerShell or Bash, substituting your port:
   ```sh
   mysql -h 127.0.0.1 -P 3306 -u root -p -e "source scripts/setup-database.local.sql"
   ```
   This creates `bookmatrix_dev` for the app and `bookmatrix_test` for automated tests. Tests erase test data. The script leaves any existing user's password unchanged. Spring Boot creates the tables and applies migrations at startup.

4. **Edit `.env`.** Set `DB_PASSWORD` to the database user's password, set the port in both JDBC URLs, and choose a separate administrator password. Spring Boot reads these values automatically.

   | Variable | Meaning |
   |---|---|
   | `DB_URL` | JDBC URL of the app database |
   | `DB_USERNAME` / `DB_PASSWORD` | the MySQL user from step 1 |
   | `TEST_DB_URL` | JDBC URL of the test database (must end in `_test`) |
   | `BOOKMATRIX_ADMIN_EMAIL` / `_PASSWORD` / `_NAME` | first administrator (see below) |
   | `PORT`, `COOKIE_SECURE`, `BACKUP_DIR` | optional |

### First administrator

Public registration can only ever create normal members. The first admin is created **from environment variables**:

1. Set `BOOKMATRIX_ADMIN_EMAIL` and `BOOKMATRIX_ADMIN_PASSWORD` in `.env` (at least 8 characters, with a letter and a number).
2. Start the app. If the database has **no** administrator yet, it creates one (or promotes that email if the account already exists) and logs `Created first administrator account …`. The password is never logged.
3. Once an admin exists these variables are ignored. Further admins are promoted from **Admin → Users → Make administrator**.

---

## Running

### Windows with the local BookMatrix database

For a fresh clone, use [manual startup](#start-the-website-manually) below. The optional Windows launcher requires an existing local MySQL 8.0 installation with a private `.local-mysql/my.ini` and data directory. These are excluded from Git. On a machine already configured this way, run:

```powershell
.\scripts\start-bookmatrix.ps1
```

The script uses the existing MySQL configuration in `.local-mysql/my.ini` and the credentials in `.env`. It starts MySQL on port 3307, builds the application if the JAR is missing, and checks that the website and database are ready. Run it again to check the running instance. To rebuild after editing source files, stop the website and run `.\scripts\start-bookmatrix.ps1 -Build`.

### Start the website manually

Start the MySQL instance configured in `.env`, then run the website from the project folder:

```bash
mvn spring-boot:run
# or:  mvn -DskipTests package && java -jar target/bookmatrix.jar
```

Open **http://localhost:8080**. Health check: `curl localhost:8080/api/health`.

**Sample events (optional):** log in as admin → **Import & export** → **Download sample CSV** → upload the downloaded file. Its 14 reserved-seating events are dated in the future. Downloading does not modify MySQL. The source template is `data/sample-events.csv`. The import validates every row, and uploading it twice reports duplicates.

### Demo payment: test details

The checkout uses a **simulated payment gateway** (`DemoPaymentGateway`). Nothing is charged, and only the card brand and last 4 digits are stored.

| Card number | Result |
|---|---|
| `4242 4242 4242 4242` | Visa, approved |
| `5555 5555 5555 4444` | Mastercard, approved |
| `4000 0000 0000 0002` | Declined by bank |
| `4000 0000 0000 9995` | Insufficient funds |
| `4000 0000 0000 0069` | Bank reports card expired |

Use any future expiry (e.g. `12/30`), any 3-digit CVV, and the bank OTP **`123456`**. For UPI, any ID like `name@bank` is approved and `fail@upi` is declined. The checkout page lists these too ("Test cards for this demo"), and clicking a number fills the form.

### Java syllabus demonstrations

```bash
mvn -q compile exec:java                                  # list demos
mvn -q compile exec:java -Dexec.args="all"                # run all 12
mvn -q compile exec:java -Dexec.args="race producer-consumer jdbc"
```
Or open **Admin → Java Lab** and click a demo. See [docs/SYLLABUS_MAPPING.md](docs/SYLLABUS_MAPPING.md).

---

## Tests

```bash
mvn test                       # JUnit unit, integration, API and concurrency tests (uses bookmatrix_test)

# Point the real-browser tests at a separate app instance with sample events imported.
cd e2e
npm install
npx playwright test            # real-browser suite including seat selection and payment; uses your installed Google Chrome
npx playwright show-report     # HTML report
```
Java integration tests use `TEST_DB_URL` and refuse to wipe a database whose name lacks the `_test` suffix. Run Playwright against an app instance connected to a dedicated test schema and set `BASE_URL` to that instance. Browser tests register users, create bookings, and archive test events. The HTML report and JSON results are written under `e2e/`. Screenshots go to `docs/screenshots/` by default. Set `E2E_SCREENSHOT_DIR` to generate them elsewhere.

---

## Project structure

```
BookMatrix/
├── pom.xml                         Maven build (Spring Boot, MySQL driver, BCrypt, exec plugin)
├── .env.example                    configuration template (.env itself is git-ignored)
├── data/sample-events.csv          sample events for the CSV import
├── scripts/setup-database.sql      one-time MySQL database + user setup
├── docs/                           all documentation + screenshots
├── e2e/                            Playwright browser tests
└── src/
    ├── main/java/com/bookmatrix/
    │   ├── BookMatrixApplication.java
    │   ├── config/        typed settings, web wiring (interceptors)
    │   ├── controller/    REST endpoints (public + admin/)
    │   ├── service/       business rules and transactions
    │   ├── dao/           SQL — one class per table group (plain JDBC)
    │   ├── db/            connection/transaction helper, schema initializer, generic DAO base
    │   ├── model/         domain classes (BaseEntity → User, Event, Booking) and enums
    │   ├── dto/           request/response records, search filters
    │   ├── security/      auth/CSRF/page interceptors, BCrypt, admin bootstrap
    │   ├── validation/    Validator, PasswordPolicy
    │   ├── exception/     custom exception hierarchy + global handler
    │   ├── fileio/        CSV parser/writer, import/export/backup
    │   ├── analytics/     Stream API analytics for the dashboard
    │   ├── util/          ApiResponse<T>, PageResult<T>, receipts, references, money
    │   └── demo/          executable Java syllabus demonstrations
    ├── main/resources/
    │   ├── application.properties
    │   ├── db/schema.sql, db/reference-data.sql
    │   └── static/        HTML pages, css/app.css, js/core.js, js/pages/*, js/admin/*
    └── test/java/com/bookmatrix/
        ├── unit/          no database
        ├── integration/   real MySQL + MockMvc
        └── support/       IntegrationTestBase
```

---

## Documentation

| Document | Contents |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | design decisions, request flow, security model |
| [docs/DATABASE.md](docs/DATABASE.md) | tables, ER diagram, constraints, indexes, transactions |
| [docs/API.md](docs/API.md) | every endpoint with inputs, responses and errors |
| [docs/SYLLABUS_MAPPING.md](docs/SYLLABUS_MAPPING.md) | each Java topic → file, method, how to demo it |
| [docs/TEST_REPORT.md](docs/TEST_REPORT.md) | executed tests and results |
| [docs/PROJECT_SYNOPSIS.md](docs/PROJECT_SYNOPSIS.md) | synopsis for submission |
| [docs/VIVA_QUESTIONS.md](docs/VIVA_QUESTIONS.md) | likely viva questions with short answers |
| [docs/PROJECT_DEMO.md](docs/PROJECT_DEMO.md) | 3–5 minute demo script |

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| Log shows "BookMatrix cannot use the MySQL database right now" and API calls return 503 | MySQL is stopped or `.env` is wrong. Start MySQL (`brew services start mysql`) and check `DB_URL`/`DB_USERNAME`/`DB_PASSWORD`. The app retries automatically, so no restart is needed. |
| `Access denied for user 'bookmatrix'` | Check the MySQL port and the existing account's password in `.env`. The setup script only sets a password when creating a user. |
| `Your password does not satisfy the current policy requirements` when running the setup script | MySQL's password policy is on. Use upper and lower case, a digit and a symbol. |
| Log warns "No administrator exists yet" | Set `BOOKMATRIX_ADMIN_EMAIL`/`BOOKMATRIX_ADMIN_PASSWORD` in `.env` and restart. |
| "Too many failed login attempts" | 5 wrong passwords lock that email for 5 minutes (or restart the app). |
| Port 8080 already in use | `PORT=8081 mvn spring-boot:run`, or stop the other process (`lsof -i :8080`). |
| Integration tests fail with "must only ever run against a *_test database" | `TEST_DB_URL` must point at a database whose name ends with `_test`. |
| Playwright cannot find Chrome | Install Google Chrome, or run `npx playwright install chromium` and then `PW_CHANNEL=chromium npx playwright test`. |
| CSV import says "not valid UTF-8" | In Excel use *Save As → CSV UTF-8*. |
