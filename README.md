![BookMatrix — Event discovery and ticket booking](docs/assets/bookmatrix.svg)

**BookMatrix** is a Java web application for finding events and booking tickets. You can choose seats, pay with a demo card or UPI, and download a QR ticket. Organisers use the admin dashboard to manage events, bookings and payments.

[Features](#features) · [Architecture](#architecture) · [First-time setup](#installation-and-database-setup) · [Run the project](#running) · [Project structure](#project-structure) · [Documentation](#documentation)

## Features

### Visitors and members

- **Find events** by name, venue, city, date, price or number of tickets.
- **Book tickets** for up to 10 people. For events with reserved seating, choose seats on the map.
- **Try a demo payment** by card or UPI. The default hold lasts up to 10 minutes and ends sooner if the event starts.
- **Join the waitlist** if there aren’t enough tickets. Check the notification centre for an offer.
- **Manage bookings** in one place. Download a receipt or QR ticket, add the event to your calendar or cancel up to two hours before it starts.
- **Save favourites** to your wishlist and turn on reminders or low-ticket alerts.
- **Rate and review events** after you’ve checked in and the event has ended.
- **Update your profile** by clicking your avatar. You can upload a photo, edit your details or change your password.
- **Personalise the website** in Settings. Choose a theme, time format and default search filters.

### Administrators

- **Dashboard** shows sales, refunds, popular events and recent activity.
- **Events** lets you save a draft, preview the seating layout, publish an event or cancel it.
- **Bookings** lets you find a reservation, check its status or cancel it when eligible. A check-in prevents cancellation of that individual booking.
- **Users** lets you manage accounts, change roles and view booking history.
- **Payments** shows successful payments, declined attempts and refunds.
- **Inventory** shows which tickets are booked, temporarily held or available.
- **Check-in** lets you scan QR tickets at the entrance and spot repeat scans.
- **Import & export** lets you load events from a CSV file, download reports and save CSV backups.
- **Java Lab** lets you run 12 Java demonstrations in the browser.

## Technology stack

| Part | Technology |
| --- | --- |
| Backend | Java 21 and Spring Boot 3.5 |
| Database | MySQL and JDBC |
| Frontend | HTML, CSS and JavaScript |
| Build | Maven |
| Testing | JUnit, MockMvc and Playwright |

## Architecture

One Spring Boot application serves both the customer and admin pages and the JSON API. The frontend uses HTML, CSS and JavaScript. Java applies the booking rules, and MySQL stores events, accounts, bookings, tickets and payment records.

```mermaid
flowchart TD
    WEB["Customer and admin pages"] -->|JSON requests| CHECK["Spring MVC request checks"]
    CHECK --> API["REST controllers"]
    API --> RULES["Java services and transactions"]
    RULES --> DAO["Data access classes"]
    DAO -->|Prepared statements via JDBC| DB[("MySQL 8")]
    RULES --> PAY["Demo card and UPI gateway"]
```

When someone books a seat, the browser sends the selection to the booking controller. The booking service checks the reviewed price and locks the event row while it reserves capacity and claims the selected seats. MySQL commits those changes together or rolls them back if a seat is unavailable. Once payment succeeds, the customer can download a QR ticket.

[Architecture and request flow](docs/ARCHITECTURE.md) · [Database tables and relationships](docs/DATABASE.md) · [Website screenshots](docs/screenshots)

## Prerequisites

Install **JDK 21 or newer**, **Maven 3.9+** and **MySQL 8.0.16+**. You can use MySQL Workbench to run the setup script. Node.js is only needed for browser tests.

## Installation and database setup

**Already set up BookMatrix on this laptop?** Keep your existing `.env` and go straight to [Running](#running).

### 1. Get the project

```sh
git clone https://github.com/rxshil0612/BookMatrix.git
cd BookMatrix
```

If you already have the project folder, open the folder containing `pom.xml`.

### 2. Create your local files

Run these commands in PowerShell. On macOS or Linux, use `cp` in place of `Copy-Item`.

```powershell
Copy-Item .env.example .env
Copy-Item scripts/setup-database.sql scripts/setup-database.local.sql
```

Git ignores these two local files. Keep your passwords there.

### 3. Set up MySQL

1. Open `scripts/setup-database.local.sql` in MySQL Workbench.
2. Replace both copies of the example password with the same strong password.
3. Connect as a MySQL administrator and run the whole script. It creates the `bookmatrix` user and two databases, `bookmatrix_dev` for the app and `bookmatrix_test` for tests.

The separate BookMatrix server on this Windows laptop uses **port 3307**. A standard MySQL installation usually uses **3306**. Use the port shown in your Workbench connection.

### 4. Connect the website to MySQL

Open `.env` and check these values.

| Setting | What to enter |
| --- | --- |
| `DB_URL` | Use your MySQL port and keep the database name `bookmatrix_dev`. |
| `DB_USERNAME` | `bookmatrix` |
| `DB_PASSWORD` | The password you set in the SQL script. |
| `TEST_DB_URL` | Use the same port and keep the database name `bookmatrix_test`. |

### First administrator

In `.env`, set `BOOKMATRIX_ADMIN_EMAIL` and `BOOKMATRIX_ADMIN_PASSWORD`. Choose a separate password with at least eight characters, including a letter and a number.

On first startup, BookMatrix creates the tables and sets up the administrator if one doesn’t exist. You can give another member admin access later under **Admin → Users**.

## Running

### Windows with the local BookMatrix database

If you already have the project’s local MySQL setup on port 3307, run this command from the project folder in PowerShell.

```powershell
.\scripts\start-bookmatrix.ps1
```

This starts the local database and website using the existing `.local-mysql/my.ini` configuration. For a fresh clone, use the manual option below.

### Start the website manually

On Windows, macOS or Linux, start MySQL and run the following command in the folder containing `pom.xml`.

```sh
mvn spring-boot:run
```

Open **[http://localhost:8080](http://localhost:8080)**. The [health page](http://localhost:8080/api/health) should show `UP` for both the website and database.

### Add sample events

Sign in as administrator and open **Import & export**. Click **Download sample CSV**, then upload the file you just downloaded. This adds 14 sample events to an empty installation.

### Try a demo payment

Register a member account, choose a paid event and select your seats. At checkout, use `demo@bank` for a successful UPI payment or `fail@upi` to try a declined payment. You can also use the following test cards.

| Card number | Result |
|---|---|
| `4242 4242 4242 4242` | Visa, approved |
| `5555 5555 5555 4444` | Mastercard, approved |
| `4000 0000 0000 0002` | Declined by bank |
| `4000 0000 0000 9995` | Insufficient funds |
| `4000 0000 0000 0069` | Bank reports card expired |

For a test card, enter a future expiry date, any three-digit CVV and the demo OTP `123456`.

### Java syllabus demonstrations

Open **Admin → Java Lab** and choose a topic to run. The [syllabus guide](docs/SYLLABUS_MAPPING.md) shows where each topic appears in the Java code.

## Tests

**Use a separate test database.** Java integration tests clear the data in `TEST_DB_URL`. Check that it points to `bookmatrix_test` before running the command.

```sh
mvn test
```

The [test report](docs/TEST_REPORT.md) records Java and browser verification results, including 173 passing Java tests for the venue address update. For Chrome tests, follow the [browser setup instructions](docs/SETUP.md#browser).

## Project structure

The repository root is the folder containing `pom.xml`. This tree shows the versioned folders and the main files to look for.

```text
BookMatrix/
├── pom.xml                         Maven build and dependencies
├── .env.example                    Template for local MySQL and admin settings
├── data/
│   └── sample-events.csv           Sample catalogue for CSV import
├── docs/
│   ├── assets/                     README banner
│   └── screenshots/                Customer and admin screenshots
├── e2e/
│   └── tests/                      Playwright browser tests
├── scripts/                        Database setup, Workbench queries and Windows launchers
└── src/
    ├── main/
    │   ├── java/com/bookmatrix/
    │   │   ├── BookMatrixApplication.java
    │   │   ├── analytics/          Stream-based event and sales summaries
    │   │   ├── config/             Application settings and Spring MVC wiring
    │   │   ├── controller/         Customer API and admin/ endpoints
    │   │   ├── dao/                JDBC queries for events, bookings and other records
    │   │   ├── db/                 Connection, transaction and schema helpers
    │   │   ├── demo/               Java Lab examples
    │   │   ├── dto/                Request, response and filter types
    │   │   ├── exception/          Application errors and HTTP error handling
    │   │   ├── fileio/             CSV imports, exports and backups
    │   │   ├── model/              Event, booking, user and payment models
    │   │   ├── payment/            Demo card and UPI gateway
    │   │   ├── security/           Session, CSRF, password and access checks
    │   │   ├── service/            Booking, admission and other business rules
    │   │   ├── util/               Shared helpers for tickets, receipts and paging
    │   │   └── validation/         Input and password validation
    │   └── resources/
    │       ├── application.properties
    │       ├── db/                 MySQL schema, reference data and migrations
    │       └── static/
    │           ├── admin/          Admin HTML pages
    │           ├── css/            Shared styling and settings styles
    │           ├── fonts/          Bundled fonts and licences
    │           ├── images/         Icons and event artwork
    │           └── js/             Shared scripts and customer/admin modules
    └── test/
        ├── java/com/bookmatrix/
        │   ├── integration/        MySQL and MockMvc tests
        │   ├── support/            Shared test setup
        │   └── unit/               Unit tests
        └── resources/              Test configuration
```

Customer HTML pages sit directly under `src/main/resources/static/`. The local `.env`, MySQL data and generated `target/` build output are kept outside Git.

## Documentation

| Document | Contents |
|---|---|
| [Setup guide](docs/SETUP.md) | MySQL commands, Windows startup and browser tests |
| [Booking review and fixes](docs/FRONTEND_BACKEND_REVIEW.md) | Booking and admission changes with regression test coverage |
| [Architecture](docs/ARCHITECTURE.md) | design decisions, request flow, security model |
| [Database design](docs/DATABASE.md) | tables, ER diagram, constraints, indexes, transactions |
| [API reference](docs/API.md) | every endpoint with inputs, responses and errors |
| [Java syllabus guide](docs/SYLLABUS_MAPPING.md) | each Java topic → file, method, how to demo it |
| [Test report](docs/TEST_REPORT.md) | executed tests and results |
| [Project synopsis](docs/PROJECT_SYNOPSIS.md) | synopsis for submission |
| [Viva questions](docs/VIVA_QUESTIONS.md) | likely viva questions with short answers |
| [Project demo](docs/PROJECT_DEMO.md) | 3–5 minute demo script |

---

## Project team

- [rxshil0612](https://github.com/rxshil0612)
- [BhanuBhasker](https://github.com/BhanuBhasker)

## Troubleshooting

| Symptom | Fix |
|---|---|
| Log shows "BookMatrix cannot use the MySQL database right now" and API calls return 503 | MySQL is stopped or `.env` is wrong. Start MySQL and check the port, username and password in `.env`. Restart BookMatrix if you edited `.env`. |
| `Access denied for user 'bookmatrix'` | Check the MySQL port and the existing account's password in `.env`. The setup script only sets a password when creating a user. |
| `Your password does not satisfy the current policy requirements` when running the setup script | Try a longer password with uppercase and lowercase letters, a number and a symbol. Use the same password in both local files. |
| Log warns "No administrator exists yet" | Set `BOOKMATRIX_ADMIN_EMAIL`/`BOOKMATRIX_ADMIN_PASSWORD` in `.env` and restart. |
| "Too many failed login attempts" | Wait five minutes after five failed attempts. |
| Port 8080 already in use | Set `PORT=8081` in `.env`, restart and open `http://localhost:8081`. |
| Integration tests fail with "must only ever run against a *_test database" | `TEST_DB_URL` must point at a database whose name ends with `_test`. |
| Playwright cannot find Chrome | Install Google Chrome, or run `npx playwright install chromium` and then set `PW_CHANNEL` to `chromium` before running the suite. |
| CSV import says "not valid UTF-8" | In Excel use *Save As → CSV UTF-8*. |
