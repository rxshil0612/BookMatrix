package com.bookmatrix.integration;

import com.bookmatrix.service.BookingService;
import com.bookmatrix.service.ParticipationService;
import com.bookmatrix.support.IntegrationTestBase;
import org.apache.pdfbox.Loader;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class ParticipationApiTest extends IntegrationTestBase {
    @Autowired BookingService bookings;
    @Autowired ParticipationService participation;

    private String book(Client member, long event, int quantity, int httpStatus) throws Exception {
        return body(doPost(member, "/api/bookings", Map.of("eventId", event, "quantity", quantity,
                "requestKey", UUID.randomUUID().toString())).andExpect(status().is(httpStatus)))
                .at("/data/booking/reference").asText();
    }

    @Test
    void releasedTicketsAreHeldForTheOldestEligibleGroupAndMoveOnAfterExpiry() throws Exception {
        Client buyer = newMember(), first = newMember(), second = newMember();
        long event = createUpcomingEvent("Queue test", 2, "0");
        String original = book(buyer, event, 2, 201);
        for (Client member : List.of(first, second))
            doPost(member, "/api/me/waitlist/" + event, Map.of("quantity", 2)).andExpect(status().isOk());

        doPost(buyer, "/api/bookings/" + original + "/cancel", null).andExpect(status().isOk());
        String firstOffer = body(doGet(first, "/api/me/notifications")
                .andExpect(jsonPath("$.data.notices[0].title").value("Tickets available")))
                .at("/data/waiting/0/reference").asText();
        doGet(second, "/api/me/notifications").andExpect(jsonPath("$.data.unread").value(0));
        doGet(second, "/api/bookings/" + firstOffer).andExpect(status().isNotFound());
        book(buyer, event, 2, 409);
        setDate("UPDATE bookings SET hold_expires_at=? WHERE booking_ref=?", firstOffer);
        assertThat(bookings.expireStaleHolds()).isEqualTo(1);

        String secondOffer = body(doGet(second, "/api/me/notifications")).at("/data/waiting/0/reference").asText();
        assertThat(secondOffer).isNotBlank().isNotEqualTo(firstOffer);
        doPost(second, "/api/bookings/" + secondOffer + "/accept", null)
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("CONFIRMED"));
        doGet(second, "/api/me/notifications").andExpect(jsonPath("$.data.waiting").isEmpty());
        doPost(second, "/api/me/notifications/read", null).andExpect(status().isOk());
        doGet(second, "/api/me/summary").andExpect(jsonPath("$.data.unread").value(0));
    }

    @Test
    void individualTicketsArePrivateAndOnlyCheckedInGuestsCanReview() throws Exception {
        Client admin = newAdmin(), guest = newMember(), other = newMember();
        long event = createEvent("Entry test", now().plusHours(1), 5, "0");
        long wrongEvent = createUpcomingEvent("Different entry", 2, "0");
        String ref = book(guest, event, 2, 201);
        String endpoint = "/api/bookings/" + ref + "/tickets";
        doGet(other, endpoint).andExpect(status().isNotFound());
        var tickets = body(doGet(guest, endpoint).andExpect(status().isOk())).path("data");
        assertThat(tickets.size()).isEqualTo(2);
        String token = tickets.get(0).path("token").asText();
        assertThat(token).isNotEqualTo(tickets.get(1).path("token").asText());
        assertThat(body(doGet(guest, endpoint)).at("/data/0/token").asText()).isEqualTo(token);
        byte[] pdf = doGet(guest, endpoint + ".pdf").andExpect(status().isOk())
                .andExpect(content().contentType("application/pdf")).andReturn().getResponse().getContentAsByteArray();
        try (var ticketPdf = Loader.loadPDF(pdf)) {
            assertThat(ticketPdf.getNumberOfPages()).isEqualTo(2);
        }
        Map<String,String> scan = Map.of("token",token);
        String checkin = "/api/admin/events/" + event + "/check-in";
        doPost(other, checkin, scan).andExpect(status().isForbidden());
        doPost(admin, "/api/admin/events/" + wrongEvent + "/verify", scan).andExpect(status().isNotFound());
        doPost(admin, "/api/admin/events/" + event + "/verify", scan)
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.open").value(true));
        doPost(admin, checkin, scan).andExpect(status().isOk());
        doPost(admin, checkin, scan).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("ALREADY_USED"));
        String reviews = "/api/me/reviews/" + event;
        doPut(guest, reviews, Map.of("rating",5,"body","Great show")).andExpect(status().isForbidden());
        db.query(c -> { try (var ps = c.prepareStatement("UPDATE events SET starts_at=?,ends_at=? WHERE id=?")) {
            ps.setObject(1, now().minusHours(3));
            ps.setObject(2, now().minusHours(1));
            ps.setLong(3,event);
            return ps.executeUpdate();
        }});
        doPut(other, reviews, Map.of("rating",5,"body","Great show")).andExpect(status().isForbidden());
        doPut(guest, reviews, Map.of("rating",5,"body","Great show")).andExpect(status().isOk());
        doPut(guest, reviews, Map.of("rating",4,"body","Great show, late start")).andExpect(status().isOk());
        doGet(other, "/api/events/" + event + "/reviews").andExpect(jsonPath("$.data.average").value(4.0))
                .andExpect(jsonPath("$.data.reviews.length()").value(1));
    }

    @Test
    void wishlistNoticesAndRemindersDoNotDuplicate() throws Exception {
        Client member = newMember();
        long event = createEvent("Saved event", now().plusHours(3), 2, "0");
        for (int i = 0; i < 2; i++) doPut(member, "/api/me/wishlist/" + event, Map.of()).andExpect(status().isOk());
        doGet(member, "/api/me/wishlist").andExpect(jsonPath("$.data[0].id").value(event));
        book(member, event, 1, 201);
        participation.reminders();
        participation.reminders();
        doGet(member, "/api/me/summary").andExpect(jsonPath("$.data.unread").value(3));
        doDelete(member, "/api/me/wishlist/" + event, null).andExpect(status().isOk());
        doGet(member, "/api/me/wishlist").andExpect(jsonPath("$.data").isEmpty());
    }

    @Test
    void optionalAlertsFollowAccountPreferencesAndBookingUpdatesStillArrive() throws Exception {
        Client member = newMember();
        Client other = newMember();
        String settings = "/api/me/notification-preferences";
        doGet(member, settings).andExpect(jsonPath("$.data.eventReminders").value(true))
                .andExpect(jsonPath("$.data.lowStockAlerts").value(true));
        doPut(member, settings, Map.of("eventReminders", false)).andExpect(status().isBadRequest());
        doPut(member, settings, Map.of("eventReminders", false, "lowStockAlerts", false)).andExpect(status().isOk());
        doGet(member, settings).andExpect(jsonPath("$.data.eventReminders").value(false))
                .andExpect(jsonPath("$.data.lowStockAlerts").value(false));
        doGet(other, settings).andExpect(jsonPath("$.data.eventReminders").value(true))
                .andExpect(jsonPath("$.data.lowStockAlerts").value(true));

        long event = createEvent("Optional alerts", now().plusHours(3), 3, "0");
        doPut(member, "/api/me/wishlist/" + event, Map.of()).andExpect(status().isOk());
        book(member, event, 2, 201);
        participation.reminders();
        doGet(member, "/api/me/notifications").andExpect(jsonPath("$.data.notices.length()").value(1))
                .andExpect(jsonPath("$.data.notices[0].title").value("Booking confirmed"));

        doPut(member, settings, Map.of("eventReminders", true, "lowStockAlerts", true)).andExpect(status().isOk());
        doPut(member, "/api/me/wishlist/" + event, Map.of()).andExpect(status().isOk());
        participation.reminders();
        doGet(member, "/api/me/notifications").andExpect(jsonPath("$.data.notices.length()").value(3));
    }

    private void setDate(String sql, String ref) {
        db.query(c -> { try (var ps = c.prepareStatement(sql)) {
            ps.setObject(1,now().minusMinutes(1));
            ps.setString(2,ref);
            return ps.executeUpdate();
        }});
    }
}
