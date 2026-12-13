# Running BookMatrix locally

[Overview](../README.md) · [Database setup](#installation-and-database-setup) · [Sample events](#sample-events) · [Demo payments](#demo-payments) · [Tests](#tests) · [Troubleshooting](#troubleshooting)

Run the commands from the repository root unless a step specifies another folder.

## Prerequisites

```bash
java -version      # 21 or newer
mvn -v             # Maven 3.9+
mysql --version    # MySQL 8.0.16+ running locally
node -v            # Node 18+ (only needed for the browser tests)
```

Start MySQL before running the app. Install the JDK and Maven on your `PATH`. MySQL Workbench can run the SQL script if the `mysql` command is unavailable. Node.js is only needed for browser tests.

---

## Installation and database setup

1. **Choose a running MySQL instance.** Use the same port throughout setup. The example uses 3306. If you use a separate MySQL instance on port 3307, substitute 3307 in the command and both JDBC URLs. If you already have a configured installation, keep your existing `.env` and skip to [Running](#running).

2. **Create local configuration files** from the project root. Git ignores both copies. On Windows, run these commands in PowerShell.
   ```powershell
   Copy-Item scripts/setup-database.sql scripts/setup-database.local.sql
   Copy-Item .env.example .env
   ```
   On macOS or Linux, use `cp` in place of `Copy-Item`.

3. **Create the databases and database user.** In the local SQL copy, replace both occurrences of the example password with the same strong password. Leave the tracked template unchanged. Open the local copy in MySQL Workbench as an administrator on your chosen instance and execute the entire script. Alternatively, from the project root, run this command in PowerShell or Bash, using the port you chose.
   ```sh
   mysql -h 127.0.0.1 -P 3306 -u root -p -e "source scripts/setup-database.local.sql"
   ```
   This creates `bookmatrix_dev` for the app and `bookmatrix_test` for automated tests. Tests erase test data. The script leaves any existing user's password unchanged. Spring Boot creates the tables and applies migrations at startup.

4. **Edit `.env`.** Set `DB_PASSWORD` to the database user's password, set the port in both JDBC URLs, and choose a separate administrator password. Spring Boot reads these values automatically.

   | Variable | Meaning |
   |---|---|
   | `DB_URL` | JDBC URL of the app database |
   | `DB_USERNAME` / `DB_PASSWORD` | the MySQL user from step 3 |
   | `TEST_DB_URL` | JDBC URL of the test database (must end in `_test`) |
   | `BOOKMATRIX_ADMIN_EMAIL` / `_PASSWORD` / `_NAME` | first administrator (see below) |
   | `PORT`, `COOKIE_SECURE`, `BACKUP_DIR` | optional |

### First administrator

Public registration can only ever create normal members. The first admin is created **from environment variables**.

1. Set `BOOKMATRIX_ADMIN_EMAIL` and `BOOKMATRIX_ADMIN_PASSWORD` in `.env` (at least 8 characters, with a letter and a number).
2. Start the app. If the database has **no** administrator yet, the app creates one. If the email already belongs to a member, it promotes that account and keeps its existing password.
3. Once an admin exists these variables are ignored. Further admins are promoted from **Admin → Users → Make administrator**.

---

## Running

### Windows with the local BookMatrix database

For a fresh clone, use [manual startup](#start-the-website-manually) below. The optional Windows launcher requires an existing local MySQL 8.0 installation with a private `.local-mysql/my.ini` and data directory. These are excluded from Git. On a machine already configured this way, run the launcher in PowerShell.

```powershell
.\scripts\start-bookmatrix.ps1
```

The script uses the existing MySQL configuration in `.local-mysql/my.ini` and the credentials in `.env`. It starts MySQL on port 3307, builds the application if the JAR is missing, and checks that the website and database are ready. Run it again to check the running instance. To rebuild after editing source files, stop the website and run `.\scripts\start-bookmatrix.ps1 -Build`.

### Start the website manually

Start the MySQL instance configured in `.env`, then run the website from the project folder.

```bash
mvn spring-boot:run
```

Open [BookMatrix](http://localhost:8080). The [health endpoint](http://localhost:8080/api/health) should report `UP` for both the application and database. To run from a JAR, use `mvn -DskipTests package` followed by `java -jar target/bookmatrix.jar`.

### Sample events

Sign in as administrator and open **Import & export**. Select **Download sample CSV**, then upload the downloaded file. The download schedules 14 events for future dates. Downloading does not modify MySQL. The source template is `data/sample-events.csv`. The import validates every row, and uploading it twice reports duplicates.

### Demo payments

The [simulated payment gateway](../src/main/java/com/bookmatrix/payment/DemoPaymentGateway.java) charges nothing. Use the test values below. For cards, the app retains the brand and last four digits.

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
Or open **Admin → Java Lab** and click a demo. See [docs/SYLLABUS_MAPPING.md](SYLLABUS_MAPPING.md).

---

## Tests

### Java

Run `mvn test` from the repository root. The integration tests erase the contents of the database specified by `TEST_DB_URL`. Use a dedicated database whose name ends in `_test`. Reports appear in `target/surefire-reports/`.

### Browser

The Playwright suite creates users and bookings, then cancels and archives test events. Run it against an isolated instance. Stop any Java tests using the same database before starting.

1. In a **separate checkout**, configure `.env` with `PORT=18082` and set `DB_URL` to the dedicated test database. Supply the administrator credentials for that instance.
2. Run `mvn spring-boot:run` in that checkout. Open [the test app](http://localhost:18082), sign in as administrator, and [import the sample events](#sample-events).
3. In a second PowerShell window in the same checkout, run the commands below. The suite reads the admin credentials from that checkout’s `.env`. The screenshot folder keeps test output separate from the published screenshots.

```powershell
cd e2e
npm ci
$env:BASE_URL = "http://localhost:18082"
$env:E2E_SCREENSHOT_DIR = "test-results/screenshots"
npx playwright test
npx playwright show-report
```

On macOS or Linux, replace the two `$env:` lines with `export BASE_URL=http://localhost:18082` and `export E2E_SCREENSHOT_DIR=test-results/screenshots`. The default browser is Google Chrome. JSON results and the HTML report appear in `e2e/test-results/` and `e2e/playwright-report/`.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Log shows "BookMatrix cannot use the MySQL database right now" and API calls return 503 | MySQL is stopped or `.env` is wrong. Start MySQL (`brew services start mysql`) and check `DB_URL`/`DB_USERNAME`/`DB_PASSWORD`. The app retries automatically, so no restart is needed. |
| `Access denied for user 'bookmatrix'` | Check the MySQL port and the existing account's password in `.env`. The setup script only sets a password when creating a user. |
| `Your password does not satisfy the current policy requirements` when running the setup script | MySQL's password policy is on. Use a password that satisfies your local MySQL policy. |
| Log warns "No administrator exists yet" | Set `BOOKMATRIX_ADMIN_EMAIL`/`BOOKMATRIX_ADMIN_PASSWORD` in `.env` and restart. |
| "Too many failed login attempts" | Wait five minutes after five failed attempts. |
| Port 8080 already in use | Set `PORT=8081` in `.env`, restart and open `http://localhost:8081`. |
| Integration tests fail with "must only ever run against a *_test database" | `TEST_DB_URL` must point at a database whose name ends with `_test`. |
| Playwright cannot find Chrome | Install Google Chrome, or run `npx playwright install chromium` and then set `PW_CHANNEL` to `chromium` before running the suite. |
| CSV import says "not valid UTF-8" | In Excel use *Save As → CSV UTF-8*. |
