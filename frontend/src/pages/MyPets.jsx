import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, PawPrint, Plus, RefreshCw } from "lucide-react";
import Navbar from "../components/Navbar";
import PetAvatar from "../components/pets/PetAvatar";
import PetFormModal from "../components/pets/PetFormModal";
import PetProfileModal from "../components/pets/PetProfileModal";
import DeletePetModal from "../components/pets/DeletePetModal";
import { formatAge, formatWeight } from "../components/pets/petUtils";
import { btnOutline, btnPrimary } from "../components/ui/FormStyles";
import { getPets } from "../services/petApi";
import { getApiError } from "../utils/apiErrors";

const SPECIES_FILTERS = [
  { value: "all", label: "All" },
  { value: "dog", label: "Dog" },
  { value: "cat", label: "Cat" },
  { value: "other", label: "Other" },
];

function speciesGroup(species) {
  const value = String(species || "").trim().toLowerCase();
  return value === "dog" || value === "cat" ? value : "other";
}

function PetCard({ pet, onView, onEdit, onDelete }) {
  const details = [
    ["Breed", pet.breed],
    ["Age", formatAge(pet.birthDate)],
    ["Weight", formatWeight(pet.weightKg)],
  ];
  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => onView(pet)}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onView(pet);
        }
      }}
      className="cursor-pointer rounded-2xl border border-petcare-border bg-petcare-card p-5 transition hover:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary md:p-6"
    >
      <div className="flex items-center gap-4">
        <PetAvatar species={pet.species} />
        <div className="min-w-0">
          <h2 className="truncate text-2xl font-semibold text-petcare-heading">{pet.name}</h2>
          <p className="mt-0.5 text-sm text-petcare-heading/70">{pet.species}</p>
        </div>
      </div>

      <dl className="mt-5 space-y-2 text-sm">
        {details.map(([label, value]) => (
          <div key={label} className="flex gap-2">
            <dt className="text-petcare-heading/60">{label}</dt>
            <dd className="min-w-0 truncate text-petcare-heading/80">
              <span aria-hidden="true">· </span>
              {value}
            </dd>
          </div>
        ))}
      </dl>

      {pet.petvaxShareCode && (
        <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-petcare-sage px-3 py-1 text-xs font-medium text-petcare-heading">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          PetVax code added
        </span>
      )}

      <div className="mt-5 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onEdit(pet);
          }}
          aria-label={`Edit ${pet.name}`}
          className={`${btnOutline} !px-3 !py-2.5`}
        >
          Edit
        </button>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onDelete(pet);
          }}
          aria-label={`Delete ${pet.name}`}
          className={`${btnOutline} !px-3 !py-2.5 !text-red-700`}
        >
          Delete
        </button>
      </div>
    </article>
  );
}

function PetCardSkeleton() {
  return (
    <div className="animate-pulse rounded-2xl border border-petcare-border bg-petcare-card p-6">
      <div className="flex items-center gap-4">
        <div className="h-16 w-16 rounded-xl bg-petcare-sage" />
        <div className="space-y-2">
          <div className="h-5 w-32 rounded bg-petcare-sage" />
          <div className="h-3 w-16 rounded bg-petcare-sage" />
        </div>
      </div>
      <div className="mt-6 space-y-3">
        <div className="h-3 w-48 rounded bg-petcare-sage" />
        <div className="h-3 w-32 rounded bg-petcare-sage" />
        <div className="h-3 w-24 rounded bg-petcare-sage" />
      </div>
      <div className="mt-6 grid grid-cols-3 gap-3">
        <div className="h-10 rounded-lg bg-petcare-sage" />
        <div className="h-10 rounded-lg bg-petcare-sage" />
        <div className="h-10 rounded-lg bg-petcare-sage" />
      </div>
    </div>
  );
}

export default function MyPets() {
  const [pets, setPets] = useState([]);
  const [status, setStatus] = useState("loading");
  const [loadError, setLoadError] = useState("");
  const [modal, setModal] = useState(null); // { type: "create" | "view" | "edit" | "delete", pet? }
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [speciesFilter, setSpeciesFilter] = useState("all");

  const load = useCallback(async () => {
    try {
      const data = await getPets();
      setPets(Array.isArray(data) ? data : []);
      setStatus("ready");
    } catch (error) {
      setLoadError(getApiError(error).message);
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    let active = true;
    getPets()
      .then((data) => {
        if (!active) return;
        setPets(Array.isArray(data) ? data : []);
        setStatus("ready");
      })
      .catch((error) => {
        if (!active) return;
        setLoadError(getApiError(error).message);
        setStatus("error");
      });
    return () => {
      active = false;
    };
  }, []);

  const retryLoad = () => {
    setStatus("loading");
    setLoadError("");
    load();
  };

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const closeModal = () => setModal(null);

  const handleSaved = (saved) => {
    const wasEdit = modal?.type === "edit";
    setPets((current) =>
      wasEdit
        ? current.map((pet) => (pet.petId === saved.petId ? saved : pet))
        : [...current, saved],
    );
    setNotice(wasEdit ? `${saved.name}’s profile was updated.` : `${saved.name} was added to My Pets.`);
    closeModal();
  };

  const handleDeleted = (removed) => {
    setPets((current) => current.filter((pet) => pet.petId !== removed.petId));
    setNotice(`${removed.name} was removed from My Pets.`);
    closeModal();
  };

  const filteredPets = useMemo(() => {
    const term = search.trim().toLowerCase();
    return pets.filter((pet) => {
      if (speciesFilter !== "all" && speciesGroup(pet.species) !== speciesFilter) return false;
      if (!term) return true;
      return [pet.name, pet.breed].some((value) => String(value || "").toLowerCase().includes(term));
    });
  }, [pets, search, speciesFilter]);
  const speciesCounts = useMemo(
    () =>
      pets.reduce(
        (counts, pet) => {
          counts[speciesGroup(pet.species)] += 1;
          counts.all += 1;
          return counts;
        },
        { all: 0, dog: 0, cat: 0, other: 0 },
      ),
    [pets],
  );
  const hasActiveFilters = Boolean(search.trim()) || speciesFilter !== "all";

  return (
    <div className="min-h-screen bg-petcare-canvas text-petcare-heading">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 md:px-8 md:pt-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight md:text-4xl">My Pets</h1>
            <p className="mt-2 text-base text-petcare-heading/70">A little care for the ones you love.</p>
          </div>
          <button
            type="button"
            onClick={() => setModal({ type: "create" })}
            className={`${btnPrimary} w-full md:w-auto`}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add a Pet
          </button>
        </div>

        {notice && (
          <div
            role="status"
            className="mt-6 flex items-center gap-2 rounded-lg border border-petcare-border bg-petcare-sage px-4 py-3 text-sm"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-petcare-secondary" aria-hidden="true" />
            {notice}
          </div>
        )}

        {status === "ready" && pets.length > 0 && (
          <div className="mt-6 space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <label className="w-full sm:min-w-64 sm:flex-1">
                <span className="mb-1 block text-xs font-medium text-petcare-heading/70">Search pets</span>
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search by name or breed"
                  className="w-full rounded-lg border border-petcare-border bg-petcare-card px-3 py-2.5 text-sm focus:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary/30"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setSpeciesFilter("all");
                }}
                disabled={!hasActiveFilters}
                className="rounded-lg border border-petcare-border bg-petcare-card px-3 py-2.5 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage disabled:cursor-not-allowed disabled:opacity-50"
              >
                Clear filters
              </button>
            </div>
            <div role="group" aria-label="Filter pets by species" className="flex flex-wrap gap-2">
              {SPECIES_FILTERS.map((filter) => (
                <button
                  key={filter.value}
                  type="button"
                  aria-pressed={speciesFilter === filter.value}
                  onClick={() => setSpeciesFilter(filter.value)}
                  className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold transition ${
                    speciesFilter === filter.value
                      ? "bg-petcare-primary text-white"
                      : "border border-petcare-border bg-petcare-card text-petcare-heading hover:bg-petcare-sage"
                  }`}
                >
                  {filter.label}
                  <span className={`rounded-full px-1.5 text-xs ${speciesFilter === filter.value ? "bg-white/20" : "bg-petcare-sage"}`}>
                    {speciesCounts[filter.value]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6">
          {status === "loading" && (
            <div className="grid gap-4 md:grid-cols-2 md:gap-6" aria-busy="true">
              <span className="sr-only" role="status">
                Loading your pets...
              </span>
              <PetCardSkeleton />
              <PetCardSkeleton />
            </div>
          )}

          {status === "error" && (
            <div
              role="alert"
              className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center"
            >
              <p className="text-base font-semibold text-red-800">We couldn’t load your pets.</p>
              <p className="mt-1 text-sm text-red-700">{loadError}</p>
              <button type="button" onClick={retryLoad} className={`${btnOutline} mt-4`}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </button>
            </div>
          )}

          {status === "ready" && pets.length === 0 && (
            <div className="rounded-2xl border border-dashed border-petcare-border bg-petcare-card px-6 py-12 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-petcare-sage">
                <PawPrint className="h-7 w-7 text-petcare-secondary" aria-hidden="true" />
              </div>
              <h2 className="text-xl font-semibold">No pets yet</h2>
              <p className="mx-auto mt-2 max-w-sm text-sm text-petcare-heading/70">
                Add your first pet to keep health notes and PetVax codes in one place before your next visit.
              </p>
              <button
                type="button"
                onClick={() => setModal({ type: "create" })}
                className={`${btnPrimary} mt-6`}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add a Pet
              </button>
            </div>
          )}

          {status === "ready" && pets.length > 0 && filteredPets.length === 0 && (
            <div className="rounded-2xl border border-dashed border-petcare-border bg-petcare-card p-8 text-center">
              <p className="text-sm text-petcare-heading/70">No records match your current filters</p>
            </div>
          )}

          {status === "ready" && filteredPets.length > 0 && (
            <div className="grid gap-4 md:grid-cols-2 md:gap-6">
              {filteredPets.map((pet) => (
                <PetCard
                  key={pet.petId}
                  pet={pet}
                  onView={(p) => setModal({ type: "view", pet: p })}
                  onEdit={(p) => setModal({ type: "edit", pet: p })}
                  onDelete={(p) => setModal({ type: "delete", pet: p })}
                />
              ))}
            </div>
          )}
        </div>

        {status !== "loading" && (
          <aside className="mt-6 rounded-xl bg-petcare-sage px-5 py-5">
            <h2 className="text-base font-semibold">Better records. More personal care.</h2>
            <p className="mt-2 text-sm text-petcare-heading/70">
              Keep health notes and PetVax codes up to date before your next visit. Your pet’s information is
              shared only with the clinic you book.
            </p>
          </aside>
        )}
      </main>

      <PetFormModal
        open={modal?.type === "create" || modal?.type === "edit"}
        mode={modal?.type === "edit" ? "edit" : "create"}
        pet={modal?.pet}
        onClose={closeModal}
        onSaved={handleSaved}
      />
      <PetProfileModal
        open={modal?.type === "view"}
        pet={modal?.pet}
        onClose={closeModal}
        onEdit={(pet) => setModal({ type: "edit", pet })}
      />
      <DeletePetModal
        open={modal?.type === "delete"}
        pet={modal?.pet}
        onClose={closeModal}
        onDeleted={handleDeleted}
      />
    </div>
  );
}
