package com.bookmatrix.controller;

import com.bookmatrix.security.SessionKeys;
import com.bookmatrix.security.SessionUser;
import com.bookmatrix.service.BookingService;
import com.bookmatrix.service.ParticipationService;
import com.bookmatrix.util.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class ParticipationController {
    private final ParticipationService activity;
    private final BookingService bookings;

    public ParticipationController(ParticipationService activity, BookingService bookings) {
        this.activity = activity;
        this.bookings = bookings;
    }

    @GetMapping("/me/summary")
    public ApiResponse<?> summary(SessionUser user) {
        return ApiResponse.ok(activity.summary(user.id()));
    }

    @GetMapping("/me/notifications")
    public ApiResponse<?> inbox(SessionUser user, @RequestParam(required=false) Long before) {
        return ApiResponse.ok(activity.inbox(user.id(),before == null ? Long.MAX_VALUE : before));
    }

    @PostMapping("/me/notifications/read")
    public ApiResponse<?> read(SessionUser user, @RequestParam(required=false) Long id) {
        activity.read(user.id(),id);
        return ApiResponse.message("Marked as read.");
    }

    @GetMapping("/me/wishlist")
    public ApiResponse<?> wishlist(SessionUser user) {
        return ApiResponse.ok(activity.saved(user.id()));
    }

    @PutMapping("/me/wishlist/{id}")
    public ApiResponse<?> save(SessionUser user, @PathVariable long id) {
        activity.save(user.id(),id);
        return ApiResponse.message("Saved to wishlist.");
    }

    @DeleteMapping("/me/wishlist/{id}")
    public ApiResponse<?> remove(SessionUser user, @PathVariable long id) {
        activity.remove(user.id(),id);
        return ApiResponse.message("Removed from wishlist.");
    }

    public record Group(int quantity) {}
    @PostMapping("/me/waitlist/{id}")
    public ApiResponse<?> join(SessionUser user, @PathVariable long id, @RequestBody Group group) {
        activity.join(user.id(),id,group.quantity());
        return ApiResponse.message("You're on the waiting list.");
    }

    @DeleteMapping("/me/waitlist/{id}")
    public ApiResponse<?> leave(SessionUser user, @PathVariable long id) {
        activity.leave(user.id(),id);
        return ApiResponse.message("You left the waiting list.");
    }

    @PostMapping("/bookings/{reference}/accept")
    public ApiResponse<?> accept(SessionUser user, @PathVariable String reference) {
        return ApiResponse.ok(bookings.acceptFree(user,reference),"Booking confirmed.");
    }

    @GetMapping("/events/{id}/reviews")
    public ApiResponse<?> reviews(HttpServletRequest request, @PathVariable long id) {
        SessionUser user = (SessionUser) request.getAttribute(SessionKeys.CURRENT_USER);
        return ApiResponse.ok(activity.feedback(user == null ? 0 : user.id(),id));
    }

    public record Review(int rating, String body) {}
    @PutMapping("/me/reviews/{id}")
    public ApiResponse<?> review(SessionUser user, @PathVariable long id, @RequestBody Review review) {
        activity.review(user.id(),id,review.rating(),review.body());
        return ApiResponse.message("Review saved.");
    }
}
