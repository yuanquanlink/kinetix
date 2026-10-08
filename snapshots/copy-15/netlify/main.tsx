import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import KinetixApp from "../app/components/KinetixApp";
import "../app/globals.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <KinetixApp />
  </StrictMode>,
);
