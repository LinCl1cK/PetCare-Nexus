import { Cat, PawPrint } from "lucide-react";
import { isCat } from "./petUtils";

export default function PetAvatar({ species, size = "lg" }) {
  const cat = isCat(species);
  const box = size === "lg" ? "h-16 w-16" : "h-14 w-14";
  return (
    <div
      className={`flex ${box} shrink-0 items-center justify-center rounded-xl ${
        cat ? "bg-amber-50" : "bg-petcare-sage"
      }`}
      aria-hidden="true"
    >
      {cat ? (
        <Cat className="h-7 w-7 text-amber-700" />
      ) : (
        <PawPrint className="h-7 w-7 text-petcare-secondary" />
      )}
    </div>
  );
}
