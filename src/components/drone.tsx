import { lazy, Suspense } from "react";
import { ErrorBoundary } from "react-error-boundary";

const SingleDrone = lazy(() => import("./lazy/drone"));

const Drone = () => (
  <ErrorBoundary fallback={<strong>Could not load the drone.</strong>}>
    <Suspense fallback={<strong>Loading the drone...</strong>}>
      <SingleDrone />
    </Suspense>
  </ErrorBoundary>
);

export default Drone;
