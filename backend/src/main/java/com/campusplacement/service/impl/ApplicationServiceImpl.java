package com.campusplacement.service.impl;

import com.campusplacement.dto.ApplicationRequest;
import com.campusplacement.dto.ApplicationResponse;
import com.campusplacement.entity.*;
import com.campusplacement.enums.ApplicationStatus;
import com.campusplacement.enums.JobStatus;
import com.campusplacement.exception.BadRequestException;
import com.campusplacement.exception.DuplicateResourceException;
import com.campusplacement.exception.IneligibleApplicationException;
import com.campusplacement.exception.ResourceNotFoundException;
import com.campusplacement.exception.UnauthorizedException;
import com.campusplacement.repository.*;
import com.campusplacement.security.AccessGuard;
import com.campusplacement.service.ApplicationService;
import com.campusplacement.service.JobService;
import com.campusplacement.service.NotificationService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class ApplicationServiceImpl implements ApplicationService {

    /** Final outcomes. A recruiter cannot move an application out of these states. */
    private static final Set<ApplicationStatus> TERMINAL_STATUSES =
            EnumSet.of(ApplicationStatus.SELECTED, ApplicationStatus.REJECTED, ApplicationStatus.WITHDRAWN);

    /** Statuses that only the system / student may set, never a recruiter via the status endpoint. */
    private static final Set<ApplicationStatus> NON_RECRUITER_TARGETS =
            EnumSet.of(ApplicationStatus.APPLIED, ApplicationStatus.WITHDRAWN);

    private final ApplicationRepository applicationRepository;
    private final ApplicationStatusHistoryRepository historyRepository;
    private final JobRepository jobRepository;
    private final StudentProfileRepository studentProfileRepository;
    private final UserRepository userRepository;
    private final JobService jobService;
    private final NotificationService notificationService;
    private final AccessGuard accessGuard;

    public ApplicationServiceImpl(ApplicationRepository applicationRepository,
                                  ApplicationStatusHistoryRepository historyRepository,
                                  JobRepository jobRepository,
                                  StudentProfileRepository studentProfileRepository,
                                  UserRepository userRepository,
                                  JobService jobService,
                                  NotificationService notificationService,
                                  AccessGuard accessGuard) {
        this.applicationRepository = applicationRepository;
        this.historyRepository = historyRepository;
        this.jobRepository = jobRepository;
        this.studentProfileRepository = studentProfileRepository;
        this.userRepository = userRepository;
        this.jobService = jobService;
        this.notificationService = notificationService;
        this.accessGuard = accessGuard;
    }

    @Override
    @Transactional
    public ApplicationResponse applyForJob(String studentEmail, Long jobId, ApplicationRequest request) {
        StudentProfile student = studentProfileRepository.findByUserEmail(studentEmail)
                .orElseThrow(() -> new ResourceNotFoundException("Student profile not found for email: " + studentEmail));

        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new ResourceNotFoundException("Job opening not found with id: " + jobId));

        if (job.getStatus() != JobStatus.ACTIVE) {
            throw new BadRequestException("This job posting is no longer active for applications.");
        }

        if (!job.getCompany().isVerified()) {
            throw new BadRequestException("This company has not been verified by the placement office yet.");
        }

        if (job.getApplicationDeadline() != null && LocalDate.now().isAfter(job.getApplicationDeadline())) {
            throw new BadRequestException("The application deadline for this position (" + job.getApplicationDeadline() + ") has passed.");
        }

        if (applicationRepository.existsByStudentProfileIdAndJobId(student.getId(), job.getId())) {
            throw new DuplicateResourceException("You have already submitted an application for " + job.getTitle() + " at " + job.getCompany().getCompanyName());
        }

        // Eligibility Check
        if (!jobService.checkEligibility(student.getId(), job.getId())) {
            throw new IneligibleApplicationException("Your academic profile (CGPA: " + student.getCgpa() + ", Branch: " + student.getBranch() + ") does not meet the criteria for this position (Min CGPA: " + job.getMinCgpa() + ", Branches: " + job.getEligibleBranches() + ")");
        }

        Application application = new Application(
                student,
                job,
                request != null ? request.getCoverNote() : null
        );

        Application savedApp = applicationRepository.save(application);

        // Record Initial History
        ApplicationStatusHistory history = new ApplicationStatusHistory(
                savedApp,
                null,
                ApplicationStatus.APPLIED,
                studentEmail,
                "Application submitted by candidate"
        );
        historyRepository.save(history);

        // Notify Student
        notificationService.sendNotification(
                student.getUser().getId(),
                "Application Submitted",
                "Your application for " + job.getTitle() + " at " + job.getCompany().getCompanyName() + " was successfully received.",
                "APPLICATION_UPDATE"
        );

        return mapToResponse(savedApp);
    }

    @Override
    @Transactional
    public ApplicationResponse updateApplicationStatus(Long applicationId, String recruiterEmail, ApplicationStatus newStatus, String comments) {
        Application application = applicationRepository.findById(applicationId)
                .orElseThrow(() -> new ResourceNotFoundException("Application not found with id: " + applicationId));

        User recruiter = accessGuard.requireUser(recruiterEmail);
        accessGuard.assertCanManageJob(recruiter, application.getJob());

        ApplicationStatus previousStatus = application.getStatus();
        validateRecruiterTransition(previousStatus, newStatus, accessGuard.isAdmin(recruiter));

        application.setStatus(newStatus);
        Application updatedApp = applicationRepository.save(application);

        // Record History
        ApplicationStatusHistory history = new ApplicationStatusHistory(
                updatedApp,
                previousStatus,
                newStatus,
                recruiterEmail,
                comments != null ? comments : "Stage updated to " + newStatus.name()
        );
        historyRepository.save(history);

        // Notify Student of Status Update
        notificationService.sendNotification(
                application.getStudentProfile().getUser().getId(),
                "Application Status: " + newStatus.name().replace('_', ' '),
                "Your application for " + application.getJob().getTitle() + " at " + application.getJob().getCompany().getCompanyName() + " is now " + newStatus.name().replace('_', ' ') + ".",
                "APPLICATION_UPDATE"
        );

        return mapToResponse(updatedApp);
    }

    /**
     * Rules for recruiter/admin stage changes:
     *  - APPLIED and WITHDRAWN can never be set through this endpoint.
     *  - A WITHDRAWN application is closed for everyone.
     *  - SELECTED / REJECTED are final for recruiters; only an admin can correct them.
     */
    private void validateRecruiterTransition(ApplicationStatus current, ApplicationStatus target, boolean isAdmin) {
        if (NON_RECRUITER_TARGETS.contains(target)) {
            throw new BadRequestException("Status " + target.name() + " cannot be set by a recruiter.");
        }
        if (current == ApplicationStatus.WITHDRAWN) {
            throw new BadRequestException("This application was withdrawn by the candidate and can no longer be updated.");
        }
        if (TERMINAL_STATUSES.contains(current) && !isAdmin) {
            throw new BadRequestException("This application already has a final outcome (" + current.name() + ") and cannot be changed.");
        }
    }

    @Override
    @Transactional
    public ApplicationResponse withdrawApplication(Long applicationId, String studentEmail) {
        Application application = applicationRepository.findById(applicationId)
                .orElseThrow(() -> new ResourceNotFoundException("Application not found with id: " + applicationId));

        if (!application.getStudentProfile().getUser().getEmail().equalsIgnoreCase(studentEmail)) {
            throw new UnauthorizedException("You can only withdraw your own applications.");
        }

        if (TERMINAL_STATUSES.contains(application.getStatus())) {
            throw new BadRequestException("Cannot withdraw an application whose outcome is already " + application.getStatus().name() + ".");
        }

        ApplicationStatus previousStatus = application.getStatus();
        application.setStatus(ApplicationStatus.WITHDRAWN);
        Application updated = applicationRepository.save(application);

        ApplicationStatusHistory history = new ApplicationStatusHistory(
                updated,
                previousStatus,
                ApplicationStatus.WITHDRAWN,
                studentEmail,
                "Application voluntarily withdrawn by student"
        );
        historyRepository.save(history);

        return mapToResponse(updated);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ApplicationResponse> getApplicationsByJob(Long jobId, String recruiterEmail) {
        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new ResourceNotFoundException("Job opening not found with id: " + jobId));
        accessGuard.assertCanManageJob(accessGuard.requireUser(recruiterEmail), job);

        return applicationRepository.findByJobId(jobId).stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public List<ApplicationResponse> getApplicationsByRecruiter(String recruiterEmail) {
        User recruiter = userRepository.findByEmail(recruiterEmail)
                .orElseThrow(() -> new ResourceNotFoundException("Recruiter not found: " + recruiterEmail));

        return applicationRepository.findByRecruiterUserIdWithDetails(recruiter.getId()).stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public ApplicationResponse getApplicationById(Long id, String requesterEmail) {
        Application application = applicationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Application not found with id: " + id));
        accessGuard.assertCanViewApplication(accessGuard.requireUser(requesterEmail), application);
        return mapToResponse(application);
    }

    private ApplicationResponse mapToResponse(Application app) {
        ApplicationResponse res = new ApplicationResponse();
        res.setId(app.getId());
        res.setJobId(app.getJob().getId());
        res.setJobTitle(app.getJob().getTitle());
        res.setCompanyName(app.getJob().getCompany().getCompanyName());
        res.setStream(app.getJob().getStream());
        res.setSalaryPackage(app.getJob().getSalaryPackage());
        res.setStudentProfileId(app.getStudentProfile().getId());
        res.setStudentUserId(app.getStudentProfile().getUser().getId());
        res.setStudentName(app.getStudentProfile().getFullName());
        res.setStudentEmail(app.getStudentProfile().getUser().getEmail());
        res.setStudentPhone(app.getStudentProfile().getPhone());
        res.setStudentBranch(app.getStudentProfile().getBranch());
        res.setStudentCgpa(app.getStudentProfile().getCgpa());
        res.setStatus(app.getStatus());
        res.setCoverNote(app.getCoverNote());
        res.setAppliedAt(app.getAppliedAt());
        return res;
    }
}
