# Workflow & Architecture Diagrams

## 1. LangGraph Routing, Revision Loop & Escalation Flowchart

```mermaid
flowchart TD
    START(["START"]) --> triage["triage_node (CrewAI Enquiry Agent)"]
    triage --> retrieve["retrieve_node (Hybrid RAG: Dense + BM25 + RRF)"]
    retrieve --> route_ret{"OUT_OF_SCOPE or NO_EVIDENCE?"}

    route_ret -- "Yes" --> esc_no_ev["escalate_no_evidence_node"]
    esc_no_ev --> hitl["human_approval_node (LangGraph interrupt)"]

    route_ret -- "No" --> specialist["specialist_node (A2A :9001 Policy Specialist + Manifest Resolver)"]
    specialist --> reviewer["reviewer_node (Deterministic Pre-checks + CrewAI Reviewer)"]
    reviewer --> route_rev{"verdict == revise AND revisions <= MAX_REVISIONS?"}

    route_rev -- "Yes" --> specialist
    route_rev -- "No" --> eval_esc["evaluate_escalation_node (Assign 6 Escalation Codes)"]

    eval_esc --> codes["Codes: NO_EVIDENCE, UNRESOLVED_CONFLICT, EXCEPTIONAL_CASE, REVIEW_FAILED, LOW_CONFIDENCE, OUT_OF_SCOPE"]
    codes --> hitl
    hitl -- "Command(resume=approve | edit_approve | reject)" --> DONE(["END"])
```

## 2. End-to-End Sequence Diagram

```mermaid
sequenceDiagram
    actor Student
    participant n8n_Intake as "n8n Intake (:5678)"
    participant Backend as "FastAPI Backend (:8000)"
    participant LangGraph as "LangGraph + SqliteSaver"
    participant Enquiry as "CrewAI Enquiry Agent"
    participant RAG as "Hybrid RAG (Chroma + BM25)"
    participant Specialist as "A2A Policy Specialist (:9001)"
    participant Reviewer as "Response Reviewer"
    actor Staff as "Staff Reviewer"
    participant n8n_Dispatch as "n8n Dispatch (:5678)"
    participant SMTP as "Gmail SMTP"
    participant IMAP as "IMAP SSL Verifier"

    Student->>n8n_Intake: POST /webhook/campus-enquiry (X-API-Key)
    n8n_Intake->>Backend: POST /enquiries?wait=true (X-API-Key)
    Backend->>LangGraph: ainvoke(initial_state, thread_id=ticket_id)
    LangGraph->>Enquiry: analyze_enquiry(question)
    Enquiry-->>LangGraph: EnquiryAnalysis (category, queries, flags)
    LangGraph->>RAG: retrieve(queries, k=6)
    RAG-->>LangGraph: Evidence [E1..E6] + max_relevance
    LangGraph->>Specialist: A2A JSON-RPC send_message(SpecialistRequest)
    Specialist-->>LangGraph: PolicyAnalysis + manifest conflict resolution
    LangGraph->>Reviewer: review_response(question, evidence, analysis)
    Reviewer-->>LangGraph: ReviewVerdict (approve / revise / escalate)
    LangGraph-->>Backend: interrupt() -> AWAITING_APPROVAL
    Backend-->>n8n_Intake: {ticket_id, status: AWAITING_APPROVAL}
    n8n_Intake-->>Student: {ticket_id, status}

    Staff->>Backend: GET /approvals/pending
    Staff->>Backend: POST /enquiries/{ticket_id}/decision
    Backend->>LangGraph: ainvoke(Command(resume=decision))
    LangGraph-->>Backend: APPROVED / REJECTED + final_answer
    Backend->>n8n_Dispatch: POST N8N_DECISION_WEBHOOK_URL (X-API-Key, 3 retries)
    n8n_Dispatch->>SMTP: Send approved / edited / neutral referral email
    n8n_Dispatch->>Backend: POST /enquiries/{ticket_id}/email-status (EMAILED)
    n8n_Dispatch->>Backend: POST /enquiries/{ticket_id}/verify-email (wait_seconds=90)
    Backend->>IMAP: Poll INBOX every 5s for ticket_id in Subject
    IMAP-->>Backend: Headers-only match + Message-ID -> EMAIL_VERIFIED
    Backend-->>n8n_Dispatch: {found: true, message_id}
    n8n_Dispatch->>n8n_Dispatch: Update campus_helpdesk_log Data Table
```
