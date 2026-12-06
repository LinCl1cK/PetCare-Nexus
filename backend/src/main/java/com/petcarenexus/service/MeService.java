package com.petcarenexus.service;

import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseAuthException;
import com.google.firebase.auth.UserRecord;
import com.petcarenexus.domain.UserRole;
import com.petcarenexus.dto.BootstrapRequest;
import com.petcarenexus.dto.BootstrapResponse;
import com.petcarenexus.exception.ApiException;
import com.petcarenexus.repository.UserRepository;
import com.petcarenexus.repository.UserRepository.UserDocument;
import com.petcarenexus.security.AuthUser;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.Optional;

@Service
public class MeService {

    private static final String DEFAULT_FIRST_NAME = "Pet";
    private static final String DEFAULT_LAST_NAME = "Owner";

    private final UserRepository userRepository;
    private final FirebaseAuth firebaseAuth;

    public MeService(UserRepository userRepository, FirebaseAuth firebaseAuth) {
        this.userRepository = userRepository;
        this.firebaseAuth = firebaseAuth;
    }

    public BootstrapResponse bootstrap(AuthUser authUser, BootstrapRequest request) {
        Optional<UserDocument> existing = userRepository.findByUid(authUser.uid());

        if (existing.isEmpty()) {
            NameParts names = resolveNames(authUser, request);
            UserDocument created = userRepository.createUserIfAbsent(
                    authUser.uid(), names.firstName(), names.lastName(), resolveEmail(authUser, request),
                    UserRole.OWNER);

            syncClaims(created);
            return toResponse(created, authUser);
        }

        // Explicit profile names may change, but role and clinic assignment remain untouched.
        UserDocument stored = existing.get();
        String firstName = clean(request != null ? request.firstName() : null);
        String lastName = clean(request != null ? request.lastName() : null);
        if (firstName != null && lastName != null) {
            stored = userRepository.updateNames(authUser.uid(), firstName, lastName);
        }
        syncClaims(stored);

        return toResponse(stored, authUser);
    }

    private NameParts resolveNames(AuthUser authUser, BootstrapRequest request) {
        String firstName = clean(request != null ? request.firstName() : null);
        String lastName = clean(request != null ? request.lastName() : null);

        if (firstName == null || lastName == null) {
            String displayName = getDisplayName(authUser.uid());
            if (displayName != null) {
                String[] parts = displayName.trim().split("\\s+", 2);
                if (firstName == null) firstName = clean(parts[0]);
                if (lastName == null && parts.length > 1) lastName = clean(parts[1]);
            }
        }

        if (firstName == null) firstName = emailLocalPart(authUser.email());
        if (firstName == null) firstName = DEFAULT_FIRST_NAME;
        if (lastName == null) lastName = firstName.equals(DEFAULT_FIRST_NAME) ? DEFAULT_LAST_NAME : "";
        return new NameParts(firstName, lastName);
    }

    private String getDisplayName(String uid) {
        try {
            UserRecord userRecord = firebaseAuth.getUser(uid);
            return clean(userRecord.getDisplayName());
        } catch (FirebaseAuthException ex) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR",
                    "Failed to look up user profile");
        }
    }

    private static String resolveEmail(AuthUser authUser, BootstrapRequest request) {
        if (authUser.email() != null && !authUser.email().isBlank()) return authUser.email();
        return request == null ? null : clean(request.email());
    }

    private static String clean(String value) {
        if (value == null || value.isBlank()) return null;
        return value.trim();
    }

    private static String emailLocalPart(String email) {
        if (email == null) return null;
        int atIndex = email.indexOf('@');
        return atIndex > 0 ? email.substring(0, atIndex) : null;
    }

    private void syncClaims(UserDocument user) {
        Map<String, Object> claims = user.clinicId() != null
                ? Map.of("role", user.role().name(), "clinicId", user.clinicId())
                : Map.of("role", user.role().name());
        try {
            firebaseAuth.setCustomUserClaims(user.uid(), claims);
        } catch (FirebaseAuthException ex) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR",
                    "Failed to update user claims");
        }
    }

    private BootstrapResponse toResponse(UserDocument document, AuthUser authUser) {
        String firstName = document.firstName();
        String lastName = document.lastName();
        String fullName = document.fullName();
        if (firstName == null && fullName != null) {
            String[] parts = fullName.trim().split("\\s+", 2);
            firstName = parts.length > 0 ? parts[0] : null;
            lastName = parts.length > 1 ? parts[1] : null;
        }
        if (fullName == null || fullName.isBlank()) {
            firstName = firstName == null ? DEFAULT_FIRST_NAME : firstName;
            lastName = lastName == null ? DEFAULT_LAST_NAME : lastName;
            fullName = (firstName + " " + lastName).trim();
        }
        String email = document.email() != null ? document.email() : authUser.email();
        return new BootstrapResponse(
                document.uid(),
                firstName,
                lastName,
                fullName,
                email,
                document.role(),
                document.clinicId(),
                document.createdAt());
    }

    private record NameParts(String firstName, String lastName) {
    }
}
