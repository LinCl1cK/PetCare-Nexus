package com.petcarenexus.config;

import com.google.auth.oauth2.GoogleCredentials;
import com.google.cloud.firestore.Firestore;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.cloud.FirestoreClient;
import com.google.api.client.googleapis.javanet.GoogleNetHttpTransport;
import com.google.api.client.http.HttpTransport;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;

import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.GeneralSecurityException;

@Configuration
public class FirebaseConfig {

    private static final Logger log = LoggerFactory.getLogger(FirebaseConfig.class);
    private static final String CREDENTIALS_ENV = "GOOGLE_APPLICATION_CREDENTIALS";
    private static final String CLASSPATH_CREDENTIALS = "firebase-service-account.json";

    @Bean
    public FirebaseApp firebaseApp() throws IOException, GeneralSecurityException {
        FirebaseApp app;
        if (!FirebaseApp.getApps().isEmpty()) {
            app = FirebaseApp.getInstance();
        } else {
            GoogleCredentials credentials = loadCredentials();

            HttpTransport transport = new GzipTolerantHttpTransport(
                    GoogleNetHttpTransport.newTrustedTransport());
            FirebaseOptions options = FirebaseOptions.builder()
                    .setCredentials(credentials)
                    .setHttpTransport(transport)
                    .build();

            app = FirebaseApp.initializeApp(options);
        }

        log.info("Initialized Firebase projectId={}", app.getOptions().getProjectId());
        return app;
    }

    /**
     * Credential resolution order:
     * <ol>
     *   <li>{@code GOOGLE_APPLICATION_CREDENTIALS} file path (explicit override).</li>
     *   <li>{@code firebase-service-account.json} on the classpath (local development).</li>
     *   <li>Application Default Credentials: the Cloud Run runtime service account in production.</li>
     * </ol>
     */
    private GoogleCredentials loadCredentials() throws IOException {
        String credentialsPath = System.getenv(CREDENTIALS_ENV);
        if (credentialsPath != null && !credentialsPath.isBlank()) {
            log.info("Firebase credentials: file from {}", CREDENTIALS_ENV);
            try (InputStream in = new FileInputStream(credentialsPath.trim())) {
                return GoogleCredentials.fromStream(in);
            }
        }

        ClassPathResource classpathCredentials = new ClassPathResource(CLASSPATH_CREDENTIALS);
        if (classpathCredentials.exists()) {
            log.info("Firebase credentials: classpath {}", CLASSPATH_CREDENTIALS);
            try (InputStream in = classpathCredentials.getInputStream()) {
                return GoogleCredentials.fromStream(in);
            }
        }

        log.info("Firebase credentials: Application Default Credentials (runtime service account)");
        return GoogleCredentials.getApplicationDefault();
    }

    @Bean
    public FirebaseAuth firebaseAuth(FirebaseApp app) {
        return FirebaseAuth.getInstance(app);
    }

    @Bean
    public Firestore firestore(FirebaseApp app) {
        return FirestoreClient.getFirestore(app);
    }
}
