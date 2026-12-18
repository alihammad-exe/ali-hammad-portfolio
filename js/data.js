/*
 * ============================================================================
 * PORTFOLIO DATA CONFIGURATION (js/data.js)
 * ============================================================================
 * Central data source for Ali Hammad's portfolio. Edit strings or arrays here
 * to update content without modifying HTML, CSS, or application logic.
 *
 * HOW TO ADD A NEW RESEARCH PAPER LATER:
 *   1. Push your research paper / code to a public GitHub repository.
 *   2. Copy one of the objects inside `research: [ ... ]` below.
 *   3. Update `id`, `title`, `status`, `date`, `summary`, and set
 *      `githubRepo` to your paper's GitHub repository URL.
 *   4. Write your full explanation inside `writeup: [ "Para 1", "Para 2" ]`.
 * ============================================================================
 */

const PORTFOLIO_DATA = {
  /*
   * --------------------------------------------------------------------------
   * 1. Profile, Contact & About Me
   * --------------------------------------------------------------------------
   * Populates the top header (name, role, Email, GitHub) and the About view.
   */
  profile: {
    name: "Ali Hammad",
    role: "B.Sc. Computer Engineering at UET Lahore · AI & Systems Developer",
    email: "mirza.ali.hammad.9@gmail.com",
    githubUsername: "alihammad-exe",
    githubUrl: "https://github.com/alihammad-exe",
    githubReposUrl: "https://github.com/alihammad-exe?tab=repositories",
    aboutLead:
      "Designing systems, contributing, reading papers, and shipping code — while things keep getting crazy.",
    aboutParagraphs: [
      "I am Ali Hammad, a B.Sc. Computer Engineering student at UET Lahore, software developer, AI system designer, and open-source contributor. My primary focus lies in Artificial Intelligence, Machine Learning, Deep Learning, and building reliable software from first principles.",
      "I enjoy understanding algorithms and systems down to their foundations—whether that means implementing machine learning classifiers in pure Python without external libraries, building computer vision pipelines with liveness verification, or writing low-level Windows system utilities in C#.",
      "This portfolio serves as my digital engineering notebook: a quiet space to organize my public repositories, open-source contributions, experience, and upcoming research papers."
    ],
    aboutNote:
      "Core stack: Python, C, C++, Java, C#, PyTorch, and TensorFlow."
  },

  /*
   * --------------------------------------------------------------------------
   * 2. My Projects (Public GitHub Repositories)
   * --------------------------------------------------------------------------
   * Real public repositories pulled from https://github.com/alihammad-exe.
   */
  projectsIntro:
    "I maintain several different public GitHub repositories spanning machine learning from scratch, computer vision, desktop AI assistants, and Windows system utilities.",
  projects: [
    {
      title: "knn_classifier_py",
      year: "2026",
      description:
        "Implements K-Nearest Neighbors and K-Means in pure Python with zero external ML libraries—supporting adjustable K, distance metrics, weights, custom train/test splits, and confusion matrix evaluation.",
      stack: ["Python", "Machine Learning", "From Scratch"],
      repoUrl: "https://github.com/alihammad-exe/knn_classifier_py",
      liveUrl: ""
    },
    {
      title: "BLINK Attendance System",
      year: "2026",
      description:
        "Verifies live webcam attendance in Python using OpenCV and 128-D face encodings paired with dlib Eye Aspect Ratio blink detection to stop photo spoofing, with SQLite logging and CSV export.",
      stack: ["Python", "OpenCV", "dlib", "SQLite"],
      repoUrl: "https://github.com/alihammad-exe/Face_Recognition_-Attendandance_System",
      liveUrl: ""
    },
    {
      title: "TitanLock (Automatic_PC_Locker)",
      year: "2026",
      description:
        "Enforces Windows screen-time limits in C# using UAC privilege elevation, native workstation lock APIs, and a dual-process anti-tamper watcher.",
      stack: ["C#", "Windows API", "Systems Utility"],
      repoUrl: "https://github.com/alihammad-exe/Automatic_PC_Locker",
      liveUrl: ""
    },
    {
      title: "ISO Voice Assistant",
      year: "2026",
      description:
        "Runs a Python desktop voice assistant with speech recognition, text-to-speech, a live circular audio waveform visualizer, intent routing, and Gemini/Grok conversational fallback.",
      stack: ["Python", "Speech Recognition", "Gemini / Grok API"],
      repoUrl: "https://github.com/alihammad-exe/ISO",
      liveUrl: ""
    }
  ],

  /*
   * --------------------------------------------------------------------------
   * 3. Research Section
   * --------------------------------------------------------------------------
   * Ready for future research papers: link each paper's GitHub repository in
   * `githubRepo` and add detailed commentary inside `writeup`.
   */
  research: [
    {
      id: "res-001",
      title: "Inductive Biases in First-Principles Classical ML",
      status: "Active Study",
      date: "2026",
      summary:
        "Studying distance-metric sensitivity, class-imbalance behavior, and decision boundaries by building non-parametric learners without framework abstractions.",
      githubRepo: "https://github.com/alihammad-exe/knn_classifier_py",
      paperUrl: "",
      topics: ["Machine Learning", "Python", "Evaluation"],
      writeup: [
        "High-level frameworks make it easy to call `.fit()` without confronting how distance scaling, tie-breaking, and weighting rules shape predictions under noisy or imbalanced features.",
        "This ongoing work pairs zero-dependency reference implementations with controlled evaluation experiments (confusion matrices, metric comparisons, and edge-case analysis).",
        "When my formal paper draft and experiment suite are ready, the manuscript and reproduction scripts will be linked directly to its dedicated GitHub repository."
      ]
    },
    {
      id: "res-002",
      title: "Edge Liveness Verification via Blink Dynamics",
      status: "Technical Notes",
      date: "2026",
      summary:
        "Evaluating Eye Aspect Ratio (EAR) blink timing alongside 128-D facial embeddings as a low-compute anti-spoofing gate on CPU-only webcams.",
      githubRepo: "https://github.com/alihammad-exe/Face_Recognition_-Attendandance_System",
      paperUrl: "",
      topics: ["Computer Vision", "Anti-Spoofing", "dlib"],
      writeup: [
        "Deploying biometric verification on standard classroom or office hardware leaves little headroom for heavy depth-estimation transformers.",
        "Temporal blink verification via facial landmarks provides a practical, low-latency liveness gate before identity matching and SQLite audit logging."
      ]
    }
  ],

  /*
   * --------------------------------------------------------------------------
   * 4. Public / Open Source Contributions
   * --------------------------------------------------------------------------
   * Highlights public repositories, community collaboration, and open tooling.
   */
  contributions: [
    {
      project: "Public ML & Vision Repositories",
      role: "Author & Maintainer",
      period: "2025 — Present",
      description:
        "Publishing documented Python and C# repositories on GitHub—covering from-scratch ML algorithms, anti-spoofing attendance pipelines, and Windows utilities.",
      url: "https://github.com/alihammad-exe?tab=repositories"
    },
    {
      project: "Documentation & Issue Triage",
      role: "Contributor",
      period: "2025 — Present",
      description:
        "Sharing bug reports, Windows CMake/dlib build fixes, dependency pinning notes, and issue discussions across open-source developer repositories.",
      url: "https://github.com/alihammad-exe"
    }
  ],

  /*
   * --------------------------------------------------------------------------
   * 5. Experience
   * --------------------------------------------------------------------------
   * Academic and engineering milestones.
   */
  experience: [
    {
      role: "B.Sc. Computer Engineering",
      organization: "UET Lahore",
      period: "Present",
      description:
        "Studying computer architecture, algorithms, operating systems, and software engineering while focusing independent work on AI, Machine Learning, and Deep Learning.",
      highlights: ["Computer Engineering", "AI / ML", "Deep Learning"]
    },
    {
      role: "Software & AI Systems Developer",
      organization: "GitHub / Open Source",
      period: "2025 — Present",
      description:
        "Building and shipping applications across Python, C, C++, Java, and C#—from OpenCV/dlib biometrics and Gemini/Grok voice agents to Windows system utilities.",
      highlights: ["Python", "C / C++ / C#", "PyTorch", "TensorFlow"]
    }
  ]
};
