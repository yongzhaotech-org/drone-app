import { lazy, Suspense } from "react";
import { ErrorBoundary } from "react-error-boundary";

const DronesFleet = lazy(() => import("./lazy/drones"));

const Drones = () => (
  <ErrorBoundary fallback={<strong>Could not load the drones fleet.</strong>}>
    <Suspense fallback={<strong>Loading the drones fleet...</strong>}>
      <DronesFleet />
    </Suspense>
  </ErrorBoundary>
);

export default Drones;
