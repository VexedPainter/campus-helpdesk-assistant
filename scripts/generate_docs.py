"""Generate fictional Greenfield Institute of Technology (GIT) policy PDFs into data/docs/."""

from __future__ import annotations

from pathlib import Path
from typing import Sequence

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    HRFlowable,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

DOCS_DIR = Path(__file__).resolve().parent.parent / "data" / "docs"


class NumberedCanvas(canvas.Canvas):
    """Canvas that renders a 'Page X of Y' footer on every page."""

    def __init__(self, *args: object, doc_number: str = "", **kwargs: object) -> None:
        super().__init__(*args, **kwargs)
        self._saved_page_states: list[dict] = []
        self._doc_number = doc_number

    def showPage(self) -> None:
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self) -> None:
        total_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self._draw_footer(total_pages)
            super().showPage()
        super().save()

    def _draw_footer(self, total_pages: int) -> None:
        self.saveState()
        self.setFont("Helvetica", 8.5)
        self.setFillColor(colors.HexColor("#555555"))
        width, _ = A4
        self.line(20 * mm, 16 * mm, width - 20 * mm, 16 * mm)
        self.drawString(
            20 * mm,
            11 * mm,
            f"Greenfield Institute of Technology | Doc No: {self._doc_number}",
        )
        self.drawRightString(
            width - 20 * mm,
            11 * mm,
            f"Page {self._pageNumber} of {total_pages}",
        )
        self.restoreState()


def _build_styles() -> dict[str, ParagraphStyle]:
    base = getSampleStyleSheet()
    return {
        "inst": ParagraphStyle(
            "InstitutionHeader",
            parent=base["Heading1"],
            fontSize=15,
            leading=18,
            textColor=colors.HexColor("#10375C"),
            spaceAfter=2,
        ),
        "subhead": ParagraphStyle(
            "SubHeader",
            parent=base["Normal"],
            fontSize=9.5,
            leading=12,
            textColor=colors.HexColor("#444444"),
            spaceAfter=6,
        ),
        "title": ParagraphStyle(
            "DocTitle",
            parent=base["Heading2"],
            fontSize=13,
            leading=16,
            textColor=colors.HexColor("#111111"),
            spaceBefore=6,
            spaceAfter=4,
        ),
        "meta": ParagraphStyle(
            "DocMeta",
            parent=base["Normal"],
            fontSize=9.5,
            leading=13,
            textColor=colors.HexColor("#333333"),
            spaceAfter=8,
        ),
        "section": ParagraphStyle(
            "SectionHeading",
            parent=base["Heading3"],
            fontSize=11,
            leading=14,
            textColor=colors.HexColor("#10375C"),
            spaceBefore=10,
            spaceAfter=4,
        ),
        "body": ParagraphStyle(
            "BodyClause",
            parent=base["Normal"],
            fontSize=10,
            leading=14,
            spaceAfter=6,
        ),
    }


def _letterhead(
    styles: dict[str, ParagraphStyle],
    *,
    title: str,
    doc_number: str,
    issue_date: str,
    effective_from: str,
    authority: str,
) -> list:
    return [
        Paragraph("Greenfield Institute of Technology", styles["inst"]),
        Paragraph(
            "Autonomous Engineering &amp; Technology Campus | Office of Academic &amp; Administrative Affairs",
            styles["subhead"],
        ),
        HRFlowable(width="100%", thickness=1.2, color=colors.HexColor("#10375C")),
        Paragraph(title, styles["title"]),
        Paragraph(
            f"<b>Document No:</b> {doc_number} &nbsp;&nbsp;|&nbsp;&nbsp; "
            f"<b>Issue Date:</b> {issue_date} &nbsp;&nbsp;|&nbsp;&nbsp; "
            f"<b>Effective From:</b> {effective_from}<br/>"
            f"<b>Issuing Authority:</b> {authority}",
            styles["meta"],
        ),
        HRFlowable(width="100%", thickness=0.5, color=colors.HexColor("#CCCCCC")),
        Spacer(1, 6),
    ]


def _clause(styles: dict[str, ParagraphStyle], number: str, text: str) -> Paragraph:
    return Paragraph(f"<b>{number}</b> {text}", styles["body"])


def _render_pdf(filename: str, doc_number: str, story: Sequence) -> Path:
    DOCS_DIR.mkdir(parents=True, exist_ok=True)
    out_path = DOCS_DIR / filename
    doc = SimpleDocTemplate(
        str(out_path),
        pagesize=A4,
        leftMargin=20 * mm,
        rightMargin=20 * mm,
        topMargin=18 * mm,
        bottomMargin=22 * mm,
    )
    doc.build(
        list(story),
        canvasmaker=lambda *args, **kwargs: NumberedCanvas(*args, doc_number=doc_number, **kwargs),
    )
    return out_path


def generate_academic_handbook_2024(styles: dict[str, ParagraphStyle]) -> Path:
    doc_no = "AR-2024"
    story = _letterhead(
        styles,
        title="Academic Regulations Handbook (2024 Edition)",
        doc_number=doc_no,
        issue_date="2024-07-01",
        effective_from="2024-07-01",
        authority="Academic Senate, Greenfield Institute of Technology",
    )

    # Page 1: Section 1 - Scope and Definitions
    story.append(Paragraph("1. Scope, Structure and Academic Calendar", styles["section"]))
    story.append(_clause(styles, "1.1", "These regulations apply to all undergraduate (B.Tech) and postgraduate (M.Tech, MCA) programmes offered at Greenfield Institute of Technology (GIT) from Academic Year 2024-25 onwards unless expressly amended by a subsequent Academic Senate resolution."))
    story.append(_clause(styles, "1.2", "Each academic year comprises two regular semesters—Odd Semester (July to November) and Even Semester (January to May)—of at least 90 instruction days each, excluding examination days."))
    story.append(_clause(styles, "1.3", "Every course is assigned a credit value: 1 lecture hour per week equals 1 credit, 1 tutorial hour per week equals 1 credit, and 2 laboratory hours per week equal 1 credit. A typical B.Tech semester carries 20 to 24 credits."))
    story.append(_clause(styles, "1.4", "Students must register for courses within the first 5 instruction days of each semester through the GIT Academic Portal. Late registration up to the 10th instruction day incurs an administrative fee of Rs 500."))
    story.append(_clause(styles, "1.5", "The Medium of Instruction and Examination for all courses, project reports, and dissertations at GIT is English."))

    # Page 2: Section 2 - Attendance Regulations
    story.append(PageBreak())
    story.append(Paragraph("2. Attendance Regulations", styles["section"]))
    story.append(_clause(styles, "2.1", "Minimum 75% attendance in each course (theory and lab counted separately) is required to be eligible for end-semester exams (SEE)."))
    story.append(_clause(styles, "2.2", "Attendance is computed up to the last instruction day of the semester as notified in the Academic Calendar."))
    story.append(_clause(styles, "2.3", "Condonation: students with 65%-74.99% attendance may be considered once per semester on documented medical, sports or university-representation grounds. Students must apply to the HoD within 5 working days after the last instruction day, paying a condonation fee of Rs 1,000 per course. Condonation is approved by the Principal."))
    story.append(_clause(styles, "2.4", "Students with attendance below 65% in a course are detained and must repeat the course in a subsequent semester when it is offered."))
    story.append(_clause(styles, "2.5", "On-duty leave for approved college events (such as technical symposia, NSS camps, or inter-collegiate tournaments) counts as present, up to a maximum of 10 days per semester, provided prior written approval is obtained from the Dean of Student Affairs."))
    story.append(_clause(styles, "2.6", "Faculty members shall update attendance registers weekly on the Academic Portal. Students are responsible for monitoring their own attendance percentage and reporting any discrepancy within 7 calendar days of entry."))

    # Page 3: Section 3 - Internal Assessment
    story.append(PageBreak())
    story.append(Paragraph("3. Continuous Internal Evaluation (CIE) and Internal Assessment", styles["section"]))
    story.append(_clause(styles, "3.1", "Each theory course is evaluated for 100 marks, comprising 40 marks for Continuous Internal Evaluation (CIE) and 60 marks for the End-Semester Examination (SEE)."))
    story.append(_clause(styles, "3.2", "Internal assessment consists of 3 IA tests (each conducted for 30 marks and 90 minutes duration) scheduled in weeks 5, 10, and 14 of the semester. The best two IA test scores are averaged to contribute 30 marks toward CIE."))
    story.append(_clause(styles, "3.3", "The remaining 10 marks of CIE are awarded for assignments, quizzes, or mini-projects (minimum 2 graded submissions per course)."))
    story.append(_clause(styles, "3.4", "For laboratory courses, CIE carries 50 marks (30 marks for weekly lab records and viva-voce, 20 marks for an internal practical test) and SEE carries 50 marks."))
    story.append(_clause(styles, "3.5", "A student must secure at least 40% in CIE (16 out of 40 in theory; 20 out of 50 in lab) to pass the internal component. There is no separate re-test for missed IA tests except under approved on-duty or medical hospitalization."))

    # Page 4: Section 4 - Grading and SGPA
    story.append(PageBreak())
    story.append(Paragraph("4. Grading System, SGPA and CGPA", styles["section"]))
    story.append(_clause(styles, "4.1", "To pass a course, a student must score at least 35% in the SEE and an aggregate of 40% (CIE + SEE combined)."))
    story.append(_clause(styles, "4.2", "GIT follows a 10-point absolute letter-grading scale as shown below:"))
    grade_table = Table(
        [
            ["Marks (%)", "Letter Grade", "Grade Points", "Description"],
            ["90 - 100", "O", "10", "Outstanding"],
            ["80 - 89", "A+", "9", "Excellent"],
            ["70 - 79", "A", "8", "Very Good"],
            ["60 - 69", "B+", "7", "Good"],
            ["50 - 59", "B", "6", "Above Average"],
            ["45 - 49", "C", "5", "Average"],
            ["40 - 44", "P", "4", "Pass"],
            ["Below 40", "F", "0", "Fail / Reappear"],
        ],
        colWidths=[32 * mm, 32 * mm, 32 * mm, 55 * mm],
    )
    grade_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#10375C")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CCCCCC")),
                ("ALIGN", (0, 0), (2, -1), "CENTER"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F5F7FA")]),
            ]
        )
    )
    story.append(grade_table)
    story.append(Spacer(1, 8))
    story.append(_clause(styles, "4.3", "Semester Grade Point Average (SGPA) is computed as the credit-weighted mean of grade points earned across all registered courses in a semester: SGPA = Sum(Ci * Gi) / Sum(Ci), rounded to two decimal places."))
    story.append(_clause(styles, "4.4", "Cumulative Grade Point Average (CGPA) is computed similarly across all semesters completed up to that point. A minimum CGPA of 5.00 is required for award of the B.Tech degree, and 5.50 for M.Tech/MCA."))

    # Page 5: Section 5 - Academic Integrity
    story.append(PageBreak())
    story.append(Paragraph("5. Academic Integrity and Progression", styles["section"]))
    story.append(_clause(styles, "5.1", "Plagiarism, fabrication of laboratory data, unauthorized collaboration in graded assignments, or submission of work generated without permitted attribution constitutes a breach of academic integrity."))
    story.append(_clause(styles, "5.2", "Similarity exceeding 20% (excluding bibliography and standard definitions) in project reports or theses will result in rejection of the submission and a mandatory revision within 14 days with a 10% mark penalty."))
    story.append(_clause(styles, "5.3", "A second confirmed violation of academic integrity in coursework results in an 'F' grade in that course and a formal warning recorded in the student's academic file."))
    story.append(_clause(styles, "5.4", "Progression to the next academic year requires earning at least 50% of the cumulative credits of the preceding two semesters. Students falling short must clear backlog courses before advancing."))

    return _render_pdf("academic_regulations_handbook_2024.pdf", doc_no, story)


def generate_circular_acad_2025_14(styles: dict[str, ParagraphStyle]) -> Path:
    doc_no = "ACAD-2025-14"
    story = _letterhead(
        styles,
        title="Academic Circular: Attendance Eligibility Requirement for AY 2025-26",
        doc_number=doc_no,
        issue_date="2025-09-10",
        effective_from="AY 2025-26",
        authority="Dean (Academics), Greenfield Institute of Technology",
    )
    story.append(Paragraph("1. Attendance Requirement", styles["section"]))
    story.append(
        _clause(
            styles,
            "1.1",
            "Minimum attendance for AY 2025-26: students must secure at least 80% attendance in each course to be eligible for SEE.",
        )
    )
    story.append(
        _clause(
            styles,
            "1.2",
            "Heads of Departments are requested to bring this requirement to the notice of all faculty advisors and students for the Academic Year 2025-26.",
        )
    )
    return _render_pdf("circular_ACAD_2025_14.pdf", doc_no, story)


def generate_examination_rules_2025(styles: dict[str, ParagraphStyle]) -> Path:
    doc_no = "EX-2025"
    story = _letterhead(
        styles,
        title="End-Semester Examination Rules and Procedures (2025)",
        doc_number=doc_no,
        issue_date="2025-06-15",
        effective_from="2025-07-01",
        authority="Office of the Controller of Examinations, GIT",
    )

    # Page 1: Hall Tickets & Entry
    story.append(Paragraph("1. Hall Ticket Issuance and Eligibility", styles["section"]))
    story.append(_clause(styles, "1.1", "Hall tickets are issued only after full fee clearance from the Finance Section and verification of attendance eligibility by the respective department."))
    story.append(_clause(styles, "1.2", "Eligible students must collect their stamped hall ticket from the Exam Cell 3 days before the commencement of the end-semester examinations."))
    story.append(_clause(styles, "1.3", "Any discrepancy in course codes or candidate particulars on the hall ticket must be reported to the Exam Cell at least 24 hours prior to the first examination."))

    story.append(Paragraph("2. Examination Hall Conduct and Timings", styles["section"]))
    story.append(_clause(styles, "2.1", "Both the valid College ID card and the original hall ticket are mandatory for entry into the examination hall."))
    story.append(_clause(styles, "2.2", "Candidates must report to their assigned examination room 30 minutes early before the scheduled start time."))
    story.append(_clause(styles, "2.3", "Late entry is permitted only up to 30 minutes after the start of the examination, and no extra time will be granted to latecomers."))
    story.append(_clause(styles, "2.4", "No candidate shall be allowed to leave the examination hall during the first 60 minutes or the final 15 minutes of the examination."))

    # Page 2: Permitted Materials & Revaluation
    story.append(PageBreak())
    story.append(Paragraph("3. Permitted Materials and Electronic Devices", styles["section"]))
    story.append(_clause(styles, "3.1", "Only non-programmable scientific calculators are permitted inside the examination hall. Programmable calculators, smartwatches, mobile phones, Bluetooth earpieces, and wireless devices are strictly prohibited."))
    story.append(_clause(styles, "3.2", "Borrowing or exchanging calculators, stationery, or data handbooks during an examination is not allowed."))

    story.append(Paragraph("4. Revaluation and Photocopy of Answer Scripts", styles["section"]))
    story.append(_clause(styles, "4.1", "Students seeking revaluation of theory papers must apply through the Exam Portal within 7 calendar days of result publication."))
    story.append(_clause(styles, "4.2", "The revaluation fee is Rs 500 per theory paper. Revaluation results and revised grade sheets are published within 15 days of the application deadline."))
    story.append(_clause(styles, "4.3", "Students may apply for a photocopy of their evaluated answer script within 5 days of result publication on payment of Rs 300 per paper."))
    story.append(_clause(styles, "4.4", "Practical examinations, viva-voce, and project evaluations are not eligible for revaluation."))

    # Page 3: Supplementary & Missed Exams
    story.append(PageBreak())
    story.append(Paragraph("5. Supplementary Examinations", styles["section"]))
    story.append(_clause(styles, "5.1", "Students who obtain an 'F' grade in SEE may register for supplementary examinations conducted during the winter/summer break."))
    story.append(_clause(styles, "5.2", "The supplementary examination fee is Rs 800 per paper, and a student may register for a maximum of 4 papers per sitting."))
    story.append(_clause(styles, "5.3", "Detained students (attendance below 65%) are not eligible for supplementary examinations and must re-register for the full course."))

    story.append(Paragraph("6. Missed Examinations Due to Illness", styles["section"]))
    story.append(_clause(styles, "6.1", "If a student misses an end-semester examination due to sudden illness or hospitalization, the student must apply to the Exam Cell within 3 days of the missed examination."))
    story.append(_clause(styles, "6.2", "The application must be accompanied by an original medical certificate issued by a registered medical practitioner, along with supporting clinical/discharge records."))
    story.append(_clause(styles, "6.3", "Upon verification, the Controller of Examinations MAY permit a special re-examination on an exceptional, case-by-case basis. Approval is discretionary and not automatic."))

    # Page 4: Malpractice
    story.append(PageBreak())
    story.append(Paragraph("7. Examination Malpractice and Disciplinary Action", styles["section"]))
    story.append(_clause(styles, "7.1", "Possession of unauthorized written notes, electronic communication devices, impersonation, or copying constitutes examination malpractice."))
    story.append(_clause(styles, "7.2", "For a first-time confirmed malpractice offence, the concerned paper is cancelled and an 'F' grade is awarded for that paper."))
    story.append(_clause(styles, "7.3", "For a repeat offence, the entire semester's examinations are cancelled and all courses registered in that semester are marked failed."))
    story.append(_clause(styles, "7.4", "All suspected malpractice cases are referred to the Disciplinary Committee, which decides the final penalty after granting the student a personal hearing."))

    return _render_pdf("examination_rules_2025.pdf", doc_no, story)


def generate_fee_circular_fin_2025_09(styles: dict[str, ParagraphStyle]) -> Path:
    doc_no = "FIN-2025-09"
    story = _letterhead(
        styles,
        title="Circular: Odd-Semester Tuition Fee Payment Schedule (AY 2025-26)",
        doc_number=doc_no,
        issue_date="2025-09-01",
        effective_from="2025-09-01",
        authority="Finance Officer, Greenfield Institute of Technology",
    )

    story.append(Paragraph("1. Applicability and Payment Schedule", styles["section"]))
    story.append(_clause(styles, "1", "This circular applies to the odd-semester tuition fee for all continuing and newly admitted students for Academic Year 2025-26."))
    story.append(_clause(styles, "2", "The last date for payment of the odd-semester tuition fee without late fee is 15 Oct 2025."))
    story.append(_clause(styles, "3", "Payments made after the due date will attract a late fee of Rs 100 per day, capped at Rs 3,000."))

    story.append(PageBreak())
    story.append(Paragraph("2. Payment Modes and Instalment Facility", styles["section"]))
    story.append(_clause(styles, "4", "Fee payment is accepted only via the GIT online payment portal (UPI, net banking, debit/credit card) or by Demand Draft drawn in favour of 'Greenfield Institute of Technology'. No cash payments are accepted at the Finance Counter."))
    story.append(_clause(styles, "5", "Students whose total semester tuition fee is above Rs 50,000 may pay in two equal instalments: the first instalment by the regular due date and the second instalment by 30 Nov 2025."))
    story.append(_clause(styles, "6", "Students must download and retain the portal payment receipt for hall ticket clearance at the end of the semester."))

    return _render_pdf("fee_circular_FIN_2025_09.pdf", doc_no, story)


def generate_fee_circular_fin_2025_11(styles: dict[str, ParagraphStyle]) -> Path:
    doc_no = "FIN-2025-11"
    story = _letterhead(
        styles,
        title="Circular: Extension of Odd-Semester Tuition Fee Last Date",
        doc_number=doc_no,
        issue_date="2025-10-03",
        effective_from="2025-10-03",
        authority="Finance Officer, Greenfield Institute of Technology",
    )

    story.append(Paragraph("1. Modification of Fee Payment Deadline", styles["section"]))
    story.append(
        _clause(
            styles,
            "1.1",
            "In partial modification of FIN-2025-09, clause 2, the last date is extended to 31 Oct 2025. This circular supersedes clause 2 of FIN-2025-09. All other clauses remain unchanged.",
        )
    )
    story.append(
        _clause(
            styles,
            "1.2",
            "Late fee under clause 3 of FIN-2025-09 (Rs 100 per day, capped at Rs 3,000) will accordingly apply from 1 Nov 2025 onwards.",
        )
    )
    return _render_pdf("fee_circular_FIN_2025_11.pdf", doc_no, story)


def generate_library_rules_2025(styles: dict[str, ParagraphStyle]) -> Path:
    doc_no = "LIB-2025"
    story = _letterhead(
        styles,
        title="Central Library Rules and Borrowing Policy (2025)",
        doc_number=doc_no,
        issue_date="2025-07-01",
        effective_from="2025-07-01",
        authority="Chief Librarian, Greenfield Institute of Technology",
    )

    # Page 1: Borrowing Entitlements
    story.append(Paragraph("1. Membership and Borrowing Entitlements", styles["section"]))
    story.append(_clause(styles, "1.1", "All enrolled students and regular faculty members of GIT are entitled to Central Library borrowing privileges upon activation of their College ID card."))
    story.append(_clause(styles, "1.2", "Borrowing limits and loan periods by member category are as follows: UG students may borrow up to 4 books for 14 days; PG students may borrow up to 6 books for 21 days; Faculty members may borrow up to 10 books for 60 days."))
    story.append(_clause(styles, "1.3", "Borrowed books may be renewed up to 2 times via the Library Portal or circulation desk, provided no other member has placed a reservation on the title."))
    story.append(_clause(styles, "1.4", "Reference books, bound periodicals, current print journals, and archived theses are not issued for home loan and must be consulted within the library premises."))

    # Page 2: Overdue Fines & Lost Books
    story.append(PageBreak())
    story.append(Paragraph("2. Overdue Fines, Suspension and Lost Books", styles["section"]))
    story.append(_clause(styles, "2.1", "An overdue fine of Rs 2 per day per book is charged for returns after the due date, capped at the replacement price of the book."))
    story.append(_clause(styles, "2.2", "Borrowing privileges are automatically suspended if any book remains overdue for more than 15 days, until the book is returned and all accrued fines are settled."))
    story.append(_clause(styles, "2.3", "If a borrowed book is lost or damaged beyond repair, the borrower must either replace it with a new copy of the same or latest edition, or pay 2x the book cost plus a Rs 100 processing fee."))

    # Page 3: Reading Room, Digital Library & No-Dues
    story.append(PageBreak())
    story.append(Paragraph("3. Reading Room Hours, Digital Library and Clearance", styles["section"]))
    story.append(_clause(styles, "3.1", "The Reading Room is open from 8:30 to 19:00, Monday to Saturday (closed on public holidays). During the official end-semester examination period, hours are extended to 8:00 to 22:00."))
    story.append(_clause(styles, "3.2", "Remote access to the Digital Library (e-journals, IEEE/ACM databases, and e-books) is available via college email login credentials."))
    story.append(_clause(styles, "3.3", "Strict silence must be maintained inside the Reading Room. Food and beverages are prohibited."))
    story.append(_clause(styles, "3.4", "A Library No-Dues certificate is mandatory at course completion (or upon withdrawal/transfer) before the release of degree certificates, transcripts, or caution deposit."))

    return _render_pdf("library_rules_2025.pdf", doc_no, story)


def main() -> None:
    styles = _build_styles()
    outputs = [
        generate_academic_handbook_2024(styles),
        generate_circular_acad_2025_14(styles),
        generate_examination_rules_2025(styles),
        generate_fee_circular_fin_2025_09(styles),
        generate_fee_circular_fin_2025_11(styles),
        generate_library_rules_2025(styles),
    ]
    for path in outputs:
        print(f"Generated: {path}")


if __name__ == "__main__":
    main()
