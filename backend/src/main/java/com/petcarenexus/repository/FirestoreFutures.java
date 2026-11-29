package com.petcarenexus.repository;

import com.google.api.core.ApiFuture;
import com.petcarenexus.exception.ApiException;
import java.util.concurrent.ExecutionException;

/** Blocking helper that surfaces domain exceptions thrown inside Firestore transactions unchanged. */
final class FirestoreFutures {

    private FirestoreFutures() {}

    static <T> T await(ApiFuture<T> future) {
        try {
            return future.get();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while waiting for Firestore", ex);
        } catch (ExecutionException ex) {
            Throwable cause = ex;
            while (cause != null) {
                if (cause instanceof ApiException apiException) {
                    throw apiException;
                }
                cause = cause.getCause();
            }
            throw new IllegalStateException("Firestore operation failed", ex);
        }
    }
}
