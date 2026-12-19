/*
 * ============================================================================
 * PORTFOLIO DATA CONFIGURATION (js/data.js)
 * ============================================================================
 * All text, links, projects, research notes, open-source work, and experience
 * live right here so you can update the site without touching HTML or CSS.
 *
 * HOW TO ADD A NEW RESEARCH PAPER LATER:
 *   1. Push your paper and code to a public repo on GitHub.
 *   2. Copy one of the entries inside `research: [ ... ]` below.
 *   3. Fill in `id`, `title`, `status`, `date`, `summary`, and `githubRepo`.
 *   4. Write your thoughts in `writeup: [ "Paragraph 1", "Paragraph 2" ]`.
 * ============================================================================
 */

const PORTFOLIO_DATA = {
  /*
   * --------------------------------------------------------------------------
   * 1. Profile, Contact & About Me
   * --------------------------------------------------------------------------
   */
  profile: {
    name: "Ali Hammad",
    role: "Computer Engineering student at UET Lahore · building AI tools & software",
    email: "mirza.ali.hammad.9@gmail.com",
    githubUsername: "alihammad-exe",
    githubUrl: "https://github.com/alihammad-exe",
    githubReposUrl: "https://github.com/alihammad-exe?tab=repositories",
    aboutLead:
      "I like building things, breaking them to see how they work, reading papers, and shipping code — even when life gets loud.",
    aboutParagraphs: [
      "Hey, I'm Ali Hammad. I'm studying Computer Engineering at UET Lahore and spend most of my free time writing software, messing around with machine learning and deep learning, and contributing to open source.",
      "I care a lot about actually understanding what happens under the hood. That's usually why I end up doing things the hard way — writing K-NN and K-Means in plain Python with no ML libraries, putting together a webcam attendance app that checks if you actually blinked, or coding a strict Windows PC locker in C# just to keep myself off my screen.",
      "This site is a quiet spot to keep track of what I've built, the open-source stuff I'm part of, and the research papers I'm working my way toward publishing."
    ],
    aboutNote:
      "What I mostly use: Python, C, C++, Java, C#, PyTorch, and TensorFlow."
  },

  /*
   * --------------------------------------------------------------------------
   * 2. My Projects (Public GitHub Repositories)
   * --------------------------------------------------------------------------
   */
  projectsIntro:
    "I keep a bunch of public repositories on GitHub — terminal games, computer vision apps, small AI assistants, and Windows utilities.",
  projects: [
    {
      title: "Pacman CMD",
      year: "2026",
      description:
        "A terminal-based Pac-Man game I wrote in Java for my OOP Lab at UET Lahore. It runs a 60 Hz loop on a single board with W/A/S/D or arrow-key input (no Enter needed, with a fallback if your console doesn't support raw input), three chasing ghosts (Blinky, Pinky, and Inky), a dot progress bar, and truecolor ASCII art banners.",
      stack: ["Java", "OOP", "ASCII Art", "CLI Game"],
      repoUrl: "https://github.com/alihammad-exe/Pacman-CMD",
      liveUrl: ""
    },
    {
      title: "BLINK Attendance System",
      year: "2026",
      description:
        "A desktop attendance app built with OpenCV and 128-D face encodings. To stop someone from holding up a photo on their phone, it tracks your eye aspect ratio with dlib and waits for a real blink before logging you into SQLite (with CSV export).",
      stack: ["Python", "OpenCV", "dlib", "SQLite"],
      repoUrl: "https://github.com/alihammad-exe/Face_Recognition_-Attendandance_System",
      liveUrl: ""
    },
    {
      title: "TitanLock (Automatic_PC_Locker)",
      year: "2026",
      description:
        "A stubborn little C# Windows tool I made for screen-time discipline. It grabs UAC admin rights, locks you out when your timer hits zero using Windows APIs, and runs a hidden watcher process so trying to force-quit it doesn't work either.",
      stack: ["C#", "Windows API", "Desktop utility"],
      repoUrl: "https://github.com/alihammad-exe/Automatic_PC_Locker",
      liveUrl: ""
    },
    {
      title: "ISO Voice Assistant",
      year: "2026",
      description:
        "A Python voice assistant I built for my PF Lab. It listens over the mic, draws a live circular audio waveform, handles everyday voice commands, talks back with TTS, and falls back to Gemini or Grok when you just want to ask it something.",
      stack: ["Python", "Speech", "Gemini / Grok"],
      repoUrl: "https://github.com/alihammad-exe/ISO",
      liveUrl: ""
    }
  ],

  /*
   * --------------------------------------------------------------------------
   * 3. Research Section
   * --------------------------------------------------------------------------
   */
  research: [
    {
      id: "res-001",
      title: "Learning Classical ML by Writing It Without Libraries",
      status: "Notes in progress",
      date: "2026",
      summary:
        "Looking closely at how distance metrics, weighting rules, and messy datasets actually push decision boundaries around when there's no framework hiding the math.",
      githubRepo: "https://github.com/alihammad-exe/knn_classifier_py",
      paperUrl: "",
      topics: ["Machine Learning", "Python"],
      writeup: [
        "When you just call `.fit()` in a big library, it's really easy to miss how small choices — like how you break ties, scale distances, or weight neighbors — change the whole prediction.",
        "I've been keeping plain, dependency-free implementations alongside simple experiments (confusion matrices, side-by-side metric runs, and weird edge cases) so I actually build an intuition for them.",
        "Once I finish a full paper draft and experiment suite, I'll link the repo and write up the findings right here."
      ]
    },
    {
      id: "res-002",
      title: "Fast Blink Liveness Checks on Regular Webcams",
      status: "Field notes",
      date: "2026",
      summary:
        "Testing Eye Aspect Ratio (EAR) blink timing next to 128-D face embeddings to catch photo spoofs on normal CPU-only laptops without heavy neural nets.",
      githubRepo: "https://github.com/alihammad-exe/Face_Recognition_-Attendandance_System",
      paperUrl: "",
      topics: ["Computer Vision", "dlib"],
      writeup: [
        "If you're running face recognition on a regular classroom or office laptop, you don't really have the GPU budget for giant depth-estimation models.",
        "Tracking a quick eye blink through facial landmarks turned out to be a simple, fast gate that catches printed photos and phone screens before logging attendance to SQLite."
      ]
    }
  ],

  /*
   * --------------------------------------------------------------------------
   * 4. Open Source Contributions
   * --------------------------------------------------------------------------
   */
  contributions: [
    {
      project: "Public Python & C# Repositories",
      role: "Author",
      period: "2025 — Now",
      description:
        "I put my projects on GitHub with clear READMEs and setup instructions so anyone can clone them, read how they work, or learn from the mistakes I ran into.",
      url: "https://github.com/alihammad-exe?tab=repositories"
    },
    {
      project: "Bug Reports, Fixes & Setup Notes",
      role: "Contributor",
      period: "2025 — Now",
      description:
        "Commenting on issues, pinning down tricky Windows build headaches (like getting CMake and dlib to compile nicely), and sharing working setups across open-source repos.",
      url: "https://github.com/alihammad-exe"
    }
  ],

  /*
   * --------------------------------------------------------------------------
   * 5. Experience
   * --------------------------------------------------------------------------
   */
  experience: [
    {
      role: "B.Sc. Computer Engineering",
      organization: "UET Lahore",
      period: "Now",
      description:
        "Learning the core fundamentals — computer architecture, algorithms, operating systems, and software engineering — while pushing most of my side projects toward AI, ML, and deep learning.",
      highlights: ["Computer Engineering", "AI / ML", "Deep Learning"]
    },
    {
      role: "Independent Developer",
      organization: "GitHub & Open Source",
      period: "2025 — Now",
      description:
        "Shipping personal software in Python, C, C++, Java, and C#. Everything from webcam biometrics and voice assistants to Windows utilities and ML experiments.",
      highlights: ["Python", "C / C++ / C#", "PyTorch", "TensorFlow"]
    }
  ]
};
