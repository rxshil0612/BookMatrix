package com.bookmatrix.service;

import com.bookmatrix.config.BookMatrixProperties;
import com.bookmatrix.dao.EventDao;
import com.bookmatrix.dao.ParticipationDao;
import com.bookmatrix.db.Database;
import com.bookmatrix.dto.Views.EventView;
import com.bookmatrix.exception.*;
import com.bookmatrix.model.Event;
import com.bookmatrix.model.EventDisplayStatus;
import com.bookmatrix.util.TimeProvider;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.sql.Connection;
import java.sql.SQLException;
import java.time.LocalDateTime;
import java.util.List;

@Service
public class ParticipationService {
    private final Database db;
    private final EventDao events;
    private final ParticipationDao activity;
    private final TimeProvider time;
    private final int max;

    public ParticipationService(Database db, EventDao events, ParticipationDao activity, TimeProvider time,
                                BookMatrixProperties properties) {
        this.db = db;
        this.events = events;
        this.activity = activity;
        this.time = time;
        this.max = properties.maxTicketsPerBooking();
    }

    public record Summary(long unread, List<Long> saved) {}
    public record Inbox(long unread, List<ParticipationDao.Notice> notices, List<ParticipationDao.Waiting> waiting) {}
    public record Feedback(double average, boolean eligible, List<ParticipationDao.Review> reviews) {}

    public Summary summary(long user) {
        return db.query(c -> new Summary(activity.unread(c,user), activity.saved(c,user)));
    }

    public Inbox inbox(long user, long before) {
        return db.query(c -> new Inbox(activity.unread(c,user), activity.notices(c,user,before),
                activity.waiting(c,user,time.now())));
    }

    public void read(long user, Long id) {
        db.query(c -> activity.read(c,user,id));
    }

    @Scheduled(initialDelay = 20000, fixedDelay = 60000)
    public void reminders() {
        db.inTransaction(c -> {
            activity.reminders(c,time.now());
            return null;
        });
    }

    public List<EventView> saved(long user) {
        LocalDateTime now = time.now();
        return db.query(c -> events.wishlist(c,user).stream().map(e -> EventView.from(e,now,max)).toList());
    }

    private Event event(Connection c, long id, boolean lock) throws SQLException {
        return (lock ? events.findByIdForUpdate(c,id) : events.findById(c,id))
                .filter(event -> event.isPubliclyVisible()).orElseThrow(() -> new EventNotFoundException(id));
    }

    public void save(long user, long id) {
        db.inTransaction(c -> {
            event(c,id,true);
            activity.save(c,user,id,time.now());
            return null;
        });
    }

    public void remove(long user, long id) {
        db.query(c -> activity.unsave(c,user,id));
    }

    public void join(long user, long id, int quantity) {
        db.inTransaction(c -> {
            Event e = event(c,id,true);
            if (quantity < 1 || quantity > Math.min(max,e.getCapacity()))
                throw ValidationException.forField("quantity","Choose a valid number of tickets.");
            LocalDateTime now = time.now();
            if (e.getDisplayStatus(now) != EventDisplayStatus.SOLD_OUT && !(e.isBookable(now) && quantity > e.getAvailableTickets()))
                throw new ConflictException("NOT_WAITLISTABLE","Availability changed. Refresh the event to see your options.");
            if (activity.waiting(c,user,now).stream().anyMatch(w -> w.eventId() == id))
                throw new ConflictException("ALREADY_WAITING","You already joined this waiting list.");
            activity.join(c,user,id,quantity,now);
            return null;
        });
    }

    public void leave(long user, long id) {
        db.inTransaction(c -> {
            event(c,id,true);
            if (activity.leave(c,user,id) == 0)
                throw new ConflictException("OFFER_CHANGED","Check notifications for a current offer.");
            return null;
        });
    }

    public Feedback feedback(long user, long id) {
        return db.query(c -> {
            Event e = event(c,id,false);
            var list = activity.reviews(c,user,id);
            boolean eligible = user > 0 && e.getDisplayStatus(time.now()) == EventDisplayStatus.COMPLETED
                    && activity.attended(c,user,id);
            return new Feedback(list.stream().mapToInt(review -> review.rating()).average().orElse(0), eligible, list);
        });
    }

    public void review(long user, long id, int rating, String text) {
        String body = text == null ? "" : text.strip();
        if (rating < 1 || rating > 5 || body.isEmpty() || body.length() > 1000)
            throw ValidationException.forField("review","Choose 1 to 5 stars and write up to 1,000 characters.");
        db.inTransaction(c -> {
            Event e = event(c,id,true);
            LocalDateTime now = time.now();
            if (e.getDisplayStatus(now) != EventDisplayStatus.COMPLETED || !activity.attended(c,user,id))
                throw new UnauthorizedActionException("Only checked-in attendees can review a completed event.");
            activity.review(c,user,id,rating,body,now);
            return null;
        });
    }
}
