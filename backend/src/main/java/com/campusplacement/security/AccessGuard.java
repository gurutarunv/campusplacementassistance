package com.campusplacement.security;

import com.campusplacement.entity.Application;
import com.campusplacement.entity.Job;
import com.campusplacement.entity.User;
import com.campusplacement.enums.Role;
import com.campusplacement.exception.ResourceNotFoundException;
import com.campusplacement.exception.UnauthorizedException;
import com.campusplacement.repository.ApplicationRepository;
import com.campusplacement.repository.UserRepository;
import org.springframework.stereotype.Component;

/**
 * Central place for record-level (ownership) authorization checks.
 *
 * Spring Security's URL and @PreAuthorize rules only check the caller's ROLE.
 * These checks additionally verify that the caller owns, or is otherwise
 * entitled to, the specific record being read or modified.
 * Violations throw {@link UnauthorizedException}, which is mapped to HTTP 403.
 */
@Component
public class AccessGuard {

    private final UserRepository userRepository;
    private final ApplicationRepository applicationRepository;

    public AccessGuard(UserRepository userRepository, ApplicationRepository applicationRepository) {
        this.userRepository = userRepository;
        this.applicationRepository = applicationRepository;
    }

    public User requireUser(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + email));
    }

    public boolean isAdmin(User user) {
        return user.getRole() == Role.ROLE_ADMIN;
    }

    /** True when the user is the recruiter account that owns the job's company. */
    public boolean ownsJob(User user, Job job) {
        User owner = job.getCompany().getUser();
        return owner != null && owner.getId().equals(user.getId());
    }

    /** Admins, or the recruiter whose company posted the job. */
    public void assertCanManageJob(User user, Job job) {
        if (isAdmin(user) || ownsJob(user, job)) {
            return;
        }
        throw new UnauthorizedException("You are not authorized to access job postings or applicants of another company.");
    }

    /** Admins, the recruiter who owns the job, or the student who submitted the application. */
    public void assertCanViewApplication(User user, Application application) {
        if (isAdmin(user) || ownsJob(user, application.getJob())) {
            return;
        }
        User applicant = application.getStudentProfile().getUser();
        if (applicant != null && applicant.getId().equals(user.getId())) {
            return;
        }
        throw new UnauthorizedException("You are not authorized to view this application.");
    }

    /**
     * Admins may view any student. Recruiters may only view students who have applied
     * to one of their company's jobs (this covers both the profile and the resume PDF).
     */
    public void assertCanViewStudent(User viewer, Long studentUserId) {
        if (isAdmin(viewer)) {
            return;
        }
        if (viewer.getRole() == Role.ROLE_RECRUITER
                && applicationRepository.existsByStudentUserIdAndRecruiterUserId(studentUserId, viewer.getId())) {
            return;
        }
        throw new UnauthorizedException("You can only view candidates who have applied to your company's job postings.");
    }
}
