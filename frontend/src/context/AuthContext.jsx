import { createContext, useContext, useState } from 'react';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(() => {
        const stored = localStorage.getItem('user');
        return stored ? JSON.parse(stored) : null;
    });

    const login = (userData, token) => {
        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(userData));
        setUser(userData);
    };

    // Changes part of the signed-in user, for example the role after "Start selling".
    const updateUser = (changes) => {
        setUser(current => {
            const next = { ...current, ...changes };
            localStorage.setItem('user', JSON.stringify(next));
            return next;
        });
    };

    const logout = () => {
        try { sessionStorage.removeItem('hasBranches'); } catch (e) { /* ignore */ }
        // Carts belong to the browser, not the session, so they survive signing out.
        const carts = {};
        for (let i = 0; i < localStorage.length; i += 1) {
            const name = localStorage.key(i);
            if (name && name.startsWith('connsb-cart:')) carts[name] = localStorage.getItem(name);
        }
        localStorage.clear();
        Object.entries(carts).forEach(([name, value]) => localStorage.setItem(name, value));
        setUser(null);
    };

    return (
        <AuthContext.Provider value={{ user, login, logout, updateUser }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    return useContext(AuthContext);
}