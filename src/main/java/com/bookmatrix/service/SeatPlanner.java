package com.bookmatrix.service;

import com.bookmatrix.dao.SeatDao.SeatLabel;
import com.bookmatrix.dao.SeatDao.SeatRow;
import com.bookmatrix.exception.InsufficientTicketsException;
import java.util.Comparator;
import java.util.List;

/** Row-major seat map. Prefer a continuous block, then a compact group near the centre. */
public final class SeatPlanner {
    private SeatPlanner() {}
    public record Suggestion(List<String> seats, boolean together) {}

    public static Suggestion suggest(List<SeatRow> map, int width, int quantity) {
        if (width <= 0 || quantity <= 0) {
            throw new IllegalArgumentException("Row width and ticket quantity must be positive.");
        }
        List<SeatLabel> free = map.stream().filter(s -> !s.taken()).map(s -> SeatLabel.parse(s.label())).toList();
        if (free.size() < quantity) throw new InsufficientTicketsException(quantity, free.size());
        int aisle = width >= 10 ? (width + 1) / 2 : width;
        int rows = map.size() / width;
        // There are enough seats for a valid fallback, even when no block is contiguous.
        List<SeatLabel> best = free.subList(0, quantity);
        boolean together = false;
        int score = Integer.MAX_VALUE;
        for (int i = 0; i + quantity <= free.size(); i++) {
            SeatLabel first = free.get(i), last = free.get(i + quantity - 1);
            if (!first.row().equals(last.row()) || last.number() - first.number() != quantity - 1
                    || (first.number() <= aisle && last.number() > aisle)) continue;
            int cost = Math.abs(first.number() + last.number() - width - 1)
                    + Math.abs(2 * row(first) - rows + 1);
            if (cost < score) {
                score = cost;
                best = free.subList(i, i + quantity);
                together = true;
            }
        }
        if (!together) {
            // Evaluate each anchor's nearest neighbours, penalising row changes and aisle crossings.
            for (SeatLabel anchor : free) {
                List<SeatLabel> group = free.stream().sorted(Comparator.comparingInt(s -> distance(anchor, s, aisle)))
                        .limit(quantity).toList();
                int cost = group.stream().mapToInt(s -> distance(anchor, s, aisle)).sum();
                if (cost < score) {
                    score = cost;
                    best = group;
                }
            }
        }
        return new Suggestion(best.stream().sorted(SeatLabel.ROW_ORDER)
                .map(seat -> seat.toString()).toList(), together);
    }

    private static int row(SeatLabel s) { return s.row().charAt(0) - 'A'; }

    private static int distance(SeatLabel a, SeatLabel b, int aisle) {
        return 3 * Math.abs(row(a) - row(b)) + Math.abs(a.number() - b.number())
                + ((a.number() <= aisle) == (b.number() <= aisle) ? 0 : 2);
    }
}
