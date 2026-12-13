package com.bookmatrix.model;

/**
 * The statuses that are stored for an event.
 * Everything else (upcoming, sold out, live, completed) is derived — see {@link EventDisplayStatus}.
 */
public enum EventStatus {
    SCHEDULED,
    CANCELLED,
    DRAFT
}
