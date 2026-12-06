import { fact } from '@/lib/facts';
import LandingHero from '@/components/LandingHero';
import PipelineSection from '@/components/PipelineSection';
import ConflictsSection from '@/components/ConflictsSection';
import BentoSection from '@/components/BentoSection';
import ClosingCta from '@/components/ClosingCta';

export default function HomePage() {
  const institution = fact('project.institution');
  const ruleCitations = fact('project.rule.citations');
  const ruleApproval = fact('project.rule.approval');
  const ruleConflict = fact('project.rule.conflict');
  const ruleEmail = fact('project.rule.email');
  const citeAr = fact('cite.ar');
  const citeAcad = fact('cite.acad');
  const citeFinNew = fact('cite.fin.new');
  const citeFinOld = fact('cite.fin.old');
  const valAttA = fact('val.att.a');
  const valAttB = fact('val.att.b');
  const valFeeOld = fact('val.fee.old');
  const valFeeNew = fact('val.fee.new');
  const qAttendance = fact('q.attendance');
  const qFees = fact('q.fees');
  const qNodata = fact('q.nodata');
  const projectA2a = fact('project.a2a');
  const a2aCard = fact('project.a2a.card');
  const a2aSkill = fact('project.a2a.skill');
  const demoAttendance = fact('project.demo.attendance');
  const demoFees = fact('project.demo.fees');
  const demoInjection = fact('project.demo.injection');
  const evalScore = fact('project.eval.score');
  const codes = fact('project.codes').split(',').map((s) => s.trim()).filter(Boolean);
  const stackItems = fact('project.stack').split(',').map((s) => s.trim()).filter(Boolean);

  return (
    <>
      <LandingHero
        institution={institution}
        ruleCitations={ruleCitations}
        citeAr={citeAr}
        citeAcad={citeAcad}
        citeFinNew={citeFinNew}
        codes={codes}
      />

      <PipelineSection
        qAttendance={qAttendance}
        citeAr={citeAr}
        citeAcad={citeAcad}
        valAttA={valAttA}
        valAttB={valAttB}
        projectA2a={projectA2a}
        ruleEmail={ruleEmail}
      />

      <ConflictsSection
        demoAttendance={demoAttendance}
        demoFees={demoFees}
        citeAr={citeAr}
        citeAcad={citeAcad}
        citeFinNew={citeFinNew}
        citeFinOld={citeFinOld}
        valAttA={valAttA}
        valAttB={valAttB}
        valFeeOld={valFeeOld}
        valFeeNew={valFeeNew}
        ruleConflict={ruleConflict}
      />

      <BentoSection
        citeAr={citeAr}
        valAttA={valAttA}
        ruleCitations={ruleCitations}
        ruleApproval={ruleApproval}
        ruleEmail={ruleEmail}
        demoInjection={demoInjection}
        a2aCard={a2aCard}
        a2aSkill={a2aSkill}
        stackItems={stackItems}
        evalScore={evalScore}
      />

      <ClosingCta examples={[qAttendance, qFees, qNodata]} />
    </>
  );
}
