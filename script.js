
// ========================================
// AI RESUME RANKING PLATFORM
// FRONTEND JAVASCRIPT - AWS CONNECTED
// ========================================

const API_BASE =
    "https://i0r8e0y97l.execute-api.ap-south-1.amazonaws.com/dev";

let jobs = JSON.parse(localStorage.getItem("jobs") || "[]");
let candidates = JSON.parse(localStorage.getItem("candidates") || "[]");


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

            const job = {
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

                const s3Key =
                    uploadData.s3_key;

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

        console.log("Selected skill:", skill);

        const score =
            document.getElementById("minScore").value;

        console.log("Minimum score:", score);

        try {
            const params = new URLSearchParams();

            if (jobId) params.set("job_id", jobId);
            if (skill) params.set("skill", skill);
            if (score !== "") params.set("min_score", score);

            const result = await apiRequest(
                "/ranking?" + params.toString()
            );

            console.log("Filter API response:", result);
            console.log("Candidates returned:", result.candidates);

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
