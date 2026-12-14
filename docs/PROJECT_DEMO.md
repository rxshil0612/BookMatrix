# BookMatrix demonstration

**Programming in Java · 25CSE0202 · 14–18 December 2026 · 25 marks**

Use this as a rehearsal plan. Each member should be able to change a rule, predict the effect, and explain a test in their own words.

The current walkthrough below replaces the older slide script PDF for booking rules, database table counts and test totals.

## Before presenting

1. Follow the [setup guide](SETUP.md) and check that [health](http://localhost:8080/api/health) reports both the app and database as UP.
2. Use separate browser profiles for an administrator and a member. Only use test accounts. Keep credentials off the projector.
3. In **Admin → Import & export**, download the sample CSV. On an empty installation, upload it and expect 14 imports. Upload the same file again to demonstrate duplicate handling. Skip this step on a populated shared database.
4. In **Admin → Events**, create a future Music event called **Campus Quartet** with reserved seating, one row of four seats, ₹250 per ticket, starting at least three days from now. Use a unique venue and a description. Sign in as a member in the other profile.
5. Note the starting dashboard totals. The changes below assume no other purchases occur during the demo.

## Five-minute walkthrough

| Time | Action | What to point out |
|---|---|---|
| 0:00–0:45 | Search for Campus Quartet with 4 tickets on the home page. | The group filter checks remaining capacity before pagination. It cannot guarantee adjacent seats. |
| 0:45–1:30 | Choose A1 and A2, continue, then proceed to pay. Pause on checkout. | The checkout countdown shows the payment deadline. This event is several days away, so the hold lasts up to ten minutes with the default settings. Refresh admin inventory and search for 4 again in a separate tab. The event no longer matches. |
| 1:30–2:15 | Choose UPI. Try `fail@upi` first, then `demo@bank`. Approve each in the simulation. | A decline leaves the hold available for retry. Success shows a booking reference and receipt. No money or phone request is involved. |
| 2:15–3:00 | Refresh dashboard and inventory. Open the receipt and download the ticket PDF. | Confirmed sales rise by 2 and revenue by ₹500. The hold count drops by 2. Inventory stays allocated. |
| 3:00–3:45 | Use **View booking → Cancel booking**, confirm, then repeat the four-ticket search. Save QR check-in for a separate event so this refund example remains available. | The event returns. Revenue is back to baseline. The simulated refund total rises by ₹500. |
| 3:45–5:00 | Show the seat reservation query and the test with two simultaneous A1 requests. | One request gets HTTP 201 and the other gets 409. Explain why the database must arbitrate even if the seat looked available in both browsers. |

### Expected values for Campus Quartet

| State | Confirmed | Held | Unallocated | Revenue |
|---|---:|---:|---:|---:|
| Created | 0 | 0 | 4 | ₹0 |
| At checkout or after decline | 0 | 2 | 2 | ₹0 |
| Paid | 2 | 0 | 2 | ₹500 |
| Cancelled | 0 | 0 | 4 | ₹0 |

## Optional QR check-in follow-up

Use a second event that starts within two hours. Create and confirm a test booking, then open its QR code from the member booking page. In the admin profile, open the event's **Ticket check-in** screen and verify the code before checking it in. Refresh the booking in Admin. **Cancel booking** is unavailable once any ticket in the booking has been checked in. Attempting to check in the same ticket again reports that it has already been used.

## Where to look in the code

All Java paths below start at `src/main/java/com/bookmatrix/`.

- **Search** — `service/EventService.parseCriteria` parses an optional Integer and rejects invalid group sizes. `dao/EventDao.buildWhere` builds the parameterised conditions used by both search and count.
- **Concurrency** — `service/BookingService.book` locks the event row. `dao/EventDao.reserveTickets` checks capacity. `dao/SeatDao.reserve` updates only unclaimed seats. A partial claim causes `db/Database.inTransaction` to roll back the booking and counter together.
- **Polymorphism** — `payment/PaymentGateway` defines the payment contract. `DemoPaymentGateway` implements the classroom simulation. The browser OTP is illustrative.
- **Streams** — `dao/StatsDao.inventory` separates held from confirmed quantities. `analytics/EventAnalytics.confirmedByCategory` groups the latter into a TreeMap. Explain why the stored allocation counter would overstate actual sales.
- **File handling** — `fileio/SampleEvents` shifts dates by whole weeks. `DataTransferService` checks column names and uses a HashSet for duplicate rows. `CsvParser` handles descriptions with commas and newlines.

## What the team must complete

| Assessment area | Marks | Evidence to prepare |
|---|---:|---|
| Functionality and integration | 7 | Perform the full customer and administrator journey above. |
| Reliability, testing and code quality | 4 | Show the current test result, a rejected input and how a failure is handled. |
| Repository, documentation and readiness | 4 | Verify the GitHub link and setup from a fresh clone. Retain real commits and review history. |
| Demonstration and explanation | 4 | Rehearse within the available time. Predict the numbers before refreshing. |
| Technical understanding and decisions | 4 | Trace one action through HTTP, Java, JDBC and MySQL. Explain a trade-off. |
| Communication and individual understanding | 2 | Each person explains a change they personally implemented and the evidence for it. |

The circular gives a standard team size of 3–4 members. The BookMatrix team reports receiving approval to work as a pair. Attendance and significant personal contribution still matter for each student. Each member should be able to show a substantive change they implemented and tested, explain their decisions, and point to their actual development history.

Before submission, confirm the correct GitHub repository contains the team's work and no secrets, generated builds or private backups. Submit its URL through the [official form](https://forms.gle/n6YipDZ6c246JEuA8). The evaluation window is not a stated form deadline.
