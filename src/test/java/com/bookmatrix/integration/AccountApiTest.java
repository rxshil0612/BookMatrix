package com.bookmatrix.integration;

import com.bookmatrix.model.Role;
import com.bookmatrix.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.lang.NonNull;
import org.springframework.mock.web.MockMultipartFile;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Profile, password change and account closure. */
class AccountApiTest extends IntegrationTestBase {
    @Test
    void profilePhotoPersistsPrivatelyAndCanBeReplacedOrRemoved() throws Exception {
        Client member = newMember();
        Client other = newMember();
        String path = "/api/me/avatar";
        doGet(member, "/api/me").andExpect(jsonPath("$.data.hasAvatar").value(false));
        doGet(anonymous(), path).andExpect(status().isUnauthorized());
        mvc.perform(multipart(path).file(photo(0xffa100)).session(member.session()))
                .andExpect(status().isForbidden());
        uploadPhoto(member, photo(0xffa100)).andExpect(status().isOk());
        doGet(member, "/api/auth/session").andExpect(jsonPath("$.data.user.hasAvatar").value(true));
        doGet(other, path).andExpect(status().isNotFound());
        byte[] first = doGet(member, path).andExpect(status().isOk())
                .andExpect(content().contentType("image/png"))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andReturn().getResponse().getContentAsByteArray();
        BufferedImage normalized = ImageIO.read(new ByteArrayInputStream(first));
        assertThat(normalized.getWidth()).isEqualTo(192);
        assertThat(normalized.getHeight()).isEqualTo(192);

        uploadPhoto(member, new MockMultipartFile("photo", "broken.png", "image/png", new byte[]{1, 2, 3}))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.fields.photo").exists());
        doGet(member, path).andExpect(content().bytes(first));
        uploadPhoto(member, photo(0x1133ff)).andExpect(status().isOk());
        byte[] replacement = doGet(member, path).andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        assertThat(replacement).isNotEqualTo(first);
        doDelete(member, path, null).andExpect(status().isOk());
        doGet(member, path).andExpect(status().isNotFound());
        doGet(member, "/api/me").andExpect(jsonPath("$.data.hasAvatar").value(false));
    }

    private org.springframework.test.web.servlet.ResultActions uploadPhoto(Client member, @NonNull MockMultipartFile photo)
            throws Exception {
        return mvc.perform(multipart("/api/me/avatar").file(photo).session(member.session())
                .header("X-CSRF-Token", member.csrf()));
    }

    private static @NonNull MockMultipartFile photo(int rgb) throws Exception {
        var image = new BufferedImage(40, 24, BufferedImage.TYPE_INT_RGB);
        image.setRGB(20, 12, rgb);
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(image, "png", bytes);
        return new MockMultipartFile("photo", "photo.png", "image/png", bytes.toByteArray());
    }


    @Test
    void profileUpdateAndValidation() throws Exception {
        Client member = newMember();
        doPatch(member, "/api/me", Map.of("fullName", "  Meera   Iyer ", "phone", "+91 90000 11111"))
                .andExpect(jsonPath("$.data.fullName").value("Meera Iyer"))
                .andExpect(jsonPath("$.data.phone").value("+91 90000 11111"));
        doPatch(member, "/api/me", Map.of("fullName", "M", "phone", "call me"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.fields.fullName").exists()).andExpect(jsonPath("$.error.fields.phone").exists());
    }

    @Test
    void passwordChange() throws Exception {
        String email = uniqueEmail("pw");
        createUser(email, Role.USER);
        Client member = login(email);
        doPut(member, "/api/me/password", Map.of("currentPassword", "wrong-one1", "newPassword", "brandnew99", "confirmPassword", "brandnew99"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.fields.currentPassword").exists());
        doPut(member, "/api/me/password", Map.of("currentPassword", PASSWORD, "newPassword", "short", "confirmPassword", "short"))
                .andExpect(status().isBadRequest());
        doPut(member, "/api/me/password", Map.of("currentPassword", PASSWORD, "newPassword", PASSWORD, "confirmPassword", PASSWORD))
                .andExpect(status().isBadRequest());
        doPut(member, "/api/me/password", Map.of("currentPassword", PASSWORD, "newPassword", "brandnew99", "confirmPassword", "brandnew99"))
                .andExpect(status().isOk());
        login(email, "brandnew99");
        doPost(anonymous(), "/api/auth/login", Map.of("email", email, "password", PASSWORD)).andExpect(status().isUnauthorized());
    }

    @Test
    void closingAccountWithoutBookingsDeletesIt() throws Exception {
        String email = uniqueEmail("leaver");
        createUser(email, Role.USER);
        Client member = login(email);
        doDelete(member, "/api/me", Map.of("password", PASSWORD, "confirmation", "nope")).andExpect(status().isBadRequest());
        doDelete(member, "/api/me", Map.of("password", "wrongpass1", "confirmation", "DELETE")).andExpect(status().isBadRequest());
        doDelete(member, "/api/me", Map.of("password", PASSWORD, "confirmation", "DELETE"))
                .andExpect(jsonPath("$.data.outcome").value("DELETED"));
        java.util.Optional<com.bookmatrix.model.User> gone = db.query(c -> userDao.findByEmail(c, email));
        assertThat(gone).isEmpty();
    }

    @Test
    void closingAccountWithBookingsDeactivatesAndReleasesUpcomingTickets() throws Exception {
        String email = uniqueEmail("leaver2");
        createUser(email, Role.USER);
        Client member = login(email);
        long event = createUpcomingEvent("Will Release", 10, "100");
        doPost(member, "/api/bookings", Map.of("eventId", event, "quantity", 3)).andExpect(status().isCreated());
        assertThat(ticketsSold(event)).isEqualTo(3);
        doDelete(member, "/api/me", Map.of("password", PASSWORD, "confirmation", "DELETE"))
                .andExpect(jsonPath("$.data.outcome").value("DEACTIVATED"))
                .andExpect(jsonPath("$.data.bookingsCancelled").value(1));
        assertThat(ticketsSold(event)).isZero();
        assertThat(countRows("SELECT COUNT(*) FROM bookings WHERE event_id = ?", event)).isEqualTo(1);   // history kept
        doPost(anonymous(), "/api/auth/login", Map.of("email", email, "password", PASSWORD)).andExpect(status().isUnauthorized());
    }

    @Test
    void onlyAdminCannotCloseTheirAccount() throws Exception {
        Client admin = newAdmin();
        doDelete(admin, "/api/me", Map.of("password", PASSWORD, "confirmation", "DELETE"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("LAST_ADMIN"));
    }
}
