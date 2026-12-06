import { useMemo, useState } from "react";
import { Minus, Plus } from "lucide-react";
import Navbar from "../components/Navbar";

// Set VITE_SUPPORT_EMAIL in the frontend env; the fallback is a placeholder.
const SUPPORT_EMAIL = import.meta.env.VITE_SUPPORT_EMAIL || "support@petcarenexus.example";

const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary";

const FAQS = [
  {
    id: "slot-hold",
    question: "How long is my slot held?",
    answer:
      "Your selected slot is held for 15 minutes while you complete checkout. A hold is temporary: a booking is confirmed only after payment is verified. If the hold expires, select an available slot again before paying.",
  },
  {
    id: "paymongo",
    question: "How does PayMongo payment work?",
    answer:
      "Checkout is handled through PayMongo. After you pay, we verify the payment and confirm your booking. If confirmation is still pending, check My Appointments for the latest status before making another payment. An incomplete checkout does not confirm your appointment.",
  },
  {
    id: "petvax",
    question: "Where do I find my PetVax code?",
    answer:
      "Open your pet’s record in the PetVax Tracker and copy its share code, which looks like PV-XXXX-XXXXX. When you book, you can choose to share that code so the clinic can view your pet’s vaccination record. Sharing is optional.",
  },
  {
    id: "refunds",
    question: "How do cancellations and refunds work?",
    answer:
      "Cancelling an unpaid or held booking releases its slot. If a paid booking is cancelled, its payment is marked Refunded in PetCare Nexus, but no automatic refund is issued. Refunds follow the clinic’s own policy and are arranged with the clinic directly, offline. Check the policy in View Details and contact the clinic about eligibility and timing.",
  },
  {
    id: "triage",
    question: "Is AI tele-triage a diagnosis?",
    answer:
      "No. AI tele-triage gives guidance only and does not replace an examination by a veterinarian. If your pet is struggling to breathe, collapses or has severe symptoms, contact the nearest veterinary clinic immediately.",
  },
];

function FaqItem({ item, open, onToggle }) {
  const panelId = `faq-panel-${item.id}`;
  const Icon = open ? Minus : Plus;
  return (
    <div className="rounded-2xl border border-[#E2E1D9] bg-white">
      <h3>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={panelId}
          className={`flex w-full items-start justify-between gap-4 rounded-2xl px-5 py-5 text-left text-base font-semibold text-petcare-primary ${FOCUS}`}
        >
          <span>{item.question}</span>
          <Icon className="mt-0.5 h-5 w-5 shrink-0 text-petcare-secondary" aria-hidden="true" />
        </button>
      </h3>
      {open && (
        <div id={panelId} role="region" className="px-5 pb-5 text-sm leading-relaxed text-petcare-heading/80">
          {item.answer}
        </div>
      )}
    </div>
  );
}

export default function HelpSupport() {
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState(FAQS[0].id);

  const results = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return FAQS;
    return FAQS.filter((item) => `${item.question} ${item.answer}`.toLowerCase().includes(term));
  }, [query]);

  return (
    <div className="min-h-screen bg-petcare-canvas text-petcare-heading">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 md:px-8 md:pt-12">
        <h1 className="text-3xl font-bold tracking-tight text-petcare-primary md:text-4xl">Help &amp; Support</h1>
        <p className="mt-3 text-base text-petcare-heading/70">Answers and a helping hand, whenever you need them.</p>

        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          <div>
            <label htmlFor="faq-search" className="sr-only">
              Search FAQs
            </label>
            <input
              id="faq-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search FAQs"
              className="w-full rounded-xl border border-[#E2E1D9] bg-white px-4 py-3.5 text-sm placeholder:text-petcare-heading/50 focus:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary/30"
            />

            <h2 className="mt-8 text-2xl font-bold text-petcare-primary">Frequently asked questions</h2>

            <div className="mt-4 space-y-3">
              {results.map((item) => (
                <FaqItem
                  key={item.id}
                  item={item}
                  open={openId === item.id || (query.trim() !== "" && results.length === 1)}
                  onToggle={() => setOpenId((current) => (current === item.id ? null : item.id))}
                />
              ))}
              {results.length === 0 && (
                <p role="status" className="rounded-2xl border border-[#E2E1D9] bg-white p-5 text-sm">
                  No answers match “{query.trim()}”. Try a different word, or contact support.
                </p>
              )}
            </div>

            <section aria-labelledby="know-heading" className="mt-6 rounded-2xl bg-[#E6EFEA] p-6">
              <h2 id="know-heading" className="text-lg font-semibold text-petcare-primary">
                A few things to know
              </h2>
              <ul className="mt-3 space-y-3 text-sm text-petcare-heading/80">
                <li>
                  <span className="font-semibold text-petcare-heading">PayMongo:</span> your booking is confirmed after
                  payment is verified. Check My Appointments for the latest status.
                </li>
                <li>
                  <span className="font-semibold text-petcare-heading">PetVax:</span> use the share code from your
                  PetVax record in the format PV-XXXX-XXXXX.
                </li>
                <li>
                  <span className="font-semibold text-petcare-heading">Cancellations:</span> review the clinic’s policy in
                  View Details. Refunds are arranged with the clinic offline.
                </li>
              </ul>
            </section>
          </div>

          <aside aria-labelledby="still-heading" className="rounded-2xl border border-[#E2E1D9] bg-white p-6">
            <h2 id="still-heading" className="text-2xl font-bold text-petcare-primary">
              Still need help?
            </h2>
            <h3 className="mt-4 text-base font-semibold text-petcare-primary">Contact Support</h3>
            <p className="mt-2 text-sm text-petcare-heading/70">
              Tell us what happened and include your booking reference, if you have one.
            </p>
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("PetCare Nexus support request")}`}
              className={`mt-4 block rounded-lg bg-petcare-primary px-4 py-3 text-center text-sm font-semibold text-white transition hover:bg-petcare-secondary ${FOCUS} focus-visible:ring-offset-2`}
            >
              Contact Support
            </a>
            <p className="mt-3 text-xs text-petcare-heading/60">Never share your password or payment card details.</p>

            <div role="note" className="mt-5 rounded-xl bg-[#E6EFEA] p-4">
              <h3 className="text-base font-semibold text-petcare-primary">For a pet emergency</h3>
              <p className="mt-2 text-sm text-petcare-heading/80">
                Contact the nearest veterinary clinic directly. Support and AI tele-triage cannot provide emergency
                medical care.
              </p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
