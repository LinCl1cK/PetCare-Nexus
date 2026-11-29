package com.petcarenexus.security;

import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseAuthException;
import com.google.firebase.auth.FirebaseToken;
import com.petcarenexus.domain.UserRole;
import com.petcarenexus.exception.ApiError;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

public class FirebaseTokenFilter extends OncePerRequestFilter {

    private static final String BEARER_PREFIX = "Bearer ";

    private final FirebaseAuth firebaseAuth;
    private final ObjectMapper objectMapper;

    public FirebaseTokenFilter(FirebaseAuth firebaseAuth, ObjectMapper objectMapper) {
        this.firebaseAuth = firebaseAuth;
        this.objectMapper = objectMapper;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header == null || !header.startsWith(BEARER_PREFIX)) {
            filterChain.doFilter(request, response);
            return;
        }

        String token = header.substring(7).trim();

        FirebaseToken decodedToken;
        try {
            decodedToken = firebaseAuth.verifyIdToken(token);
        } catch (FirebaseAuthException ex) {
            logger.warn("Bearer token verification failed: errorCode="
                    + ex.getErrorCode() + ", message=" + ex.getMessage());
            SecurityContextHolder.clearContext();
            writeError(response, ApiError.of(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED",
                    "Invalid or expired bearer token", null));
            return;
        } catch (IllegalArgumentException ex) {
            logger.warn("Bearer token verification failed: errorCode=INVALID_ARGUMENT, message="
                    + ex.getMessage());
            SecurityContextHolder.clearContext();
            writeError(response, ApiError.of(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED",
                    "Invalid or expired bearer token", null));
            return;
        }

        Map<String, Object> claims = decodedToken.getClaims();

        UserRole role = null;
        Object rawRole = claims.get("role");
        if (rawRole != null && !rawRole.toString().isBlank()) {
            try {
                role = UserRole.valueOf(rawRole.toString());
            } catch (IllegalArgumentException ex) {
                SecurityContextHolder.clearContext();
                writeError(response, ApiError.of(HttpStatus.UNAUTHORIZED, "INVALID_TOKEN_CLAIMS",
                        "Token contains unrecognized claims", null));
                return;
            }
        }

        Object rawClinicId = claims.get("clinicId");
        String clinicId = rawClinicId instanceof String s ? s : null;

        AuthUser principal = new AuthUser(decodedToken.getUid(), decodedToken.getEmail(), role, clinicId);
        List<SimpleGrantedAuthority> authorities = role == null
                ? List.of()
                : List.of(new SimpleGrantedAuthority("ROLE_" + role.name()));
        UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                principal, null, authorities);
        SecurityContextHolder.getContext().setAuthentication(authentication);

        filterChain.doFilter(request, response);
    }

    private void writeError(HttpServletResponse response, ApiError error) throws IOException {
        response.setStatus(error.status());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write(objectMapper.writeValueAsString(error));
        response.getWriter().flush();
    }
}
