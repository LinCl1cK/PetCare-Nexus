import { useState } from "react";
import { Loader2 } from "lucide-react";
import Modal from "../ui/Modal";
import { btnDanger, btnOutline } from "../ui/FormStyles";
import { deletePet } from "../../services/petApi";
import { getApiError } from "../../utils/apiErrors";

function DeleteBody({ pet, onClose, onDeleted, onBusyChange }) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const handleDelete = async () => {
    setDeleting(true);
    onBusyChange(true);
    setError("");
    try {
      await deletePet(pet.petId);
      onDeleted(pet);
    } catch (err) {
      const apiError = getApiError(err);
      if (apiError.code === "PET_NOT_FOUND") {
        // Already gone on the server; treat as deleted so the list stays accurate.
        onDeleted(pet);
        return;
      }
      setError(apiError.message);
      setDeleting(false);
      onBusyChange(false);
    }
  };

  return (
    <div>
      <p className="text-base text-petcare-heading/80">
        This will remove {pet.name} from My Pets. This action cannot be undone.
      </p>

      <div className="mt-5 rounded-xl bg-petcare-canvas p-4">
        <p className="text-sm font-semibold">Past appointments remain intact</p>
        <p className="mt-2 text-sm text-petcare-heading/70">
          Your appointment history, payment receipts, and clinic records will not be deleted.
        </p>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <button type="button" onClick={onClose} disabled={deleting} className={`${btnOutline} sm:flex-1`}>
          Cancel
        </button>
        <button type="button" onClick={handleDelete} disabled={deleting} className={`${btnDanger} sm:flex-1`}>
          {deleting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Delete Pet
        </button>
      </div>
    </div>
  );
}

export default function DeletePetModal({ open, pet, onClose, onDeleted }) {
  const [busy, setBusy] = useState(false);

  const handleClose = () => {
    setBusy(false);
    onClose();
  };
  const handleDeleted = (removed) => {
    setBusy(false);
    onDeleted(removed);
  };

  return (
    <Modal
      open={open && Boolean(pet)}
      onClose={handleClose}
      dismissible={!busy}
      size="sm"
      titleId="delete-pet-title"
      title={`Delete ${pet?.name ?? "pet"}?`}
    >
      {pet && (
        <DeleteBody
          pet={pet}
          onClose={handleClose}
          onDeleted={handleDeleted}
          onBusyChange={setBusy}
        />
      )}
    </Modal>
  );
}
