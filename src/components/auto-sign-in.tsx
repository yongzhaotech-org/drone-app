import React from "react";
import { useNavigate } from "react-router-dom";
import { useAuthenticationContext } from "../context/authentication-context-value";

const AutoSignIn = () => {
  const { signIn, isAuthenticated, isAuthLoading } = useAuthenticationContext();
  const navigate = useNavigate();

  React.useEffect(() => {
    if (isAuthLoading) return;

    if (isAuthenticated) {
      navigate("/", { replace: true });
      return;
    }

    void signIn().catch((error: unknown) => {
      console.error("Unable to start sign-in:", error);
    });
  }, [signIn, isAuthLoading, isAuthenticated, navigate]);

  return null;
};

export default AutoSignIn;
