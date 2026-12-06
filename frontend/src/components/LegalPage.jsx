import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "./Navbar";

/**
 * Shared layout for the public legal pages (2.38 · Privacy Policy / Terms of Service).
 * sections: [{ id, title, body }]; sibling: { to, label } link to the other legal page.
 */
export default function LegalPage({ title, tagline, sections, sibling }) {
  const [activeId, setActiveId] = useState(sections[0]?.id);

  // Highlight the section nearest the top of the viewport in "On this page".
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveId(visible[0].target.id);
      },
      { rootMargin: "-100px 0px -60% 0px" }
    );
    sections.forEach((section) => {
      const el = document.getElementById(section.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [sections]);

  return (
    <div className="flex min-h-screen flex-col bg-petcare-canvas text-petcare-heading">
      <Navbar />
      <main id="top" className="mx-auto w-full max-w-7xl flex-1 px-4 pb-12 pt-8 md:px-8 md:pt-12">
        <p className="text-xs font-semibold uppercase tracking-wide text-petcare-secondary">2.38 / Legal</p>
        <nav aria-label="Breadcrumb" className="mt-6 text-xs text-petcare-heading/70">
          <ol className="flex flex-wrap items-center gap-1">
            <li>
              <Link to="/" className="hover:underline">
                Home
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>Legal</li>
            <li aria-hidden="true">/</li>
            <li aria-current="page">{title}</li>
          </ol>
        </nav>

        <h1 className="mt-6 text-4xl font-bold tracking-tight text-petcare-primary md:text-5xl">{title}</h1>
        <p className="mt-6 text-base text-petcare-heading/70">{tagline}</p>

        <div role="note" className="mt-6 rounded-xl bg-petcare-sage px-4 py-4 md:px-5">
          <p className="text-sm font-semibold text-petcare-heading">Draft for legal review · Not published</p>
          <p className="mt-1.5 text-xs text-petcare-heading/70">
            Sample reader copy. Effective date and final terms to be approved before launch.
          </p>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <nav
            aria-label="On this page"
            className="h-fit rounded-xl border border-petcare-border bg-petcare-card p-5 lg:sticky lg:top-28"
          >
            <h2 className="text-lg font-semibold text-petcare-heading">On this page</h2>
            <ul className="mt-4 space-y-3 text-sm">
              {sections.map((section, index) => {
                const active = activeId === section.id;
                return (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      aria-current={active ? "location" : undefined}
                      className={`rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary ${
                        active
                          ? "font-semibold text-petcare-primary"
                          : "text-petcare-heading/70 hover:text-petcare-primary"
                      }`}
                    >
                      {index + 1}. {section.title}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>

          <article className="rounded-xl border border-petcare-border bg-petcare-card p-6 md:p-10">
            {sections.map((section, index) => (
              <section
                key={section.id}
                id={section.id}
                aria-labelledby={`${section.id}-title`}
                className="scroll-mt-28 pb-8 last:pb-6"
              >
                <h2 id={`${section.id}-title`} className="text-2xl font-semibold text-petcare-primary">
                  {index + 1}. {section.title}
                </h2>
                <p className="mt-4 text-base leading-relaxed text-petcare-heading/70">{section.body}</p>
              </section>
            ))}

            <div className="rounded-xl bg-petcare-sage p-4 md:p-5">
              <p className="text-sm font-medium text-petcare-heading">
                Questions? Visit{" "}
                <Link to="/help" className="underline hover:text-petcare-primary">
                  Help &amp; Support
                </Link>
                .
              </p>
              <p className="mt-3 text-sm font-semibold text-petcare-secondary">
                <Link to={sibling.to} className="hover:underline">
                  {sibling.label}
                </Link>
                <span aria-hidden="true"> · </span>
                <a href="#top" className="hover:underline">
                  Back to top <span aria-hidden="true">↑</span>
                </a>
              </p>
            </div>
          </article>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-7xl px-4 pb-8 text-xs text-petcare-heading/60 md:px-8">
        PetCare Nexus · Care for every step.
      </footer>
    </div>
  );
}
