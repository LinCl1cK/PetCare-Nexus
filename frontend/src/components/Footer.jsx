import { Link } from "react-router-dom";

const FOOTER_LINKS = [
  { to: "/help", label: "Help & support" },
  { to: "/privacy", label: "Privacy policy" },
  { to: "/terms", label: "Terms of service" },
];

/** Global minimal footer. App.jsx hides it on /login. */
export default function Footer() {
  return (
    <footer className="border-t border-[#E2E1D9] bg-[#F7F7F2] text-sm text-petcare-heading/70">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 md:flex-row md:items-center md:justify-between md:px-8">
        <p>
          <span className="font-semibold text-petcare-heading">PetCare Nexus</span>
          {" · Care nearby. Peace of mind."}
        </p>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {FOOTER_LINKS.map((link) => (
              <li key={link.to}>
                <Link
                  to={link.to}
                  className="rounded font-medium text-petcare-heading transition hover:text-petcare-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
