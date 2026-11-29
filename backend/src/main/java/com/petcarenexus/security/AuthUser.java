package com.petcarenexus.security;

import com.petcarenexus.domain.UserRole;

public record AuthUser(String uid, String email, UserRole role, String clinicId) {
}
