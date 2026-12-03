package com.petcarenexus.security;

import com.google.firebase.auth.FirebaseAuth;
import com.petcarenexus.exception.ApiError;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http,
                                                   FirebaseAuth firebaseAuth,
                                                   ObjectMapper objectMapper) throws Exception {
        // Created here (not a @Component) so it is only registered in the security chain,
        // not additionally as a servlet container filter.
        FirebaseTokenFilter firebaseTokenFilter = new FirebaseTokenFilter(firebaseAuth, objectMapper);

        http
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .csrf(AbstractHttpConfigurer::disable)
                .cors(Customizer.withDefaults())
                .addFilterBefore(firebaseTokenFilter, UsernamePasswordAuthenticationFilter.class)
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.GET,
                                "/api/health",
                                "/api/clinics/search",
                                "/api/clinics/geocode",
                                "/api/clinics/*/slots").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/webhooks/paymongo", "/api/webhooks/maya").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/admin/clinic/validate-invite").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/admin/clinic/claim").authenticated()
                        .requestMatchers("/api/admin/**").hasRole("CLINIC_ADMIN")
                        .requestMatchers("/api/me/bootstrap").authenticated()
                        .requestMatchers("/api/**").hasRole("OWNER")
                        .anyRequest().authenticated())
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint((request, response, authException) ->
                                writeError(response, objectMapper, ApiError.of(HttpStatus.UNAUTHORIZED,
                                        "UNAUTHORIZED", "Authentication is required to access this resource", null)))
                        .accessDeniedHandler((request, response, accessDeniedException) ->
                                writeError(response, objectMapper, ApiError.of(HttpStatus.FORBIDDEN,
                                        "FORBIDDEN", "You do not have permission to access this resource", null))));

        return http.build();
    }

    private static void writeError(HttpServletResponse response, ObjectMapper objectMapper, ApiError error)
            throws IOException {
        response.setStatus(error.status());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write(objectMapper.writeValueAsString(error));
        response.getWriter().flush();
    }
}
