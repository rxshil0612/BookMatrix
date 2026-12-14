# Booking review and fixes

13 December 2026 · BookMatrix

## What changed

| Scenario reproduced in the first review | Current behaviour | Regression check |
|---|---|---|
| An administrator could refund seats A1 and A2 after A1 was scanned. Closing the account could also release a used ticket. | Check-in and cancellation lock the same booking. Once any pass is used, the entire booking remains in place. Account closure waits until the event ends. Cancelling the whole event is still possible. | A simultaneous scan and cancellation produce one winner. A rejected closure leaves earlier bookings, payments and the waiting list intact. |
| After a lost response, the customer reviewed three tickets and received the earlier one-ticket confirmation. | A matching retry returns the original booking. If the event, quantity or seats differ, the page links to the saved order and offers a separate booking. | Chrome interrupts delivery after the first save. Java also verifies seat order and letter case. |
| Changing the start to 20:35 left a hold payable until 20:43:54. | Rescheduling caps pending holds at the earlier deadline. Both paid and free confirmations check the current event start. Checkout refreshes the timer without clearing the form. | Tests cover earlier and later moves, stale deadlines, free offers and an open checkout. |
| An event reviewed as free became a ₹900 hold without another confirmation. | The site sends the price shown at review. Java compares it with the current price under the event lock. If it differs, the page displays the new total before reserving anything. | Java checks free-to-paid, paid-to-paid and paid-to-free changes. Chrome checks the second confirmation. |
| A six-minute window was described as ten minutes and a closed refund window appeared open. | Java supplies the hold limit, current time, event start and cancellation deadline. The review explains the shorter window and whether the refund cutoff has passed. | Chrome checks six-minute and next-day starts. Java checks the stored expiry. |
| The page continued to promise three tickets after a direct booking removed the request. | The page warns before a direct booking removes a queued request. After confirmation it reloads the panel. A separate offer that already holds seats stays intact. | Chrome compares the panel with notifications. Java checks a released paid hold, a changed queue and an existing offer. |

## Where to check the implementation

- [BookingService](../src/main/java/com/bookmatrix/service/BookingService.java) checks the review, handles retries and controls cancellation.
- [BookingDao](../src/main/java/com/bookmatrix/dao/BookingDao.java) checks admission and updates deadlines. [EventService](../src/main/java/com/bookmatrix/service/EventService.java) applies the deadline change during an event edit.
- [Event page](../src/main/resources/static/js/pages/event.js) and [checkout](../src/main/resources/static/js/pages/checkout.js) show the booking terms and respond to changes.
- [BookingReviewTest](../src/test/java/com/bookmatrix/integration/BookingReviewTest.java), [ConcurrencyIntegrationTest](../src/test/java/com/bookmatrix/integration/ConcurrencyIntegrationTest.java) and [Chrome scenarios](../e2e/tests/15-booking-review.spec.js) cover the fixes.

The original review used temporary accounts, a disposable MySQL server and demo payments. See the [test report](TEST_REPORT.md) for the latest full run.
