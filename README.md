![BookMatrix — Event discovery and ticket booking](docs/assets/bookmatrix.svg)

<p align="center">
  <a href="#quick-start"><strong>Quick start</strong></a> &nbsp; · &nbsp;
  <a href="docs/PROJECT_DEMO.md">Demo</a> &nbsp; · &nbsp;
  <a href="docs/ARCHITECTURE.md">Architecture</a> &nbsp; · &nbsp;
  <a href="docs/API.md">REST API</a> &nbsp; · &nbsp;
  <a href="docs/TEST_REPORT.md">Test results</a>
</p>

**BookMatrix** lets people find events, choose seats and download QR tickets. Organisers can preview an event before publishing it, track sales and scan each ticket at the door.

The application runs on **Java 21** and **Spring Boot 3.5**. It uses **JDBC** for MySQL transactions and serves the HTML, CSS and JavaScript directly.

[![BookMatrix home page with a featured concert and search by event, city and group size](docs/assets/home.png)](docs/assets/home.png)

## From search to check-in

| Stage | For attendees | For organisers |
| --- | --- | --- |
| Discover | Search by city, date, price or group size. Save favourites to a wishlist. | Save a private draft, preview the seating layout and publish the event. |
| Reserve | Choose seats or general admission. Join the waitlist if there are too few tickets. | Check how many tickets are confirmed, temporarily held or still available. |
| Pay | Complete a simulated card or UPI payment during a ten-minute hold. | Track successful payments, declines and refunds. |
| Attend | Show a QR pass or download a PDF. Review the event after attending. | Scan each ticket at the entrance and spot repeat scans. |

Waitlist offers and reminders appear in the in-app notification centre. **Checkout is a simulation** and never charges real money.

## Quick start

You’ll need JDK 21 or newer, Maven 3.9+ and MySQL 8.0.16+. The web interface requires no separate build.

```sh
git clone https://github.com/rxshil0612/BookMatrix.git
cd BookMatrix
```

1. Follow the [one-time database setup](docs/SETUP.md#installation-and-database-setup) to create the databases, configure `.env` and set the first administrator’s credentials. Use your MySQL port in both JDBC URLs.
2. Run `mvn spring-boot:run`. Open [localhost:8080](http://localhost:8080) and check that [application and database health](http://localhost:8080/api/health) both report `UP`.
3. Sign in as administrator. Under **Import & export**, download the sample CSV and upload it to add 14 events.

**Try a booking.** Register a member account in a separate browser profile, open a paid event and select two seats. Try `fail@upi` to see a decline, then retry with `demo@bank` to confirm the booking. Compare the ticket count in **Admin → Inventory** before and after cancellation.

[First administrator](docs/SETUP.md#first-administrator) · [Windows launcher](docs/SETUP.md#windows-with-the-local-bookmatrix-database) · [Test cards](docs/SETUP.md#demo-payments) · [Troubleshooting](docs/SETUP.md#troubleshooting)

## What happens when two people select the same seat?

A seat can look available in two browsers at once. BookMatrix checks the reservation again inside a single database transaction.

1. [BookingService](src/main/java/com/bookmatrix/service/BookingService.java) locks the event row and checks whether this request has already been processed.
2. [EventDao](src/main/java/com/bookmatrix/dao/EventDao.java) checks capacity. [SeatDao](src/main/java/com/bookmatrix/dao/SeatDao.java) claims only seats whose `booking_id` is still empty.
3. If even one requested seat is taken, [Database](src/main/java/com/bookmatrix/db/Database.java) rolls back the entire reservation. The customer can choose again without leaving any of the other seats on hold.

The [concurrency test](src/test/java/com/bookmatrix/integration/PaymentAndSeatApiTest.java) starts 12 requests for seats A3 and A4 together and checks that exactly one succeeds.

## Verification

| Suite | What it covers | [13 December 2026 run](docs/TEST_REPORT.md) |
| --- | --- | ---: |
| [JUnit and MockMvc](src/test/java/com/bookmatrix) | Java business rules, REST endpoints, MySQL transactions and concurrency | 159 / 159 passed |
| [Playwright in Chrome](e2e/tests) | Booking, payment, admin workflows and mobile layouts | 37 / 37 passed |

Run `mvn test` after configuring a separate `TEST_DB_URL`. **Integration tests clear the test database.** Follow the [browser test instructions](docs/SETUP.md#browser) to keep test bookings out of your development data.

## Documentation

| Area | Guides |
| --- | --- |
| Application | [Project overview](docs/PROJECT_SYNOPSIS.md) · [Five-minute walkthrough](docs/PROJECT_DEMO.md) · [Administration guide (Word)](docs/BookMatrix%20Administration%20Guide.docx) |
| Engineering | [Architecture](docs/ARCHITECTURE.md) · [Database design](docs/DATABASE.md) · [API reference](docs/API.md) · [Java backend guide (Word)](docs/BookMatrix%20Java%20Backend%20Guide.docx) |
| Java coursework | [Syllabus and Java Lab](docs/SYLLABUS_MAPPING.md) · [Viva questions](docs/VIVA_QUESTIONS.md) |
| Source | [Java packages](src/main/java/com/bookmatrix) · [Web interface](src/main/resources/static) · [Schema and migrations](src/main/resources/db) · [Setup scripts](scripts) |
