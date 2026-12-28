import { type RouteProps } from "../types";
import Home from "../components/home";
import Drones from "../components/drones";
import Drone from "../components/drone";
import AutoSignIn from "../components/auto-sign-in";

export const routes: RouteProps[] = [
    {
        path: "/",
        component: Home,
        label: "Home"
    },
    {
        path: "/drone",
        component: Drone,
        isProtected: true,
        label: "Single Drone"
    },
    {
        path: "/drones",
        component: Drones,
        isProtected: true,
        label: "Multiple Drones"
    },
    {
        path: "/auto-sign-in",
        component: AutoSignIn,
    },
    {
        path: "*",
        component: Home,
    }
];

export const hostShell = "https://host.laoye-frontend.ca";

export const wsHost = "wss://auth.laoye-frontend.ca/ws";

export const OIDC: Record<string, string> = {
    AUTHORITY: "https://auth.laoye-frontend.ca",
    SCOPE: "openid profile email api.read access_level",
    CLIENT_ID: "drones-app",
    REDIRECT_URI: "https://drones.laoye-frontend.ca",
    RESPONSE_TYPE: "code",
    GRANT_TYPE: "authorization_code",
    CODE_CHALLENGE_METHOD: "S256"
};
