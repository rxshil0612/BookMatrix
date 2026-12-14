package com.bookmatrix.unit;

import com.bookmatrix.dao.SeatDao.SeatRow;
import com.bookmatrix.exception.InsufficientTicketsException;
import com.bookmatrix.service.SeatPlanner;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SeatPlannerTest {
    @Test
    void rejectsInvalidRowWidthAndTicketCount() {
        var seats = List.of(new SeatRow("A1", false));
        assertThatIllegalArgumentException().isThrownBy(() -> SeatPlanner.suggest(seats, 0, 1));
        assertThatIllegalArgumentException().isThrownBy(() -> SeatPlanner.suggest(seats, 1, 0));
        assertThatIllegalArgumentException().isThrownBy(() -> SeatPlanner.suggest(seats, 1, -1));
    }

    @Test
    void rejectsRequestsLargerThanTheAvailableInventory() {
        var seats = List.of(new SeatRow("A1", true), new SeatRow("A2", false));
        assertThatThrownBy(() -> SeatPlanner.suggest(seats, 2, 2))
                .isInstanceOf(InsufficientTicketsException.class);
    }

    @Test
    void splitSeatsUseNumericOrderAcrossDoubleDigitLabels() {
        var seats = IntStream.rangeClosed(1, 12)
                .mapToObj(n -> new SeatRow("A" + n, n != 2 && n != 10)).toList();
        var result = SeatPlanner.suggest(seats, 12, 2);
        assertThat(result.together()).isFalse();
        assertThat(result.seats()).containsExactly("A2", "A10");
    }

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
