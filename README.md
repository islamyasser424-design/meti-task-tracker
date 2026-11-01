# 🚀 METI Task Tracker · Enterprise LibSQL Edge & ETL Platform

[![Turso LibSQL](https://img.shields.io/badge/Database-Turso%20LibSQL%20Edge-059669?style=for-the-badge&logo=sqlite&logoColor=white)](https://turso.tech)
[![Python 3.10](https://img.shields.io/badge/ETL%20Engine-Python%203.10-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://python.org)
[![GitHub Actions Cron](https://img.shields.io/badge/Automation-GitHub%20Actions%20(15m)-2088FF?style=for-the-badge&logo=github-actions&logoColor=white)](https://github.com/features/actions)
[![AWS EU-West](https://img.shields.io/badge/Hosting%20Region-AWS%20EU--West%20(Ireland)-232F3E?style=for-the-badge&logo=amazon-aws&logoColor=white)](https://aws.amazon.com)
[![Zero-Build Frontend](https://img.shields.io/badge/Frontend-Zero--Build%20Vanilla%20ES6-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](#)
[![Data Integrity](https://img.shields.io/badge/Deduplication-Atomic%20Constraint-7C3AED?style=for-the-badge)](#)

> **Enterprise Data Annotation Logging, Verification, and Real-Time Synchronization Pipeline** engineered for Autonomous Driving perception datasets (METI / Micro Engineering Egypt — MEEG).

---

## 📑 Table of Contents
- [Architecture Overview](#-architecture-overview)
- [Key Business & Operational Challenges Solved](#-key-business--operational-challenges-solved)
- [Core Platform Modules](#-core-platform-modules)
  - [1. Annotator Submission Terminal (`index.html`)](#1-annotator-submission-terminal-indexhtml)
  - [2. Operational Analytics & Admin Dashboard (`dashboard.html`)](#2-operational-analytics--admin-dashboard-dashboardhtml)
  - [3. Automated Google Sheets ETL Engine (`scripts/sync_sheets.py`)](#3-automated-google-sheets-etl-engine-scriptssync_sheetspy)
  - [4. Scheduled GitHub Actions Workflow (`sync-sheets.yml`)](#4-scheduled-github-actions-workflow-sync-sheetsyml)
- [Database Schema & Data Integrity](#-database-schema--data-integrity)
- [Deployment & Setup Guide](#-deployment--setup-guide)
  - [Local Execution](#local-execution)
  - [Deploy to GitHub Pages](#deploy-to-github-pages)
  - [Configuring Automated Synchronization](#configuring-automated-synchronization)
- [Data Governance & Arabic Excel Export](#-data-governance--arabic-excel-export)
- [الدليل التعريفي الشامل بالعربية](#-الدليل-التعريفي-الشامل-بالعربية)
- [Author & Credits](#-author--credits)

---

## 🏛️ Architecture Overview

The system bridges **distributed annotators**, **supervisory Google Sheets**, and **centralized edge database storage** into a coherent, high-velocity operational pipeline:

<p align="center">
  <img src="assets/task-tracker-architecture.svg" alt="METI Task Tracker Architecture" width="100%" />
</p>

### Architecture Highlights:
1. **Edge-Native Speed (< 50ms):** Direct browser-to-Turso connection powered by LibSQL over HTTP/REST, hosted in `aws-eu-west-1` (Ireland), giving near-zero latency for enterprise teams in Egypt.
2. **Atomic Data Deduplication:** Hard composite database constraint `UNIQUE(task_id, pass, yubikey_email)` guaranteeing zero duplicate task records even under high-frequency submissions.
3. **Automated Bi-directional Synchronization:** Headless Google Visualization API (GViz) sync script runs every 15 minutes on GitHub Actions, continuously consolidating historical archives (51,000+ records) and live tracking sheets.
4. **Zero-Build & Zero-Maintenance:** Built with clean, native web standards (Vanilla JS, CSS3 Variables, Semantic HTML5), requiring no `npm install`, Webpack, or build servers.

---

## 🎯 Key Business & Operational Challenges Solved

| Operational Problem | Traditional Setup | METI Task Tracker Solution |
| :--- | :--- | :--- |
| **Duplicate Task Submissions** | Spreadsheets lack row-level uniqueness constraints; accidental double-clicks or browser lag duplicate records. | Database-enforced atomic constraint: `UNIQUE(task_id, pass, yubikey_email)` with `INSERT OR IGNORE`. |
| **Manual Data Entry Human Error** | Labelers manually re-type lengthy task URLs, misidentifying Pass, Modality, or Queue names. | Instant Regex URL parser extracts `task_id`, `pass`, `stage`, `modality`, and `queue` directly from `https://labeling.robot.car/#...`. |
| **Data Silos & Fragmentation** | Disconnect between Google Sheets trackers and SQL reporting backends. | Automated 15-minute Python ETL extracts new rows from multiple Google Sheets without requiring heavy OAuth credentials. |
| **Arabic Excel File Corruption** | Downloaded CSV files open with garbled text (`????` or unreadable symbols) on Windows Excel. | Native **UTF-8 BOM (`\uFEFF`)** injection in CSV exports ensures flawless Arabic text rendering across all versions of Excel. |
| **Admin Access & Audit Security** | Anyone with a spreadsheet link can edit or delete critical task submissions. | PIN-protected admin modal (`2026`) and dedicated RBAC dashboard with audit trails and inline record editing. |

---

## 🧩 Core Platform Modules

### 1. Annotator Submission Terminal (`index.html`)
The main daily terminal used by annotation team members:
- **Intelligent URL Regex Parser:** Listens to paste events on `taskLink` (`https://labeling.robot.car/#...`) and automatically populates:
  - `Task ID`: Numeric or alphanumeric vehicle/scene identifier.
  - `Pass`: First Pass (`FP`) or Quality Assurance (`QA`).
  - `Stage`: Lidar point clouds, 2D Camera Images, Relabeling, or Sellmapping.
  - `Modality`: 3D Bounding Boxes, Semantic Segmentation, Keypoints, etc.
  - `Queue Name`: Targeted task queue with dynamic badge highlight (`⚡ Auto`).
- **Productivity Counter:** Live `Tasks Done` counter with real-time `Undo` and `Reset` capabilities stored in `localStorage`.
- **PIN-Protected Records Modal:** Accessible via top navigation (`📊 Records & Export`) with default PIN (`2026` or `admin`):
  - Today's verified count vs. total database count.
  - Live table rendering the last 50 submissions.
  - One-click `📥 Export to Excel (CSV)` with UTF-8 BOM encoding.

### 2. Operational Analytics & Admin Dashboard (`dashboard.html`)
A telemetry and management dashboard designed for Operations Managers, Shift Supervisors, and Quality Leads:
- **Real-Time KPI Cards:** Total Submissions, Daily Throughput, Active Labelers Count, and Pass Distribution.
- **Queue & Stage Distribution:** Interactive visual breakdown of workload across different perception queues.
- **Search & Pagination Filter Engine:** Live multi-parameter filtering by Date Range, Shift, Unit, QTC Reviewer, Labeler Name, or Task ID.
- **Inline Record Editor:** Full modal editing capability allowing supervisors to correct mistaken entries directly in Turso DB.
- **Master Data Management:** Add new Queues and new QTC Reviewer members dynamically to Turso without editing codebase files.

### 3. Automated Google Sheets ETL Engine (`scripts/sync_sheets.py`)
A Python data pipeline script designed for zero-maintenance synchronization:
- **Google Visualization API (GViz) Extraction:**
  - Queries **Sheet 1** (Historical Master with 51,000+ rows): `select * order by A desc limit 300`.
  - Queries **Sheet 2** (Daily Active Operations Tracker): `select * order by A desc limit 100`.
- **Dynamic Taxonomy Registration:** Scans all incoming rows for newly created `queue_name` or `qtc_name` values and registers them into `custom_queues` and `custom_qtc` lookup tables.
- **Batch Pipeline Execution:** Chunks write statements into batches of 50 and sends them through Turso's `/v2/pipeline` endpoint using exponential backoff retry logic.

### 4. Scheduled GitHub Actions Workflow (`sync-sheets.yml`)
- Runs continuously on a `*/15 * * * *` cron schedule (every 15 minutes).
- Includes `workflow_dispatch` trigger for on-demand 1-click execution from the GitHub Actions dashboard.
- Uses repository secrets (`TURSO_URL` and `TURSO_TOKEN`) with fail-safe fallbacks for guaranteed continuous execution.

---

## 🗄️ Database Schema & Data Integrity

The platform uses a dedicated 3-database architecture powered by **Turso LibSQL**:
1. **`new-database`**: Primary active database receiving all live task submissions and managing operational tables. Contains 17 required business fields + operational tables.
2. **`archive-2025`**: Historical archive for year 2025 containing exactly 15 business fields (starts with 0 records, read-only at runtime).
3. **`archive-2026`**: Historical archive for year 2026 containing exactly 17 business fields (starts with 0 records, read-only at runtime).

Complete schema files are located in `backend/schemas/`:
- `backend/schemas/active_schema.sql`
- `backend/schemas/archive_2025_schema.sql`
- `backend/schemas/archive_2026_schema.sql`

For the complete column mapping and indexing design, see [docs/TURSO_ARCHITECTURE.md](docs/TURSO_ARCHITECTURE.md).

```sql
-- Active Tasks Table (17 Business Fields + Operations)
CREATE TABLE IF NOT EXISTS task_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,      -- 16. Id
    timestamp TEXT,                           -- 1. Timestamp
    shift TEXT,                               -- 2. Shift
    unit TEXT,                                -- 3. Unit
    qtc_name TEXT,                            -- 4. QTC  Name
    yubikey_email TEXT,                       -- 5. Yubikey Email
    labeler_name TEXT,                        -- 6. Labeler Name
    national_id TEXT,                         -- 7. National Id
    pc_no TEXT,                               -- 8. Pc No
    modality TEXT,                            -- 9. Modality
    queue_name TEXT,                          -- 10. Queue Name
    task_link TEXT,                           -- 11. Task Link
    task_id TEXT,                             -- 12. Task ID
    object_count INTEGER DEFAULT 0,           -- 13. Object Count
    pass TEXT,                                -- 14. Pass
    stage TEXT,                               -- 15. Stage
    created_at TEXT DEFAULT (datetime('now')),-- 17. Created At
    updated_at TEXT DEFAULT (datetime('now')),
    source TEXT DEFAULT 'Live',
    submission_key TEXT UNIQUE
);
```

### High-Volume Capacity & Quota:
- **Design Target:** ~70,000 new rows / month (~840,000 rows / year).
- **Turso Allowance:** Up to 25,000,000 row writes / month with sub-millisecond edge indexing across all critical querying dimensions.

---

## 🚀 Deployment & Setup Guide

### Local Execution
1. Clone the repository:
   ```bash
   git clone https://github.com/islamyasser424-design/meti-task-tracker.git
   cd meti-task-tracker
   ```
2. Run a local web server (Python or VS Code Live Server):
   ```bash
   python -m http.server 8000
   ```
3. Open `http://localhost:8000` for the Annotator Terminal, or `http://localhost:8000/dashboard.html` for the Admin Dashboard.

### Deploy to GitHub Pages
1. Go to repository **Settings** on GitHub.
2. Select **Pages** from the left navigation menu.
3. Under **Branch**, select `main` and root `/`, then click **Save**.
4. The application is live globally within seconds at:
   `https://<your-username>.github.io/meti-task-tracker/`

### Configuring Turso Database & Synchronization
To configure or rotate the database credentials for GitHub Actions and Cloudflare Workers:
1. In your GitHub repository, navigate to **Settings** > **Secrets and variables** > **Actions**.
2. Add or update the following Repository Secrets:
   - `TURSO_ACTIVE_URL`: `https://<your-active-db-name>-<org>.turso.io`
   - `TURSO_ACTIVE_TOKEN`: `<your-active-turso-jwt-token>`
   - `TURSO_ARCHIVE_2025_URL`: `https://<your-archive-2025-db-name>-<org>.turso.io`
   - `TURSO_ARCHIVE_2025_TOKEN`: `<your-archive-2025-turso-jwt-token>`
   - `TURSO_ARCHIVE_2026_URL`: `https://<your-archive-2026-db-name>-<org>.turso.io`
   - `TURSO_ARCHIVE_2026_TOKEN`: `<your-archive-2026-turso-jwt-token>`
   - `SESSION_SECRET`: `<your-secure-32-character-session-secret>`
   - `SYNC_TOKEN`: `<your-sync-authentication-token>`
3. Navigate to **Actions** > **Sync Google Sheets to Turso Database** and click **Run workflow** to test when needed.

---

## 🌐 Data Governance & Arabic Excel Export

Exporting Arabic text from web applications to Microsoft Excel often causes encoding glitches (Mojibake). **METI Task Tracker** resolves this at the binary byte level by prepending the **Byte Order Mark (BOM)**:

```javascript
// Native UTF-8 BOM encoding ensures 100% Arabic support in Excel
const BOM = "\uFEFF";
const blob = new Blob([BOM + csvContent], { type: "text/csv;charset=utf-8;" });
const link = document.createElement("a");
link.href = URL.createObjectURL(blob);
link.setAttribute("download", `METI_Tasks_Export_${new Date().toISOString().slice(0,10)}.csv`);
link.click();
```

---

## 📖 الدليل التعريفي الشامل بالعربية

### ما هو نظام METI Task Tracker؟
منظومة سحابية متكاملة مصممة خصيصاً لعمليات **توسيم وتدقيق بيانات القيادة الذاتية (Autonomous Driving Data Annotation)** في شركة **METI / Micro Engineering Egypt (MEEG)**. 

### أبرز مميزات النظام:
1. **واجهة إدخال ذكية وفائقة السرعة للموظفين (`index.html`):**
   - استخراج آلي لبيانات الرابط (`https://labeling.robot.car/#...`) بدون أي كتابة يدوية: يستخرج تلقائياً رقم المهمة (`Task ID`)، نوع التدقيق (`Pass`)، المرحلة (`Stage`)، و `Modality` مع اسم الكيوي (`Queue`).
   - عداد إنتاجية لحظي للموظف (`Tasks Done`) مع إمكانية التراجع (`Undo`) وإعادة التعيين (`Reset`).
   - حفظ بيانات الموظف محلياً لتفادي إعادة كتابة البيانات الشخصية (Shift, Unit, National ID, Yubikey) في كل مهمة.
2. **منع التكرار الصارم في قلب قاعدة البيانات:**
   - قيد فريد مركب: `UNIQUE(task_id, pass, yubikey_email)` يمنع تماماً تسجيل نفس المهمة مرتين لنفس الموظف حتى في حال تكرار الضغط السريع أو بطء الاتصال.
3. **قاعدة بيانات سحابية لحظية (Turso LibSQL Edge):**
   - استضافة سحابية في فرانكفورت / أيرلندا (AWS EU-West) بزمن استجابة أقل من 50 ميلي ثانية.
   - سعة مجانية ضخمة تبلغ 25 مليون عملية كتابة شهرياً تغطي أكثر من 15,000 مهمة يومياً بفائض استيعابي يفوق 97%.
4. **مزامنة تلقائية ومستمرة مع Google Sheets (كل 15 دقيقة):**
   - يعمل كود بايثون آلياً عبر **GitHub Actions** لقراءة الشيت الرئيسي التاريخي (أكثر من 51,000 صف) وشيت العمليات اليومية عبر واجهة Google Visualization API.
   - إضافة أي كيو (`Queue`) جديد أو مشرف (`QTC`) جديد تلقائياً لقاعدة البيانات.
5. **لوحة تحكم إدارية وتحليلية (`dashboard.html`):**
   - إحصائيات حية لإنتاجية الوردية، وتوزيع المهام، وعدد الموظفين المتفاعلين.
   - جدول تفاعلي للبحث والتصفية مع إمكانية تعديل السجلات الخاطئة مباشرة.
   - تصدير كامل البيانات إلى ملفات إكسل بصيغة CSV مدعومة بترميز **UTF-8 BOM** لعرض النصوص العربية بوضوح تام دون أي تشويه.

---

## 📂 Repository Structure

```
meti-task-tracker/
│
├── assets/
│   └── task-tracker-architecture.svg  # Vector architectural pipeline diagram
│
├── .github/
│   └── workflows/
│       └── sync-sheets.yml            # Automated 15-minute GitHub Actions cron workflow
│
├── scripts/
│   └── sync_sheets.py                 # Resilient Python ETL script for Google Sheets & Turso
│
├── .gitignore                         # Standard exclusion rules (OS, IDE, cache files)
├── .nojekyll                          # Disables Jekyll processing on GitHub Pages
├── dashboard.html                     # Operational analytics & admin management dashboard
├── index.html                         # Annotator submission terminal with regex URL parser
├── logo.jpg                           # Official MEEG / METI corporate identity asset
├── LICENSE                            # Open-source MIT License
└── README.md                          # Executive-grade bilingual project documentation
```

---

## 👨‍💻 Author & Credits

**Islam Yasser**  
*Workforce Management & Autonomous Driving Operations Analytics*  
*Micro Engineering Egypt (MEEG) — A METI Company*  

- **GitHub Profile:** [@islamyasser424-design](https://github.com/islamyasser424-design)  
- **LinkedIn Profile:** [Islam Yasser](https://www.linkedin.com/in/islam-yasser-55048b378/)  
- **Project Link:** [https://github.com/islamyasser424-design/meti-task-tracker](https://github.com/islamyasser424-design/meti-task-tracker)  

---

<p align="center">
  <sub>Built with ❤️ for METI Operations · Autonomous Perception Data Infrastructure</sub>
</p>
