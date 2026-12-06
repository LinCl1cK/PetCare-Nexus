package com.petcarenexus.config;

import java.util.Arrays;
import java.util.List;
import java.util.stream.Stream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
public class CorsConfig {

    private static final String DEFAULT_ORIGIN = "http://localhost:5173";
    private static final List<String> DEFAULT_ORIGIN_PATTERNS = List.of(
            DEFAULT_ORIGIN,
            "https://petcare-nexus-81cc4.web.app",
            "https://localhost",
            "capacitor://localhost",
            "http://tauri.localhost",
            "tauri://localhost");

    private final List<String> allowedOriginPatterns;

    /**
     * @param allowedOriginsCsv comma-separated origins, e.g.
     *     {@code https://petcare-nexus-81cc4.web.app,https://petcare-nexus-81cc4.firebaseapp.com}
     */
    public CorsConfig(@Value("${CORS_ALLOWED_ORIGINS:" + DEFAULT_ORIGIN + "}") String allowedOriginsCsv) {
        List<String> configuredPatterns =
                Arrays.stream(allowedOriginsCsv == null ? new String[0] : allowedOriginsCsv.split(","))
                .map(String::trim)
                .filter(origin -> !origin.isEmpty())
                // Browsers send origins without a trailing slash, so normalise "https://x.app/" to "https://x.app".
                .map(origin -> origin.replaceAll("/+$", ""))
                .distinct()
                .toList();
        this.allowedOriginPatterns = Stream.concat(
                        DEFAULT_ORIGIN_PATTERNS.stream(), configuredPatterns.stream())
                .distinct()
                .toList();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOriginPatterns(allowedOriginPatterns);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", config);
        return source;
    }
}
