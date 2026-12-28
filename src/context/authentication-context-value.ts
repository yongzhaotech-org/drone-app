import { createContext, useContext } from 'react';
import type { useAuth } from '../hook/auth-hook';

type AuthenticationContextType = ReturnType<typeof useAuth>;

export const Context = createContext<AuthenticationContextType | null>(null);

export const useAuthenticationContext = () => {
	const context = useContext(Context);
	if (!context) {
		throw new Error('useAuthenticationContext must be used within an AuthenticationContext');
	}
	return context;
};
