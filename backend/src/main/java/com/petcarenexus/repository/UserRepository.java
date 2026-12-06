package com.petcarenexus.repository;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.FieldValue;
import com.google.cloud.firestore.Firestore;
import com.petcarenexus.domain.UserRole;
import com.petcarenexus.exception.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ExecutionException;

@Repository
public class UserRepository {

    private static final String COLLECTION = "users";

    private final Firestore firestore;

    public UserRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    /**
     * Snapshot of a document in the {@code users} collection.
     */
    public record UserDocument(String uid, String firstName, String lastName, String fullName, String email,
                               UserRole role, String clinicId, String createdAt) {
    }

    public Optional<UserDocument> findByUid(String uid) {
        DocumentSnapshot snapshot = read(document(uid));
        if (!snapshot.exists()) {
            return Optional.empty();
        }
        return Optional.of(toUserDocument(uid, snapshot));
    }

    public UserDocument updateNames(String uid, String firstName, String lastName) {
        DocumentReference reference = document(uid);
        Map<String, Object> updates = Map.of(
                "firstName", firstName,
                "lastName", lastName,
                "fullName", composeFullName(firstName, lastName));

        try {
            firestore.runTransaction(transaction -> {
                DocumentSnapshot snapshot = transaction.get(reference).get();
                if (!snapshot.exists()) {
                    throw new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "User profile was not found");
                }
                transaction.update(reference, updates);
                return null;
            }).get();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw internalError("User profile update was interrupted");
        } catch (ExecutionException ex) {
            if (ex.getCause() instanceof ApiException apiException) {
                throw apiException;
            }
            throw internalError("Failed to update user profile");
        }

        return toUserDocument(uid, read(reference));
    }

    public UserDocument createUserIfAbsent(String uid, String firstName, String lastName,
                                           String email, UserRole role) {
        DocumentReference reference = document(uid);

        Map<String, Object> data = new HashMap<>();
        data.put("firstName", firstName);
        data.put("lastName", lastName);
        data.put("fullName", composeFullName(firstName, lastName));
        data.put("email", email);
        data.put("role", role.name());
        data.put("clinicId", null);
        data.put("createdAt", FieldValue.serverTimestamp());

        try {
            firestore.runTransaction(transaction -> {
                DocumentSnapshot snapshot = transaction.get(reference).get();
                if (!snapshot.exists()) {
                    transaction.create(reference, data);
                }
                return null;
            }).get();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw internalError("User creation was interrupted");
        } catch (ExecutionException ex) {
            throw internalError("Failed to create user");
        }

        // Read back so either the existing record or server-generated timestamp is resolved.
        DocumentSnapshot saved = read(reference);
        return toUserDocument(uid, saved);
    }

    private DocumentReference document(String uid) {
        return firestore.collection(COLLECTION).document(uid);
    }

    private DocumentSnapshot read(DocumentReference reference) {
        try {
            return reference.get().get();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw internalError("User lookup was interrupted");
        } catch (ExecutionException ex) {
            throw internalError("Failed to read user");
        }
    }

    private UserDocument toUserDocument(String uid, DocumentSnapshot snapshot) {
        Timestamp createdTimestamp = snapshot.getTimestamp("createdAt");
        String createdAt = createdTimestamp != null
                ? createdTimestamp.toDate().toInstant().toString()
                : Instant.now().toString();

        return new UserDocument(
                uid,
                snapshot.getString("firstName"),
                snapshot.getString("lastName"),
                snapshot.getString("fullName"),
                snapshot.getString("email"),
                parseRole(snapshot.getString("role")),
                snapshot.getString("clinicId"),
                createdAt);
    }

    private static String composeFullName(String firstName, String lastName) {
        String first = firstName == null ? "" : firstName.trim();
        String last = lastName == null ? "" : lastName.trim();
        return (first + " " + last).trim();
    }

    private UserRole parseRole(String rawRole) {
        if (rawRole == null || rawRole.isBlank()) {
            return UserRole.OWNER;
        }
        try {
            return UserRole.valueOf(rawRole.trim());
        } catch (IllegalArgumentException ex) {
            return UserRole.OWNER;
        }
    }

    private ApiException internalError(String message) {
        return new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR", message);
    }
}
