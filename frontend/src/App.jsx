import { useEffect, useState } from "react";
import api from "./services/api";

export default function App() {
  const [status, setStatus] = useState("Checking backend...");

  useEffect(() => {
    api
      .get("/api/health")
      .then((res) => setStatus(`Backend status: ${res.data.status}`))
      .catch((err) => setStatus(`Connection failed: ${err.message}`));
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-petcare-canvas text-petcare-heading font-sans">
      <div className="bg-white border border-petcare-border rounded-xl p-6 shadow-sm">
        <h1 className="text-xl font-semibold">PetCare Nexus — Sprint 0</h1>
        <p className="mt-2 text-sm">{status}</p>
      </div>
    </div>
  );
}