package com.bookmatrix.dao;

import com.bookmatrix.db.JdbcDao;
import com.bookmatrix.model.Booking;
import org.springframework.stereotype.Repository;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public class TicketDao extends JdbcDao {
    public record Ticket(int number, String token, LocalDateTime checkedAt) {}

    // The booking is locked by the caller. This also issues passes for pre-migration bookings.
    public List<Ticket> issue(Connection c, Booking b) throws SQLException {
        var tickets = queryList(c, "SELECT * FROM admission_tickets WHERE booking_id=? ORDER BY ticket_number FOR UPDATE",
                r -> new Ticket(r.getInt("ticket_number"),r.getString("token"),dateTime(r,"checked_at")), b.getId());
        if (tickets.isEmpty()) {
            for (int i = 1; i <= b.getQuantity(); i++) {
                Ticket t = new Ticket(i, UUID.randomUUID().toString(), null);
                update(c,"INSERT INTO admission_tickets(booking_id,ticket_number,token) VALUES(?,?,?)",
                        b.getId(),i,t.token());
                tickets.add(t);
            }
        }
        return tickets;
    }

    public Optional<String> reference(Connection c, String token, long event) throws SQLException {
        return queryOne(c, "SELECT b.booking_ref FROM admission_tickets t JOIN bookings b ON b.id=t.booking_id "
                + "WHERE t.token=? AND b.event_id=?", r -> r.getString(1), token,event);
    }

    public boolean checkIn(Connection c, String token, long admin, LocalDateTime now) throws SQLException {
        return update(c,"UPDATE admission_tickets SET checked_at=?,checked_by=? WHERE token=? AND checked_at IS NULL",
                now,admin,token) == 1;
    }
}
