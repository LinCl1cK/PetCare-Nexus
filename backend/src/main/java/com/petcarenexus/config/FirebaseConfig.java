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
            GoogleCredentials credentials;
            String credentialsPath = System.getenv(CREDENTIALS_ENV);

            if (credentialsPath != null && !credentialsPath.isBlank()) {
                try (InputStream in = new FileInputStream(credentialsPath.trim())) {
                    credentials = GoogleCredentials.fromStream(in);
                }
            } else {
                try (InputStream in = new ClassPathResource(CLASSPATH_CREDENTIALS).getInputStream()) {
                    credentials = GoogleCredentials.fromStream(in);
                }
            }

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

    @Bean
    public FirebaseAuth firebaseAuth(FirebaseApp app) {
        return FirebaseAuth.getInstance(app);
    }

    @Bean
    public Firestore firestore(FirebaseApp app) {
        return FirestoreClient.getFirestore(app);
    }
}
