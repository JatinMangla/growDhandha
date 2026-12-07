import type { Metadata } from 'next';
import { Github, Mail, MessageCircle } from 'lucide-react';
import { Breadcrumbs } from '@/components/seo/Breadcrumbs';
import { ButtonLink } from '@/components/ui/Button';
import { LedgerRule } from '@/components/ui/LedgerRule';
import {
  partnerAudit,
  partnerFaqs,
  partnerInvoiceEmail,
  partnerPage,
  partnerProof,
  partnerProofContext,
  partnerSteps,
  partnerTerms,
  partnerWork,
} from '@/data/partners';
import { projects } from '@/data/projects';
import { site, whatsappLink } from '@/data/site';
import { seoTitle } from '@/lib/seo';

export const metadata: Metadata = {
  title: seoTitle(partnerPage.title),
  description: partnerPage.description,
  alternates: { canonical: '/partners' },
  openGraph: { url: '/partners', title: partnerPage.title, description: partnerPage.description },
};

const auditLink = `mailto:${site.email}?subject=${encodeURIComponent(partnerAudit.subject)}&body=${encodeURIComponent(partnerAudit.emailBody)}`;

function Actions({ cta }: { cta: string }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
      <ButtonLink href={auditLink} size="lg" data-cta={cta}>
        <Mail className="h-5 w-5" aria-hidden="true" />
        {partnerAudit.cta}
      </ButtonLink>
      <ButtonLink
        href={whatsappLink(partnerAudit.whatsapp)}
        target="_blank"
        rel="noopener noreferrer"
        variant="secondary"
        size="lg"
        data-cta={cta}
      >
        <MessageCircle className="h-5 w-5" aria-hidden="true" />
        Chat on WhatsApp
      </ButtonLink>
    </div>
  );
}

/**
 * White-label work for agencies. Its main use is as a link sent to an agency in
 * a one-to-one message, so it has to make the case on its own.
 */
export default function PartnersPage() {
  // Own products with public code: work an agency can inspect without taking my word for it.
  const openWork = projects.filter((project) => project.kind === 'product' && project.repo);
  const terms = [partnerTerms.rate, partnerTerms.ownership].filter(Boolean);

  return (
    <article className="pb-20 pt-28 sm:pb-24 sm:pt-36">
      <div className="shell flex max-w-3xl flex-col gap-12">
        <header className="flex flex-col gap-6">
          <Breadcrumbs
            trail={[
              { name: 'Home', path: '/' },
              { name: 'For agencies', path: '/partners' },
            ]}
          />
          <h1 className="text-display-lg">{partnerPage.headline}</h1>
          <LedgerRule className="max-w-[140px]" />
          <p className="text-lead font-medium text-fg">{partnerPage.intro}</p>
          <ul className="flex flex-wrap gap-2">
            {partnerPage.assurances.map((item) => (
              <li key={item} className="rounded-pill border border-line bg-surface px-4 py-2 text-sm text-fg">
                {item}
              </li>
            ))}
          </ul>
          <Actions cta="partners_hero" />
          <p className="text-base leading-relaxed text-muted">{partnerPage.forWho}</p>
        </header>

        <section aria-labelledby="proof" className="flex flex-col gap-4">
          <h2 id="proof" className="text-display-sm">
            Proof
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {partnerProof.map((item) => (
              <li key={item.note} className="flex flex-col gap-1 rounded-card border border-line bg-surface p-5">
                <span className="font-display text-3xl font-semibold text-fg">{item.figure}</span>
                <span className="text-sm leading-relaxed text-muted">{item.note}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-subtle">{partnerProofContext}</p>
        </section>

        <section aria-labelledby="work" className="flex flex-col gap-4">
          <h2 id="work" className="text-display-sm">
            What you can hand me
          </h2>
          <ul className="flex flex-col gap-3">
            {partnerWork.map((item) => (
              <li key={item.title} className="flex flex-col gap-1 border-t border-line pt-3">
                <h3 className="font-display font-semibold text-fg">{item.title}</h3>
                <p className="text-sm leading-relaxed text-muted">{item.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="process" className="flex flex-col gap-4">
          <h2 id="process" className="text-display-sm">
            How it works
          </h2>
          <ol className="flex flex-col gap-3">
            {partnerSteps.map((step, index) => (
              <li key={step.title} className="flex gap-4 border-t border-line pt-3">
                <span aria-hidden="true" className="font-mono text-sm font-bold text-brand-ink">
                  {index + 1}
                </span>
                <div className="flex flex-col gap-1">
                  <h3 className="font-display font-semibold text-fg">{step.title}</h3>
                  <p className="text-sm leading-relaxed text-muted">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="code" className="flex flex-col gap-4">
          <h2 id="code" className="text-display-sm">
            Read my code
          </h2>
          <ul className="flex flex-col gap-3">
            {openWork.map((project) => (
              <li key={project.id} className="flex flex-col gap-1 border-t border-line pt-3">
                <span className="font-display font-semibold text-fg">{project.name}</span>
                <span className="text-sm leading-relaxed text-muted">{project.result}</span>
                <a
                  href={project.repo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tap-target inline-flex items-center gap-1.5 self-start text-sm font-medium text-fg hover:text-brand-ink"
                >
                  <Github className="h-4 w-4" aria-hidden="true" />
                  Source on GitHub
                  <span className="sr-only"> for {project.name}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="questions" className="flex flex-col gap-4">
          <h2 id="questions" className="text-display-sm">
            Questions agencies ask
          </h2>
          <dl className="flex flex-col gap-3">
            {partnerFaqs.map((faq) => (
              <div key={faq.question} className="flex flex-col gap-1 border-t border-line pt-3">
                <dt className="font-display font-semibold text-fg">{faq.question}</dt>
                <dd className="text-sm leading-relaxed text-muted">{faq.answer}</dd>
              </div>
            ))}
          </dl>
          {terms.map((term) => (
            <p key={term} className="text-sm leading-relaxed text-muted">
              {term}
            </p>
          ))}
          <p className="text-sm text-subtle">Invoices come from {partnerInvoiceEmail}.</p>
        </section>

        <section
          aria-labelledby="audit"
          className="flex flex-col gap-4 rounded-card border border-line bg-sunken p-6 sm:p-8"
        >
          <h2 id="audit" className="text-display-sm">
            {partnerAudit.heading}
          </h2>
          <p className="text-sm leading-relaxed text-muted">{partnerAudit.body}</p>
          <Actions cta="partners_audit" />
          <p className="text-sm text-subtle">Or write to {site.email}.</p>
        </section>
      </div>
    </article>
  );
}
