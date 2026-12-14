package com.bookmatrix.fileio;

import com.bookmatrix.exception.CsvFormatException;
import org.springframework.core.io.ClassPathResource;

import java.io.IOException;
import java.io.InputStreamReader;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/** Shift the entire fixture by whole weeks to preserve weekdays and event durations. */
final class SampleEvents {
    private SampleEvents() { }

    static String forDate(LocalDate today) {
        var resource = new ClassPathResource("samples/sample-events.csv");
        try (var reader = new InputStreamReader(resource.getInputStream(), StandardCharsets.UTF_8)) {
            var records = CsvParser.parse(reader);
            var header = records.getFirst().fields();
            int start = header.indexOf("starts_at");
            int end = header.indexOf("ends_at");
            var rows = records.stream().skip(1).filter(r -> !r.isBlank()).toList();
            LocalDate first = rows.stream()
                    .map(row -> LocalDateTime.parse(row.fields().get(start)).toLocalDate())
                    .min(Comparator.naturalOrder()).orElseThrow();
            long weeks = Math.floorDiv(ChronoUnit.DAYS.between(first, today), 7) + 1;
            StringWriter output = new StringWriter();
            CsvWriter.writeRow(output, header);
            for (var row : rows) {
                var values = new ArrayList<>(row.fields());
                for (int column : List.of(start, end)) {
                    values.set(column, LocalDateTime.parse(values.get(column)).plusWeeks(weeks).toString());
                }
                CsvWriter.writeRow(output, values);
            }
            return output.toString();
        } catch (IOException | CsvFormatException ex) {
            throw new IllegalStateException("Cannot read the sample event schedule.", ex);
        }
    }
}
