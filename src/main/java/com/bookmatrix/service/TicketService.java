package com.bookmatrix.service;

import com.bookmatrix.dao.AuditLogDao;
import com.bookmatrix.dao.BookingDao;
import com.bookmatrix.dao.TicketDao;
import com.bookmatrix.dao.TicketDao.Ticket;
import com.bookmatrix.db.Database;
import com.bookmatrix.exception.*;
import com.bookmatrix.model.Booking;
import com.bookmatrix.model.BookingStatus;
import com.bookmatrix.model.EventStatus;
import com.bookmatrix.security.SessionUser;
import com.bookmatrix.util.TimeProvider;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class TicketService {
    private final Database db;
    private final BookingDao bookings;
    private final TicketDao tickets;
    private final TimeProvider time;
    private final AuditLogDao audit;

    public TicketService(Database db, BookingDao bookings, TicketDao tickets, TimeProvider time, AuditLogDao audit) {
        this.db = db;
        this.bookings = bookings;
        this.tickets = tickets;
        this.time = time;
        this.audit = audit;
    }

    public record Passes(Booking booking, List<Ticket> tickets) {}
    public record Admission(String reference, String title, String seat, int number, LocalDateTime opensAt,
                            boolean open, LocalDateTime checkedAt) {}

    public Passes passes(SessionUser owner, String reference) {
        return db.inTransaction(c -> {
            Booking b = bookings.findByReferenceForUpdate(c, BookingService.normalizeReference(reference))
                    .filter(row -> row.getUserId() == owner.id())
                    .orElseThrow(() -> new BookingNotFoundException(reference));
            validate(b);
            return new Passes(b,tickets.issue(c,b));
        });
    }

    private static void validate(Booking b) {
        if (b.getStatus() != BookingStatus.CONFIRMED || b.getEventStatus() != EventStatus.SCHEDULED)
            throw new InvalidBookingException("This booking is not confirmed or the event was cancelled.");
    }

    public static String seat(Booking booking, int number) {
        return booking.getSeatLabels() == null ? "General admission" : booking.getSeatLabels().split(", *")[number-1];
    }

    public Admission verify(SessionUser admin, long event, String code, boolean admit) {
        if (!admin.isAdmin()) throw new UnauthorizedActionException("Administrator access is required.");
        String token = code == null ? "" : code.strip();
        if (!token.matches("[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}"))
            throw new NotFoundException("Ticket not recognised for this event.");
        return db.inTransaction(c -> {
            String reference = tickets.reference(c,token,event)
                    .orElseThrow(() -> new NotFoundException("Ticket not recognised for this event."));
            Booking b = bookings.findByReferenceForUpdate(c,reference).orElseThrow();
            validate(b);
            Ticket t = tickets.issue(c,b).stream().filter(ticket -> ticket.token().equals(token)).findFirst().orElseThrow();
            LocalDateTime now = time.now();
            LocalDateTime opens = b.getEventStartsAt().minusHours(2);
            if (!now.isBefore(b.getEventEndsAt())) throw new InvalidBookingException("This event has ended.");
            if (admit) {
                if (now.isBefore(opens)) throw new InvalidBookingException("Check-in opens two hours before the event.");
                if (!tickets.checkIn(c,token,admin.id(),now))
                    throw new ConflictException("ALREADY_USED","This ticket has already been used.");
                audit.insert(c,admin.id(),"TICKET_CHECKED_IN","BOOKING",b.getId(),reference+" #"+t.number(),now);
            }
            return new Admission(reference,b.getEventTitle(),seat(b,t.number()),t.number(),opens,
                    !now.isBefore(opens),admit ? now : t.checkedAt());
        });
    }
}
