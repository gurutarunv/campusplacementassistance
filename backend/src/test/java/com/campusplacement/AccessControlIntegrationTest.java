package com.campusplacement;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.web.servlet.MultipartProperties;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.util.unit.DataSize;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Regression tests for the record-level authorization fixes and related hardening.
 *
 * Seed data (db/seed/V2): user 4 = student@campus.edu (applied to job 1 Google + job 2 Amazon),
 * user 5 = ananya.s@campus.edu (no seeded applications), application 1 = student 4 -> Google job 1,
 * interview 1 belongs to application 1.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class AccessControlIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private MultipartProperties multipartProperties;

    // ---------- Applications ----------

    @Test
    void recruiterCannotListApplicantsOfAnotherCompanysJob() throws Exception {
        mockMvc.perform(get("/api/v1/applications/jobs/1").header("Authorization", bearer(amazonToken())))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/applications/jobs/1").header("Authorization", bearer(googleToken())))
                .andExpect(status().isOk());
    }

    @Test
    void applicationDetailsVisibleOnlyToOwnerStudentOwningRecruiterAndAdmin() throws Exception {
        mockMvc.perform(get("/api/v1/applications/1").header("Authorization", bearer(login("student@campus.edu", "Student@123"))))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/applications/1").header("Authorization", bearer(googleToken())))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/applications/1").header("Authorization", bearer(adminToken())))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/applications/1").header("Authorization", bearer(login("ananya.s@campus.edu", "Student@123"))))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/applications/1").header("Authorization", bearer(amazonToken())))
                .andExpect(status().isForbidden());
    }

    @Test
    void invalidEnumParameterReturns400InsteadOf500() throws Exception {
        mockMvc.perform(patch("/api/v1/applications/1/status?status=NOT_A_STATUS")
                        .header("Authorization", bearer(googleToken())))
                .andExpect(status().isBadRequest());
    }

    @Test
    void recruiterCannotReviveWithdrawnApplication() throws Exception {
        // Fresh, eligible student applies to Amazon job 2, then withdraws
        String studentToken = registerEligibleStudent();
        MvcResult applied = mockMvc.perform(post("/api/v1/applications/jobs/2")
                        .header("Authorization", bearer(studentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"coverNote\":\"test\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        long appId = data(applied).path("id").asLong();

        mockMvc.perform(post("/api/v1/applications/" + appId + "/withdraw").header("Authorization", bearer(studentToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("WITHDRAWN"));

        mockMvc.perform(patch("/api/v1/applications/" + appId + "/status?status=SHORTLISTED")
                        .header("Authorization", bearer(amazonToken())))
                .andExpect(status().isBadRequest());
    }

    // ---------- Interviews ----------

    @Test
    void recruiterCannotEditFeedbackOfAnotherCompanysInterview() throws Exception {
        mockMvc.perform(patch("/api/v1/interviews/1/feedback?feedbackNotes=tampered")
                        .header("Authorization", bearer(amazonToken())))
                .andExpect(status().isForbidden());
    }

    // ---------- Student profiles & resumes ----------

    @Test
    void recruiterCanOnlyViewStudentsWhoAppliedToTheirCompany() throws Exception {
        // Student 4 applied to a Google job -> visible to Google
        mockMvc.perform(get("/api/v1/students/4").header("Authorization", bearer(googleToken())))
                .andExpect(status().isOk());

        // Student 5 has never applied to Amazon -> hidden from Amazon (profile and resume)
        mockMvc.perform(get("/api/v1/students/5").header("Authorization", bearer(amazonToken())))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/students/5/resume/download").header("Authorization", bearer(amazonToken())))
                .andExpect(status().isForbidden());

        // Admin can view anyone
        mockMvc.perform(get("/api/v1/students/5").header("Authorization", bearer(adminToken())))
                .andExpect(status().isOk());
    }

    // ---------- Company verification ----------

    @Test
    void newCompanyMustBeVerifiedByAdminBeforePostingJobs() throws Exception {
        long unique = System.nanoTime();
        String email = "hr." + unique + "@newco.com";
        String registerPayload = "{\"email\":\"" + email + "\",\"password\":\"Recruiter@123\"," +
                "\"companyName\":\"NewCo " + unique + "\",\"industry\":\"Tech\",\"location\":\"Pune\"}";

        MvcResult registered = mockMvc.perform(post("/api/v1/auth/register/company")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(registerPayload))
                .andExpect(status().isCreated())
                .andReturn();
        String recruiterToken = data(registered).path("token").asText();

        MvcResult company = mockMvc.perform(get("/api/v1/companies/me").header("Authorization", bearer(recruiterToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.verified").value(false))
                .andReturn();
        long companyId = data(company).path("id").asLong();

        String jobPayload = "{\"title\":\"Backend Intern\",\"stream\":\"IT\",\"location\":\"Pune\"," +
                "\"salaryPackage\":\"6 LPA\",\"description\":\"desc\",\"requiredSkills\":\"Java\"}";

        // Unverified: blocked
        mockMvc.perform(post("/api/v1/jobs").header("Authorization", bearer(recruiterToken))
                        .contentType(MediaType.APPLICATION_JSON).content(jobPayload))
                .andExpect(status().isForbidden());

        // Admin approves -> allowed
        mockMvc.perform(patch("/api/v1/admin/companies/" + companyId + "/verify?verified=true")
                        .header("Authorization", bearer(adminToken())))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/jobs").header("Authorization", bearer(recruiterToken))
                        .contentType(MediaType.APPLICATION_JSON).content(jobPayload))
                .andExpect(status().isCreated());

        // Audit log records the admin who actually acted
        mockMvc.perform(get("/api/v1/admin/audit-logs").header("Authorization", bearer(adminToken())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].performedBy").value("admin@campus.edu"));
    }

    // ---------- Configuration ----------

    @Test
    void multipartUploadLimitIsFiveMegabytes() {
        // Previously configured under server.servlet.multipart (ignored), leaving Spring's 1 MB default
        assertEquals(DataSize.ofMegabytes(5), multipartProperties.getMaxFileSize());
    }

    @Test
    void unexpectedErrorsDoNotLeakInternalMessages() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/v1/this-endpoint-does-not-exist")
                        .header("Authorization", bearer(adminToken())))
                .andExpect(status().isNotFound())
                .andReturn();
        assertFalse(result.getResponse().getContentAsString().contains("Exception"));
    }

    // ---------- Helpers ----------

    private String registerEligibleStudent() throws Exception {
        long unique = System.nanoTime();
        String email = "eligible." + unique + "@campus.edu";
        MvcResult registered = mockMvc.perform(post("/api/v1/auth/register/student")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"Student@123\",\"fullName\":\"Eligible Student\",\"age\":21}"))
                .andExpect(status().isCreated())
                .andReturn();
        String token = data(registered).path("token").asText();

        String phone = "9" + String.format("%09d", unique % 1_000_000_000L);
        mockMvc.perform(put("/api/v1/students/me")
                        .header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Eligible Student\",\"age\":21,\"phone\":\"" + phone + "\"," +
                                "\"cgpa\":9.0,\"branch\":\"Computer Science\",\"graduationYear\":2026,\"skillsJson\":\"Java\"}"))
                .andExpect(status().isOk());
        return token;
    }

    private String googleToken() throws Exception { return login("recruiter@google.com", "Recruiter@123"); }
    private String amazonToken() throws Exception { return login("recruiter@amazon.com", "Recruiter@123"); }
    private String adminToken() throws Exception { return login("admin@campus.edu", "Admin@123"); }

    private String login(String email, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        return data(result).path("token").asText();
    }

    private JsonNode data(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsString()).path("data");
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }
}
