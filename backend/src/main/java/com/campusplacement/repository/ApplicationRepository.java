package com.campusplacement.repository;

import com.campusplacement.entity.Application;
import com.campusplacement.enums.ApplicationStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface ApplicationRepository extends JpaRepository<Application, Long> {
    boolean existsByStudentProfileIdAndJobId(Long studentProfileId, Long jobId);

    List<Application> findByStudentProfileId(Long studentProfileId);
    List<Application> findByJobId(Long jobId);
    List<Application> findByStatus(ApplicationStatus status);

    @Query("SELECT a FROM Application a JOIN FETCH a.job j JOIN FETCH j.company JOIN FETCH a.studentProfile s WHERE s.user.id = :userId")
    List<Application> findByUserIdWithDetails(@Param("userId") Long userId);

    @Query("SELECT a FROM Application a JOIN FETCH a.job j JOIN FETCH a.studentProfile s WHERE j.company.id = :companyId")
    List<Application> findByCompanyIdWithDetails(@Param("companyId") Long companyId);

    @Query("SELECT a FROM Application a JOIN FETCH a.job j JOIN FETCH a.studentProfile s WHERE j.company.user.id = :recruiterUserId")
    List<Application> findByRecruiterUserIdWithDetails(@Param("recruiterUserId") Long recruiterUserId);

    long countByStatus(ApplicationStatus status);

    /** Number of distinct students holding at least one application in the given status. */
    @Query("SELECT COUNT(DISTINCT a.studentProfile.id) FROM Application a WHERE a.status = :status")
    long countDistinctStudentsByStatus(@Param("status") ApplicationStatus status);

    /** True if the student has applied to any job posted by the recruiter's company. */
    @Query("SELECT COUNT(a) > 0 FROM Application a " +
           "WHERE a.studentProfile.user.id = :studentUserId AND a.job.company.user.id = :recruiterUserId")
    boolean existsByStudentUserIdAndRecruiterUserId(@Param("studentUserId") Long studentUserId,
                                                    @Param("recruiterUserId") Long recruiterUserId);
}
