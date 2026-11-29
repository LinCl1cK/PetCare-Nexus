package com.petcarenexus.service;

import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseAuthException;
import com.google.firebase.auth.UserRecord;
import com.petcarenexus.domain.UserRole;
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

    private static final String DEFAULT_FULL_NAME = "Pet Owner";

    private final UserRepository userRepository;
    private final FirebaseAuth firebaseAuth;

    public MeService(UserRepository userRepository, FirebaseAuth firebaseAuth) {
        this.userRepository = userRepository;
        this.firebaseAuth = firebaseAuth;
    }

    public BootstrapResponse bootstrap(AuthUser authUser, String requestedFullName) {
        Optional<UserDocument> existing = userRepository.findByUid(authUser.uid());

        if (existing.isEmpty()) {
            String fullName = resolveFullName(authUser, requestedFullName);
            UserDocument created = userRepository.createUserIfAbsent(
                    authUser.uid(), fullName, authUser.email(), UserRole.OWNER);

            syncClaims(created);
            return toResponse(created, authUser);
        }

        // Existing user: never overwrite the stored role or clinicId (e.g. an existing CLINIC_ADMIN).
        UserDocument stored = existing.get();
        syncClaims(stored);

        return toResponse(stored, authUser);
    }

    private String resolveFullName(AuthUser authUser, String requestedFullName) {
        if (requestedFullName != null && !requestedFullName.isBlank()) {
            return requestedFullName.trim();
        }

        try {
            UserRecord userRecord = firebaseAuth.getUser(authUser.uid());
            String displayName = userRecord.getDisplayName();
            if (displayName != null && !displayName.isBlank()) {
                return displayName.trim();
            }
        } catch (FirebaseAuthException ex) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR",
                    "Failed to look up user profile");
        }

        String email = authUser.email();
        if (email != null) {
            int atIndex = email.indexOf('@');
            if (atIndex > 0) {
                return email.substring(0, atIndex);
            }
        }
        return DEFAULT_FULL_NAME;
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
        String fullName = document.fullName() != null ? document.fullName() : DEFAULT_FULL_NAME;
        String email = document.email() != null ? document.email() : authUser.email();
        return new BootstrapResponse(
                document.uid(),
                fullName,
                email,
                document.role(),
                document.clinicId(),
                document.createdAt());
    }
}
