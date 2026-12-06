import { buildTokens, tokensToCss, preloadLinks } from 'jks-engine/design';
import spec from '../DESIGN-SPEC.json';
import { fact } from '@/lib/facts';
import Motion from '@/components/Motion';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import './globals.css';

const projectName = fact('project.name');
const institution = fact('project.institution');
const personName = fact('person.name');
const personEducation = fact('person.education');

export const metadata = {
  title: `${projectName} — Greenfield Institute of Technology (Demo)`,
  description: `Multi-agent RAG helpdesk for ${institution}`,
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
};

const tokens = buildTokens(spec);
const css = tokensToCss(tokens);
const preload = preloadLinks(tokens.font.preload);

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        {preload.map((l) => (
          <link
            key={l.href}
            rel={l.rel}
            as={l.as}
            type={l.type}
            href={l.href}
            crossOrigin={l.crossOrigin}
          />
        ))}
        <style dangerouslySetInnerHTML={{ __html: css }} />
      </head>
      <body>
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <Motion>
          <SiteNav projectName={projectName} />
          <main id="main-content">{children}</main>
          <SiteFooter
            institution={institution}
            personName={personName}
            personEducation={personEducation}
          />
        </Motion>
      </body>
    </html>
  );
}
