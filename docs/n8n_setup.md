# n8n & Email Verification Setup Guide

This guide covers setting up **n8n** via Docker Compose, configuring Gmail App Password credentials for SMTP & IMAP, importing and activating the two workflows, and connecting them to the FastAPI backend.

---

## 1. Dedicated Test Gmail Account & App Password

Use a **dedicated test Gmail account** (never your personal/institutional primary mailbox) for both n8n SMTP sending and backend IMAP verification:

1. Sign in to the dedicated test Gmail account and go to **Google Account → Security**.
2. Enable **2-Step Verification**.
3. Open **App passwords** (search for "App passwords" in Google Account settings), create a new app password named `GIT Helpdesk`, and copy the 16-character password.
4. Ensure IMAP is enabled in Gmail (**Settings → Forwarding and POP/IMAP → Enable IMAP**).

---

## 2. Configure `.env`

Update `.env` in the repository root with the following values (never commit `.env`):

```dotenv
# Backend & n8n URLs
BACKEND_URL=http://127.0.0.1:8000
# Use 127.0.0.1 (not localhost, which can resolve to IPv6 ::1 on Windows and break A2A).
# Restart the specialist server after any .env change (it advertises SPECIALIST_URL in its Agent Card).
SPECIALIST_URL=http://127.0.0.1:9001
N8N_BACKEND_URL=http://host.docker.internal:8000
WEBHOOK_URL=http://localhost:5678/
# MUST be the production webhook URL (/webhook/...), NOT /webhook-test/...
N8N_DECISION_WEBHOOK_URL=http://localhost:5678/webhook/campus-decision

# Shared API Key (must match the n8n Header Auth credential)
API_KEY=replace-with-shared-api-key

# Dedicated test Gmail account for IMAP verification (requires a Gmail App Password)
IMAP_HOST=imap.gmail.com
IMAP_USER=your-test-account@gmail.com
IMAP_PASSWORD=your-16-char-app-password
TEST_INBOX_ADDRESS=your-test-account@gmail.com
```

> [!IMPORTANT]
> - `N8N_DECISION_WEBHOOK_URL` **must** use n8n's **production** webhook URL (`http://localhost:5678/webhook/campus-decision`), **not** `/webhook-test/...`. Production webhooks only respond once the workflow is **Published**.
> - `SPECIALIST_URL` must use `127.0.0.1` rather than `localhost` on Windows (the backend logs a startup warning if `localhost` is detected). Restart the specialist server whenever `.env` changes so its advertised Agent Card URL updates.

---

## 3. Start n8n with Docker Compose

Ensure **Docker Desktop is running** first, then from the repository root:

```powershell
docker compose --env-file .env -f n8n/docker-compose.yml up -d
```

Open `http://localhost:5678` in your browser and complete initial owner registration.
`n8n` reaches the FastAPI backend via `http://host.docker.internal:8000` (configured via `extra_hosts: host.docker.internal:host-gateway`).

---

## 4. Create Credentials in the n8n UI

### A. Header Auth Credential (`GIT Helpdesk X-API-Key`)
1. Go to **Credentials → Add Credential → Header Auth**.
2. Set **Name**: `X-API-Key`
3. Set **Value**: the exact `API_KEY` value from `.env`.
4. Save as `GIT Helpdesk X-API-Key`.

### B. SMTP Credential (`GIT Helpdesk Gmail SMTP`)
1. Go to **Credentials → Add Credential → SMTP**.
2. **User**: your dedicated test Gmail address (`your-test-account@gmail.com`).
3. **Password**: the 16-character Gmail App Password.
4. **Host**: `smtp.gmail.com`
5. **Port**: `465` (with **SSL/TLS** enabled) or `587` (with STARTTLS).
6. Save as `GIT Helpdesk Gmail SMTP`.

---

## 5. Create the n8n Data Table

In the n8n UI, open **Data Tables → Create Data Table** named `campus_helpdesk_log` with columns:
- `ticket_id` (string)
- `time` (string)
- `student_email` (string)
- `category` (string)
- `status` (string)
- `escalation_reasons` (string)
- `alert_note` (string)

---

## 6. Import, Bind, and Publish Both Workflows

Original import templates live in `n8n/workflows/`:
- [campus_enquiry_intake.json](file:///d:/Projects/Campus%20Helpdesk%20Assistant/n8n/workflows/campus_enquiry_intake.json)
- [campus_decision_dispatch.json](file:///d:/Projects/Campus%20Helpdesk%20Assistant/n8n/workflows/campus_decision_dispatch.json)

The **tested, published versions** exported from the running `git-helpdesk-n8n` instance are stored in `n8n/exported/`.

### Nodes to Bind by Hand After Import

Because n8n generates per-instance Credential IDs and Data Table IDs in its local database, open each imported workflow and bind the credentials and **all five Data Table nodes** by hand:

1. **In `campus_enquiry_intake`**:
   - **`Webhook Intake`**: select credential `GIT Helpdesk X-API-Key`.
   - **`Call Backend /enquiries`**: select credential `GIT Helpdesk X-API-Key`.
   - **`Fetch Ticket Detail`**: select credential `GIT Helpdesk X-API-Key`.
   - **`Data Table: Record Intake`**: select Data Table `campus_helpdesk_log` and verify column mappings (`ticket_id`, `time`, `student_email`, `category`, `status`, `escalation_reasons`).
   - **`Data Table: Record FAILED`**: select Data Table `campus_helpdesk_log` and verify column mappings.

2. **In `campus_decision_dispatch`**:
   - **`Webhook Decision`**: select credential `GIT Helpdesk X-API-Key`.
   - **`Send Email (Approved)`**: select SMTP credential `GIT Helpdesk Gmail SMTP`.
   - **`Mark Email Sent (Approved)`**: select credential `GIT Helpdesk X-API-Key`.
   - **`Verify Email IMAP (Approved)`**: select credential `GIT Helpdesk X-API-Key`.
   - **`Data Table: EMAIL_VERIFIED`**: select Data Table `campus_helpdesk_log`.
   - **`Data Table: EMAILED_UNVERIFIED`**: select Data Table `campus_helpdesk_log`.
   - **`Send Email (Neutral Referral)`**: select SMTP credential `GIT Helpdesk Gmail SMTP`.
   - **`Mark Email Sent (Rejected)`**: select credential `GIT Helpdesk X-API-Key`.
   - **`Verify Email IMAP (Rejected)`**: select credential `GIT Helpdesk X-API-Key`.
   - **`Data Table: REJECTED`**: select Data Table `campus_helpdesk_log`.

### Publish Both Workflows
Click **Publish** (this n8n version uses **Publish** rather than an Active toggle) for both `campus_enquiry_intake` and `campus_decision_dispatch` so the production `/webhook/campus-enquiry` and `/webhook/campus-decision` endpoints listen continuously.

---

## 7. Manual Verification Test

1. Start the Policy Specialist (`python -m specialist.server`) and FastAPI backend **bound to `0.0.0.0`** (`uvicorn app.api.main:app --host 0.0.0.0 --port 8000` so Docker's `host.docker.internal:8000` can reach it).
2. Submit an enquiry to the n8n intake webhook (using `TEST_INBOX_ADDRESS` as `student_email` so the sent email lands in the monitored inbox):
   ```powershell
   curl -X POST http://localhost:5678/webhook/campus-enquiry `
     -H "Content-Type: application/json" `
     -H "X-API-Key: <API_KEY>" `
     -d '{"student_name":"Test Student","student_email":"<TEST_INBOX_ADDRESS>","question":"What is the minimum attendance required for SEE?","channel":"n8n"}'
   ```
3. Approve the returned `ticket_id` via `POST /enquiries/{ticket_id}/decision`.
4. Confirm:
   - n8n `campus_decision_dispatch` execution succeeded.
   - `GET /enquiries/{ticket_id}` shows `status: "EMAIL_VERIFIED"` and `email_status.verified: true` with the IMAP `message_id`.
   - `data/email_evidence/<ticket_id>.json` contains the headers-only receipt evidence.
   - `campus_helpdesk_log` Data Table contains the logged row.
5. You can also check IMAP receipt manually anytime with:
   ```powershell
   python scripts/verify_inbox.py <ticket_id> --wait 30
   ```
