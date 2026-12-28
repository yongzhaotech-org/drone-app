import React, { useMemo } from 'react';
import { useAuth } from '../hook/auth-hook';
import { Context } from './authentication-context-value';

export const AuthenticationContext = ({ children }: { children: React.ReactNode }) => {
	const { isAuthenticated, isAuthLoading, signOut, signIn, user, isSigningOut } = useAuth();

	const value = useMemo(
		() => ({
			isAuthenticated,
			isAuthLoading,
			isSigningOut,
			signOut,
			signIn,
			user,
		}),
		[isAuthenticated, isAuthLoading, isSigningOut, signOut, signIn, user]
	);

	return <Context.Provider value={value}>{children}</Context.Provider>;
};
