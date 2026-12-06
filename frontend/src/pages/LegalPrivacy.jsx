import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";

const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary";

const TITLE = "Privacy Policy";
const TAGLINE = "Your information, your choices.";
const OTHER = { to: "/terms", label: "Terms of Service" };

const SECTIONS = [
  {
    id: "information",
    title: "Information used by the service",
    body: "Account details, pet profiles, symptoms, appointment information and payment status help provide the requested service. Only enter information relevant to your pet’s care and booking.",
  },
  {
    id: "location",
    title: "Location and clinic search",
    body: "Location access helps find nearby clinics when you permit it. If location is off, enter a city to search within 15 km. Review location permissions in your browser or device settings.",
  },
  {
    id: "triage",
    title: "Triage and pet health information",
    body: "Symptoms and triage history help you review past checks across your pets. Triage is guidance, not a medical diagnosis. Avoid including unnecessary personal information in a symptom description.",
  },
  {
    id: "sharing",
    title: "Clinic sharing and payments",
    body: "Booking details are shared with the selected clinic to support your visit. You can choose to share a PetVax code. Payments use PayMongo checkout; payment confirmation is reflected in your appointments.",
  },
  {
    id: "choices",
    title: "Your choices and account controls",
    body: "You can manage profile details and pet information in your workspace. Use Help & Support for privacy questions or to request help with access, correction or deletion of account information.",
  },
  {
    id: "retention",
    title: "Retention, security and updates",
    body: "Final retention periods, security disclosures, legal grounds, privacy contact details and policy change notices must be reviewed and completed before publication. This reader contains sample policy copy only.",
  },
];

/* Shared legal layout (duplicated in LegalTerms.jsx so each page stays self-contained). */
function useActiveSection(ids) {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting);
        if (visible.length) setActive(visible[0].target.id);
      },
      { rootMargin: "-100px 0px -60% 0px" },
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [ids]);
  return active;
}

function TocLinks({ sections, active, onNavigate }) {
  return (
    <ol className="space-y-2.5 text-sm">
      {sections.map((section, index) => (
        <li key={section.id}>
          <a
            href={`#${section.id}`}
            onClick={onNavigate}
            aria-current={active === section.id ? "location" : undefined}
            className={`block rounded ${FOCUS} ${
              active === section.id
                ? "font-semibold text-petcare-primary"
                : "text-petcare-heading/70 hover:text-petcare-primary"
            }`}
          >
            {index + 1}. {section.title}
          </a>
        </li>
      ))}
    </ol>
  );
}

const SECTION_IDS = SECTIONS.map((section) => section.id);

export default function PrivacyPolicy() {
  const active = useActiveSection(SECTION_IDS);
  const [mobileTocOpen, setMobileTocOpen] = useState(false);

  return (
    <div className="min-h-screen bg-petcare-canvas text-petcare-heading">
      <Navbar />
      <main id="top" className="mx-auto max-w-7xl px-4 pb-16 pt-8 md:px-8 md:pt-10">
        <nav aria-label="Breadcrumb" className="text-sm text-petcare-heading/70">
          <ol className="flex flex-wrap gap-x-1.5">
            <li>
              <Link to="/" className={`rounded hover:underline ${FOCUS}`}>
                Home
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>Legal</li>
            <li aria-hidden="true">/</li>
            <li aria-current="page">{TITLE}</li>
          </ol>
        </nav>

        <h1 className="mt-6 text-4xl font-bold tracking-tight text-petcare-primary md:text-5xl">{TITLE}</h1>
        <p className="mt-4 text-base text-petcare-heading/70">{TAGLINE}</p>

        <div role="note" className="mt-6 rounded-2xl bg-[#E6EFEA] px-5 py-4">
          <p className="text-sm font-semibold text-petcare-primary">Draft for legal review · Not published</p>
          <p className="mt-1 text-xs text-petcare-heading/70">
            Sample reader copy. Effective date and final terms to be approved before launch.
          </p>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[17.5rem_minmax(0,1fr)] lg:items-start">
          {/* Mobile: collapsible contents */}
          <details
            className="rounded-2xl border border-[#E2E1D9] bg-white p-5 lg:hidden"
            open={mobileTocOpen}
            onToggle={(event) => setMobileTocOpen(event.currentTarget.open)}
          >
            <summary className={`cursor-pointer list-none rounded ${FOCUS}`}>
              <span className="block text-lg font-semibold text-petcare-primary">On this page</span>
              <span className="mt-2 block text-sm text-petcare-secondary">
                {SECTIONS.length} sections · {mobileTocOpen ? "Hide" : "Show"}
              </span>
            </summary>
            <div className="mt-4">
              <TocLinks sections={SECTIONS} active={active} onNavigate={() => setMobileTocOpen(false)} />
            </div>
          </details>

          {/* Desktop: sticky contents */}
          <aside
            aria-label="On this page"
            className="sticky top-28 hidden rounded-2xl border border-[#E2E1D9] bg-white p-5 lg:block"
          >
            <p className="mb-4 text-lg font-semibold text-petcare-primary">On this page</p>
            <TocLinks sections={SECTIONS} active={active} />
          </aside>

          <article className="rounded-2xl border border-[#E2E1D9] bg-white p-5 md:p-10">
            <div className="space-y-8">
              {SECTIONS.map((section, index) => (
                <section key={section.id} id={section.id} aria-labelledby={`${section.id}-h`} className="scroll-mt-28">
                  <h2 id={`${section.id}-h`} className="text-xl font-semibold text-petcare-primary md:text-2xl">
                    {index + 1}. {section.title}
                  </h2>
                  <p className="mt-3 text-base leading-relaxed text-petcare-heading/80">{section.body}</p>
                </section>
              ))}
            </div>

            <div className="mt-10 rounded-xl bg-[#E6EFEA] p-5">
              <p className="text-sm font-semibold text-petcare-primary">
                Questions? Visit{" "}
                <Link to="/help" className={`rounded underline ${FOCUS}`}>
                  Help &amp; Support
                </Link>
                .
              </p>
              <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-petcare-secondary">
                <Link to={OTHER.to} className={`rounded hover:underline ${FOCUS}`}>
                  {OTHER.label}
                </Link>
                <span aria-hidden="true">·</span>
                <a href="#top" className={`rounded hover:underline ${FOCUS}`}>
                  Back to top ↑
                </a>
              </p>
            </div>
          </article>
        </div>
      </main>
    </div>
  );
}
