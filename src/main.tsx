import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { BrowserRouter } from "react-router-dom";
import { AuthenticationContext } from "./context/authentication-context";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthenticationContext>
        <App />
      </AuthenticationContext>
    </BrowserRouter>
  </StrictMode>,
);
