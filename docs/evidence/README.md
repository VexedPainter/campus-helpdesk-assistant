# Evidence & Screenshots Checklist

Automated evaluation and live demo artifacts are stored in:
- [eval_report.md](eval_report.md) & [eval_results.json](eval_results.json) (16-case evaluation)
- [demo_summary.md](demo_summary.md) & `demo/{a,b,c,d}/` (live n8n + Gmail IMAP demo runs)

## Screenshots to Add Before Submission

Save screenshots into `docs/evidence/screenshots/` (PNG/JPG):

- [ ] **Agent Card**: `GET http://127.0.0.1:9001/.well-known/agent-card.json` showing `"GIT Policy Specialist"` and skill `"policy_analysis"`.
- [ ] **A2A Exchange**: `GET /a2a/exchanges` or `logs/a2a_exchange.jsonl` showing a real JSON-RPC request and `PolicyAnalysis` artifact response.
- [ ] **Cited Answer**: `GET /enquiries/{ticket_id}` showing `final_answer` with `[Doc title, section, p.N]` citations.
- [ ] **Conflict Flag**: `UNRESOLVED_CONFLICT` (`75%` vs `80%` attendance) and `resolved_by_supersession` (`31 Oct 2025` superseding `15 Oct 2025`).
- [ ] **Approve**: `POST /enquiries/{ticket_id}/decision` with `approve` / `edit_approve` transitioning to `APPROVED`.
- [ ] **Reject**: `POST /enquiries/{ticket_id}/decision` with `reject` transitioning to `REJECTED` and sending the neutral referral email.
- [ ] **n8n Executions**: Execution history in n8n UI showing successful runs for **both** `campus_enquiry_intake` and `campus_decision_dispatch`.
- [ ] **Received Email**: Gmail inbox screenshot showing the delivered helpdesk email (and neutral referral email) matching the IMAP `Message-ID`.
- [ ] **n8n Data Table Rows**: `campus_helpdesk_log` Data Table in n8n UI showing `EMAIL_VERIFIED` and `REJECTED` rows.
