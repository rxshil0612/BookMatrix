package com.bookmatrix.controller;

import com.bookmatrix.dto.Requests;
import com.bookmatrix.dto.Views.AccountClosed;
import com.bookmatrix.dto.Views.NotificationPreferences;
import com.bookmatrix.dto.Views.UserView;
import com.bookmatrix.exception.ValidationException;
import com.bookmatrix.security.SessionUser;
import com.bookmatrix.service.UserService;
import com.bookmatrix.util.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

/** "My profile". Always acts on the logged-in user — there is no user id in these URLs to tamper with. */
@RestController
@RequestMapping("/api/me")
public class ProfileController {

    private final UserService userService;

    public ProfileController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping
    public ApiResponse<UserView> me(SessionUser user) {
        return ApiResponse.ok(userService.getProfile(user));
    }

    @GetMapping("/avatar")
    public ResponseEntity<byte[]> avatar(SessionUser user) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_TYPE, MediaType.IMAGE_PNG_VALUE)
                .header("X-Content-Type-Options", "nosniff")
                .body(userService.avatar(user));
    }

    @PostMapping(path = "/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<Void> uploadAvatar(SessionUser user, @RequestParam(value = "photo", required = false) MultipartFile photo) {
        if (photo == null) throw ValidationException.forField("photo", "Choose a JPEG or PNG photo.");
        try (var source = photo.getInputStream()) {
            userService.saveAvatar(user, source, photo.getSize());
        } catch (IOException ex) {
            throw ValidationException.forField("photo", "The photo could not be read. Choose a different file.");
        }
        return ApiResponse.message("Profile photo saved.");
    }

    @DeleteMapping("/avatar")
    public ApiResponse<Void> removeAvatar(SessionUser user) {
        userService.removeAvatar(user);
        return ApiResponse.message("Profile photo removed.");
    }

    @GetMapping("/notification-preferences")
    public ApiResponse<NotificationPreferences> notificationPreferences(SessionUser user) {
        return ApiResponse.ok(userService.notificationPreferences(user));
    }

    @PutMapping("/notification-preferences")
    public ApiResponse<NotificationPreferences> saveNotificationPreferences(
            SessionUser user, @RequestBody Requests.NotificationPreferencesUpdate body) {
        return ApiResponse.ok(userService.saveNotificationPreferences(user, body), "Notification preferences saved.");
    }

    @PatchMapping
    public ApiResponse<UserView> update(SessionUser user, @RequestBody Requests.ProfileUpdate body) {
        return ApiResponse.ok(userService.updateProfile(user, body), "Profile updated.");
    }

    @PutMapping("/password")
    public ApiResponse<Void> changePassword(SessionUser user, @RequestBody Requests.PasswordChange body) {
        userService.changePassword(user, body);
        return ApiResponse.message("Password changed.");
    }

    @DeleteMapping
    public ApiResponse<AccountClosed> close(SessionUser user, @RequestBody Requests.AccountDelete body,
                                            HttpServletRequest request) {
        AccountClosed result = userService.closeAccount(user, body);
        HttpSession session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        return ApiResponse.ok(result, result.message());
    }
}
