package com.bookmatrix.unit;

import com.bookmatrix.dao.SeatDao.SeatRow;
import com.bookmatrix.service.SeatPlanner;
import org.junit.jupiter.api.Test;

import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

class SeatPlannerTest {
    @Test
    void choosesAnAdjacentBlockWithoutCrossingTheCentreAisle() {
        var map = IntStream.rangeClosed(1, 10).mapToObj(n -> new SeatRow("A" + n, false)).toList();
        var suggestion = SeatPlanner.suggest(map, 10, 3);
        assertThat(suggestion.together()).isTrue();
        assertThat(suggestion.seats()).containsExactly("A3", "A4", "A5");
    }

    @Test
    void marksTheSuggestionAsSplitIfOnlySeatsAcrossTheAisleAreFree() {
        var map = IntStream.rangeClosed(1, 10)
                .mapToObj(n -> new SeatRow("A" + n, n != 5 && n != 6)).toList();
        var suggestion = SeatPlanner.suggest(map, 10, 2);
        assertThat(suggestion.together()).isFalse();
        assertThat(suggestion.seats()).containsExactly("A5", "A6");
    }
}
