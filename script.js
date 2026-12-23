
// ========================================
// AI RESUME RANKING PLATFORM
// FRONTEND JAVASCRIPT - AWS CONNECTED
// WITH LIVE DASHBOARD ANALYTICS
// ========================================

const API_BASE =
    "https://i0r8e0y97l.execute-api.ap-south-1.amazonaws.com/dev";

let jobs = JSON.parse(localStorage.getItem("jobs") || "[]");
let candidates = JSON.parse(localStorage.getItem("candidates") || "[]");

let candidateChart = null;
let performanceChart = null;


// ========================================
// API HELPER
// ========================================

async function apiRequest(endpoint, method = "GET", body = null) {

    const user = getCurrentUser();

    if (!user) {
        window.location.replace("login.html");
        throw new Error("Please login first.");
    }

    const session = await new Promise((resolve, reject) => {
        user.getSession(function(error, session) {
            if (error || !session || !session.isValid()) {
                reject(error || new Error("Session expired. Please login again."));
            } else {
                resolve(session);
            }
        });
    });

    const token = session.getAccessToken().getJwtToken();

    const options = {
        method: method,
        headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + token
        }
    };

    if (body !== null) {
        options.body = JSON.stringify(body);
    }

    const response = await fetch(API_BASE + endpoint, options);

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(
            data.message || data.error || "API request failed"
        );
    }

    return data;
}


// ========================================
// MESSAGE DISPLAY
// ========================================

function showMessage(elementId, message, type) {

    const element = document.getElementById(elementId);

    if (!element) return;

    element.textContent = message;
    element.className = "message " + type;
}


// ========================================
// DASHBOARD
// ========================================

function updateDashboard() {

    document.getElementById("totalCandidates").textContent =
        candidates.length;

    document.getElementById("totalJobs").textContent =
        jobs.length;

    let highestScore = 0;

    candidates.forEach(candidate => {

        const score = Number(
            candidate.match_score ?? candidate.score ?? 0
        );

        if (score > highestScore) {
            highestScore = score;
        }
    });

    document.getElementById("topMatch").textContent =
        highestScore + "%";

    updateCandidateChart();
    updatePerformanceChart();
}


// ========================================
// CANDIDATE DISTRIBUTION PIE CHART
// ========================================

function updateCandidateChart() {

    const canvas = document.getElementById("candidateChart");

    if (!canvas || typeof Chart === "undefined") return;

    let strongMatch = 0;
    let moderateMatch = 0;
    let lowMatch = 0;

    let validScores = 0;

    candidates.forEach(candidate => {

        const rawScore =
            candidate.match_score ?? candidate.score;

        if (
            rawScore === undefined ||
            rawScore === null ||
            rawScore === "" ||
            !Number.isFinite(Number(rawScore))
        ) {
            return;
        }

        const score = Number(rawScore);

        if (score < 0 || score > 100) return;

        validScores++;

        if (score >= 80) {
            strongMatch++;
        }
        else if (score >= 50) {
            moderateMatch++;
        }
        else {
            lowMatch++;
        }
    });

    if (candidateChart) {
        candidateChart.destroy();
        candidateChart = null;
    }

    const parent = canvas.parentElement;

    const oldInfo =
        parent.querySelector(".chart-empty-message");

    if (oldInfo) oldInfo.remove();

    if (validScores === 0) {

        const context = canvas.getContext("2d");

        context.clearRect(0, 0, canvas.width, canvas.height);

        const info = document.createElement("p");

        info.textContent =
            "No scored candidates available yet. Upload and analyze resumes first.";

        info.className =
            "small-info chart-empty-message";

        parent.appendChild(info);

        return;
    }

    candidateChart = new Chart(canvas, {

        type: "pie",

        data: {

            labels: [
                "Strong Match (80–100%)",
                "Moderate Match (50–79%)",
                "Low Match (0–49%)"
            ],

            datasets: [{

                data: [
                    strongMatch,
                    moderateMatch,
                    lowMatch
                ],

                backgroundColor: [
                    "#16a085",
                    "#f39c12",
                    "#e74c3c"
                ],

                borderColor: "#ffffff",
                borderWidth: 3,
                hoverOffset: 12

            }]
        },

        options: {

            responsive: true,
            maintainAspectRatio: false,

            plugins: {

                legend: {
                    position: "bottom"
                },

                tooltip: {

                    callbacks: {

                        label: function(context) {

                            const total = validScores;
                            const value = context.raw;

                            const percentage =
                                ((value / total) * 100).toFixed(1);

                            return context.label +
                                ": " + value +
                                " candidates (" + percentage + "%)";
                        }
                    }
                }
            }
        }
    });

    console.log("Candidate chart updated:", {
        strongMatch,
        moderateMatch,
        lowMatch
    });
}


// ========================================
// GROUP PERFORMANCE BAR CHART
// REAL AWS MEMBER ACTIVITY
// ========================================

function updatePerformanceChart() {

    const canvas =
        document.getElementById("performanceChart");

    if (!canvas || typeof Chart === "undefined") return;

    const message =
        document.getElementById("performanceMessage");

    if (performanceChart) {
        performanceChart.destroy();
        performanceChart = null;
    }

    const context = canvas.getContext("2d");

    context.clearRect(0, 0, canvas.width, canvas.height);

    // Group member activity using Cognito member ID
    const memberActivity = new Map();


    // ------------------------------------
    // COUNT JOBS CREATED BY EACH MEMBER
    // ------------------------------------

    jobs.forEach(job => {

        const memberId =
            job.created_by_id ||
            job.created_by ||
            job.created_by_name;

        if (!memberId) return;

        const key = String(memberId);

        if (!memberActivity.has(key)) {

            memberActivity.set(key, {
                name:
                    job.created_by_name ||
                    job.created_by ||
                    "Team Member",

                jobsCreated: 0,
                resumesUploaded: 0
            });
        }

        const member = memberActivity.get(key);

        member.jobsCreated++;

        if (
            job.created_by_name &&
            (!member.name || member.name === "Team Member")
        ) {
            member.name = job.created_by_name;
        }
    });


    // ------------------------------------
    // COUNT RESUMES UPLOADED BY EACH MEMBER
    // ------------------------------------

    candidates.forEach(candidate => {

        const memberId =
            candidate.uploaded_by_id ||
            candidate.uploaded_by ||
            candidate.uploaded_by_name;

        if (!memberId) return;

        const key = String(memberId);

        if (!memberActivity.has(key)) {

            memberActivity.set(key, {
                name:
                    candidate.uploaded_by_name ||
                    candidate.uploaded_by ||
                    "Team Member",

                jobsCreated: 0,
                resumesUploaded: 0
            });
        }

        const member = memberActivity.get(key);

        member.resumesUploaded++;

        if (
            candidate.uploaded_by_name &&
            (!member.name || member.name === "Team Member")
        ) {
            member.name = candidate.uploaded_by_name;
        }
    });


    // ------------------------------------
    // CHECK FOR AVAILABLE MEMBER DATA
    // ------------------------------------

    const members = Array.from(memberActivity.values());

    if (members.length === 0) {

        if (message) {
            message.textContent =
                "No member activity found yet. Create a new job or upload a resume to start tracking performance.";
        }

        console.log("No attributed AWS member activity found.");

        return;
    }


    // ------------------------------------
    // PREPARE CHART DATA
    // ------------------------------------

    const labels = members.map(member => member.name);

    const jobsData = members.map(
        member => member.jobsCreated
    );

    const uploadsData = members.map(
        member => member.resumesUploaded
    );

    const totalData = members.map(
        member =>
            member.jobsCreated + member.resumesUploaded
    );


    // ------------------------------------
    // CREATE GROUP PERFORMANCE CHART
    // ------------------------------------

    performanceChart = new Chart(canvas, {

        type: "bar",

        data: {

            labels: labels,

            datasets: [

                {
                    label: "Jobs Created",
                    data: jobsData,
                    backgroundColor: "#3498db",
                    borderRadius: 6
                },

                {
                    label: "Resumes Uploaded",
                    data: uploadsData,
                    backgroundColor: "#16a085",
                    borderRadius: 6
                },

                {
                    label: "Total Activity",
                    data: totalData,
                    backgroundColor: "#8e44ad",
                    borderRadius: 6
                }

            ]
        },

        options: {

            responsive: true,
            maintainAspectRatio: false,

            interaction: {
                intersect: false,
                mode: "index"
            },

            plugins: {

                legend: {
                    position: "bottom"
                },

                tooltip: {

                    callbacks: {

                        afterBody: function(items) {

                            const index = items[0].dataIndex;

                            return [
                                "Total Jobs: " + jobsData[index],
                                "Total Uploads: " + uploadsData[index],
                                "Combined Activity: " + totalData[index]
                            ];
                        }
                    }
                }
            },

            scales: {

                y: {

                    beginAtZero: true,

                    ticks: {
                        precision: 0
                    },

                    title: {
                        display: true,
                        text: "Activity Count"
                    }
                },

                x: {

                    title: {
                        display: true,
                        text: "Team Members"
                    }
                }
            }
        }
    });

    if (message) {
        message.textContent =
            "Showing actual AWS activity for " +
            members.length +
            " team member(s).";
    }

    console.log("AWS Group Performance:", members);
}


// ========================================
// CREATE JOB
// ========================================

document.getElementById("jobForm").addEventListener(
    "submit",
    async function(event) {

        event.preventDefault();

        const jobTitle =
            document.getElementById("jobTitle").value.trim();

        const skillsText =
            document.getElementById("requiredSkills").value.trim();

        const experience = Number(
            document.getElementById("experience").value
        );

        const description =
            document.getElementById("jobDescription").value.trim();

        const requiredSkills = skillsText
            .split(",")
            .map(skill => skill.trim())
            .filter(skill => skill.length > 0);

        if (!requiredSkills.length) {
            showMessage(
                "jobMessage",
                "Enter at least one required skill.",
                "error"
            );
            return;
        }

        const jobData = {
            job_title: jobTitle,
            required_skills: requiredSkills,
            experience: experience,
            min_experience: experience,
            description: description
        };

        const submitButton =
            event.target.querySelector("button[type='submit']");

        submitButton.disabled = true;
        submitButton.textContent = "Creating...";

        try {

            const result = await apiRequest(
                "/jobs",
                "POST",
                jobData
            );

            if (!result.job_id) {
                throw new Error(
                    "Backend did not return a job_id."
                );
            }

            // Use the complete AWS job record,
            // including member attribution.
            const job = result.job || {
                job_id: result.job_id,
                job_title: jobTitle,
                required_skills: requiredSkills,
                experience: experience,
                description: description
            };

            jobs.push(job);

            localStorage.setItem(
                "jobs",
                JSON.stringify(jobs)
            );

            document.getElementById("createdJobId").textContent =
                "Created Job ID: " + result.job_id;

            document.getElementById("uploadJobId").value =
                result.job_id;

            document.getElementById("filterJobId").value =
                result.job_id;

            showMessage(
                "jobMessage",
                "Job created successfully in AWS!",
                "success"
            );

            document.getElementById("jobForm").reset();

            updateDashboard();

        } catch (error) {

            showMessage(
                "jobMessage",
                error.message,
                "error"
            );

        } finally {

            submitButton.disabled = false;
            submitButton.textContent = "Create Job";
        }
    }
);


// ========================================
// UPLOAD RESUMES TO AWS S3
// ========================================

document.getElementById("uploadForm").addEventListener(
    "submit",
    async function(event) {

        event.preventDefault();

        const jobId =
            document.getElementById("uploadJobId").value.trim();

        const files =
            document.getElementById("resumeFiles").files;

        if (!files.length) {
            showMessage(
                "uploadMessage",
                "Please select at least one PDF resume.",
                "error"
            );
            return;
        }

        for (const file of files) {

            const extension =
                file.name.split(".").pop().toLowerCase();

            if (extension !== "pdf") {
                showMessage(
                    "uploadMessage",
                    "Only PDF files are allowed.",
                    "error"
                );
                return;
            }

            if (file.size === 0) {
                showMessage(
                    "uploadMessage",
                    "An empty file cannot be uploaded.",
                    "error"
                );
                return;
            }

            if (
                file.type &&
                file.type !== "application/pdf"
            ) {
                showMessage(
                    "uploadMessage",
                    "Please select a valid PDF file.",
                    "error"
                );
                return;
            }
        }

        const submitButton =
            event.target.querySelector("button[type='submit']");

        submitButton.disabled = true;
        submitButton.textContent = "Uploading...";

        const resultArea =
            document.getElementById("uploadResults");

        resultArea.innerHTML = "";

        try {

            let uploadedCount = 0;

            for (const file of files) {

                const uploadData = await apiRequest(
                    "/upload-url",
                    "POST",
                    {
                        file_name: file.name,
                        content_type: "application/pdf",
                        job_id: jobId
                    }
                );

                if (!uploadData.upload_url) {
                    throw new Error(
                        "Backend did not return an upload URL."
                    );
                }

                if (!uploadData.candidate_id) {
                    throw new Error(
                        "Backend did not return a candidate ID."
                    );
                }

                const candidateId =
                    uploadData.candidate_id;

                const uploadResponse = await fetch(
                    uploadData.upload_url,
                    {
                        method: "PUT",
                        headers: {
                            "Content-Type": "application/pdf"
                        },
                        body: file
                    }
                );

                if (!uploadResponse.ok) {
                    throw new Error(
                        "S3 upload failed for " + file.name
                    );
                }

                const item = document.createElement("p");

                item.className = "small-info";

                item.textContent =
                    "Uploaded: " + file.name +
                    " | Candidate ID: " + candidateId;

                resultArea.appendChild(item);

                uploadedCount++;
            }

            showMessage(
                "uploadMessage",
                uploadedCount +
                " resume(s) successfully uploaded to AWS S3. Candidate metadata was saved in DynamoDB.",
                "success"
            );

            // Refresh actual AWS candidate records
            // so the performance chart gets updated.
            await loadAwsCandidates();

        } catch (error) {

            console.error("Resume upload error:", error);

            showMessage(
                "uploadMessage",
                error.message,
                "error"
            );

        } finally {

            submitButton.disabled = false;
            submitButton.textContent = "Upload Resumes";
        }
    }
);


// ========================================
// DISPLAY CANDIDATES
// ========================================

function displayCandidates(candidateList) {

    const table =
        document.getElementById("candidateTable");

    table.innerHTML = "";

    if (!candidateList || candidateList.length === 0) {

        table.innerHTML = `
            <tr>
                <td colspan="5" class="empty">
                    No candidates found.
                </td>
            </tr>
        `;

        return;
    }

    candidateList.forEach(candidate => {

        const row = document.createElement("tr");

        const skills = Array.isArray(candidate.extracted_skills)
            ? candidate.extracted_skills.join(", ")
            : (candidate.skills || "Not available");

        const experience =
            candidate.experience_years ??
            candidate.experience ??
            0;

        const score = Number(
            candidate.match_score ?? candidate.score ?? 0
        );

        const status =
            candidate.analysis_status ||
            candidate.status ||
            "PENDING";

        const values = [
            candidate.candidate_id || "N/A",
            skills,
            experience + " years",
            score + "%",
            status
        ];

        values.forEach((value, index) => {

            const cell = document.createElement("td");

            cell.textContent = value;

            if (index === 3) {
                cell.className = "score";
            }

            if (index === 4) {
                cell.className = "status";
            }

            row.appendChild(cell);
        });

        table.appendChild(row);
    });
}


// ========================================
// GET CANDIDATE RANKING
// ========================================

document.getElementById("rankingButton").addEventListener(
    "click",
    async function() {

        const jobId =
            document.getElementById("filterJobId").value.trim();

        try {
            const endpoint = jobId
                ? "/ranking?job_id=" + encodeURIComponent(jobId)
                : "/ranking";

            const result = await apiRequest(endpoint);

            const list = result.candidates || [];

            displayCandidates(list);

            showMessage(
                "candidateMessage",
                list.length + " candidate(s) ranked successfully.",
                "success"
            );

        } catch (error) {
            showMessage(
                "candidateMessage",
                error.message,
                "error"
            );
        }
    }
);


// ========================================
// FILTER CANDIDATES
// ========================================

document.getElementById("filterButton").addEventListener(
    "click",
    async function() {

        console.log("FILTER BUTTON CLICKED");

        const jobId =
            document.getElementById("filterJobId").value.trim();

        const skill =
            document.getElementById("filterSkill").value.trim();

        const score =
            document.getElementById("minScore").value;

        try {

            const params = new URLSearchParams();

            if (jobId) params.set("job_id", jobId);
            if (skill) params.set("skill", skill);
            if (score !== "") params.set("min_score", score);

            const result = await apiRequest(
                "/ranking?" + params.toString()
            );

            const list = result.candidates || [];

            displayCandidates(list);

            showMessage(
                "candidateMessage",
                list.length + " matching candidate(s) found.",
                "success"
            );

        } catch (error) {

            showMessage(
                "candidateMessage",
                error.message,
                "error"
            );
        }
    }
);


// ========================================
// LOAD JOBS FROM AWS DYNAMODB
// ========================================

async function loadAwsJobs() {

    try {

        const result = await apiRequest("/jobs");

        jobs = result.jobs || [];

        localStorage.setItem(
            "jobs",
            JSON.stringify(jobs)
        );

        updateDashboard();

        console.log("AWS jobs loaded:", jobs.length);

    } catch (error) {

        console.error("Failed to load AWS jobs:", error);
    }
}


// ========================================
// LOAD CANDIDATES FROM AWS
// ========================================

async function loadAwsCandidates() {

    try {

        const result = await apiRequest("/ranking");

        candidates = result.candidates || [];

        localStorage.setItem(
            "candidates",
            JSON.stringify(candidates)
        );

        updateDashboard();

        displayCandidates(candidates);

        console.log("AWS candidates loaded:", candidates.length);

    } catch (error) {

        console.error("Failed to load AWS candidates:", error);
    }
}


// ========================================
// INITIALIZE APPLICATION
// ========================================

updateDashboard();

loadAwsJobs();

loadAwsCandidates();

console.log("Connected to AWS backend API.");
