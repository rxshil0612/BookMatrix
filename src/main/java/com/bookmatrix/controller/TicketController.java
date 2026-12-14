package com.bookmatrix.controller;

import com.bookmatrix.security.SessionUser;
import com.bookmatrix.service.TicketService;
import com.bookmatrix.util.ApiResponse;
import com.bookmatrix.util.TicketRenderer;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@RestController
@RequestMapping("/api")
public class TicketController {
    private final TicketService service;

    public TicketController(TicketService service) { this.service = service; }

    public record Pass(int number, String seat, String token, String image, LocalDateTime checkedAt) {}
    public record Scan(String token) {}

    @GetMapping("/bookings/{reference}/tickets")
    public ResponseEntity<ApiResponse<List<Pass>>> passes(SessionUser user, @PathVariable String reference) throws IOException {
        var batch = service.passes(user,reference);
        List<Pass> passes = new ArrayList<>();
        for (var t : batch.tickets())
            passes.add(new Pass(t.number(), TicketService.seat(batch.booking(),t.number()),t.token(),
                    TicketRenderer.png(t.token()), t.checkedAt()));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.ok(passes));
    }

    @GetMapping("/bookings/{reference}/tickets.pdf")
    public ResponseEntity<byte[]> download(SessionUser user, @PathVariable String reference) throws IOException {
        var batch = service.passes(user,reference);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_PDF_VALUE)
                .header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=\"BookMatrix-"+batch.booking().getReference()+".pdf\"")
                .body(TicketRenderer.pdf(batch));
    }

    @PostMapping("/admin/events/{id}/verify")
    public ApiResponse<?> verify(SessionUser admin, @PathVariable long id, @RequestBody Scan scan) {
        return ApiResponse.ok(service.verify(admin,id,scan.token(),false));
    }

    @PostMapping("/admin/events/{id}/check-in")
    public ApiResponse<?> checkIn(SessionUser admin, @PathVariable long id, @RequestBody Scan scan) {
        return ApiResponse.ok(service.verify(admin,id,scan.token(),true));
    }
}
