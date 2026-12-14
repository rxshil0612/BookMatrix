package com.bookmatrix.integration;

import com.bookmatrix.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class BookingReviewTest extends IntegrationTestBase {

    @Test
    void firstScanProtectsTheWholePaidGroupAndAccountClosureRollsBack() throws Exception {
        Client buyer = newMember(), other = newMember(), admin = newAdmin();
        long earlierId = createUpcomingEvent("Keep this booking too", 4, "0");
        book(buyer, earlierId, 1);
        long event = createEvent("Paid group", now().plusHours(1), 2, "450");
        String ref = bookAndPay(buyer, event, 2);
        doPost(other, "/api/me/waitlist/" + event, Map.of("quantity", 2)).andExpect(status().isOk());
        String token = body(doGet(buyer, "/api/bookings/" + ref + "/tickets")).at("/data/0/token").asText();
        doPost(admin, "/api/admin/events/" + event + "/check-in", Map.of("token", token)).andExpect(status().isOk());

        doPost(admin, "/api/admin/bookings/" + ref + "/cancel", null).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("ALREADY_CHECKED_IN"));
        doDelete(buyer, "/api/me", Map.of("confirmation", "DELETE", "password", PASSWORD))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("ALREADY_CHECKED_IN"));
        doGet(admin, "/api/admin/bookings/" + ref).andExpect(jsonPath("$.data.checkedIn").value(true))
                .andExpect(jsonPath("$.data.status").value("CONFIRMED"));
        doGet(buyer, "/api/bookings/" + ref).andExpect(status().isOk());
        assertThat(ticketsSold(earlierId)).isOne();
        assertThat(ticketsSold(event)).isEqualTo(2);
        assertThat(countRows("SELECT COUNT(*) FROM payments WHERE kind='REFUND'")).isZero();
        assertThat(countRows("SELECT COUNT(*) FROM waitlist WHERE event_id=? AND booking_id IS NULL", event)).isOne();
    }

    @Test
    void retryComparesQuantityAndEventBeforeReturningTheOriginalOrder() throws Exception {
        Client buyer = newMember();
        long id = createUpcomingEvent("First event", 4, "0");
        long other = createUpcomingEvent("Second event", 4, "0");
        String key = "same-order-123";
        String ref = body(doPost(buyer, "/api/bookings", Map.of("eventId", id, "quantity", 1, "requestKey", key)))
                .at("/data/booking/reference").asText();
        for (long event : List.of(id, other)) {
            doPost(buyer, "/api/bookings", Map.of("eventId", event, "quantity", event == id ? 3 : 1, "requestKey", key))
                    .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("BOOKING_REQUEST_CHANGED"))
                    .andExpect(jsonPath("$.error.fields.reference").value(ref));
        }
        assertThat(ticketsSold(id)).isOne();
        assertThat(ticketsSold(other)).isZero();
    }

    @Test
    void retryNormalisesSeatCaseAndOrderButRejectsSubstitutions() throws Exception {
        Client buyer = newMember(), admin = newAdmin();
        var form = eventForm("Seat order", now().plusDays(1), 100, 12);
        form.put("seatingType", "RESERVED");
        form.put("seatRows", 1);
        form.put("seatsPerRow", 12);
        long id = body(doPost(admin, "/api/admin/events", form).andExpect(status().isCreated())).at("/data/id").asLong();
        String key = "retry-seats-123";
        doPost(buyer, "/api/bookings", Map.of("eventId", id, "seats", List.of("A10", "A2"), "requestKey", key))
                .andExpect(status().isCreated());
        doPost(buyer, "/api/bookings", Map.of("eventId", id, "seats", List.of("a2", "a10"), "requestKey", key))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.duplicate").value(true));
        doPost(buyer, "/api/bookings", Map.of("eventId", id, "seats", List.of("A2", "A3"), "requestKey", key))
                .andExpect(status().isConflict());
        assertThat(ticketsSold(id)).isEqualTo(2);
    }

    @Test
    void shorteningTheEventWindowCapsHoldsAndMovingLaterNeverExtendsThem() throws Exception {
        Client buyer = newMember(), admin = newAdmin();
        long id = createUpcomingEvent("Edited show", 3, "150");
        String ref = book(buyer, id, 1);
        LocalDateTime earlier = now().plusMinutes(5).truncatedTo(ChronoUnit.MINUTES);
        for (LocalDateTime start : List.of(earlier, earlier.plusDays(2))) {
            doPut(admin, "/api/admin/events/" + id, eventForm("Edited show", start, 150, 3)).andExpect(status().isOk());
            String expiry = body(doGet(buyer, "/api/bookings/" + ref)).at("/data/holdExpiresAt").asText();
            assertThat(LocalDateTime.parse(expiry)).isEqualTo(earlier);
        }
    }

    @Test
    void evenAnOldDeadlineCannotAuthoriseLatePaymentOrFreeAcceptance() throws Exception {
        Client buyer = newMember(), next = newMember();
        long paid = createUpcomingEvent("Paid hold", 1, "125");
        long free = createUpcomingEvent("Free offer", 1, "0");
        String charge = book(buyer, paid, 1);
        String first = book(buyer, free, 1);
        doPost(next, "/api/me/waitlist/" + free, Map.of("quantity", 1)).andExpect(status().isOk());
        doPost(buyer, "/api/bookings/" + first + "/cancel", null).andExpect(status().isOk());
        String offer = body(doGet(next, "/api/me/notifications")).at("/data/waiting/0/reference").asText();
        db.query(c -> {
            try (var ps = c.prepareStatement("UPDATE events SET starts_at=? WHERE id IN (?,?)")) {
                ps.setObject(1, now().minusSeconds(10));
                ps.setLong(2, paid);
                ps.setLong(3, free);
                return ps.executeUpdate();
            }
        });
        doPost(buyer, "/api/bookings/" + charge + "/pay", GOOD_CARD).andExpect(status().isConflict());
        doPost(next, "/api/bookings/" + offer + "/accept", null).andExpect(status().isConflict());
        assertThat(countRows("SELECT COUNT(*) FROM payments")).isZero();
    }

    @Test
    void aTimeChangeDuringReviewRequiresAnotherConfirmation() throws Exception {
        Client buyer = newMember(), admin = newAdmin();
        LocalDateTime original = now().plusDays(3);
        long id = createEvent("New show time", original, 4, "250");
        doPut(admin, "/api/admin/events/" + id, eventForm("New show time", now().plusHours(1), 250, 4))
                .andExpect(status().isOk());
        doPost(buyer, "/api/bookings", Map.of("eventId", id, "quantity", 1, "reviewedStartsAt", original.toString()))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("START_CHANGED"));
        assertThat(ticketsSold(id)).isZero();
    }

    @Test
    void directBookingDoesNotRemoveAnOfferThatAlreadyHoldsTickets() throws Exception {
        Client buyer = newMember(), next = newMember();
        long id = createUpcomingEvent("Offer and direct booking", 3, "0");
        String original = book(buyer, id, 3);
        doPost(next, "/api/me/waitlist/" + id, Map.of("quantity", 2)).andExpect(status().isOk());
        doPost(buyer, "/api/bookings/" + original + "/cancel", null).andExpect(status().isOk());
        String ref = body(doGet(next, "/api/me/notifications")).at("/data/waiting/0/reference").asText();
        assertThat(ref).isNotBlank();
        doGet(next, "/api/bookings/review?eventId=" + id).andExpect(jsonPath("$.data.waitingQuantity").value(0));
        doPost(next, "/api/bookings", Map.of("eventId", id, "quantity", 1, "reviewedWaitingQuantity", 0))
                .andExpect(status().isCreated());
        doGet(next, "/api/me/notifications").andExpect(jsonPath("$.data.waiting[0].reference").value(ref));
        assertThat(ticketsSold(id)).isEqualTo(3);
    }

    @Test
    void priceChangesRequireFreshConsentBeforeInventoryChanges() throws Exception {
        Client buyer = newMember(), admin = newAdmin();
        long id = createUpcomingEvent("Ticket price review", 5, "0");
        int previous = 0;
        for (int price : List.of(900, 950, 0)) {
            doPut(admin, "/api/admin/events/" + id, eventForm("Ticket price review", now().plusDays(1), price, 5))
                    .andExpect(status().isOk());
            doPost(buyer, "/api/bookings", Map.of("eventId", id, "quantity", 1, "reviewedUnitPrice", previous))
                    .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("PRICE_CHANGED"));
            assertThat(ticketsSold(id)).isZero();
            previous = price;
        }
        doPost(buyer, "/api/bookings", Map.of("eventId", id, "quantity", 1, "reviewedUnitPrice", 0))
                .andExpect(status().isCreated());
    }

    @Test
    void reviewUsesServerDeadlinesAndDetectsAQueueChange() throws Exception {
        Client buyer = newMember(), other = newMember();
        LocalDateTime start = now().plusMinutes(6);
        long id = createEvent("Short hold", start, 3, "25");
        book(other, id, 2);
        doPost(buyer, "/api/me/waitlist/" + id, Map.of("quantity", 3)).andExpect(status().isOk());
        var terms = body(doGet(buyer, "/api/bookings/review?eventId=" + id).andExpect(status().isOk())).path("data");
        assertThat(terms.path("waitingQuantity").asInt()).isEqualTo(3);
        assertThat(LocalDateTime.parse(terms.path("cancellationDeadline").asText())).isEqualTo(start.minusHours(2));
        doPost(buyer, "/api/bookings", Map.of("eventId", id, "quantity", 1, "reviewedWaitingQuantity", 0))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("WAITLIST_CHANGED"));
        var saved = body(doPost(buyer, "/api/bookings", Map.of("eventId", id, "quantity", 1, "reviewedWaitingQuantity", 3))
                .andExpect(status().isCreated()));
        assertThat(LocalDateTime.parse(saved.at("/data/booking/holdExpiresAt").asText())).isEqualTo(start);
        assertThat(saved.path("message").asText()).contains("held until");
        doGet(buyer, "/api/me/notifications").andExpect(jsonPath("$.data.waiting").isEmpty());
        doPost(buyer, "/api/bookings/" + saved.at("/data/booking/reference").asText() + "/cancel", null)
                .andExpect(status().isOk());
        doGet(buyer, "/api/me/notifications").andExpect(jsonPath("$.data.waiting").isEmpty());
    }
}
