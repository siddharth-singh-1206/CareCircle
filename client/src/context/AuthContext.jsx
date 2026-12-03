import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api';
import { setMemberOrder } from '../components/MemberAvatar';

const AuthContext = createContext();

const TOKEN_KEY = 'carecircle_token';
const USER_KEY = 'carecircle_user';
const UNREACHABLE = 'Cannot reach CareCircle right now. Check your internet connection and try again.';

const readSavedUser = () => {
  try {
    const saved = localStorage.getItem(USER_KEY);
    return saved ? JSON.parse(saved) : null;
  } catch (e) {
    localStorage.removeItem(USER_KEY);
    return null;
  }
};

export const AuthProvider = ({ children }) => {
  // Only trust a cached user while a token exists; the server confirms it below.
  const [user, setUser] = useState(() => (localStorage.getItem(TOKEN_KEY) ? readSavedUser() : null));
  const [family, setFamily] = useState(null);
  const [members, setMembers] = useState([]);
  // Member colours follow family order; set before children render so every page agrees.
  setMemberOrder(members);
  const [selectedMember, setSelectedMember] = useState(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setUser(null);
    setFamily(null);
    setMembers([]);
    setSelectedMember(null);
  }, []);

  const fetchUserProfile = useCallback(async () => {
    try {
      if (!localStorage.getItem(TOKEN_KEY)) {
        setUser(null);
        return;
      }
      const res = await api.get('/auth/me');
      if (res.data.success) {
        setUser(res.data.user);
        localStorage.setItem(USER_KEY, JSON.stringify(res.data.user));
        setFamily(res.data.family || null);
        const list = res.data.family?.members || [];
        setMembers(list);
        setSelectedMember((prev) => list.find((m) => prev && m._id === prev._id) || list[0] || null);
      }
    } catch (err) {
      // 401/403: the session is no longer valid. Network errors keep the cached
      // user so pages can show their own "cannot load" messages.
      if (err.response && [401, 403].includes(err.response.status)) logout();
    } finally {
      setLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    fetchUserProfile();
  }, [fetchUserProfile]);

  // The API layer announces an expired session; sign out so routes redirect to login.
  useEffect(() => {
    window.addEventListener('carecircle:session-expired', logout);
    return () => window.removeEventListener('carecircle:session-expired', logout);
  }, [logout]);

  const startSession = async (data) => {
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    setUser(data.user);
    await fetchUserProfile();
  };

  const login = async (email, password, role = 'family_owner') => {
    try {
      const res = await api.post('/auth/login', { email, password, role });
      if (!res.data.success) return { success: false, message: res.data.message };
      await startSession(res.data);
      return { success: true, user: res.data.user };
    } catch (err) {
      return { success: false, message: err.response ? err.response.data?.message || 'Login failed' : UNREACHABLE };
    }
  };

  const register = async (formData) => {
    try {
      const res = await api.post('/auth/register', formData);
      if (!res.data.success) return { success: false, message: res.data.message };
      await startSession(res.data);
      return { success: true };
    } catch (err) {
      return { success: false, message: err.response ? err.response.data?.message || 'Registration failed' : UNREACHABLE };
    }
  };

  const refreshMembers = async () => {
    try {
      const res = await api.get('/members');
      if (res.data.success) {
        setMembers(res.data.members);
        setSelectedMember((prev) => res.data.members.find((m) => prev && m._id === prev._id) || res.data.members[0] || null);
      }
    } catch (err) {
      console.error('Error refreshing members:', err);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        family,
        members,
        selectedMember,
        setSelectedMember,
        loading,
        login,
        register,
        logout,
        refreshMembers,
        fetchUserProfile,
        startSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
