package com.bookmatrix.dao;

import com.bookmatrix.db.JdbcDao;
import com.bookmatrix.model.Booking;
import com.bookmatrix.model.Event;
import org.springframework.stereotype.Repository;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.LocalDateTime;
import java.util.List;

@Repository
public class ParticipationDao extends JdbcDao {
    public record Notice(long id, String title, String message, String link, LocalDateTime createdAt, boolean read) {}
    public record Entry(long id, long userId, int quantity) {}
    public record Waiting(long eventId, String title, int quantity, String reference, LocalDateTime expiresAt) {}
    public record Review(String author, int rating, String body, LocalDateTime updatedAt, boolean mine) {}

    private static final String NOTICE = "INSERT INTO notifications(user_id,title,message,link,created_at,dedupe_key) ";

    public long unread(Connection c, long user) throws SQLException {
        return queryLong(c, "SELECT COUNT(*) FROM notifications WHERE user_id=? AND is_read=0", user);
    }

    public List<Notice> notices(Connection c, long user, long before) throws SQLException {
        return queryList(c, "SELECT * FROM notifications WHERE user_id=? AND id<? ORDER BY id DESC LIMIT 30",
                r -> new Notice(r.getLong("id"), r.getString("title"), r.getString("message"), r.getString("link"),
                        dateTime(r,"created_at"), r.getBoolean("is_read")), user, before);
    }

    public int read(Connection c, long user, Long id) throws SQLException {
        return update(c, "UPDATE notifications SET is_read=1 WHERE user_id=? AND (? IS NULL OR id=?)", user, id, id);
    }

    public void bookingNotice(Connection c, Booking b, String title, String text, LocalDateTime now) throws SQLException {
        update(c, NOTICE + "VALUES (?,?,?,?,?,NULL)", b.getUserId(), title, b.getEventTitle() + " · " + text,
                "/booking.html?ref=" + b.getReference(), now);
    }

    public void reminders(Connection c, LocalDateTime now) throws SQLException {
        update(c, NOTICE + """
                SELECT b.user_id,'Coming up within 24 hours',e.title,CONCAT('/booking.html?ref=',b.booking_ref),
                    ?,CONCAT('reminder-',b.id,'-',e.starts_at)
                FROM bookings b JOIN events e ON e.id=b.event_id
                JOIN users u ON u.id=b.user_id LEFT JOIN user_preferences p ON p.user_id=u.id
                WHERE b.status='CONFIRMED' AND e.status='SCHEDULED' AND e.starts_at>? AND e.starts_at<=?
                  AND u.status='ACTIVE' AND COALESCE(p.event_reminders, TRUE)
                ON DUPLICATE KEY UPDATE id=notifications.id
                """, now, now, now.plusHours(24));
    }

    public void lowStock(Connection c, long event, LocalDateTime now) throws SQLException {
        update(c, NOTICE + """
                SELECT w.user_id,'Nearly sold out',CONCAT(e.title,' · ',e.capacity-e.tickets_sold,' left'),
                CONCAT('/event.html?id=',e.id),?,CONCAT('low-',e.id)
                FROM wishlist w JOIN events e ON e.id=w.event_id
                JOIN users u ON u.id=w.user_id LEFT JOIN user_preferences p ON p.user_id=u.id
                WHERE e.id=? AND e.status='SCHEDULED' AND e.starts_at>? AND e.capacity-e.tickets_sold
                    BETWEEN 1 AND GREATEST(1, FLOOR(e.capacity * 0.1))
                  AND u.status='ACTIVE' AND COALESCE(p.low_stock_alerts, TRUE)
                ON DUPLICATE KEY UPDATE id=notifications.id
                """, now, event, now);
    }

    public void eventChanged(Connection c, Event e, boolean cancelled, LocalDateTime now) throws SQLException {
        update(c, NOTICE + """
                SELECT user_id,?,?,?, ?,NULL FROM (
                  SELECT user_id FROM wishlist WHERE event_id=?
                  UNION SELECT user_id FROM waitlist WHERE event_id=? AND booking_id IS NULL
                  UNION SELECT user_id FROM bookings WHERE event_id=? AND status IN ('CONFIRMED','PENDING_PAYMENT')
                ) interested
                """, cancelled ? "Event cancelled" : "Event details updated", e.getTitle(),
                "/event.html?id=" + e.getId(), now, e.getId(), e.getId(), e.getId());
        if (cancelled) {
            update(c, NOTICE + """
                    SELECT user_id,'Refund issued',?,CONCAT('/booking.html?ref=',booking_ref),?,NULL FROM bookings
                    WHERE event_id=? AND status='CONFIRMED' AND total_amount>0
                    """, e.getTitle(), now, e.getId());
            update(c, "DELETE FROM waitlist WHERE event_id=?", e.getId());
        }
    }

    public List<Long> saved(Connection c, long user) throws SQLException {
        return queryList(c, "SELECT event_id FROM wishlist JOIN events e ON e.id=event_id WHERE user_id=? "
                + "AND archived_at IS NULL ORDER BY saved_at DESC,event_id DESC", r -> r.getLong(1), user);
    }

    public void save(Connection c, long user, long event, LocalDateTime now) throws SQLException {
        update(c, "INSERT INTO wishlist(user_id,event_id,saved_at) VALUES(?,?,?) ON DUPLICATE KEY UPDATE saved_at=saved_at",
                user, event, now);
        lowStock(c, event, now);
    }

    public int unsave(Connection c, long user, long event) throws SQLException {
        return update(c, "DELETE FROM wishlist WHERE user_id=? AND event_id=?", user, event);
    }

    public List<Waiting> waiting(Connection c, long user, LocalDateTime now) throws SQLException {
        return queryList(c, """
                SELECT w.event_id,e.title,w.quantity,b.booking_ref,b.hold_expires_at FROM waitlist w
                JOIN events e ON e.id=w.event_id LEFT JOIN bookings b ON b.id=w.booking_id
                WHERE w.user_id=? AND e.starts_at>? AND e.status='SCHEDULED' AND e.archived_at IS NULL
                  AND (w.booking_id IS NULL OR (b.status='PENDING_PAYMENT' AND b.hold_expires_at>?)) ORDER BY w.id
                """, r -> new Waiting(r.getLong(1), r.getString(2), r.getInt(3), r.getString(4),
                dateTime(r,"hold_expires_at")), user, now, now);
    }

    public void join(Connection c, long user, long event, int quantity, LocalDateTime now) throws SQLException {
        update(c, "INSERT INTO waitlist(user_id,event_id,quantity,joined_at) VALUES(?,?,?,?)", user, event, quantity, now);
    }

    public void removeQueuedForUser(Connection c, long user) throws SQLException {
        update(c, "DELETE FROM waitlist WHERE user_id=? AND booking_id IS NULL", user);
    }

    public int queuedQuantity(Connection c, long user, long event) throws SQLException {
        return queryOne(c, "SELECT quantity FROM waitlist WHERE user_id=? AND event_id=? AND booking_id IS NULL",
                rs -> rs.getInt(1), user, event).orElse(0);
    }

    public int leave(Connection c, long user, long event) throws SQLException {
        return update(c, "DELETE FROM waitlist WHERE user_id=? AND event_id=? AND booking_id IS NULL", user, event);
    }

    public List<Entry> queue(Connection c, long event, int available) throws SQLException {
        return queryList(c, """
                SELECT w.id,user_id,quantity FROM waitlist w JOIN users u ON u.id=w.user_id
                WHERE event_id=? AND booking_id IS NULL AND quantity<=? AND u.status='ACTIVE' ORDER BY w.id FOR UPDATE OF w
                """, r -> new Entry(r.getLong(1),r.getLong(2),r.getInt(3)), event, available);
    }

    public void offered(Connection c, long id, long booking) throws SQLException {
        update(c, "UPDATE waitlist SET booking_id=? WHERE id=?", booking, id);
    }

    public void finishOffer(Connection c, long booking) throws SQLException {
        update(c, "DELETE FROM waitlist WHERE booking_id=?", booking);
    }

    public boolean attended(Connection c, long user, long event) throws SQLException {
        return queryLong(c, """
                SELECT COUNT(*) FROM bookings b JOIN admission_tickets t ON t.booking_id=b.id
                WHERE b.event_id=? AND b.user_id=? AND b.status='CONFIRMED' AND t.checked_at IS NOT NULL
                """, event, user) > 0;
    }

    public List<Review> reviews(Connection c, long user, long event) throws SQLException {
        return queryList(c, """
                SELECT SUBSTRING_INDEX(u.full_name,' ',1),rating,body,r.updated_at,user_id=?
                FROM reviews r JOIN users u ON u.id=r.user_id WHERE event_id=? ORDER BY r.updated_at DESC
                """, r -> new Review(r.getString(1),r.getInt(2),r.getString(3),dateTime(r,"updated_at"),r.getBoolean(5)), user, event);
    }

    public void review(Connection c, long user, long event, int stars, String body, LocalDateTime now) throws SQLException {
        update(c, "INSERT INTO reviews(user_id,event_id,rating,body,updated_at) VALUES(?,?,?,?,?) "
                + "ON DUPLICATE KEY UPDATE rating=?,body=?,updated_at=?", user,event,stars,body,now,stars,body,now);
    }
}
