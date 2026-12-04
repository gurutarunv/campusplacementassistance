import { useState, useEffect } from 'react';
import { jobsApi, applicationsApi, interviewsApi, studentApi, authApi, companyApi } from '../services/api';

export default function RecruiterDashboard({ user, onNavigate, onBack, addToast }) {
  const [applications, setApplications] = useState([]);
  const [postedJobs, setPostedJobs] = useState([]);
  const [profiles, setProfiles] = useState({});
  const [isLoading, setIsLoading] = useState(false);

  // Company info from account
  const [recruiterCompanyName, setRecruiterCompanyName] = useState('');
  // null = unknown (backend offline), true/false = verification state from the backend
  const [companyVerified, setCompanyVerified] = useState(null);

  // Post Job Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [stream, setStream] = useState('IT');
  const [jobTitle, setJobTitle] = useState('');
  const [salaryPackage, setSalaryPackage] = useState('₹16 - 24 LPA');
  const [minCgpa, setMinCgpa] = useState('7.5');
  const [location, setLocation] = useState('Bengaluru / Hybrid');
  const [jobDesc, setJobDesc] = useState('');
  const [requirements, setRequirements] = useState('');

  // Interview Schedule Modal state
  const [isInterviewModalOpen, setIsInterviewModalOpen] = useState(false);
  const [selectedCandidateIndex, setSelectedCandidateIndex] = useState(null);
  const [interviewDate, setInterviewDate] = useState('2026-10-15T10:30');
  const [interviewRound, setInterviewRound] = useState('TECHNICAL_ROUND');
  const [meetingLink, setMeetingLink] = useState('https://meet.google.com/cpa-demo-round');

  // Active Job Postings Modal
  const [isJobsModalOpen, setIsJobsModalOpen] = useState(false);

  // Received Applications Modal
  const [isAppsModalOpen, setIsAppsModalOpen] = useState(false);
  const [appsModalFilter, setAppsModalFilter] = useState('all');

  // Resolve company name from multiple sources
  const resolveCompanyName = async () => {
    if (localStorage.getItem('auth_token')) {
      // 1. Try backend /companies/me first
      try {
        const compRes = await companyApi.getMyCompany();
        if (compRes?.data?.companyName) {
          setRecruiterCompanyName(compRes.data.companyName);
          return compRes.data.companyName;
        }
      } catch {
        // fallback below
      }
      // 2. Try backend auth/me for fullName (which resolves to companyName for recruiters)
      try {
        const meRes = await authApi.getMe();
        if (meRes?.data?.fullName) {
          setRecruiterCompanyName(meRes.data.fullName);
          return meRes.data.fullName;
        }
      } catch {
        // backend offline
      }
    }
    // 3. Try from current_user in localStorage (username = companyName for recruiters)
    const storedUser = JSON.parse(localStorage.getItem('current_user')) || {};
    if (storedUser.username && storedUser.username !== storedUser.email) {
      setRecruiterCompanyName(storedUser.username);
      return storedUser.username;
    }
    // 4. Fallback: derive from email domain
    const email = (storedUser.email || '').toLowerCase();
    if (email.includes('@google.com')) { setRecruiterCompanyName('Google LLC'); return 'Google LLC'; }
    if (email.includes('@amazon.com')) { setRecruiterCompanyName('Amazon AWS'); return 'Amazon AWS'; }
    const fallback = email.split('@')[1]?.split('.')[0] || 'Your Company';
    const capitalized = fallback.charAt(0).toUpperCase() + fallback.slice(1);
    setRecruiterCompanyName(capitalized);
    return capitalized;
  };

  const loadRecruiterData = async () => {
    setIsLoading(true);
    const allProfiles = JSON.parse(localStorage.getItem('student_profiles')) || {};
    setProfiles(allProfiles);

    // Resolve company name
    await resolveCompanyName();

    const hasToken = Boolean(localStorage.getItem('auth_token'));
    let fetchedFromBackend = false;

    if (hasToken) {
      // Company verification status (new companies must be approved by the placement office)
      try {
        const companyRes = await companyApi.getMyCompany();
        setCompanyVerified(Boolean(companyRes?.data?.verified));
      } catch {
        setCompanyVerified(null);
      }

      // 1. Attempt fetching recruiter pipeline from Spring Boot backend
      try {
        const pipelineRes = await applicationsApi.getRecruiterPipeline();
        if (Array.isArray(pipelineRes?.data)) {
          const mappedApps = pipelineRes.data.map((app) => ({
            id: app.id,
            studentUsername: app.studentName,
            studentEmail: app.studentEmail,
            studentName: app.studentName,
            studentPhone: app.studentPhone || '',
            studentBranch: app.studentBranch || 'Engineering',
            studentCgpa: app.studentCgpa || 'N/A',
            studentUserId: app.studentUserId,
            company: app.companyName,
            job: app.jobTitle,
            stream: app.stream === 'NON_IT' ? 'NON-IT' : 'IT',
            date: app.appliedAt ? app.appliedAt.split('T')[0] : 'Recent',
            status: app.status.replace(/_/g, ' ')
          }));
          setApplications(mappedApps);
          fetchedFromBackend = true;
        }
      } catch {
        // Backend not running or token expired
      }

      // 2. Attempt fetching posted jobs from backend
      try {
        const jobsRes = await jobsApi.getMyPostedJobs();
        if (Array.isArray(jobsRes?.data)) {
          setPostedJobs(jobsRes.data);
        }
      } catch {
        const allPostedJobs = JSON.parse(localStorage.getItem('posted_jobs')) || [];
        setPostedJobs(allPostedJobs);
      }
    } else {
      setCompanyVerified(null);
      const allPostedJobs = JSON.parse(localStorage.getItem('posted_jobs')) || [];
      setPostedJobs(allPostedJobs);
    }

    // Fallback to local storage if backend pipeline was empty or offline
    if (!fetchedFromBackend) {
      let allApplications = JSON.parse(localStorage.getItem('job_applications')) || [];
      if (allApplications.length === 0) {
        allApplications = [
          {
            id: 1,
            studentUsername: 'Guru Prasad',
            studentEmail: 'student@campus.edu',
            studentName: 'Guru Prasad',
            studentPhone: '+91 98765 43210',
            studentBranch: 'Computer Science & Engineering',
            studentCgpa: 8.85,
            company: 'Google LLC',
            job: 'Software Development Engineer - Cloud & Infrastructure',
            stream: 'IT',
            date: '2026-10-02',
            status: 'Shortlisted'
          },
          {
            id: 2,
            studentUsername: 'Ananya Sharma',
            studentEmail: 'ananya.s@campus.edu',
            studentName: 'Ananya Sharma',
            studentPhone: '+91 98765 43211',
            studentBranch: 'Information Technology',
            studentCgpa: 9.12,
            company: 'Google LLC',
            job: 'Software Development Engineer - Cloud & Infrastructure',
            stream: 'IT',
            date: '2026-10-04',
            status: 'Under Review'
          }
        ];
        localStorage.setItem('job_applications', JSON.stringify(allApplications));
      }
      setApplications(allApplications);
    }

    setIsLoading(false);
  };

  useEffect(() => {
    loadRecruiterData();
  }, [user]);

  const handlePostJobSubmit = async (e) => {
    e.preventDefault();

    const companyForPost = recruiterCompanyName || 'Your Company';
    const trimmedTitle = jobTitle.trim();
    const trimmedDesc = jobDesc.trim();

    if (!trimmedTitle || !trimmedDesc || !requirements) {
      addToast('Please fill out all required fields.', 'error');
      return;
    }

    // 1. Try publishing on Spring Boot backend
    try {
      const backendPayload = {
        title: trimmedTitle,
        stream: stream === 'NON-IT' ? 'NON_IT' : 'IT',
        salaryPackage: salaryPackage,
        minCgpa: parseFloat(minCgpa) || 7.0,
        location: location,
        description: trimmedDesc,
        requiredSkills: requirements,
        eligibleBranches: 'ALL'
      };
      const res = await jobsApi.createJob(backendPayload);
      if (res?.data) {
        addToast(`Placement drive "${trimmedTitle}" is now active!`, 'success');
        setJobTitle('');
        setJobDesc('');
        setRequirements('');
        setIsModalOpen(false);
        loadRecruiterData();
        return;
      }
    } catch (err) {
      // The server answered with an error (e.g. company pending verification, validation):
      // show it instead of pretending the job was published.
      if (!err.isNetworkError) {
        addToast(err.message || 'Could not publish this job posting.', 'error');
        return;
      }
    }

    // 2. Server unreachable: keep a local draft so the work isn't lost
    const requirementsArray = requirements
      .split(',')
      .map((r) => r.trim())
      .filter((r) => r !== '');

    const currentPostedJobs = JSON.parse(localStorage.getItem('posted_jobs')) || [];
    const newJob = {
      id: Date.now(),
      company: companyForPost,
      stream: stream,
      title: trimmedTitle,
      salaryPackage: salaryPackage,
      minCgpa: parseFloat(minCgpa) || 7.0,
      location: location,
      description: trimmedDesc,
      requirements: requirementsArray,
      status: 'ACTIVE',
      postedDate: new Date().toISOString().split('T')[0]
    };
    currentPostedJobs.push(newJob);

    localStorage.setItem('posted_jobs', JSON.stringify(currentPostedJobs));
    addToast(`Server unreachable: "${trimmedTitle}" was saved locally only and is NOT visible to students yet.`, 'info');

    // Reset Form & Close Modal
    setJobTitle('');
    setJobDesc('');
    setRequirements('');
    setIsModalOpen(false);
    loadRecruiterData();
  };

  const handleUpdateStatus = async (index, newStatus) => {
    const allApplications = [...applications];
    const targetApp = allApplications[index];
    if (!targetApp) return;

    const applicantName = targetApp.studentName;
    const previousStatus = targetApp.status;
    targetApp.status = newStatus;
    setApplications([...allApplications]);

    // Backend formatted status
    const backendStatus = newStatus.toUpperCase().replace(/\s+/g, '_');

    if (targetApp.id && typeof targetApp.id === 'number') {
      try {
        await applicationsApi.updateStatus(targetApp.id, backendStatus, `Stage updated to ${newStatus}`);
      } catch (err) {
        if (!err.isNetworkError) {
          // Rejected by the server (e.g. candidate withdrew, outcome already final): undo the optimistic change
          targetApp.status = previousStatus;
          setApplications([...allApplications]);
          addToast(err.message || `Could not update ${applicantName}'s stage.`, 'error');
          return false;
        }
        console.warn('Backend status update note:', err.message);
      }
    }

    localStorage.setItem('job_applications', JSON.stringify(allApplications));
    addToast(`Updated ${applicantName}'s stage to "${newStatus}"!`, 'success');

    if (newStatus === 'Interview Scheduled' || newStatus === 'Shortlisted') {
      setSelectedCandidateIndex(index);
    }
  };

  const handleScheduleInterviewSubmit = async (e) => {
    e.preventDefault();
    if (selectedCandidateIndex === null) return;

    const candidate = applications[selectedCandidateIndex];

    // Attempt backend interview scheduling
    if (candidate.id && typeof candidate.id === 'number') {
      try {
        await interviewsApi.scheduleInterview({
          applicationId: candidate.id,
          interviewDate: `${interviewDate}:00`,
          interviewType: interviewRound,
          locationOrLink: meetingLink,
          feedbackNotes: `Scheduled interview round: ${interviewRound}`
        });
      } catch (err) {
        if (!err.isNetworkError) {
          addToast(err.message || 'Could not schedule this interview.', 'error');
          return;
        }
        console.warn('Backend interview scheduling note:', err.message);
      }
    }

    handleUpdateStatus(selectedCandidateIndex, 'Interview Scheduled');
    setIsInterviewModalOpen(false);
    addToast(`Interview invitation dispatched to ${candidate.studentName}!`, 'success');
  };

  const handleViewCandidateResume = async (app) => {
    try {
      const candidateUserId = app.studentUserId || (app.id === 1 ? 4 : app.id === 2 ? 5 : null);
      if (!candidateUserId) {
        addToast('No resume file associated with this candidate.', 'info');
        return;
      }
      const blob = await studentApi.getResumeResourceBlob(`/students/${candidateUserId}/resume/preview`);
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (err) {
      addToast(err.message || 'Unable to preview candidate resume.', 'error');
    }
  };

  // Stats Counters
  const backendJobsCount = postedJobs.filter(j => j.status === 'ACTIVE' || j.status === undefined).length;
  const activeListingsCount = backendJobsCount > 0 ? backendJobsCount : (4 + postedJobs.length);
  const applicationsReceivedCount = applications.length;
  const shortlistedCount = applications.filter((app) =>
    app.status === 'Shortlisted' || app.status === 'Interview Scheduled' || app.status === 'INTERVIEW_SCHEDULED' || app.status === 'SHORTLISTED'
  ).length;
  const selectedCount = applications.filter((app) =>
    app.status === 'Selected' || app.status === 'OFFER_EXTENDED' || app.status === 'OFFER_ACCEPTED' || app.status === 'SELECTED'
  ).length;

  // All active job listings (seeded + posted)
  const seedJobsForCompany = [
    { id: 'seed-1', company: recruiterCompanyName || 'Your Company', title: 'Software Development Engineer - Cloud & Infrastructure', stream: 'IT', salaryPackage: '₹24 - 32 LPA', location: 'Hyderabad / Bengaluru', status: 'ACTIVE', postedDate: '2026-10-01', minCgpa: 8.0 },
    { id: 'seed-2', company: recruiterCompanyName || 'Your Company', title: 'Frontend Engineer - React & TypeScript', stream: 'IT', salaryPackage: '₹18 - 26 LPA', location: 'Bengaluru / Remote', status: 'ACTIVE', postedDate: '2026-10-05', minCgpa: 7.5 },
    { id: 'seed-3', company: recruiterCompanyName || 'Your Company', title: 'Data Analyst - Business Intelligence', stream: 'IT', salaryPackage: '₹14 - 20 LPA', location: 'Mumbai / Hybrid', status: 'ACTIVE', postedDate: '2026-10-10', minCgpa: 7.0 },
    { id: 'seed-4', company: recruiterCompanyName || 'Your Company', title: 'Cloud Infrastructure Specialist', stream: 'IT', salaryPackage: '₹20 - 28 LPA', location: 'Hyderabad / Remote', status: 'ACTIVE', postedDate: '2026-10-12', minCgpa: 8.0 }
  ];
  const allActiveJobs = postedJobs.length > 0 ? postedJobs : seedJobsForCompany;

  // Applications for modal filter
  const filteredApps = appsModalFilter === 'all'
    ? applications
    : applications.filter(a => {
        const s = a.status?.toLowerCase().replace(/\s+/g, '_');
        return s === appsModalFilter || a.status === appsModalFilter;
      });

  return (
    <div className="container">

      {/* Header Controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '28px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <span className="user-role recruiter" style={{ marginBottom: '6px', display: 'inline-block' }}>
            💼 Corporate Recruiter Console
          </span>
          <h1 className="accent-title" style={{ fontWeight: 800, textAlign: 'left', fontSize: '28px' }}>
            Candidate Evaluation &amp; Drive Manager
          </h1>
          <p style={{ color: 'var(--text-muted)' }}>
            {recruiterCompanyName ? `${recruiterCompanyName} · ` : ''}Publish placement openings, evaluate candidate profiles, and schedule technical interview rounds.
          </p>
        </div>
        <div>
          <button className="btn-primary" onClick={() => setIsModalOpen(true)}>
            ＋ Post New Job Opening
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="stats-row">
        {/* Active Job Postings - clickable */}
        <div
          className="stat-card"
          style={{ cursor: 'pointer' }}
          onClick={() => setIsJobsModalOpen(true)}
          title="Click to view all active job postings"
        >
          <div className="stat-icon">💼</div>
          <div className="stat-info">
            <div className="stat-number">{activeListingsCount}</div>
            <div className="stat-label" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              Active Job Postings
              <span style={{ fontSize: '10px', color: 'var(--primary)', fontWeight: 700 }}>↗ View</span>
            </div>
          </div>
        </div>

        {/* Received Applications - clickable */}
        <div
          className="stat-card"
          style={{ cursor: 'pointer' }}
          onClick={() => { setAppsModalFilter('all'); setIsAppsModalOpen(true); }}
          title="Click to view all received applications"
        >
          <div className="stat-icon" style={{ background: 'rgba(16, 185, 129, 0.08)', color: '#10B981' }}>📥</div>
          <div className="stat-info">
            <div className="stat-number">{applicationsReceivedCount}</div>
            <div className="stat-label" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              Received Applications
              <span style={{ fontSize: '10px', color: '#10B981', fontWeight: 700 }}>↗ View</span>
            </div>
          </div>
        </div>

        {/* Shortlisted - clickable */}
        <div
          className="stat-card"
          style={{ cursor: 'pointer' }}
          onClick={() => { setAppsModalFilter('shortlisted'); setIsAppsModalOpen(true); }}
          title="Click to view shortlisted candidates"
        >
          <div className="stat-icon" style={{ background: '#ede9fe', color: 'var(--accent-purple)' }}>📅</div>
          <div className="stat-info">
            <div className="stat-number">{shortlistedCount}</div>
            <div className="stat-label" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              Shortlisted &amp; In-Pipeline
              <span style={{ fontSize: '10px', color: 'var(--accent-purple)', fontWeight: 700 }}>↗ View</span>
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ background: '#ecfdf5', color: '#059669' }}>🏆</div>
          <div className="stat-info">
            <div className="stat-number">{selectedCount}</div>
            <div className="stat-label">Selected Offers</div>
          </div>
        </div>
      </div>

      {/* Active Candidates Table */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <div>
          <h2 style={{ fontSize: '22px', fontWeight: 800, textAlign: 'left', fontFamily: "'Outfit', sans-serif" }}>
            Candidate Application Pipeline
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>
            Review candidate academic credentials, CGPA, and advance applicants through the recruitment lifecycle.
          </p>
        </div>
      </div>

      <div className="premium-table-wrapper" style={{ marginBottom: '40px' }}>
        <table className="premium-table">
          <thead>
            <tr>
              <th>Applicant Details</th>
              <th>Applied Position</th>
              <th>Academic Credentials</th>
              <th>Current Stage</th>
              <th style={{ textAlign: 'right' }}>Recruitment Action</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan="5" style={{ textAlign: 'center', color: 'var(--slate-500)', padding: '30px' }}>
                  Loading applicant pipeline...
                </td>
              </tr>
            ) : applications.length > 0 ? (
              applications.map((app, index) => {
                const studentProfile = profiles[app.studentUsername?.toLowerCase()] || profiles[app.studentEmail?.toLowerCase()];
                const email = studentProfile ? studentProfile.email : (app.studentEmail || 'student@campus.edu');
                const phone = app.studentPhone || (studentProfile ? studentProfile.mobile : '+91 98765 43210');
                const branch = app.studentBranch || (studentProfile ? studentProfile.branch : 'Computer Science');
                const cgpa = app.studentCgpa || (studentProfile ? studentProfile.cgpa : '8.85');
                const name = app.studentName || (studentProfile ? studentProfile.name : app.studentUsername);

                return (
                  <tr key={index}>
                    <td>
                      <div style={{ fontWeight: 700, color: 'var(--slate-900)' }}>{name}</div>
                      <div style={{ fontSize: '12px', color: 'var(--slate-500)' }}>{email} • {phone}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{app.job}</div>
                      <div style={{ fontSize: '11px', marginTop: '2px' }}>
                        <span className="req-tag" style={{ padding: '1px 6px' }}>{app.stream} Stream</span>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--slate-800)' }}>{branch}</div>
                      <div style={{ fontSize: '12px', color: '#059669', fontWeight: 700 }}>CGPA: {cgpa}</div>
                    </td>
                    <td>
                      <span className={`status-badge ${app.status.toLowerCase().replace(/\s+/g, '-')}`}>
                        {app.status}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', alignItems: 'center' }}>
                        <select
                          style={{ width: 'auto', padding: '6px 10px', fontSize: '13px', borderRadius: 'var(--border-radius-sm)', border: '1px solid var(--slate-300)' }}
                          value={app.status}
                          onChange={(e) => handleUpdateStatus(index, e.target.value)}
                        >
                          <option value="Applied">Applied</option>
                          <option value="Under Review">Under Review</option>
                          <option value="Shortlisted">Shortlisted</option>
                          <option value="Interview Scheduled">Interview Scheduled</option>
                          <option value="Selected">Selected</option>
                          <option value="Rejected">Rejected</option>
                        </select>

                        <button
                          type="button"
                          className="btn-outline"
                          style={{ padding: '5px 10px', fontSize: '12px' }}
                          title="View Candidate Resume PDF"
                          onClick={() => handleViewCandidateResume(app)}
                        >
                          📄 Resume
                        </button>

                        <button
                          type="button"
                          className="btn-outline"
                          style={{ padding: '5px 10px', fontSize: '12px' }}
                          title="Schedule Interview Round"
                          onClick={() => {
                            setSelectedCandidateIndex(index);
                            setIsInterviewModalOpen(true);
                          }}
                        >
                          📅 Schedule
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan="5" style={{ textAlign: 'center', color: 'var(--slate-500)', padding: '40px' }}>
                  No candidate applications found. When students submit applications, they will appear here in real time.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* === ACTIVE JOB POSTINGS MODAL === */}
      {isJobsModalOpen && (
        <div className="modal show" style={{ display: 'flex' }}>
          <div className="modal-content" style={{ maxWidth: '720px' }}>
            <div className="modal-header">
              <div>
                <h2 style={{ color: 'var(--text-main)', fontWeight: 800, fontSize: '20px' }}>Active Job Postings</h2>
                <p style={{ color: 'var(--slate-500)', fontSize: '13px', marginTop: '2px' }}>
                  {recruiterCompanyName} · {allActiveJobs.length} active listing{allActiveJobs.length !== 1 ? 's' : ''}
                </p>
              </div>
              <span className="close-modal" onClick={() => setIsJobsModalOpen(false)}>&times;</span>
            </div>
            {allActiveJobs.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {allActiveJobs.map((job, idx) => (
                  <div key={job.id || idx} style={{
                    border: '1px solid var(--slate-200)',
                    borderRadius: 'var(--border-radius-md)',
                    padding: '16px 20px',
                    background: 'var(--slate-50)'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px' }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--slate-900)' }}>{job.title}</div>
                        <div style={{ fontSize: '13px', color: 'var(--slate-600)', marginTop: '3px' }}>
                          {job.company || recruiterCompanyName} · {job.location || 'India'}
                        </div>
                      </div>
                      <span className="status-badge shortlisted" style={{ whiteSpace: 'nowrap' }}>
                        ✓ {job.status || 'ACTIVE'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: '10px', marginTop: '10px', flexWrap: 'wrap' }}>
                      <span className="req-tag">{job.stream || 'IT'} Stream</span>
                      <span className="req-tag">💰 {job.salaryPackage || 'Competitive'}</span>
                      <span className="req-tag">🎓 Min CGPA: {job.minCgpa || '7.0'}</span>
                      {job.postedDate && <span className="req-tag">📅 Posted: {job.postedDate}</span>}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '40px', color: 'var(--slate-500)' }}>
                No active job postings yet. Click "Post New Job Opening" to create one.
              </div>
            )}
            <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn-outline" onClick={() => setIsJobsModalOpen(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* === RECEIVED APPLICATIONS MODAL === */}
      {isAppsModalOpen && (
        <div className="modal show" style={{ display: 'flex' }}>
          <div className="modal-content" style={{ maxWidth: '800px' }}>
            <div className="modal-header">
              <div>
                <h2 style={{ color: 'var(--text-main)', fontWeight: 800, fontSize: '20px' }}>Applications</h2>
                <p style={{ color: 'var(--slate-500)', fontSize: '13px', marginTop: '2px' }}>
                  Total received: {applicationsReceivedCount} · Shortlisted: {shortlistedCount}
                </p>
              </div>
              <span className="close-modal" onClick={() => setIsAppsModalOpen(false)}>&times;</span>
            </div>

            {/* Filter tabs */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
              {[
                { key: 'all', label: `All (${applications.length})` },
                { key: 'shortlisted', label: `Shortlisted (${applications.filter(a => a.status?.toLowerCase().includes('shortlist')).length})` },
                { key: 'under_review', label: `Under Review (${applications.filter(a => a.status?.toLowerCase().includes('review')).length})` },
                { key: 'rejected', label: `Rejected (${applications.filter(a => a.status?.toLowerCase() === 'rejected').length})` }
              ].map(f => (
                <button
                  key={f.key}
                  type="button"
                  className={appsModalFilter === f.key ? 'btn-primary' : 'btn-outline'}
                  style={{ padding: '5px 12px', fontSize: '12.5px' }}
                  onClick={() => setAppsModalFilter(f.key)}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredApps.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {filteredApps.map((app, idx) => {
                  const studentProfile = profiles[app.studentUsername?.toLowerCase()] || profiles[app.studentEmail?.toLowerCase()];
                  const name = app.studentName || (studentProfile ? studentProfile.name : app.studentUsername) || 'Candidate';
                  const branch = app.studentBranch || (studentProfile ? studentProfile.branch : 'Engineering');
                  const cgpa = app.studentCgpa || (studentProfile ? studentProfile.cgpa : 'N/A');
                  const skills = studentProfile?.skills || [];
                  const gradYear = studentProfile?.graduationYear || 'N/A';
                  return (
                    <div key={app.id || idx} style={{
                      border: '1px solid var(--slate-200)',
                      borderRadius: 'var(--border-radius-md)',
                      padding: '14px 18px',
                      background: 'var(--slate-50)'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px' }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--slate-900)' }}>{name}</div>
                          <div style={{ fontSize: '12.5px', color: 'var(--slate-600)', marginTop: '2px' }}>
                            {app.studentEmail || ''} {app.studentPhone ? `· ${app.studentPhone}` : ''}
                          </div>
                          <div style={{ fontSize: '13px', color: 'var(--slate-700)', marginTop: '4px' }}>
                            <strong>{branch}</strong> · CGPA: <span style={{ color: '#059669', fontWeight: 700 }}>{cgpa}</span>
                            {gradYear !== 'N/A' ? ` · Class of ${gradYear}` : ''}
                          </div>
                          <div style={{ fontSize: '13px', color: 'var(--slate-600)', marginTop: '3px' }}>
                            Applied for: <strong>{app.job}</strong> · {app.date}
                          </div>
                          {skills.length > 0 && (
                            <div style={{ display: 'flex', gap: '4px', marginTop: '6px', flexWrap: 'wrap' }}>
                              {skills.slice(0, 4).map((s, si) => (
                                <span key={si} className="req-tag" style={{ fontSize: '11px' }}>{s}</span>
                              ))}
                            </div>
                          )}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
                          <span className={`status-badge ${app.status?.toLowerCase().replace(/\s+/g, '-')}`}>
                            {app.status}
                          </span>
                          <button
                            type="button"
                            className="btn-outline"
                            style={{ padding: '4px 10px', fontSize: '12px' }}
                            onClick={() => handleViewCandidateResume(app)}
                          >
                            📄 Resume
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '40px', color: 'var(--slate-500)' }}>
                No applications match this filter.
              </div>
            )}

            <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn-outline" onClick={() => setIsAppsModalOpen(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Post Job Modal */}
      {isModalOpen && (
        <div className="modal show" style={{ display: 'flex' }}>
          <div className="modal-content">
            <div className="modal-header">
              <h2 style={{ color: 'var(--text-main)', fontWeight: 800, fontSize: '20px' }}>Publish Placement Drive</h2>
              <span className="close-modal" onClick={() => setIsModalOpen(false)}>&times;</span>
            </div>

            <form onSubmit={handlePostJobSubmit}>
              {/* Hiring Company - Read-only, auto-populated */}
              <div className="form-group">
                <label htmlFor="job-company">Hiring Company:</label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    id="job-company"
                    value={recruiterCompanyName || 'Loading...'}
                    readOnly
                    style={{
                      background: 'var(--slate-100)',
                      color: 'var(--slate-700)',
                      cursor: 'not-allowed',
                      paddingRight: '90px'
                    }}
                  />
                  <span style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    fontSize: '11px',
                    fontWeight: 700,
                    color: companyVerified === false ? '#b45309' : 'var(--accent-emerald)',
                    background: companyVerified === false ? '#fef3c7' : 'var(--accent-emerald-light)',
                    padding: '2px 7px',
                    borderRadius: '10px',
                    whiteSpace: 'nowrap'
                  }}>{companyVerified === false ? '⏳ Pending approval' : '✓ Verified'}</span>
                </div>
                <span style={{ fontSize: '11.5px', color: 'var(--slate-500)', marginTop: '4px', display: 'block' }}>
                  Automatically set to your registered company. Cannot be changed.
                </span>
              </div>

              <div className="grid-2" style={{ gap: '12px' }}>
                <div className="form-group">
                  <label htmlFor="job-stream">Career Stream:</label>
                  <select
                    id="job-stream"
                    value={stream}
                    onChange={(e) => setStream(e.target.value)}
                    required
                  >
                    <option value="IT">Information Technology (IT)</option>
                    <option value="NON-IT">Non-IT &amp; Healthcare</option>
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="job-package">Salary Package (CTC):</label>
                  <input
                    type="text"
                    id="job-package"
                    placeholder="e.g. ₹16 - 22 LPA"
                    value={salaryPackage}
                    onChange={(e) => setSalaryPackage(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="grid-2" style={{ gap: '12px' }}>
                <div className="form-group">
                  <label htmlFor="job-cgpa">Minimum CGPA Threshold:</label>
                  <input
                    type="number"
                    step="0.1"
                    id="job-cgpa"
                    value={minCgpa}
                    onChange={(e) => setMinCgpa(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="job-location">Work Location:</label>
                  <input
                    type="text"
                    id="job-location"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="job-title">Position Title:</label>
                <input
                  type="text"
                  id="job-title"
                  placeholder="e.g. Associate Software Engineer - Backend"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="job-description">Role Description &amp; Responsibilities:</label>
                <textarea
                  id="job-description"
                  rows={3}
                  placeholder="Describe key responsibilities and expectations..."
                  value={jobDesc}
                  onChange={(e) => setJobDesc(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="job-requirements">Required Technical Skills (comma separated):</label>
                <input
                  type="text"
                  id="job-requirements"
                  placeholder="e.g. Java, Spring Boot, React, MySQL, Git"
                  value={requirements}
                  onChange={(e) => setRequirements(e.target.value)}
                  required
                />
              </div>

              <div style={{ marginTop: '20px', display: 'flex', gap: '12px' }}>
                <button type="button" className="btn-outline" style={{ flex: 1 }} onClick={() => setIsModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" style={{ flex: 1 }}>
                  Publish Opening
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Schedule Interview Modal */}
      {isInterviewModalOpen && selectedCandidateIndex !== null && (
        <div className="modal show" style={{ display: 'flex' }}>
          <div className="modal-content" style={{ maxWidth: '500px' }}>
            <div className="modal-header">
              <h2 style={{ color: 'var(--text-main)', fontWeight: 800, fontSize: '20px' }}>
                Schedule Interview Round
              </h2>
              <span className="close-modal" onClick={() => setIsInterviewModalOpen(false)}>&times;</span>
            </div>

            <form onSubmit={handleScheduleInterviewSubmit}>
              <p style={{ color: 'var(--slate-600)', fontSize: '14px', marginBottom: '16px' }}>
                Scheduling interview for <strong>{applications[selectedCandidateIndex]?.studentName}</strong> ({applications[selectedCandidateIndex]?.job})
              </p>

              <div className="form-group">
                <label htmlFor="round-type">Interview Round Type:</label>
                <select
                  id="round-type"
                  value={interviewRound}
                  onChange={(e) => setInterviewRound(e.target.value)}
                  required
                >
                  <option value="TECHNICAL_ROUND">Round 1: Technical &amp; DSA</option>
                  <option value="ONLINE_MEET">Round 2: System Design &amp; Architecture</option>
                  <option value="HR_ROUND">Round 3: Behavioral &amp; HR Round</option>
                  <option value="ON_CAMPUS">Final On-Campus Evaluation</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="interview-date">Date &amp; Time:</label>
                <input
                  type="datetime-local"
                  id="interview-date"
                  value={interviewDate}
                  onChange={(e) => setInterviewDate(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="meeting-link">Meeting Link / Campus Venue:</label>
                <input
                  type="text"
                  id="meeting-link"
                  value={meetingLink}
                  onChange={(e) => setMeetingLink(e.target.value)}
                  required
                />
              </div>

              <div style={{ marginTop: '20px', display: 'flex', gap: '12px' }}>
                <button type="button" className="btn-outline" style={{ flex: 1 }} onClick={() => setIsInterviewModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" style={{ flex: 1 }}>
                  Confirm &amp; Notify Student
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
