package com.bookmatrix.integration;

import com.bookmatrix.demo.JdbcDemo;
import com.bookmatrix.demo.DemoContext;
import com.bookmatrix.support.IntegrationTestBase;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;

import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Dashboard statistics and the JDBC demo. */
class DashboardAndJdbcApiTest extends IntegrationTestBase {

    @Value("${spring.datasource.url}") String dbUrl;
    @Value("${spring.datasource.username}") String dbUser;
    @Value("${spring.datasource.password}") String dbPassword;

    @Test
    void dashboardReflectsRealData() throws Exception {
        Client admin = newAdmin();
        doGet(admin, "/api/admin/dashboard").andExpect(jsonPath("$.data.counts.total_bookings").value(0))
                .andExpect(jsonPath("$.data.revenue").value(0));
        long id = createUpcomingEvent("Dash", 10, "250");
        Client member = newMember();
        String ref = bookAndPay(member, id, 2);
        bookAndPay(member, id, 1);
        doPost(member, "/api/bookings/" + ref + "/cancel", null).andExpect(status().isOk());
        doPost(member, "/api/bookings/" + book(member, id, 1) + "/pay", card("4000 0000 0000 0002"))   // one declined attempt
                .andExpect(status().isPaymentRequired());
        JsonNode d = body(doGet(admin, "/api/admin/dashboard")).at("/data");
        assertThat(d.at("/counts/total_bookings").asLong()).isEqualTo(3);
        assertThat(d.at("/counts/pending_bookings").asLong()).isEqualTo(1);
        assertThat(d.at("/counts/held_tickets").asLong()).isEqualTo(1);
        assertThat(d.at("/counts/successful_payments").asLong()).isEqualTo(2);
        assertThat(d.at("/counts/failed_payments").asLong()).isEqualTo(1);
        assertThat(d.at("/counts/refunds").asLong()).isEqualTo(1);
        assertThat(d.at("/counts/confirmed_bookings").asLong()).isEqualTo(1);
        assertThat(d.at("/counts/cancelled_bookings").asLong()).isEqualTo(1);
        assertThat(d.at("/counts/tickets_sold").asLong()).isEqualTo(1);
        assertThat(d.at("/counts/available_inventory").asLong()).as("10 - 1 sold - 1 held").isEqualTo(8);
        assertThat(d.at("/revenue").decimalValue()).isEqualByComparingTo("250");
        assertThat(d.at("/refunded").decimalValue()).isEqualByComparingTo("500");
        assertThat(d.at("/inconsistentEvents").asInt()).isZero();
        assertThat(d.at("/topEvents/0/title").asText()).isEqualTo("Dash");
        assertThat(d.at("/topEvents/0/ticketsSold").asLong()).isEqualTo(1);
        assertThat(d.at("/ticketsByCategory/Music").asLong()).isEqualTo(1);
        doGet(admin, "/api/admin/inventory").andExpect(jsonPath("$.data[0].consistent").value(true))
                .andExpect(jsonPath("$.data[0].confirmedTickets").value(1));
        doGet(admin, "/api/admin/activity?limit=5").andExpect(jsonPath("$.data.length()").value(5));
    }

    @Test
    void jdbcDemoRunsAgainstMySql() throws Exception {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        new JdbcDemo().run(new DemoContext(new PrintStream(buffer, true, StandardCharsets.UTF_8), dbUrl, dbUser, dbPassword));
        String out = buffer.toString(StandardCharsets.UTF_8);
        assertThat(out).contains("executeUpdate() returned 1", "rows matched: 0", "after rollback=4", "Connection closed");
    }
}
