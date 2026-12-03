package com.campusplacement.service.impl;

import com.campusplacement.entity.User;
import com.campusplacement.enums.Role;
import com.campusplacement.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

/**
 * Creates the first placement-admin account from configuration on a fresh database.
 *
 * Replaces the old DataInitializationService, which seeded demo users with
 * publicly known passwords (Admin@123 etc.) into ANY empty database, including production.
 * Demo data now lives only in the dev-profile Flyway seed (db/seed).
 *
 * Runs only when no admin exists AND both ADMIN_EMAIL / ADMIN_PASSWORD are provided.
 */
@Component
public class AdminAccountBootstrap implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminAccountBootstrap.class);
    private static final int MIN_PASSWORD_LENGTH = 12;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final String adminEmail;
    private final String adminPassword;

    public AdminAccountBootstrap(UserRepository userRepository,
                                 PasswordEncoder passwordEncoder,
                                 @Value("${app.bootstrap.admin-email:}") String adminEmail,
                                 @Value("${app.bootstrap.admin-password:}") String adminPassword) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.adminEmail = adminEmail;
        this.adminPassword = adminPassword;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (userRepository.countByRole(Role.ROLE_ADMIN) > 0) {
            return;
        }
        if (!StringUtils.hasText(adminEmail) || !StringUtils.hasText(adminPassword)) {
            log.warn("No placement admin account exists. Set ADMIN_EMAIL and ADMIN_PASSWORD and restart to create one.");
            return;
        }
        if (adminPassword.length() < MIN_PASSWORD_LENGTH) {
            throw new IllegalStateException("ADMIN_PASSWORD must be at least " + MIN_PASSWORD_LENGTH + " characters long.");
        }
        if (userRepository.existsByEmail(adminEmail)) {
            throw new IllegalStateException("ADMIN_EMAIL " + adminEmail + " already belongs to a non-admin account.");
        }

        userRepository.save(new User(adminEmail.trim().toLowerCase(), passwordEncoder.encode(adminPassword), Role.ROLE_ADMIN));
        log.info("Created initial placement admin account: {}", adminEmail);
    }
}
